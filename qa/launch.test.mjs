// npm run folio -- launch: build, a local look at the production build, then
// publication only when the owner says so; and the static preview server.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { launch } from "../scripts/launch.mjs";
import { resolveStatic, serveStatic } from "../scripts/static-server.mjs";
import { qaTempRoot } from "./temp-directory.mjs";

const chosen = { provider: "vercel", origin: "https://forno.example" };

/** A host, preview and prompt that record what happened, in order. */
function rehearsal(answers = []) {
  const events = [];
  return {
    events,
    chosen,
    host: {
      build: () => events.push("build"),
      publish: () => events.push("publish"),
    },
    serve: async (provider) => {
      events.push(`serve ${provider}`);
      return { url: "http://127.0.0.1:1", close: async () => events.push("stop") };
    },
    openPrompt: () => {
      events.push("prompt");
      return {
        question: async () => answers.shift() ?? "",
        close: () => events.push("close prompt"),
      };
    },
    log: () => {},
  };
}

test("launch publishes only after the preview, once the owner says yes", async () => {
  const yes = rehearsal(["y"]);
  assert.equal(await launch(yes), true);
  assert.deepEqual(yes.events, [
    "build",
    "serve vercel",
    "prompt",
    "close prompt",
    "stop",
    "publish",
  ]);
  const no = rehearsal([""]);
  assert.equal(await launch(no), false);
  assert.ok(!no.events.includes("publish"), "Enter alone publishes nothing");
  assert.equal(no.events.at(-1), "stop");
});

test("--preview never publishes; --yes publishes without a preview or a question", async () => {
  const look = rehearsal(["y"]);
  assert.equal(await launch({ ...look, previewOnly: true }), false);
  assert.ok(!look.events.includes("publish"));
  const ci = rehearsal();
  assert.equal(await launch({ ...ci, yes: true }), true);
  assert.deepEqual(ci.events, ["build", "publish"]);
});

test("the preview stops even when the question fails", async () => {
  const broken = rehearsal();
  broken.openPrompt = () => ({
    question: async () => {
      throw new Error("no terminal");
    },
    close: () => broken.events.push("close prompt"),
  });
  await assert.rejects(launch(broken), /no terminal/);
  assert.deepEqual(broken.events.slice(-2), ["close prompt", "stop"]);
  assert.ok(!broken.events.includes("publish"));
});

function exportFixture(t) {
  const out = fs.mkdtempSync(path.join(qaTempRoot, "static-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), text);
  };
  write("index.html", "home");
  write("about.html", "about");
  write("it/index.html", "casa");
  write("404.html", "missing");
  write("_next/static/app.js", "js");
  fs.writeFileSync(path.join(qaTempRoot, "outside.txt"), "secret");
  t.after(() => fs.rmSync(path.join(qaTempRoot, "outside.txt"), { force: true }));
  return out;
}

test("static addresses resolve the way static hosts serve them", (t) => {
  const out = exportFixture(t);
  const at = (pathname) => {
    const file = resolveStatic(out, pathname);
    return file && path.relative(out, file).split(path.sep).join("/");
  };
  assert.equal(at("/"), "index.html");
  assert.equal(at("/about"), "about.html");
  assert.equal(at("/it"), "it/index.html");
  assert.equal(at("/it/"), "it/index.html");
  assert.equal(at("/_next/static/app.js"), "_next/static/app.js");
  assert.equal(at("/nowhere"), null);
  assert.equal(at("/../outside.txt"), null);
  assert.equal(at("/%2e%2e/outside.txt"), null);
  assert.equal(at("/%E0%A4%A"), null);
});

test("the static preview serves pages, assets and the site's 404 page", async (t) => {
  const out = exportFixture(t);
  const server = await serveStatic(out);
  t.after(() => server.close());
  const home = await fetch(`${server.url}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type"), /text\/html/);
  assert.equal(await home.text(), "home");
  const script = await fetch(`${server.url}/_next/static/app.js`);
  assert.match(script.headers.get("content-type"), /javascript/);
  const missing = await fetch(`${server.url}/nowhere`);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), "missing");
  const post = await fetch(`${server.url}/`, { method: "POST" });
  assert.equal(post.status, 405);
});
