import { describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import packageJson from "../../package.json" with { type: "json" };
import { createProgram } from "../index.ts";

const cliEntrypoint = path.resolve(import.meta.dir, "../index.ts");

async function runCli(
  args: string[],
  envOverrides: Record<string, string | undefined> = {}
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const subprocess = Bun.spawn(
    [process.execPath, "run", cliEntrypoint, ...args],
    {
      env: {
        ...process.env,
        ...envOverrides,
      },
      stderr: "pipe",
      stdout: "pipe",
    }
  );

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(subprocess.stdout).text(),
    new Response(subprocess.stderr).text(),
    subprocess.exited,
  ]);

  return { exitCode, stderr, stdout };
}

describe("createProgram", () => {
  it("configures program metadata matching package.json", () => {
    const program = createProgram();

    expect(program.name()).toBe("anchor");
    expect(program.version()).toBe(packageJson.version);
  });

  it("registers all five CLI commands", () => {
    const program = createProgram();
    const commandNames = program.commands.map((command) => command.name());

    expect(commandNames).toEqual([
      "save",
      "list",
      "restore",
      "remove",
      "permissions",
    ]);
  });

  it("registers expected options on every command", () => {
    const program = createProgram();
    const getFlags = (name: string) => {
      const command = program.commands.find((entry) => entry.name() === name);
      expect(command).toBeDefined();
      return command!.options.map((option) => option.flags);
    };

    expect(getFlags("save")).toContain("--dry-run");
    expect(getFlags("save")).toContain("--verbose");
    expect(getFlags("list")).toContain("--all");
    expect(getFlags("restore")).toContain("--dry-run");
    expect(getFlags("restore")).toContain("--verbose");
    expect(getFlags("remove")).toContain("-f, --force");
    expect(getFlags("permissions")).toContain("--check");
  });

  it("returns independent program instances on repeated calls", () => {
    const first = createProgram();
    const second = createProgram();

    expect(first).not.toBe(second);
    expect(first.commands[0]).not.toBe(second.commands[0]);
  });
});

describe("CLI execution", () => {
  it("prints package.json version on --version", async () => {
    const result = await runCli(["--version"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe(packageJson.version);
  });

  it("lists all subcommands on --help", async () => {
    const result = await runCli(["--help"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("Usage: anchor");
    expect(result.stdout).toContain("save");
    expect(result.stdout).toContain("list");
    expect(result.stdout).toContain("restore");
    expect(result.stdout).toContain("remove");
    expect(result.stdout).toContain("permissions");
  });

  it("exits with code 0 for list --all when no anchors exist", async () => {
    const tempHome = await mkdtemp(path.join(tmpdir(), "anchor-cli-test-"));
    try {
      const result = await runCli(["list", "--all"], { HOME: tempHome });

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("No saved anchors found.");
    } finally {
      await rm(tempHome, { force: true, recursive: true });
    }
  });

  it("exits with code 1 when listing a missing anchor", async () => {
    const tempHome = await mkdtemp(path.join(tmpdir(), "anchor-cli-test-"));
    try {
      const result = await runCli(["list", "does-not-exist"], {
        HOME: tempHome,
      });

      expect(result.exitCode).toBe(1);
      expect(result.stdout).toContain("Failed to list anchors");
    } finally {
      await rm(tempHome, { force: true, recursive: true });
    }
  });

  it("exits with code 1 when force-removing a missing anchor", async () => {
    const tempHome = await mkdtemp(path.join(tmpdir(), "anchor-cli-test-"));
    try {
      const result = await runCli(["remove", "--force", "does-not-exist"], {
        HOME: tempHome,
      });

      expect(result.exitCode).toBe(1);
      expect(result.stdout).toContain("Failed to remove anchor");
    } finally {
      await rm(tempHome, { force: true, recursive: true });
    }
  });

  it("exits with code 1 when removing with no saved anchors", async () => {
    const tempHome = await mkdtemp(path.join(tmpdir(), "anchor-cli-test-"));
    try {
      const result = await runCli(["remove"], { HOME: tempHome });

      expect(result.exitCode).toBe(1);
      expect(result.stdout).toContain("No saved anchors found.");
    } finally {
      await rm(tempHome, { force: true, recursive: true });
    }
  });
});
