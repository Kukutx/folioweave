#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  loadCatalog,
  missingProfileBlocks,
  resolveExtensions,
  implementationRoot,
} from "../src/core/extensions.mjs";
import { fillFromSample, readTemplateSample } from "./template-sample.mjs";
import { updateProfile } from "./profile-edit.mjs";
import { prepareContent, checkGeneratedContent } from "./content-build.mjs";
import {
  assertProfilePublicationAllowed,
  loadBranchPolicy,
  resolveBoundaryTarget,
} from "./profile-boundary.mjs";
import { scaffoldBlock, scaffoldTemplate } from "./template-scaffold.mjs";
import { createSite, upgradeSite } from "./site-repo.mjs";
import {
  legacyProfileFiles,
  migrateProfile,
  pendingMigrations,
  renameLegacyProfileFiles,
} from "../src/core/migrations.mjs";
import {
  addLanguage,
  languageStatus,
  publishLanguage,
} from "./language-cli.mjs";

const root = implementationRoot;
const args = process.argv.slice(2);
const json = args.includes("--json");
const dryRun = args.includes("--dry-run");
const withSample = args.includes("--sample");
const defaults = args.includes("--defaults");
let options;
let owner;
let tag;
const positional = [];
const help = `FolioWeave\n\n  npm run folio -- templates\n  npm run folio -- template use <id> [--options file.json] [--sample] [--dry-run]\n  npm run folio -- template create <id>\n  npm run folio -- block create <key> [--template <id>]\n  npm run folio -- plugins\n  npm run folio -- plugin enable <id> [--options file.json] [--dry-run]\n  npm run folio -- plugin disable <id> [--dry-run]\n  npm run folio -- languages [--json]\n  npm run folio -- language add <locale> [--dry-run]\n  npm run folio -- language publish <locale> [--dry-run]\n  npm run folio -- doctor [--json]\n  npm run folio -- upgrade [--dry-run]\n  npm run folio -- site create <directory> [--tag vX.Y.Z] [--dry-run]\n  npm run folio -- site upgrade [--tag vX.Y.Z] [--dry-run]\n  npm run folio -- setup [--defaults]\n\nTemplate switching retains author content and settings. Stop the development server before changing extensions; restart it afterward.\n`;

