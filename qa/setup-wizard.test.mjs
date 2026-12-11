// The setup wizard: answers can be piped, and a store template that needs
// content the profile lacks starts from its sample instead of failing after
// the last question.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import { qaTempRoot } from "./temp-directory.mjs";
import { createPrompt } from "../scripts/prompt.mjs";
import { configureExtensions } from "../scripts/extension-wizard.mjs";
import {
  fillFromSample,
  readTemplateSample,
} from "../scripts/template-sample.mjs";
import {
  chooseLanguages,
  configureDeployment,
  projectSlug,
} from "../scripts/setup-steps.mjs";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";

const root = path.resolve(import.meta.dirname, "..");
const demo = () =>
  JSON.parse(fs.readFileSync(path.join(root, DEMO_PROFILE), "utf8"));

function piped(text, options) {
  const input = new PassThrough();
  const output = new PassThrough();
  output.resume();
  input.end(text);
  return createPrompt({ input, output, ...options });
}

/** A prompt that answers from a list and records the questions. */
function scripted(answers) {
  const asked = [];
  return {
    asked,
    async question(label) {
      asked.push(label);
      if (!answers.length) throw new Error(`No answer left for: ${label}`);
      return answers.shift();
    },
  };
}

test("piped answers reach every question, even when they arrive at once", async () => {
  const prompt = piped("Forno Rossi\n\nBologna\n");
  assert.equal(await prompt.question("Name: "), "Forno Rossi");
  assert.equal(await prompt.question("Company: "), "");
  assert.equal(await prompt.question("City: "), "Bologna");
  prompt.close();
});

test("answers that end early stop the wizard instead of looping", async () => {
  const prompt = piped("only one\n", {
    onEnd: () => {
      throw new Error("ended");
    },
  });
  assert.equal(await prompt.question("First: "), "only one");
  await assert.rejects(prompt.question("Second: "), /ended/);
  prompt.close();
});

test("a sample fills only what the profile lacks", () => {
  const sample = readTemplateSample(root, "tavola");
  assert.ok(sample?.store, "Tavola has a sample with a store");
  const profile = demo();
  const filled = fillFromSample(profile, sample, "tavola");
  assert.deepEqual(filled.store, sample.store);
  assert.deepEqual(filled.site, profile.site, "the author's identity stays");
  assert.deepEqual(filled.hero, profile.hero);
  assert.deepEqual(
    filled.template.settings.tavola,
    sample.template.settings.tavola,
  );
  assert.equal(profile.store, undefined, "the input is not changed");
  const own = { ...profile, store: { locations: [] } };
  own.template = { id: "tavola", settings: { tavola: { cuisine: "Own" } } };
  const kept = fillFromSample(own, sample, "tavola");
  assert.deepEqual(kept.store, { locations: [] });
  assert.deepEqual(kept.template.settings.tavola, { cuisine: "Own" });
  assert.equal(readTemplateSample(root, "classic"), null);
});

test("choosing a store template without its content offers the sample", async () => {
  const plugins = Array(20).fill("n");
  const accepted = demo();
  const yes = scripted(["tavola", "", "", ...plugins]);
  await configureExtensions(yes, accepted, root);
  assert.equal(accepted.template.id, "tavola");
  assert.ok(accepted.store.locations.length, "the sample's store came along");
  assert.match(yes.asked[1], /Tavola needs store.*\n.*sample content/s);

  // Declining asks for another template; the profile gains nothing.
  const declined = demo();
  const no = scripted(["tavola", "n", "classic", "", ...plugins]);
  await configureExtensions(no, declined, root);
  assert.equal(declined.template.id, "classic");
  assert.equal(declined.store, undefined);
});

test("a host project name is made from the site's name", () => {
  assert.equal(projectSlug("Forno Rossì & Figli"), "forno-rossi-figli");
  assert.equal(projectSlug("  "), "my-site");
  assert.equal(projectSlug("a".repeat(80)).length, 63);
});

