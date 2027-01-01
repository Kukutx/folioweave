// Bottega's shell: where the plugins' site.footer sections stand, and the
// languages its business data names.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import * as esbuild from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
// Fonts and stylesheets are the build's business, not the markup's.
const stubs = {
  name: "stubs",
  setup(build) {
    build.onResolve({ filter: /(^\.\/fonts$|\.css$|plugin-font$)/ }, (args) => ({
      path: args.path,
      namespace: "stub",
    }));
    build.onLoad({ filter: /.*/, namespace: "stub" }, (args) => ({
      contents: args.path.endsWith("plugin-font")
        ? "export const PluginFont = () => null;"
        : args.path.endsWith("fonts")
          ? "const font = { variable: '', style: {} }; export const sans = font, serif = font, sansExtended = font, serifExtended = font;"
          : "export default new Proxy({}, { get: (_, name) => name });",
    }));
  },
};
const bundled = await esbuild.build({
  absWorkingDir: root,
  stdin: {
    contents: `
      import { createElement } from "react";
      import { renderToStaticMarkup } from "react-dom/server";
      import Layout from "./src/templates/bottega/layout";
      export const render = (context, slots, children) =>
        renderToStaticMarkup(createElement(Layout, {
          context,
          slots,
          children: createElement("main", null, children),
        }));
      export { createElement };`,
    resolveDir: root,
    loader: "js",
  },
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  jsx: "automatic",
  external: ["react", "react-dom", "next"],
  plugins: [stubs],
  logLevel: "silent",
});
const loaded = { exports: {} };
new Function("require", "module", "exports", bundled.outputFiles[0].text)(
  createRequire(path.join(root, "package.json")),
  loaded,
  loaded.exports,
);
const { render, createElement } = loaded.exports;

const language = (locale, code) => ({
  locale,
  path: code,
  label: code,
  dir: "ltr",
});
const context = {
  origin: "https://example.com",
  site: {
    origin: "https://example.com",
    copyrightYear: 2027,
    identity: { name: "Casa Verde", role: "Shop", locale: "it-IT" },
    assets: { icon: "/icon.png", socialPreview: "/preview.png" },
  },
  store: {
    locations: [{ id: "centro", name: "Centro", city: "Roma" }],
    contact: { email: "ciao@example.com" },
  },
  options: {},
  capabilities: { writing: false },
  language: { ...language("it-IT", "it"), default: true },
  languages: [language("it-IT", "it"), language("en-GB", "en")],
};
const html = render(context, {
  top: null,
  languages: null,
  floating: null,
  footer: createElement("section", { id: "plugin-section" }),
});

test("plugins in site.footer stand above the page's footer", () => {
  const section = html.indexOf('id="plugin-section"');
  assert.ok(section > 0);
  assert.ok(section < html.indexOf("<footer"), html);
});

test("the business data names every published language", () => {
  const data = JSON.parse(
    html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1],
  );
  assert.deepEqual(data.contactPoint.availableLanguage, ["Italian", "English"]);
});