try {
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--options") {
      if (!args[index + 1] || args[index + 1].startsWith("--"))
        throw new Error("--options needs a JSON filename");
      options = args[++index];
    } else if (arg === "--template") {
      if (!args[index + 1] || args[index + 1].startsWith("--"))
        throw new Error("--template needs a template id");
      owner = args[++index];
    } else if (arg === "--tag") {
      if (!args[index + 1] || args[index + 1].startsWith("--"))
        throw new Error("--tag needs a release tag, such as v1.5.3");
      tag = args[++index];
    } else if (["--json", "--dry-run", "--sample", "--defaults"].includes(arg))
      continue;
    else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    else positional.push(arg);
  }
  const [command, action, id] = positional;
  if (positional.length > 3) throw new Error("Too many arguments");
  const edits =
    (command === "upgrade" && !action) ||
    (command === "site" && ["create", "upgrade"].includes(action)) ||
    (command === "template" && action === "use") ||
    (command === "plugin" && ["enable", "disable"].includes(action)) ||
    (command === "language" && ["add", "publish"].includes(action));
  if (dryRun && !edits)
    throw new Error(
      "--dry-run is only supported for upgrade, site create/upgrade, template use, plugin enable/disable and language add/publish",
    );
  if (
    options &&
    !(
      (command === "template" && action === "use") ||
      (command === "plugin" && action === "enable")
    )
  )
    throw new Error(
      "--options is only supported for template use and plugin enable",
    );
  if (owner !== undefined && !(command === "block" && action === "create"))
    throw new Error("--template is only supported for block create");
  if (withSample && !(command === "template" && action === "use"))
    throw new Error("--sample is only supported for template use");
  if (defaults && command !== "setup")
    throw new Error("--defaults is only supported for setup");
  if (tag !== undefined && command !== "site")
    throw new Error("--tag is only supported for site create and site upgrade");
  if (
    json &&
    !["templates", "plugins", "languages", "doctor"].includes(command)
  )
    throw new Error(
      "--json is only supported for templates, plugins, languages and doctor",
    );
  if (!command || command === "help") console.log(help);
  else if (command === "site" && action === "create" && id) {
    const plan = createSite(root, id, { tag, dryRun });
    console.log(
      `${dryRun ? "Would create" : "Created"} ${plan.directory} from FolioWeave ${plan.tag}: main at the tag, ${plan.branches[1]} for the site, upstream ${plan.upstream}.${dryRun ? "" : `\nNext: cd ${plan.directory}, npm ci, npm run folio -- setup, then add the site's own (private) origin and push main and ${plan.branches[1]}. See docs/SITES.md.`}`,
    );
  } else if (command === "site" && action === "upgrade" && !id) {
    const result = upgradeSite(root, { tag, dryRun });
    console.log(
      result.from === result.tag
        ? `Already on FolioWeave ${result.tag}.`
        : dryRun
          ? `Would upgrade from ${result.from ?? "an untagged main"} to ${result.tag}.`
          : `Upgraded main to ${result.tag} and merged it into ${result.branch}.${result.kept.length ? `\nKept the site's own version of ${result.kept.join(", ")}.` : ""}\nNext: npm ci, npm run folio -- upgrade, commit what it changes, npm run check, then the visual comparison (docs/SITES.md).`,
    );
  } else if (command === "setup" && !action) {
    const child = spawnSync(
      process.execPath,
      [
        path.join(root, "scripts/personalize.mjs"),
        ...(defaults ? ["--defaults"] : []),
      ],
      { cwd: root, stdio: "inherit" },
    );
    process.exitCode = child.status ?? 1;
  } else if (
    ["template", "block"].includes(command) &&
    action === "create" &&
    id
  ) {
    if (resolveBoundaryTarget(root) === loadBranchPolicy(root).personalBranch)
      throw new Error(
        `${command === "block" ? "Block" : "Template"} source is shared implementation. Create it on a feature branch from develop, then promote through main before personal.`,
      );
    if (command === "template") {
      await scaffoldTemplate(root, id);
      console.log(
        `Created src/templates/${id}. See docs/TEMPLATES.md for the integration contract.`,
      );
    } else {
      const created = await scaffoldBlock(root, id, owner);
      console.log(
        `Created ${created}/block.json. Describe the content, then run npm run plugins:generate and npm run content:build. See docs/CONTENT-BLOCKS.md.`,
      );
    }
  } else if (command === "languages" && !action) {
    const status = await languageStatus(root);
    if (json) console.log(JSON.stringify(status, null, 2));
    else {
      for (const message of [...status.errors, ...status.warnings])
        console.warn(message);
      for (const entry of status.languages)
        console.log(
          `${entry.default ? "*" : " "} ${entry.locale} /${entry.default ? "" : entry.path} ${entry.label}${entry.draft ? " (draft)" : ""}${entry.default ? " — default language" : ` — ${entry.total} texts, ${entry.missing.length} missing, ${entry.unchanged.length} still worded as in ${status.defaultLocale}`}`,
        );
    }
    if (status.errors.length) process.exitCode = 1;
  } else if (command === "language" && action === "add" && id) {
    const { locale, file } = await addLanguage(root, id, { dryRun });
    console.log(
      dryRun
        ? `${locale} can be added; no files changed.`
        : `Added ${locale} as a draft. Translate ${file} (it starts with the current wording), then run npm run folio -- language publish ${locale}.`,
    );
  } else if (command === "language" && action === "publish" && id) {
    const locale = await publishLanguage(root, id, { dryRun });
    console.log(
      dryRun
        ? `${locale} is ready to publish; no files changed.`
        : `${locale} is published. Rebuild before deployment.`,
    );
  } else {
    if (command === "upgrade" && !action) {
      const legacy = dryRun
        ? legacyProfileFiles(root)
        : renameLegacyProfileFiles(root);
      for (const [from, to] of legacy)
        console.log(`${dryRun ? "Would rename" : "Renamed"} ${from} to ${to}.`);
      if (dryRun && legacy.length) {
        console.log("Run without --dry-run to rename, then upgrade again.");
        process.exit(0);
      }
    }
    const catalog = loadCatalog(root);
    const profile = JSON.parse(
      await fs.readFile(path.join(root, "site.json"), "utf8"),
    );
    if (["templates", "plugins"].includes(command) && !action) {
      const entries = catalog[command].map((item) => ({
        id: item.id,
        name: item.name,
        version: item.version,
        active:
          command === "templates"
            ? item.id === (profile.template?.id ?? "classic")
            : Boolean(profile.plugins?.[item.id]?.enabled),
        description: item.description,
      }));
      if (json) console.log(JSON.stringify(entries, null, 2));
      else
        entries.forEach((item) =>
          console.log(
            `${item.active ? "*" : " "} ${item.id} (${item.version}) — ${item.description}`,
          ),
        );
    } else if (command === "upgrade" && !action) {
      const pending = pendingMigrations(profile);
      // Published files are rebuilt either way: after a framework upgrade
      // they follow the new release's content build, not the old one's.
      await updateProfile(
        root,
        (candidate) => migrateProfile(candidate).profile,
        { dryRun },
      );
      if (!pending.length)
        console.log(
          dryRun
            ? "The profile is already current."
            : "The profile is already current; its published files are rebuilt for this release.",
        );
      else {
        console.log(
          `${dryRun ? "Would apply" : "Applied"}:\n${pending.map((item) => `  ${item.id}: ${item.description}`).join("\n")}${dryRun ? "\nNo files changed." : "\nReview the profile diff, then commit it with the regenerated files."}`,
        );
      }
    } else if (command === "doctor" && !action) {
      const resolved = resolveExtensions(profile, catalog);
      assertProfilePublicationAllowed(root, profile);
      const prepared = await prepareContent(root, profile);
      await checkGeneratedContent(prepared, root);
      const report = {
        ok: true,
        template: resolved.template.id,
        plugins: resolved.plugins.map((plugin) => plugin.id),
        routes: prepared.routes.length,
        assets: Object.keys(prepared.media).length,
        notes: resolved.plugins.some((plugin) => plugin.id === "comments")
          ? [
              "Giscus repository access and app installation must be configured on GitHub; doctor validates local configuration only.",
            ]
          : [],
      };
      console.log(
        json
          ? JSON.stringify(report, null, 2)
          : `Configuration and publication are current. Template: ${report.template}; plugins: ${report.plugins.join(", ") || "none"}.\n${report.notes.join("\n")}`,
      );
    } else if (
      ((command === "template" && action === "use") ||
        (command === "plugin" && ["enable", "disable"].includes(action))) &&
      id
    ) {
      const values = options
        ? JSON.parse(await fs.readFile(path.resolve(root, options), "utf8"))
        : undefined;
      await updateProfile(
        root,
        (candidate) => {
          if (command === "template") {
            const template = catalog.templates.find((item) => item.id === id);
            if (!template) throw new Error(`Unknown template: ${id}`);
            const sample = readTemplateSample(root, id);
            if (withSample) {
              if (!sample) throw new Error(`${template.name} has no sample.`);
              candidate = fillFromSample(candidate, sample, id);
            }
            const missing = missingProfileBlocks(candidate, template);
            if (missing.length && sample)
              throw new Error(
                `${template.name} needs ${missing.join(", ")} in site.json. Add ${missing.length > 1 ? "them" : "it"}, or start from the template's sample content: npm run folio -- template use ${id} --sample`,
              );
            candidate.template = {
              id,
              settings: candidate.template?.settings ?? {},
            };
            if (values !== undefined) candidate.template.settings[id] = values;
          } else {
            if (
              !catalog.plugins.some((item) => item.id === id) &&
              !(action === "disable" && candidate.plugins?.[id])
            )
              throw new Error(`Unknown plugin: ${id}`);
            candidate.plugins ??= {};
            candidate.plugins[id] = {
              ...candidate.plugins[id],
              enabled: action === "enable",
              ...(values !== undefined ? { options: values } : {}),
            };
          }
          return candidate;
        },
        { dryRun },
      );
      console.log(
        dryRun
          ? "Configuration is valid; no files changed."
          : "Configuration and generated publication updated. Restart development or rebuild before deployment.",
      );
    } else throw new Error(help);
  }
} catch (error) {
  console.error(
    json ? JSON.stringify({ ok: false, error: error.message }) : error.message,
  );
  process.exitCode = 1;
}
