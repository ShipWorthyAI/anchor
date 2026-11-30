import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import packageJson from "../package.json" with { type: "json" };

const SUPPORTED_TARGETS = {
  "darwin-arm64": "bun-darwin-arm64",
  "darwin-x64": "bun-darwin-x64",
} as const;

type TargetName = keyof typeof SUPPORTED_TARGETS;

const DEFAULT_TARGETS: TargetName[] = ["darwin-arm64"];

interface BuildOptions {
  outdir: string;
  targets: TargetName[];
}

interface ArchiveResult {
  archivePath: string;
  size: number;
  target: TargetName;
}

function parseTargets(raw: string): TargetName[] {
  const targets = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (targets.length === 0) {
    throw new Error("--targets must specify at least one target.");
  }

  for (const target of targets) {
    if (!(target in SUPPORTED_TARGETS)) {
      throw new Error(
        `Unsupported target "${target}". Supported targets: ${Object.keys(SUPPORTED_TARGETS).join(", ")}.`
      );
    }
  }

  return targets as TargetName[];
}

function parseArgs(argv: string[]): BuildOptions {
  const defaultOutdir = path.resolve(import.meta.dir, "../dist-binaries");
  let outdir = defaultOutdir;
  let targets: TargetName[] = DEFAULT_TARGETS;

  const args = argv[0] === "--" ? argv.slice(1) : argv;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--outdir") {
      const value = args[index + 1];
      if (!value) {
        throw new Error("--outdir requires a directory path.");
      }
      outdir = path.resolve(value);
      index += 1;
      continue;
    }

    if (arg?.startsWith("--outdir=")) {
      const value = arg.slice("--outdir=".length);
      if (!value) {
        throw new Error("--outdir requires a directory path.");
      }
      outdir = path.resolve(value);
      continue;
    }

    if (arg === "--targets") {
      const value = args[index + 1];
      if (!value) {
        throw new Error(
          "--targets requires a comma-separated list of targets."
        );
      }
      targets = parseTargets(value);
      index += 1;
      continue;
    }

    if (arg?.startsWith("--targets=")) {
      const value = arg.slice("--targets=".length);
      if (!value) {
        throw new Error(
          "--targets requires a comma-separated list of targets."
        );
      }
      targets = parseTargets(value);
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return { outdir, targets };
}

async function runCommand(
  cmd: string[],
  options: { cwd?: string; env?: Record<string, string | undefined> } = {}
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const subprocess = Bun.spawn(cmd, {
    cwd: options.cwd,
    env: options.env,
    stderr: "pipe",
    stdout: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(subprocess.stdout).text(),
    new Response(subprocess.stderr).text(),
    subprocess.exited,
  ]);

  return { exitCode, stderr, stdout };
}

async function buildTargetArchive(
  target: TargetName,
  cliDir: string,
  outdir: string,
  expectedVersion: string
): Promise<ArchiveResult> {
  const bunTarget = SUPPORTED_TARGETS[target];
  const stagingDir = await mkdtemp(path.join(tmpdir(), `anchor-${target}-`));

  try {
    const binaryPath = path.join(stagingDir, "anchor");
    const buildResult = await runCommand(
      [
        process.execPath,
        "build",
        "./src/index.ts",
        "--compile",
        `--target=${bunTarget}`,
        "--outfile",
        binaryPath,
        "--external",
        "react-devtools-core",
        "--external",
        "*/devtools.js",
        "--define",
        "DEV=false",
      ],
      { cwd: cliDir }
    );

    if (buildResult.exitCode !== 0) {
      throw new Error(
        `Failed to build ${target} binary (exit ${buildResult.exitCode}):\n${buildResult.stderr || buildResult.stdout}`
      );
    }

    const hostTarget = `${process.platform}-${process.arch}`;
    if (process.platform === "darwin" && target === hostTarget) {
      const verifyResult = await runCommand([binaryPath, "--version"]);
      const actualVersion = verifyResult.stdout.trim();
      if (verifyResult.exitCode !== 0) {
        throw new Error(
          `Host binary verification failed for ${target} (exit ${verifyResult.exitCode}):\n${verifyResult.stderr || verifyResult.stdout}`
        );
      }
      if (actualVersion !== expectedVersion) {
        throw new Error(
          `Host binary version mismatch for ${target}: expected "${expectedVersion}", got "${actualVersion}".`
        );
      }
    }

    const archivePath = path.join(outdir, `anchor-${target}.tar.gz`);
    const tarResult = await runCommand(
      ["tar", "-C", stagingDir, "-czf", archivePath, "anchor"],
      {
        env: {
          ...process.env,
          COPYFILE_DISABLE: "1",
        },
      }
    );

    if (tarResult.exitCode !== 0) {
      throw new Error(
        `Failed to archive ${target} binary (exit ${tarResult.exitCode}):\n${tarResult.stderr || tarResult.stdout}`
      );
    }

    const fileStats = await stat(archivePath);
    return { archivePath, size: fileStats.size, target };
  } finally {
    await rm(stagingDir, { force: true, recursive: true });
  }
}

async function main() {
  const { outdir, targets } = parseArgs(process.argv.slice(2));
  const cliDir = path.resolve(import.meta.dir, "..");
  const expectedVersion = packageJson.version;

  await mkdir(outdir, { recursive: true });

  const results = await Promise.all(
    targets.map(async (target) =>
      buildTargetArchive(target, cliDir, outdir, expectedVersion)
    )
  );

  for (const { archivePath, size } of results) {
    const sizeMiB = (size / (1024 * 1024)).toFixed(2);
    console.log(`${archivePath} (${sizeMiB} MiB, ${size} bytes)`);
  }
}

await main();
