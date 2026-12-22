// The developer tutorials show their example code, and the code is the one
// CI builds (qa/tutorial-build.mjs): every block marked `file=<path>` in
// docs/tutorials/*.md must equal docs/tutorials/examples/<path>, every
// example file must be shown, and the examples must load as a template and a
// plugin of the current extension API.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import points from "../src/core/extension-points.json" with { type: "json" };
import { loadCatalog, resolveExtensions } from "../src/core/extensions.mjs";
import { DEMO_PROFILE } from "../src/core/profile-files.mjs";
import { seedProjectDefinitions } from "./project-fixture.mjs";
import { qaTempRoot } from "./temp-directory.mjs";

const root = path.resolve(import.meta.dirname, "..");
const tutorials = path.join(root, "docs/tutorials");
const examples = path.join(tutorials, "examples");

function files(directory, base = directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? files(path.join(directory, entry.name), base)
        : [
            path
              .relative(base, path.join(directory, entry.name))
              .split(path.sep)
              .join("/"),
          ],
    );
}

/** Line endings as Git stores them, whatever the checkout wrote. */
const lf = (text) => text.replace(/\r\n/g, "\n");

/** The fenced blocks of a Markdown file that name an example file. */
function shownFiles(markdown, name) {
  const blocks = [];
  const fence = /^```[a-z]+ file=(\S+)\n([\s\S]*?)^```$/gm;
  for (const match of markdown.matchAll(fence))
    blocks.push({ file: match[1], body: match[2] });
  // A block that names a file in another form would be skipped unchecked.
  assert.equal(
    (markdown.match(/^.*```.*\bfile=.*$/gm) ?? []).length,
    blocks.length,
    `${name}: open every block that shows a file with \`\`\`<language> file=<path>`,
  );
  return blocks;
}

test("the tutorials show the example files exactly as CI builds them", () => {
  const shown = new Set();
  for (const name of fs
    .readdirSync(tutorials)
    .filter((item) => item.endsWith(".md"))) {
    const markdown = lf(fs.readFileSync(path.join(tutorials, name), "utf8"));
    for (const { file, body } of shownFiles(markdown, name)) {
      const source = path.join(examples, file);
      assert.ok(
        fs.existsSync(source),
        `${name} shows ${file}, which is not in docs/tutorials/examples`,
      );
      assert.equal(
        body,
        lf(fs.readFileSync(source, "utf8")),
        `${name}: the block for ${file} differs from the file`,
      );
      shown.add(file);
    }
  }
  for (const file of files(examples))
    assert.ok(
      shown.has(file),
      `docs/tutorials/examples/${file} is not shown in a tutorial`,
    );
});

test("the examples load as a template and a plugin of the current API", async (t) => {
  const sandbox = fs.mkdtempSync(path.join(qaTempRoot, "tutorial-"));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  await seedProjectDefinitions(sandbox);
  fs.cpSync(path.join(examples, "src"), path.join(sandbox, "src"), {
    recursive: true,
  });
  const catalog = loadCatalog(sandbox);
  const postcard = catalog.templates.find((item) => item.id === "postcard");
  const share = catalog.plugins.find((item) => item.id === "share-link");
  assert.equal(postcard?.apiVersion, points.api.version);
  assert.equal(share?.apiVersion, points.api.version);
  const demo = JSON.parse(
    fs.readFileSync(path.join(root, DEMO_PROFILE), "utf8"),
  );
  const resolved = resolveExtensions(
    {
      ...demo,
      template: { id: "postcard", settings: {} },
      plugins: {
        "share-link": { enabled: true, options: { label: "Pass it on" } },
      },
    },
    catalog,
  );
  // Settings arrive as written; the Layout applies the documented default.
  assert.deepEqual(resolved.options, {});
  assert.deepEqual(
    resolved.plugins.map((plugin) => plugin.id),
    ["share-link"],
  );
  assert.throws(
    () =>
      resolveExtensions(
        {
          ...demo,
          template: {
            id: "postcard",
            settings: { postcard: { accent: "red" } },
          },
        },
        catalog,
      ),
    /accent/,
  );
});
