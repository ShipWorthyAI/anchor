import path from "node:path";

import { $ } from "bun";

const workspaceRoot = path.resolve(import.meta.dir, "../../..");
const appPath = path.join(
  workspaceRoot,
  "target/release/bundle/macos/anchor.app"
);
const sidecarPath = path.join(appPath, "Contents/MacOS/anchor-server");
const entitlements = path.join(
  import.meta.dir,
  "../crates/tauri/entitlements.plist"
);

await $`codesign --force --sign - --identifier com.shipworthy.anchor.server --options runtime --entitlements ${entitlements} ${sidecarPath}`;
await $`codesign --force --sign - --options runtime --entitlements ${entitlements} ${appPath}`;

console.log(
  "Signed bundle with sidecar identifier com.shipworthy.anchor.server"
);
