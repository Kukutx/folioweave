// The setup wizard: answers can be piped, and a store template that needs
// content the profile lacks starts from its sample instead of failing after
// the last question.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import { projectSandbox } from "./project-sandbox.mjs";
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

test("setup run again keeps the place an enabled plugin was given", async () => {
  const profile = demo();
  const form = {
    enabled: true,
    slot: "site.footer",
    options: { send: { via: "email" } },
  };
  profile.plugins = { "contact-form": form };
  await configureExtensions({ question: async () => "" }, profile, root);
  assert.deepEqual(profile.plugins["contact-form"], form);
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

const TOKYO = { name: "Tokyo", country: "Japan", latitude: 35.7, longitude: 139.7, timezone: "Asia/Tokyo" };

/** The geocoder of a setup run: it answers with the place in QA_PLACE. */
const GEOCODER = `globalThis.fetch = async () => {
  if (!process.env.QA_PLACE) throw new Error("offline");
  return Response.json({ results: [JSON.parse(process.env.QA_PLACE)] });
};`;

/** Runs the setup command in a copy of the project and returns the profile.
 * The geocoder answers with `place`, or not at all when it is null: a city
 * that is looked up without need ends up in Tokyo. */
function setUp(sandbox, args, { branch = "personal", input, place = TOKYO } = {}) {
  const env = {
    ...process.env,
    BOUNDARY_TARGET: branch,
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(GEOCODER)}`,
    QA_PLACE: place ? JSON.stringify(place) : "",
  };
  for (const key of ["GITHUB_BASE_REF", "GITHUB_REF_NAME", "VERCEL_GIT_COMMIT_REF"])
    delete env[key];
  const result = spawnSync(
    process.execPath,
    [path.join(sandbox, "scripts/personalize.mjs"), ...args],
    { cwd: sandbox, env, input, encoding: "utf8", timeout: 120_000 },
  );
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const profile = JSON.parse(
    fs.readFileSync(path.join(sandbox, PROFILE_FILE), "utf8"),
  );
  return { profile, output: result.stdout };
}

test("setup run again keeps what the owner wrote", (t) => {
  const sandbox = projectSandbox(t, "setup-again-");
  // A feature branch, where the example's links may be published.
  const branch = "setup-test";
  const own = demo();
  own.site.copyrightYear = 2019;
  own.site.identity.role = "Baker";
  own.site.contact.email = "orders@example.com";
  own.site.contact.helloSubject = "An order for the bakery";
  own.site.location = { ...own.site.location, latitude: 37.76, longitude: -122.42 };
  own.site.socialLinks = [
    { label: "Write to us", icon: "email", href: "mailto:Orders@example.com?subject=Bread", brand: "#111111" },
    { label: "Our wall", icon: "instagram", href: "https://example.com/wall", brand: "#222222" },
    { label: "Recipes", icon: "website", href: "https://example.com/recipes", brand: "#333333" },
    { label: "Suppliers", icon: "website", href: "https://example.com/suppliers", brand: "#444444" },
  ];
  own.seo.description = "Bread, baked at night.";
  own.seo.keywords = ["bread", "bakery"];
  own.seo.knowsAbout = ["sourdough"];
  own.seo.award = "Best loaf 2025";
  own.template = { id: "classic", settings: {} };
  own.deployment = { provider: "vercel", providers: { vercel: { project: "bakery" } } };
  const file = path.join(sandbox, PROFILE_FILE);
  const write = (profile) =>
    fs.writeFileSync(file, `${JSON.stringify(profile, null, 2)}\n`);
  write(own);
  assert.deepEqual(setUp(sandbox, ["--defaults"], { branch }).profile, own);
  const enter = Array(80).fill("");
  const input = enter.join("\n");
  assert.deepEqual(setUp(sandbox, [], { branch, input }).profile, own);

  // A new role, email and intro, one link removed and one added.
  const answers = [...enter];
  answers[4] = "Miller";
  answers[8] = "mill@example.com";
  answers[11] = "Flour, milled here.";
  answers[14] = "-";
  answers[15] = "https://github.com/example";
  const changed = setUp(sandbox, [], { branch, input: answers.join("\n") });
  assert.equal(changed.profile.site.identity.role, "Miller");
  assert.deepEqual(changed.profile.hero.summary, [{ text: "Flour, milled here." }]);
  assert.deepEqual(
    changed.profile.site.socialLinks.map((link) => link.href),
    [
      "https://github.com/example",
      "mailto:mill@example.com?subject=Bread",
      "https://example.com/recipes",
      "https://example.com/suppliers",
    ],
  );
  assert.deepEqual(changed.profile.seo, own.seo);
  assert.deepEqual(changed.profile.hero.roleLine, own.hero.roleLine);
  assert.match(changed.output, /Your own wording stays: hero\.roleLine, seo\.description/);

  // An intro that reads as setup would write it, but is formatted by hand.
  const formatted = [{ text: "Miller at " }, { text: "Example Studio, based in United States." }];
  assert.equal(changed.profile.site.identity.company, "Example Studio");
  changed.profile.hero.summary = formatted;
  write(changed.profile);
  const grocer = [...enter];
  grocer[4] = "Grocer";
  // Another city, while the geocoder cannot be reached.
  grocer[6] = "Milan";
  grocer[7] = "Italy";
  const moved = setUp(sandbox, [], { branch, input: grocer.join("\n"), place: null }).profile;
  assert.deepEqual(moved.hero.summary, formatted);
  const { latitude, longitude, timeZone } = moved.site.location;
  assert.deepEqual([latitude, longitude, timeZone], [0, 0, "Etc/UTC"], "not San Francisco's");
  // The next run finds it.
  const milan = { name: "Milan", country: "Italy", latitude: 45.46, longitude: 9.19, timezone: "Europe/Rome" };
  const found = setUp(sandbox, ["--defaults"], { branch, place: milan }).profile;
  assert.equal(found.site.location.timeZone, "Europe/Rome");
  assert.equal(found.site.location.latitude, 45.46);
});

test("the guided setup runs to the end on a new site and leaves it ready to publish", (t) => {
  const sandbox = projectSandbox(t, "setup-");
  // A new site starts from the example profile, also when this checkout
  // holds the author's own (on personal).
  fs.copyFileSync(
    path.join(root, DEMO_PROFILE),
    path.join(sandbox, PROFILE_FILE),
  );
  const { profile, output } = setUp(sandbox, ["--defaults"]);
  assert.equal(profile.site.identity.name, "Your Name");
  assert.deepEqual(profile.deployment, {
    provider: "vercel",
    providers: { vercel: { project: "your-name" } },
  });
  assert.match(output, /npm run folio -- launch/);
  // Wording that setup wrote, and nobody reworded, follows a new answer.
  const again = setUp(sandbox, [], {
    input: `\n\n\n\nBaker\n${"\n".repeat(80)}`,
  });
  assert.deepEqual(again.profile.hero.roleLine, [{ text: "Baker" }]);
  assert.deepEqual(again.profile.hero.summary, [
    { text: "Baker, based in Your Country." },
  ]);
  assert.deepEqual(again.profile.seo.knowsAbout, ["Baker"]);
  assert.match(again.profile.seo.description, /^Your Name — Baker, based in/);
});
