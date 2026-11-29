import * as esbuild from "esbuild";

await esbuild.build({
  entryPoints: {
    handler: "src/handler.ts",
    tick: "src/tick-handler.ts",
  },
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  outdir: "dist",
  sourcemap: true,
  external: [],
  minify: false,
});

console.log("backend bundles written to dist/handler.js + dist/tick.js");
