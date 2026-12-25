import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import tailwind from "bun-plugin-tailwind";

const desktopRoot = path.resolve(import.meta.dir, "..");
const outdir = path.join(desktopRoot, "dist");
const entrypoint = path.join(desktopRoot, "src/frontend/index.html");

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

// bun build CLI does not load [serve.static] plugins from bunfig.toml.
const result = await Bun.build({
  // WebKit on macOS 13.0, the minimumSystemVersion in tauri.conf.json.
  cssTarget: "safari16.1",
  entrypoints: [entrypoint],
  minify: true,
  outdir,
  plugins: [tailwind],
  target: "browser",
});

if (!result.success) {
  console.error("Frontend build failed:");
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

const cssOutputs = result.outputs.filter((output) =>
  output.path.endsWith(".css")
);
if (cssOutputs.length === 0) {
  throw new Error("Frontend build produced no CSS output");
}

const cssContents = await Promise.all(
  cssOutputs.map(async (output) => ({
    css: await Bun.file(output.path).text(),
    name: path.basename(output.path),
  }))
);

for (const { css, name } of cssContents) {
  if (css.includes("@tailwind utilities") || css.includes("@apply ")) {
    throw new Error(
      `Tailwind CSS was not compiled in ${name}. Pass bun-plugin-tailwind to Bun.build().`
    );
  }
}

console.log("Built frontend:");
for (const output of result.outputs) {
  console.log(`  ${path.relative(desktopRoot, output.path)}`);
}
