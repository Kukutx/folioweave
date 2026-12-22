// The setup questions about where the site is published and in which
// languages, shared by the guided setup (personalize.mjs) and its tests.
// `prompt` is anything with question(label) -> Promise<string>; null takes
// the defaults without asking.
import { canonicalLocale, siteLanguages } from "../src/i18n/locales.mjs";

/** The hosts `npm run deploy` knows, with what each needs from the owner. */
export const HOSTS = Object.freeze({
  vercel: "Vercel (free plan; deploys from GitHub or from this computer)",
  cloudflare: "Cloudflare Workers (needs the account id; not on Windows)",
  firebase: "Firebase Hosting (static files; needs a Firebase project)",
});

/** A host project name made from the site's name: "Forno Rossi" -> forno-rossi. */
export function projectSlug(name, maxLength = 63) {
  const slug = String(name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/, "");
  return slug || "my-site";
}

async function ask(prompt, label, current, { valid, hint, optional } = {}) {
  for (;;) {
    const suffix = current ? ` [${current}]` : "";
    const answer = (await prompt.question(`${label}${suffix}: `)).trim();
    const value = answer || current || "";
    if (!value && optional) return "";
    if (value && (!valid || valid.test(value))) return value;
    console.log(`  ${hint ?? "A value is required."}`);
  }
}

/**
 * Asks where the site will be hosted and fills `profile.deployment`. A clean
 * start keeps only the chosen host; otherwise the other hosts' settings stay,
 * so switching back is one word. Without a prompt, an existing block is kept
 * and a profile without one gets Vercel, which needs no settings.
 */
export async function configureDeployment(prompt, profile, { cleanStart }) {
  const existing = profile.deployment;
  const name = profile.site?.identity?.name;
  if (!prompt) {
    profile.deployment = existing ?? {
      provider: "vercel",
      providers: { vercel: { project: projectSlug(name) } },
    };
    return profile.deployment;
  }
  console.log("\nWhere will the site be hosted?");
  for (const [id, description] of Object.entries(HOSTS))
    console.log(`  ${id} — ${description}`);
  const provider = await ask(prompt, "Host", existing?.provider ?? "vercel", {
    valid: new RegExp(`^(${Object.keys(HOSTS).join("|")})$`),
    hint: `Choose one of ${Object.keys(HOSTS).join(", ")}.`,
  });
  const previous = existing?.providers?.[provider] ?? {};
  let settings;
  if (provider === "vercel") {
    const project = await ask(
      prompt,
      "Vercel project name",
      previous.project ?? projectSlug(name, 100),
      {
        valid: /^[a-z0-9][a-z0-9._-]*$/,
        hint: "Lower-case letters, digits, dots, dashes and underscores.",
      },
    );
    settings = { ...previous, project };
  } else if (provider === "cloudflare") {
    const accountId = await ask(
      prompt,
      "Cloudflare account id (dashboard > Workers & Pages, right column)",
      previous.accountId,
      { valid: /^[0-9a-f]{32}$/, hint: "32 hexadecimal characters." },
    );
    const worker = await ask(
      prompt,
      "Worker name",
      previous.worker ?? projectSlug(name),
      {
        valid: /^[a-z0-9][a-z0-9-]{0,62}$/,
        hint: "Lower-case letters, digits and dashes, up to 63.",
      },
    );
    settings = { ...previous, accountId, worker };
  } else {
    const projectId = await ask(
      prompt,
      "Firebase project id (console.firebase.google.com, project settings)",
      previous.projectId,
      {
        valid: /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
        hint: "6 to 30 lower-case letters, digits and dashes, starting with a letter.",
      },
    );
    settings = { ...previous, projectId };
  }
  profile.deployment = {
    ...existing,
    provider,
    providers: {
      ...(cleanStart ? {} : existing?.providers),
      [provider]: settings,
    },
  };
  return profile.deployment;
}

/**
 * Asks which languages the site offers besides its default one. Returns the
 * locales to add as drafts (language-cli.mjs addLanguage writes each one's
 * translation file, starting from the current wording); the profile itself
 * is not changed here. Without a prompt, none.
 */
export async function chooseLanguages(prompt, profile) {
  if (!prompt) return [];
  const { defaultLocale, languages, drafts } = siteLanguages(profile);
  const listed = new Set(
    [...languages, ...drafts].map((entry) => entry.locale),
  );
  console.log(
    `\nThe site's main language is ${defaultLocale}.${listed.size > 1 ? ` It also has ${[...listed].filter((locale) => locale !== defaultLocale).join(", ")}.` : ""}`,
  );
  for (;;) {
    const answer = (
      await prompt.question(
        "Other languages to add, comma-separated, such as it-IT, zh-CN (Enter for none): ",
      )
    ).trim();
    if (!answer) return [];
    try {
      const locales = [
        ...new Set(
          answer
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((tag) => canonicalLocale(tag)),
        ),
      ];
      // The main language and those already listed need nothing more.
      return locales.filter((locale) => !listed.has(locale));
    } catch {
      console.log("  Use language tags such as it-IT, en-GB or zh-CN.");
    }
  }
}
