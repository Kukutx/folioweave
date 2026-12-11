import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { qaTempRoot } from "./temp-directory.mjs";
import path from "node:path";
import {
  hasPublicationGuard,
  pageRoute,
  validateRouteContract,
} from "../scripts/route-contract.mjs";

const source = (body) =>
  `import { requirePublishedRoute } from "@/portfolio/route-guard"; export default async function Page() { ${body} }`;
test("guard must be the unconditional first statement, with the correct import and path", () => {
  assert.equal(
    hasPublicationGuard(
      source('await requirePublishedRoute("/demo"); return null;'),
      "/demo",
    ),
    true,
  );
  for (const body of [
    '// await requirePublishedRoute("/demo");\nreturn null;',
    'if (false) await requirePublishedRoute("/demo");',
    'return null; await requirePublishedRoute("/demo");',
    'await requirePublishedRoute("/other");',
    // The guard reads the page's language; without await it decides nothing.
    'requirePublishedRoute("/demo"); return null;',
  ])
    assert.equal(hasPublicationGuard(source(body), "/demo"), false);
  assert.equal(
    hasPublicationGuard(
      source('await requirePublishedRoute("/demo");').replace(
        "@/portfolio/route-guard",
        "./fake",
      ),
      "/demo",
    ),
    false,
  );
});
test("route groups normalize, private folders are excluded, unsupported public conventions fail closed", () => {
  assert.equal(pageRoute("[language]/(site)/demo/page.tsx"), "/demo");
  assert.equal(pageRoute("[language]/page.tsx"), "/");
  assert.equal(pageRoute("[language]/_internal/demo/page.tsx"), null);
  assert.throws(
    () => pageRoute("[language]/@modal/(.)demo/page.tsx"),
    /explicit publication policy/,
  );
  // Every page is served in each language, so it lives under the segment.
  assert.throws(() => pageRoute("demo/page.tsx"), /src\/app\/\[language\]/);
});
test("bidirectional contract rejects missing registration, guard, page, and custom blog registration", async (t) => {
  const root = await fs.mkdtemp(path.join(qaTempRoot, "folioweave-routes-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const write = async (
    name,
    text = "export default function Page() { return null; }",
  ) => {
    const file = path.join(root, "src/app/[language]", name, "page.tsx");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
  };
  for (const route of [
    "",
    "blogs",
    "blogs/[slug]",
    "blogs/tag/[tag]",
    "tools/[tool]",
    "[page]",
  ])
    await write(route);
  await validateRouteContract(root, [], []);
  await assert.rejects(
    validateRouteContract(root, [], [{ slug: "forgotten" }]),
    /Custom blog/,
  );
  await assert.rejects(
    validateRouteContract(root, [{ path: "/missing", demoOnly: true }], []),
    /page missing/,
  );
  await write("(demo)/demo");
  await assert.rejects(validateRouteContract(root, [], []), /Unclassified/);
  const routes = [{ path: "/demo", demoOnly: true }];
  await assert.rejects(validateRouteContract(root, routes, []), /must begin/);
  await write(
    "(demo)/demo",
    source('await requirePublishedRoute("/demo"); return null;'),
  );
  await validateRouteContract(root, routes, []);
  // Examples live in their group and nothing else does.
  await assert.rejects(
    validateRouteContract(root, [{ path: "/demo", demoOnly: false }], []),
    /not an example route/,
  );
  await write(
    "(site)/stray",
    source('await requirePublishedRoute("/stray"); return null;'),
  );
  await assert.rejects(
    validateRouteContract(
      root,
      [...routes, { path: "/stray", demoOnly: true }],
      [],
    ),
    /must live under src\/app\/\[language\]\/\(demo\)/,
  );
  await validateRouteContract(
    root,
    [...routes, { path: "/stray", demoOnly: false }],
    [],
  );
  // A .server.ts page would exist only where a server runs.
  const live = path.join(root, "src/app/live/page.server.ts");
  await fs.mkdir(path.dirname(live), { recursive: true });
  await fs.writeFile(live, "export default function Page() { return null; }");
  await assert.rejects(
    validateRouteContract(
      root,
      [...routes, { path: "/stray", demoOnly: false }],
      [],
    ),
    /cannot be a \.server\.ts file/,
  );
});