test("setup asks for the host and its settings, re-asking what a host would refuse", async (t) => {
  t.mock.method(console, "log", () => {});
  const profile = demo();
  profile.site.identity.name = "Forno Rossi";
  await configureDeployment(scripted(["", ""]), profile, { cleanStart: true });
  assert.deepEqual(profile.deployment, {
    provider: "vercel",
    providers: { vercel: { project: "forno-rossi" } },
  });

  const answers = scripted(["cloudflare", "not-an-id", "0".repeat(32), ""]);
  await configureDeployment(answers, profile, { cleanStart: false });
  assert.equal(profile.deployment.provider, "cloudflare");
  assert.deepEqual(profile.deployment.providers.cloudflare, {
    accountId: "0".repeat(32),
    worker: "forno-rossi",
  });
  assert.ok(profile.deployment.providers.vercel, "other hosts stay");
  assert.equal(answers.asked.length, 4, "the invalid id was asked again");

  await configureDeployment(scripted(["firebase", "forno-rossi-web"]), profile, {
    cleanStart: true,
  });
  assert.deepEqual(profile.deployment, {
    provider: "firebase",
    providers: { firebase: { projectId: "forno-rossi-web" } },
  });
});

test("setup without questions keeps the host, or starts with Vercel", async () => {
  const fresh = demo();
  delete fresh.deployment;
  fresh.site.identity.name = "Studio Nove";
  await configureDeployment(null, fresh, { cleanStart: true });
  assert.deepEqual(fresh.deployment, {
    provider: "vercel",
    providers: { vercel: { project: "studio-nove" } },
  });
  const kept = { ...demo(), deployment: { provider: "firebase", providers: { firebase: { projectId: "kept-site" } } } };
  await configureDeployment(null, kept, { cleanStart: false });
  assert.equal(kept.deployment.providers.firebase.projectId, "kept-site");
});

test("setup takes the extra languages as tags and leaves out the main one", async (t) => {
  t.mock.method(console, "log", () => {});
  const profile = demo();
  profile.site.identity.locale = "en-US";
  profile.site.languages = [{ locale: "fr-FR", draft: true }];
  assert.deepEqual(await chooseLanguages(scripted([""]), profile), []);
  const answers = scripted(["it_IT??", "it-it, zh-CN en-US fr-FR it-IT"]);
  assert.deepEqual(await chooseLanguages(answers, profile), ["it-IT", "zh-CN"]);
  assert.equal(answers.asked.length, 2, "a malformed tag was asked again");
  assert.deepEqual(await chooseLanguages(null, profile), []);
});

/** The files Git tracks, copied into a sandbox: a project setup can change. */
function sandboxProject(t) {
  const sandbox = fs.mkdtempSync(path.join(qaTempRoot, "setup-"));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  for (const file of files) {
    const from = path.join(root, file);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(sandbox, file)), { recursive: true });
    fs.copyFileSync(from, path.join(sandbox, file));
  }
  // Generated sources the build reads but Git does not track.
  for (const file of fs.readdirSync(path.join(root, "src/site")))
    if (!fs.existsSync(path.join(sandbox, "src/site", file)))
      fs.copyFileSync(
        path.join(root, "src/site", file),
        path.join(sandbox, "src/site", file),
      );
  fs.symlinkSync(
    path.join(root, "node_modules"),
    path.join(sandbox, "node_modules"),
    "junction",
  );
  return sandbox;
}

test("the guided setup runs to the end on a new site and leaves it ready to publish", (t) => {
  const sandbox = sandboxProject(t);
  const env = { ...process.env, BOUNDARY_TARGET: "personal" };
  for (const key of ["GITHUB_BASE_REF", "GITHUB_REF_NAME", "VERCEL_GIT_COMMIT_REF"])
    delete env[key];
  const result = spawnSync(
    process.execPath,
    [path.join(sandbox, "scripts/personalize.mjs"), "--defaults"],
    { cwd: sandbox, env, encoding: "utf8", timeout: 120_000 },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const profile = JSON.parse(
    fs.readFileSync(path.join(sandbox, PROFILE_FILE), "utf8"),
  );
  assert.equal(profile.site.identity.name, "Your Name");
  assert.deepEqual(profile.deployment, {
    provider: "vercel",
    providers: { vercel: { project: "your-name" } },
  });
  assert.match(result.stdout, /npm run folio -- launch/);
});
