import process from "node:process";

import { $ } from "bun";

interface AptPackage {
  package: string;
  requested_version: string;
  state: string;
}

// Use mise's package plan with the installer available to managed Cloud users.
const { apt }: { apt: { packages: AptPackage[] } } =
  await $`mise bootstrap packages status --json`.json();
const packages = apt.packages
  .filter(({ state }) => state === "missing" || state === "version_mismatch")
  .map(({ package: name, requested_version: version }) =>
    version === "latest" ? name : `${name}=${version}`
  );

if (packages.length > 0) {
  const helper = "/usr/local/bin/cloud-agent-packages";
  const command = process.getuid?.() === 0 ? [helper] : ["sudo", "-n", helper];
  await $`${command} update`;
  await $`${command} install ${packages}`;
}
