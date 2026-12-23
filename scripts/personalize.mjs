import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { updateProfile } from "./profile-edit.mjs";
import { withPlaceholderAssets } from "./placeholder-assets.mjs";
import {
  loadBranchPolicy,
  resolveBoundaryTarget,
} from "./profile-boundary.mjs";
import {
  canonicalOrigin,
  isEmailAddress,
} from "../src/site/content-policy.mjs";
import { configureExtensions } from "./extension-wizard.mjs";
import { chooseLanguages, configureDeployment } from "./setup-steps.mjs";
import { addLanguage } from "./language-cli.mjs";
import { createPrompt } from "./prompt.mjs";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(root, PROFILE_FILE);
const previousConfig = fs.readFileSync(configPath, "utf8");
const profile = JSON.parse(previousConfig);
const useDefaults = process.argv.includes("--defaults");

// The canonical demo lives on the core branches and the content build refuses
// to publish any other profile there. Say so before asking a single question.
const policy = loadBranchPolicy(root);
const branch = resolveBoundaryTarget(root);
if (policy.coreBranches.includes(branch)) {
  console.error(
    `\nFolioWeave keeps its demo profile on ${branch}. Create your profile branch first:\n\n  git switch -c ${policy.personalBranch}\n\nthen run npm run personalize again.\n`,
  );
  process.exit(1);
}
const rl = useDefaults ? null : createPrompt();

const yes = async (label, current = true) => {
  if (useDefaults) return current;
  const hint = current ? "Y/n" : "y/N";
  const value = (await rl.question(`${label} [${hint}]: `))
    .trim()
    .toLowerCase();
  if (!value) return current;
  return value === "y" || value === "yes";
};

const askRequired = async (label, current = "", fallback = "") => {
  if (useDefaults) return current || fallback;
  for (;;) {
    const suffix = current ? ` [${current}]` : "";
    const value = (await rl.question(`${label}${suffix}: `)).trim();
    const resolved = value || current || fallback;
    if (resolved) return resolved;
    console.log("  A value is required.");
  }
};

// Re-asks until the answer normalizes, so a value the content build would
// reject is caught at the prompt and not after every other question.
const askValid = async (label, current, fallback, normalize, hint) => {
  for (;;) {
    const answer = await askRequired(label, current, fallback);
    const value = normalize(answer);
    if (value) return value;
    if (useDefaults)
      throw new Error(`${label} is not valid: ${answer}. ${hint}`);
    console.log(`  ${hint}`);
  }
};

const askOptional = async (label, current = "") => {
  if (useDefaults) return current;
  const suffix = current ? ` [${current}]` : "";
  const value = (
    await rl.question(`${label}${suffix} (type - to clear): `)
  ).trim();
  if (value === "-") return "";
  return value || current;
};

const socialByIcon = (icon) =>
  profile.site.socialLinks.find((item) => item.icon === icon)?.href ?? "";

