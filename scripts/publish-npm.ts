import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const PUBLISH_DIRS = ["packages/core", "packages/cli"] as const;

interface PackageManifest {
  name: string;
  version: string;
}

interface CommandResult {
  exitCode: number;
  stderr: string;
  stdout: string;
}

async function run(cmd: string[], cwd: string): Promise<CommandResult> {
  const subprocess = Bun.spawn(cmd, {
    cwd,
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

async function isVersionPublished(
  name: string,
  version: string,
  cwd: string
): Promise<boolean> {
  const result = await run(
    ["npm", "view", `${name}@${version}`, "version"],
    cwd
  );
  if (result.exitCode === 0 && result.stdout.trim() === version) {
    return true;
  }
  if (
    result.stderr.includes("E404") ||
    result.stderr.includes("404") ||
    result.stdout.trim() === ""
  ) {
    return false;
  }
  throw new Error(
    `Failed to query npm registry for ${name}@${version}:\n${result.stderr || result.stdout}`
  );
}

async function publishPackage(
  repoRoot: string,
  relativeDir: string,
  dryRun: boolean
): Promise<void> {
  const pkgDir = path.join(repoRoot, relativeDir);
  const manifest = JSON.parse(
    await readFile(path.join(pkgDir, "package.json"), "utf-8")
  ) as PackageManifest;

  if (await isVersionPublished(manifest.name, manifest.version, repoRoot)) {
    console.log(
      `${manifest.name}@${manifest.version} is already published on npm; skipping.`
    );
    return;
  }

  const packDir = await mkdtemp(path.join(tmpdir(), "anchor-npm-pack-"));
  try {
    // Use `bun pm pack` so workspace:* dependencies resolve to concrete versions.
    const packResult = await run(
      ["bun", "pm", "pack", "--destination", packDir],
      pkgDir
    );
    if (packResult.exitCode !== 0) {
      throw new Error(
        `bun pm pack failed for ${manifest.name}:\n${packResult.stderr || packResult.stdout}`
      );
    }

    const entries = await readdir(packDir);
    const tarballs = entries.filter((file) => file.endsWith(".tgz"));
    if (tarballs.length !== 1) {
      throw new Error(
        `Expected 1 tarball in ${packDir} for ${manifest.name}, found ${tarballs.length}`
      );
    }

    const tarballPath = path.join(packDir, tarballs[0]!);
    const publishArgs = ["npm", "publish", tarballPath, "--access", "public"];
    if (dryRun) {
      publishArgs.push("--dry-run");
    } else if (process.env.GITHUB_ACTIONS === "true") {
      publishArgs.push("--provenance");
    }

    const publishResult = await run(publishArgs, repoRoot);
    if (publishResult.stdout) {
      process.stdout.write(publishResult.stdout);
    }
    if (publishResult.stderr) {
      process.stderr.write(publishResult.stderr);
    }
    if (publishResult.exitCode !== 0) {
      throw new Error(
        `npm publish failed for ${manifest.name}@${manifest.version} (exit ${publishResult.exitCode})`
      );
    }

    // Emit the tag marker that changesets/action reads to set published=true.
    console.log(`New tag: ${manifest.name}@${manifest.version}`);
  } finally {
    await rm(packDir, { force: true, recursive: true });
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const repoRoot = path.resolve(import.meta.dir, "..");

  // Publish core before cli so @shipworthy/anchor is available for its dependent.
  await publishPackage(repoRoot, PUBLISH_DIRS[0], dryRun);
  await publishPackage(repoRoot, PUBLISH_DIRS[1], dryRun);
}

await main();
