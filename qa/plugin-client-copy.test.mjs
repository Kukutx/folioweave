// Plugins pick their wording on the server (docs/PLUGINS.md, "What a plugin
// can read"): the components a page hydrates receive the page's language
// only. This bundles each plugin's client components as the first paint gets
// them, leaving out code that loads later on request (a dialog behind
// lazy()), and fails when they carry wording from another language's
// dictionary.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as esbuild from "esbuild";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const pluginsDir = path.join(root, "src/plugins");
/** Wording shared by several plugins' forms and dialogs. */
const sharedDir = path.join(root, "src/components/plugin-ui");

/** Plugins whose first paint still carries every language. Each one leaves
 * this list when its wording moves to its server entry. EmojiCut's wording
 * holds functions (plurals, links), which cannot cross from the server to
 * the browser as props; it needs one client module per language. */
const PENDING = new Set(["emojicut"]);

const sourceFiles = (dir) =>
  fs
    .readdirSync(dir, { recursive: true })
    .map(String)
    .filter((file) => /\.(?:ts|tsx|mjs)$/.test(file) && !file.endsWith(".d.ts"))
    .map((file) => path.join(dir, file));

const isClient = (file) =>
  /^\s*["']use client["']/.test(fs.readFileSync(file, "utf8"));

const STATIC_IMPORT =
  /\b(?:import|export)\s+(type\s+)?(?:[^"';]*?\sfrom\s*)?["'](\.{1,2}\/[^"']+)["']/g;

function resolveLocal(from, specifier) {
  const base = path.resolve(path.dirname(from), specifier);
  return ["", ".tsx", ".ts", ".mjs", "/index.tsx", "/index.ts"]
    .map((suffix) => base + suffix)
    .find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
}

/** The client components a plugin entry puts on the page: the entry itself
 * when it runs in the browser, otherwise the client modules its server code
 * imports. */
function firstPaintRoots(file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  if (isClient(file)) return [file];
  return [...fs.readFileSync(file, "utf8").matchAll(STATIC_IMPORT)].flatMap(
    ([, typeOnly, specifier]) => {
      if (typeOnly) return [];
      const target = resolveLocal(file, specifier);
      return target ? firstPaintRoots(target, seen) : [];
    },
  );
}

function entries(id) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(pluginsDir, id, "manifest.json"), "utf8"),
  );
  return [manifest.entry, manifest.page?.entry, manifest.page?.icon]
    .concat((manifest.pages ?? []).map((page) => page.entry))
    .filter(Boolean)
    .map((entry) => path.join(pluginsDir, id, entry));
}

/** Strings from the non-English entries of every `{ en, it, zh }`
 * dictionary in the files, written inline or as separate constants, minus any
 * that English uses too. */
function otherLanguageWording(files) {
  const english = new Set();
  const others = new Set();
  const collect = (node, into) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      into.add(node.text);
    ts.forEachChild(node, (child) => collect(child, into));
  };
  const key = (property) =>
    property.name &&
    (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      ? property.name.text
      : null;
  const unwrap = (node) =>
    node &&
    (ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isParenthesizedExpression(node))
      ? unwrap(node.expression)
      : node;
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const constants = new Map();
    const remember = (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name))
        constants.set(node.name.text, unwrap(node.initializer));
      ts.forEachChild(node, remember);
    };
    remember(source);
    const value = (property) => {
      if (ts.isShorthandPropertyAssignment(property))
        return constants.get(property.name.text);
      const initializer = unwrap(property.initializer);
      return initializer && ts.isIdentifier(initializer)
        ? constants.get(initializer.text)
        : initializer;
    };
    const visit = (node) => {
      if (ts.isObjectLiteralExpression(node)) {
        const entries = node.properties.filter(
          (property) =>
            ts.isPropertyAssignment(property) ||
            ts.isShorthandPropertyAssignment(property),
        );
        const keys = entries.map(key);
        if (keys.includes("en") && keys.some((k) => k === "it" || k === "zh"))
          for (const entry of entries) {
            const dictionary = value(entry);
            if (
              dictionary &&
              (ts.isObjectLiteralExpression(dictionary) ||
                ts.isStringLiteral(dictionary))
            )
              collect(dictionary, key(entry) === "en" ? english : others);
          }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return [...others].filter((text) => text.length >= 4 && !english.has(text));
}

async function clientBundle(entryPoints) {
  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints,
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    charset: "utf8",
    outdir: path.join(root, ".generated", "plugin-client-copy"),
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
        name: "lazy-code-loads-later",
        setup(build) {
          build.onResolve({ filter: /.*/ }, (args) =>
            args.kind === "dynamic-import"
              ? { path: args.path, external: true }
              : undefined,
          );
        },
      },
    ],
  });
  return result.outputFiles
    .filter((file) => file.path.endsWith(".js"))
    .map((file) => file.text)
    .join("\n");
}

const plugins = fs
  .readdirSync(pluginsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((id) => fs.existsSync(path.join(pluginsDir, id, "manifest.json")));

for (const id of plugins)
  test(`${id}: the browser receives one language's wording`, async () => {
    const files = sourceFiles(path.join(pluginsDir, id));
    const seen = new Set();
    const client = [
      ...new Set(entries(id).flatMap((entry) => firstPaintRoots(entry, seen))),
    ];
    const wording = otherLanguageWording([...files, ...sourceFiles(sharedDir)]);
    if (!client.length || !wording.length) return;
    const bundle = await clientBundle(client);
    const leaked = wording.filter((text) => bundle.includes(text));
    if (PENDING.has(id)) {
      assert.ok(
        leaked.length,
        `${id} no longer sends other languages to the browser; remove it from PENDING`,
      );
      return;
    }
    assert.deepEqual(
      leaked,
      [],
      `${id}'s client components carry other languages' wording; pick it in the plugin's server entry and pass the page's wording down`,
    );
  });

test("every pending plugin exists", () => {
  for (const id of PENDING) assert.ok(plugins.includes(id), id);
});