async function resolveLocation(city, country) {
  try {
    const query = new URLSearchParams({
      name: city,
      count: "10",
      language: "en",
      format: "json",
    });
    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${query}`,
      {
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    const candidates = Array.isArray(data.results) ? data.results : [];
    const countryNeedle = country.toLowerCase();
    return (
      candidates.find(
        (item) => String(item.country ?? "").toLowerCase() === countryNeedle,
      ) ??
      candidates[0] ??
      null
    );
  } catch {
    return null;
  }
}

function initialsFor(name) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "ME"
  );
}

/** Rich text as the plain words a prompt can show. */
const plainText = (segments) =>
  segments.map((segment) => segment.text ?? segment.brand?.name ?? "").join("");

const introFor = ({ role, company, country }) =>
  `${role}${company ? ` at ${company}` : ""}, based in ${country}.`;

/** The wording setup writes from the answers, by its place in the profile. */
const wordingFor = ({ name, firstName, role, company, country }) => ({
  "site.contact.helloSubject": `Hello ${firstName}!`,
  "site.contact.hiSubject": `Hi ${firstName}`,
  "hero.roleLine": [{ text: company ? `${role} at ${company}` : role }],
  "seo.description": `${name} — ${role}${company ? ` at ${company}` : ""}, based in ${country}. Portfolio, selected work, and experiments.`,
  "seo.keywords": [
    name,
    role,
    `${role} portfolio`,
    `${role} ${country}`,
    "portfolio",
  ],
  "seo.knowsAbout": [role],
});

console.log("\nFolioWeave personalization\n");
console.log(
  "Choose your profile, template, plugins, languages and host.\n",
);

// A profile that is still the bundled demo starts clean by default. A profile
// branch cannot publish the demo at all, so there its first run starts clean,
// unasked.
const defaultCleanStart = isDeepStrictEqual(
  profile,
  JSON.parse(fs.readFileSync(path.join(root, DEMO_PROFILE), "utf8")),
);
const mustStartClean = defaultCleanStart && branch === policy.personalBranch;
if (mustStartClean)
  console.log(
    `The bundled demo content stays on ${policy.coreBranches.join(" and ")}; ${branch} starts from a clean profile.\n`,
  );
const cleanStart =
  mustStartClean ||
  (await yes(
    "Start from a clean profile (remove bundled demo content)?",
    defaultCleanStart,
  ));

const current = profile.site.identity;
const defaults = cleanStart
  ? {
      name: "Your Name",
      firstName: "You",
      initials: "ME",
      role: "Creative Professional",
      company: "",
      city: "Your City",
      country: "Your Country",
      email: "hello@example.com",
      origin: "https://example.com",
      locale: "en-US",
      twitter: "",
      linkedin: "",
      instagram: "",
      github: "",
      website: "",
    }
  : {
      name: current.name,
      firstName: current.firstName,
      initials: current.initials,
      role: current.role,
      company: current.company,
      city: profile.site.location.city,
      country: profile.site.location.country,
      email: profile.site.contact?.email ?? "",
      origin: profile.site.origin,
      locale: current.locale || "en-US",
      twitter: socialByIcon("twitter"),
      linkedin: socialByIcon("linkedin"),
      instagram: socialByIcon("instagram"),
      github: socialByIcon("github"),
      website: socialByIcon("website"),
    };

const name = await askRequired(
  "Display name",
  cleanStart ? "" : defaults.name,
  defaults.name,
);
const firstName = await askRequired(
  "First name",
  cleanStart ? "" : defaults.firstName,
  cleanStart ? name.split(/\s+/)[0] || defaults.firstName : defaults.firstName,
);
const initials = await askRequired(
  "Initials / logo text",
  cleanStart ? "" : defaults.initials,
  cleanStart ? initialsFor(name) : defaults.initials,
);
const role = await askRequired(
  "Role",
  cleanStart ? "" : defaults.role,
  defaults.role,
);
const company = await askOptional(
  "Company or studio",
  cleanStart ? "" : defaults.company,
);
const city = await askRequired(
  "City",
  cleanStart ? "" : defaults.city,
  defaults.city,
);
const country = await askRequired(
  "Country",
  cleanStart ? "" : defaults.country,
  defaults.country,
);
const email = await askValid(
  "Contact email",
  cleanStart ? "" : defaults.email,
  defaults.email,
  (value) => (isEmailAddress(value) ? value : null),
  "Enter an address such as hello@example.com.",
);
const origin = await askValid(
  "Production URL",
  cleanStart ? "" : defaults.origin,
  defaults.origin,
  canonicalOrigin,
  "Enter the site's address, starting with https://, for example https://example.com.",
);
const locale = await askRequired(
  "Locale",
  cleanStart ? "" : defaults.locale,
  defaults.locale,
);
// A later run offers the intro as it is, unless setup wrote it itself: then it
// follows the answers.
const answers = { name, firstName, role, company, country };
const currentIntro = plainText(profile.hero.summary);
const writtenBySetup = isDeepStrictEqual(profile.hero.summary, [
  { text: introFor(defaults) },
]);
const intro = cleanStart
  ? await askRequired("Short intro", "", introFor(answers))
  : await askOptional(
      "Short intro",
      writtenBySetup ? introFor(answers) : currentIntro,
    );

console.log(
  "\nSocial links — press Enter to keep the shown value; type - to remove it.",
);
const twitter = await askOptional("X / Twitter URL", defaults.twitter);
const linkedin = await askOptional("LinkedIn URL", defaults.linkedin);
const instagram = await askOptional("Instagram URL", defaults.instagram);
const github = await askOptional("GitHub URL", defaults.github);
const website = await askOptional("Other website URL", defaults.website);

// The same city keeps its coordinates and time zone, which the author may have
// set by hand; the UTC placeholder of a run without a match is looked up again.
const { location } = profile.site;
const placed =
  !cleanStart &&
  city === location.city &&
  country === location.country &&
  !(
    location.latitude === 0 &&
    location.longitude === 0 &&
    location.timeZone === "Etc/UTC"
  );
const geo = placed ? null : await resolveLocation(city, country);
if (placed) {
  console.log("\nSame city: keeping its coordinates and time zone.");
} else if (geo) {
  console.log(
    `\nLocation matched: ${geo.name}, ${geo.country} (${geo.timezone})`,
  );
} else {
  console.log(
    "\nCould not auto-resolve location; using UTC until you run setup again or set the coordinates and time zone.",
  );
}

profile.site.identity = {
  ...profile.site.identity,
  name,
  firstName,
  initials,
  role,
  company,
  locale,
};
profile.site.origin = origin;
profile.site.contact = { ...profile.site.contact, email };
if (cleanStart) profile.site.copyrightYear = new Date().getFullYear();
profile.site.location = {
  ...profile.site.location,
  city,
  country,
  ...(geo
    ? {
        latitude: geo.latitude,
        longitude: geo.longitude,
        timeZone: geo.timezone,
        timeZoneLabel:
          geo.timezone_abbreviation || profile.site.location.timeZoneLabel,
      }
    : placed
      ? {}
      : {
          // Not the previous city's; the next run looks this one up again.
          latitude: 0,
          longitude: 0,
          timeZone: "Etc/UTC",
          timeZoneLabel: "UTC",
        }),
};

// Each asked link changes in place, so a later run keeps the order, the labels
// and the links it does not ask about.
const socialLinks = cleanStart
  ? [
      {
        label: "Email",
        icon: "email",
        href: `mailto:${email}`,
        brand: "#EA4335",
      },
    ]
  : profile.site.socialLinks.map((link) => {
      const [, address, rest] = /^mailto:([^?]*)(.*)$/i.exec(link.href) ?? [];
      return email !== defaults.email &&
        address?.toLowerCase() === defaults.email.toLowerCase()
        ? { ...link, href: `mailto:${email}${rest}` }
        : link;
    });
for (const link of [
  { label: "Twitter", icon: "twitter", href: twitter, brand: "#000000" },
  { label: "LinkedIn", icon: "linkedin", href: linkedin, brand: "#0A66C2" },
  { label: "Instagram", icon: "instagram", href: instagram, brand: "#E1306C" },
  { label: "GitHub", icon: "github", href: github, brand: "#181717" },
  { label: "Website", icon: "website", href: website, brand: "#111827" },
]) {
  const at = socialLinks.findIndex((item) => item.icon === link.icon);
  if (at >= 0) {
    if (link.href) socialLinks[at] = { ...socialLinks[at], href: link.href };
    else socialLinks.splice(at, 1);
  } else if (link.href) {
    const last = socialLinks.findIndex((item) => item.icon === "email");
    socialLinks.splice(last < 0 ? socialLinks.length : last, 0, link);
  }
}
profile.site.socialLinks = socialLinks;

if (cleanStart || intro !== currentIntro)
  profile.hero.summary = intro ? [{ text: intro }] : [];
// Wording an earlier run wrote follows the new answers; the author's own stays.
const previousWording = wordingFor(defaults);
const keptWording = [];
for (const [place, wording] of Object.entries(wordingFor(answers))) {
  const keys = place.split(".");
  const key = keys.pop();
  const parent = keys.reduce((node, step) => node[step], profile);
  if (
    cleanStart ||
    parent[key] === undefined ||
    isDeepStrictEqual(parent[key], previousWording[place])
  )
    parent[key] = wording;
  else if (!isDeepStrictEqual(wording, previousWording[place]))
    keptWording.push(place);
}
if (keptWording.length)
  console.log(
    `\nYour own wording stays: ${keptWording.join(", ")}. Edit it in ${PROFILE_FILE} if it should follow the new answers.`,
  );
if (cleanStart) {
  delete profile.seo.award;
  profile.blog = {
    title: "Blogs",
    description: `Notes from ${firstName} about building software, products, and systems.`,
  };
}

for (const dir of ["profile", "photography", "projects", "resume"]) {
  fs.mkdirSync(path.join(root, "content", "assets", "portfolio", dir), {
    recursive: true,
  });
}

if (cleanStart) {
  profile.about.timeline = [];
  profile.about.story = [];
  profile.about.galleryImages = [];
  profile.photography.images = [];
  profile.projects = [];
  profile.footerBook = {
    title: "NOTES",
    quote: "Thanks for stopping by.",
    author: firstName,
  };
  profile.features.about = false;
  profile.features.work = false;
  profile.features.photography = false;
  profile.features.resume = false;
  profile.features.weather = Boolean(geo);
}

if (rl) await configureExtensions(rl, profile, root);
await configureDeployment(rl, profile, { cleanStart });
const newLanguages = await chooseLanguages(rl, profile);
try {
  const save = (lease) =>
    updateProfile(root, () => profile, {
      expectedSource: previousConfig,
      lease,
    });
  if (cleanStart) {
    await withPlaceholderAssets(root, initials, async (assets, lease) => {
      profile.hero.portraits = [assets.portrait];
      profile.site.assets.socialPreview = assets.socialPreview;
      profile.site.assets.icon = assets.icon;
      profile.site.assets.appleTouchIcon = assets.icon;
      return save(lease);
    });
  } else await save();
} finally {
  rl?.close();
}

console.log("\n✓ site.json updated");
// Each language starts as a draft with the current wording to translate;
// it is published once its translation is complete.
for (const tag of newLanguages) {
  const { locale, file } = await addLanguage(root, tag);
  console.log(`✓ ${locale} added as a draft: translate ${file}`);
}
console.log(
  "✓ content/assets/portfolio/{profile,photography,projects,resume} is ready",
);
console.log("\nNext:");
console.log(
  "  1. Put source files under content/assets/portfolio/ (never edit generated public/portfolio/)",
);
console.log("  2. Edit site.json to add projects/photos and enable sections");
console.log(
  "  3. Optional: generate the resume from one source (see content/resume/README.md)",
);
console.log(
  "  4. Preview locally with npm run dev, or the production build and first deployment with npm run folio -- launch",
);
if (newLanguages.length)
  console.log(
    `  5. Translate, then publish each language: npm run folio -- language publish ${newLanguages[0]}`,
  );
console.log("");
