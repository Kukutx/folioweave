// The developer tutorials' finished template and plugin, installed the way a
// reader installs them and then generated, checked, built and served.
//
//   npm run qa:tutorial [-- --write] [--keep]
//
// docs/tutorials/examples/src/ mirrors the project: its files are copied
// into src/ of a copy of the project (qa/project-sandbox.mjs). There the
// plugin's options type is generated and must match the example's
// options.generated.ts (--write updates the example), the extension
// boundaries and lint must pass, and a profile that selects Postcard and
// enables Share link is published, built with `next build` and served: the
// home page, the writing pages and the article with the plugin under it must
// answer, and a missing address 404. --keep leaves the copy in place.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { freePort } from "../scripts/free-port.mjs";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";
import { copyProject } from "./project-sandbox.mjs";

const root = path.resolve(import.meta.dirname, "..");
const examples = path.join(root, "docs/tutorials/examples");
const args = process.argv.slice(2);
const write = args.includes("--write");
const keep = args.includes("--keep");
const unknown = args.filter((arg) => !["--write", "--keep"].includes(arg));
if (unknown.length) {
  console.error(
    `Unknown argument: ${unknown.join(" ")}\nUsage: npm run qa:tutorial [-- --write] [--keep]`,
  );
  process.exit(2);
}

// The copy is a feature branch of its own: any profile may publish there.
const env = { ...process.env, BOUNDARY_TARGET: "tutorial" };
for (const name of [
  "BOUNDARY_SHARED_BASE",
  "GITHUB_BASE_REF",
  "GITHUB_REF_NAME",
  "VERCEL_GIT_COMMIT_REF",
  "VERCEL",
])
  delete env[name];

function run(directory, command, commandArgs) {
  console.log(`\n> ${[path.basename(command), ...commandArgs].join(" ")}`);
  const result = spawnSync(command, commandArgs, {
    cwd: directory,
    env,
    stdio: "inherit",
  });
  if (result.status !== 0)
    throw new Error(
      `${path.basename(command)} ${commandArgs[0] ?? ""} failed (${result.status ?? result.signal})`,
    );
}
const node = (directory, ...scriptArgs) =>
  run(directory, process.execPath, scriptArgs);

async function waitFor(url, server, timeout = 90_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error("next start stopped");
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`${url} did not answer`);
}

const failures = [];
function expect(condition, message) {
  if (!condition) failures.push(message);
}

const sandbox = copyProject("tutorial-");
let server;
try {
  fs.cpSync(path.join(examples, "src"), path.join(sandbox, "src"), {
    recursive: true,
  });
  // Installed now; the copy under docs/ would be type-checked a second time.
  fs.rmSync(path.join(sandbox, "docs/tutorials"), {
    recursive: true,
    force: true,
  });

  node(sandbox, "scripts/plugin-contracts.mjs", "--write");
  const generated = "src/plugins/share-link/options.generated.ts";
  const made = fs.readFileSync(path.join(sandbox, generated), "utf8");
  const shown = path.join(examples, generated);
  if (write) fs.writeFileSync(shown, made);
  else
    expect(
      fs.existsSync(shown) && fs.readFileSync(shown, "utf8") === made,
      `${path.relative(root, shown)} is not what npm run plugins:generate writes; run npm run qa:tutorial -- --write`,
    );
  node(sandbox, "scripts/extension-boundary.mjs");
  node(
    sandbox,
    "node_modules/eslint/bin/eslint.js",
    "src/templates/postcard",
    "src/plugins/share-link",
  );

  // The example profile, as qa:templates uses: the branch's own site.json
  // (a site repository's, in another language or without a contact address)
  // is not what the tutorial's pages are checked against.
  const profilePath = path.join(sandbox, PROFILE_FILE);
  const profile = JSON.parse(
    fs.readFileSync(path.join(sandbox, DEMO_PROFILE), "utf8"),
  );
  profile.template = {
    id: "postcard",
    settings: { postcard: { accent: "#7a3e12" } },
  };
  profile.plugins = { "share-link": { enabled: true } };
  fs.writeFileSync(profilePath, `${JSON.stringify(profile, null, 2)}\n`);
  fs.copyFileSync(
    path.join(root, "qa/fixtures/smoke-article.md"),
    path.join(sandbox, "content/blogs/smoke-article.md"),
  );
  node(sandbox, "scripts/content-build.mjs");
  node(sandbox, "node_modules/next/dist/bin/next", "build");

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: sandbox,
      env: { ...env, NODE_ENV: "production" },
      stdio: "ignore",
    },
  );
  const page = async (pathname) => {
    const response = await waitFor(base + pathname, server);
    return { status: response.status, html: await response.text() };
  };
  const home = await page("/");
  expect(home.status === 200, `/ answered ${home.status}`);
  expect(
    home.html.includes(profile.site.identity.name),
    "the home page shows the site's name",
  );
  expect(
    home.html.includes("<h2>Write to me</h2>"),
    "the home page shows the contact heading from copy.ts",
  );
  expect(
    /--postcard-accent:\s*#7a3e12/.test(home.html),
    "the accent option reaches the page",
  );
  const writing = await page("/blogs");
  expect(
    writing.status === 200 && writing.html.includes("A sample article"),
    "/blogs lists the article",
  );
  const article = await page("/blogs/smoke-article");
  expect(
    article.status === 200,
    `/blogs/smoke-article answered ${article.status}`,
  );
  // The rendered link, not only the words in the page's script data.
  expect(
    />Share this article<\/a>/.test(article.html),
    "Share link renders under the article",
  );
  expect(
    article.html.includes("min read"),
    "the article shows its reading time",
  );
  const missing = await page("/no-such-page");
  expect(
    missing.status === 404,
    `a missing address answered ${missing.status}`,
  );
} catch (error) {
  failures.push(error.message);
} finally {
  // The server lets go of the build before the copy is removed (Windows
  // refuses to delete files a running process holds).
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
  if (keep) console.log(`\nKept ${sandbox}`);
  else
    fs.rmSync(sandbox, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
}

if (failures.length) {
  console.error(`\nTutorial examples failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nThe tutorial's template and plugin install, build and render.");
