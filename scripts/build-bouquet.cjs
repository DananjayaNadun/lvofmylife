// Run after installing esbuild and three locally:
// npm install --no-save esbuild@0.28.2 three@0.187.0
// node scripts/build-bouquet.cjs
const path = require("path");
const os = require("os");
const root = path.resolve(__dirname, "..");
const tools = path.join(os.tmpdir(), "garden-build-tools");
const esbuildPath = require.resolve("esbuild", { paths: [root, tools] });
const esbuild = require(esbuildPath);
esbuild.buildSync({
  absWorkingDir: root,
  entryPoints: {
    "bouquet.bundle": "js/bouquet-entry.js",
    "bouquet-original.bundle": "js/bouquet-original-entry.js"
  },
  outdir: "js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  nodePaths: [path.join(tools, "node_modules")],
  minify: true,
  legalComments: "eof"
});
