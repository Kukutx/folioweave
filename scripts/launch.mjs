// npm run folio -- launch [host] [--yes] [--preview]
//
// One command from a finished setup to a published site: builds the site the
// way its host will serve it (the content checks run as part of the build),
// serves that build on this computer for a last look, and publishes it once
// the owner says so. The host is the profile's `deployment.provider` unless
// another listed one is named. --preview stops after the look; --yes
// publishes without the look or the question (for CI). The host's own CLI
// asks for its sign-in the first time (docs/DEPLOYMENT.md).
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { hosts, target } from "./deploy.mjs";
import { isEntry } from "./entry.mjs";
import { freePort } from "./free-port.mjs";
import { createPrompt } from "./prompt.mjs";
import { serveStatic } from "./static-server.mjs";
import { implementationRoot as root } from "../src/core/extensions.mjs";
import { PROFILE_FILE } from "../src/core/profile-files.mjs";

const HOST_NAMES = { vercel: "Vercel", cloudflare: "Cloudflare", firebase: "Firebase" };

/**
 * Builds, previews and publishes. `host` is one of deploy.mjs's hosts,
 * `serve(provider)` starts a preview and resolves to { url, close() }, and
 * `openPrompt()` returns the prompt that asks the owner. The prompt is open
 * only between the build and the publication: a terminal prompt takes over
 * the keyboard, which the build (Ctrl+C) and the host's CLI (its sign-in)
 * need. Resolves to whether the site was published.
 */
export async function launch({
  chosen,
  host,
  serve,
  openPrompt,
  yes = false,
  previewOnly = false,
  log = console.log,
}) {
  const name = HOST_NAMES[chosen.provider] ?? chosen.provider;
  log(`Building the site as ${name} will serve it, for ${chosen.origin}.`);
  host.build(chosen);
  if (yes && !previewOnly) {
    host.publish(chosen);
    return true;
  }
  const preview = await serve(chosen.provider);
  let publish = false;
  const prompt = openPrompt();
  try {
    log(`\nPreview of the production build: ${preview.url}`);
    if (previewOnly)
      await prompt.question("Press Enter to stop the preview: ");
    else {
      const answer = (
        await prompt.question(
          `Publish it to ${name} at ${chosen.origin}? [y/N]: `,
        )
      )
        .trim()
        .toLowerCase();
      publish = answer === "y" || answer === "yes";
    }
  } finally {
    prompt.close();
    await preview.close();
  }
  if (!publish) {
    log(
      previewOnly
        ? "Preview stopped; nothing was published."
        : "Nothing was published. Run npm run folio -- launch again when it is ready.",
    );
    return false;
  }
  host.publish(chosen);
  return true;
}

/** Waits until `url` answers, or `child` exits. */
async function ready(url, child, timeout = 120_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(`The preview server stopped (exit ${child.exitCode}).`);
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`The preview server did not answer at ${url}.`);
}

/** Serves the build just made: the static export for Firebase, else Next. */
export async function servePreview(provider, origin) {
  const port = await freePort(3200);
  if (provider === "firebase")
    return serveStatic(path.join(root, "out"), { port });
  const child = spawn(
    process.execPath,
    [
      path.join(root, "node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: root,
      stdio: ["ignore", "ignore", "inherit"],
      env: { ...process.env, ...hosts[provider].env(origin) },
    },
  );
  const stop = () => {
    if (child.exitCode === null) child.kill();
  };
  process.once("exit", stop);
  const url = `http://127.0.0.1:${port}`;
  try {
    await ready(url, child);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    url,
    close: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        stop();
      }),
  };
}

if (isEntry(import.meta)) {
  const args = process.argv.slice(2);
  const yes = args.includes("--yes");
  const previewOnly = args.includes("--preview");
  const unknown = args.filter(
    (arg) => arg.startsWith("--") && !["--yes", "--preview"].includes(arg),
  );
  const named = args.filter((arg) => !arg.startsWith("--"));
  if (unknown.length || named.length > 1) {
    console.error(
      "Usage: npm run folio -- launch [vercel|cloudflare|firebase] [--preview | --yes]",
    );
    process.exit(2);
  }
  if (yes && previewOnly) {
    console.error("--yes publishes without a preview; --preview never publishes. Choose one.");
    process.exit(2);
  }
  const profile = JSON.parse(fs.readFileSync(path.join(root, PROFILE_FILE), "utf8"));
  // target() explains a missing deployment block or host and exits.
  const chosen = target(profile, named[0]);
  try {
    const published = await launch({
      chosen,
      host: hosts[chosen.provider],
      serve: (provider) => servePreview(provider, chosen.origin),
      openPrompt: () =>
        createPrompt({
          onEnd: () => {
            console.error("\nNo answer; nothing was published.");
            process.exit(1);
          },
        }),
      yes,
      previewOnly,
    });
    if (published)
      console.log(
        `\nPublished. The site is at ${chosen.origin} once the host has finished.`,
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
