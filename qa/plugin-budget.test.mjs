// Every plugin that declares a budget stays within it: the client code of its
// slot entry, bundled on its own and gzipped, is what it adds to each page it
// appears on. What an entry does on the server (picking the page's wording out
// of every language) never reaches the browser and does not count, nor does
// code it loads later (a dynamic import, such as the badge's 3D scene); the
// framework it shares with the page (React, Next) is left out.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";
import * as esbuild from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const pluginsDir = path.join(root, "src/plugins");

const budgeted = fs
  .readdirSync(pluginsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = path.join(pluginsDir, entry.name, "manifest.json");
    return fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, "utf8"))
      : null;
  })
  .filter((manifest) => manifest?.budget);

const isClient = (file) =>
  /\.tsx?$/.test(file) &&
  /^\s*["']use client["']/.test(fs.readFileSync(file, "utf8"));

/** Bundles an entry; `onClient` receives the client modules a server entry
 * reaches, which are then left out of the bundle. */
function bundle(input, onClient) {
  return esbuild.build({
    absWorkingDir: root,
    ...input,
    bundle: true,
    write: false,
    minify: true,
    format: "esm",
    platform: "browser",
    outdir: path.join(root, ".generated", "plugin-budget"),
    jsx: "automatic",
    loader: { ".css": "local-css" },
    alias: { "@": path.join(root, "src") },
    external: [
      "react",
      "react-dom",
      "react/*",
      "react-dom/*",
      "next",
      "next/*",
      "server-only",
    ],
    logLevel: "silent",
    plugins: [
      {
        name: "browser-code-of-the-first-load",
        setup(build) {
          build.onResolve({ filter: /.*/ }, async (args) => {
            if (args.kind === "dynamic-import")
              return { path: args.path, external: true };
            if (!onClient || args.kind === "entry-point" || args.pluginData)
              return undefined;
            const { path: specifier, ...from } = args;
            const found = await build.resolve(specifier, {
              ...from,
              pluginData: "resolving",
            });
            if (found.errors.length || found.external || !isClient(found.path))
              return undefined;
            onClient(found.path);
            return { path: found.path, external: true };
          });
        },
      },
    ],
  });
}

async function measure(manifest) {
  const entry = path.join(pluginsDir, manifest.id, manifest.entry);
  const clients = new Set(isClient(entry) ? [entry] : []);
  const server = clients.size
    ? { outputFiles: [] }
    : await bundle({ entryPoints: [entry] }, (file) => clients.add(file));
  assert.ok(clients.size, `${manifest.id}: no client module found`);
  const contents = [...clients]
    .map((file, i) => `export * as client${i} from ${JSON.stringify(file)};`)
    .join("\n");
  const browser = await bundle({
    stdin: { contents, resolveDir: root, loader: "ts" },
  });
  const files = [
    ...browser.outputFiles,
    // A server module's styles reach the page as well.
    ...server.outputFiles.filter((file) => file.path.endsWith(".css")),
  ];
  const size = { js: 0, css: 0 };
  for (const file of files) {
    const bytes = zlib.gzipSync(file.contents).length;
    if (file.path.endsWith(".css")) size.css += bytes;
    else size.js += bytes;
  }
  return size;
}

test("at least the floating plugins declare a budget", () => {
  const ids = budgeted.map((manifest) => manifest.id);
  for (const id of ["music", "launcher", "badge"])
    assert.ok(ids.includes(id), id);
});

for (const manifest of budgeted)
  test(`${manifest.id} stays within its declared budget`, async () => {
    const size = await measure(manifest);
    assert.ok(size.js > 0, `${manifest.id}: nothing was measured`);
    assert.ok(
      size.js <= manifest.budget.jsGzipBytes,
      `${manifest.id}: ${size.js} gzip bytes of JS, budget ${manifest.budget.jsGzipBytes}`,
    );
    assert.ok(
      size.css <= manifest.budget.cssGzipBytes,
      `${manifest.id}: ${size.css} gzip bytes of CSS, budget ${manifest.budget.cssGzipBytes}`,
    );
  });
