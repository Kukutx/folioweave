// Profile format migrations. Each release that changes what a profile may
// contain adds one entry here; `npm run folio -- upgrade` applies the pending
// entries in order to the author's profile, and the content build names them
// when an older profile no longer validates. A migration only removes or
// reshapes what the new format no longer accepts, and applying it twice
// changes nothing.
//
// site-names: keep (this file names the old profile files on purpose).

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

/** Profile files a release renamed, oldest first: [old name, new name]. */
export const RENAMED_PROFILE_FILES = [["portfolio.json", "site.json"]];

/** The renamed profile files still under their old name in `root`. */
export function legacyProfileFiles(root) {
  return RENAMED_PROFILE_FILES.filter(
    ([from, to]) =>
      fs.existsSync(path.join(root, from)) &&
      !fs.existsSync(path.join(root, to)),
  );
}

/** Moves them, with git when the file is tracked so its history follows. */
export function renameLegacyProfileFiles(root) {
  const moved = legacyProfileFiles(root);
  for (const [from, to] of moved) {
    try {
      execFileSync("git", ["mv", from, to], { cwd: root, stdio: "ignore" });
    } catch {
      fs.renameSync(path.join(root, from), path.join(root, to));
    }
  }
  return moved;
}

const navigation = (profile) =>
  Array.isArray(profile.site?.navigation) ? profile.site.navigation : [];

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Removes `path` from `root` and every object the removal leaves empty. */
function removePath(root, path) {
  const parents = [root];
  for (const key of path.slice(0, -1)) {
    const next = parents.at(-1)?.[key];
    if (!isObject(next)) return;
    parents.push(next);
  }
  delete parents.at(-1)[path.at(-1)];
  for (let index = parents.length - 1; index > 0; index -= 1) {
    if (Object.keys(parents[index]).length) break;
    delete parents[index - 1][path[index - 1]];
  }
}

/** The templates among `ids` whose options hold `key`, the active template
 * first: where a value lived before the store block held it. */
const holders = (profile, ids, key, present) => {
  const settings = profile.template?.settings ?? {};
  return ids
    .filter((id) => present(settings[id]?.[key]))
    .sort(
      (a, b) =>
        Number(b === profile.template?.id) - Number(a === profile.template?.id),
    );
};
const LEGAL_TEMPLATES = ["tavola", "atelier", "locanda"];
const legalOwners = (profile) =>
  holders(profile, LEGAL_TEMPLATES, "legal", isObject);
/** Template options that became store lists: option → store field, and the
 * templates that had the option. */
/** A picture beside a name needs words for readers who cannot see it; a
 * team picture without them is described by the person's name. */
const undescribed = (person) => isObject(person?.image) && !person.image.alt;
const describedPortrait = (person) =>
  undescribed(person)
    ? { ...person, image: { ...person.image, alt: person.name } }
    : person;
/** The same description in a translation, which must carry every text of
 * the profile: a team written whole describes its own pictures; a team keyed
 * by position gets each new description, in the name it gives the person. */
const describedTranslatedPortraits = (translated, people) => {
  if (Array.isArray(translated)) return translated.map(describedPortrait);
  if (!isObject(translated)) return translated;
  return Object.fromEntries(
    Object.entries(translated).map(([position, entry]) => {
      const person = people[Number(position)];
      if (!isObject(entry) || !undescribed(person)) return [position, entry];
      const name =
        typeof entry.name === "string" && entry.name.trim()
          ? entry.name
          : person.name;
      const image = isObject(entry.image) ? entry.image : {};
      return [position, { ...entry, image: { ...image, alt: name } }];
    }),
  );
};
const STORE_LISTS = [
  { option: "faqs", field: "faqs", templates: ["atelier", "locanda"] },
  {
    option: "quotes",
    field: "reviews",
    templates: ["tavola", "atelier", "locanda"],
  },
  {
    option: "team",
    field: "team",
    templates: ["atelier"],
    item: describedPortrait,
    translatedItems: describedTranslatedPortraits,
  },
];
const listOwners = (profile, { option, templates }) =>
  holders(profile, templates, option, Array.isArray);
const lodgingRooms = (profile) => profile.template?.settings?.locanda?.rooms;
const bookingRooms = (profile) => profile.plugins?.booking?.options?.rooms;
/** Where the store block's rooms come from: Locanda's list, else the
 * booking form's, unless the store block already has its own. */
const roomSource = (profile) => {
  if (profile.store?.rooms !== undefined) return undefined;
  if (Array.isArray(lodgingRooms(profile)) && lodgingRooms(profile).length)
    return "locanda";
  if (Array.isArray(bookingRooms(profile)) && bookingRooms(profile).length)
    return "booking";
  return undefined;
};
/** The booking form described a room in a few words; the store block calls
 * that its summary. */
const bookingRoom = ({ detail, ...room }) =>
  detail === undefined ? room : { ...room, summary: detail };

/** Moves each list in STORE_LISTS from the first template that has it to
 * the store block, unless the store has its own, and drops it from every
 * template; `translation` follows the same choice. */
function moveStoreLists(profile, target = profile) {
  for (const list of STORE_LISTS) {
    const [owner] = listOwners(profile, list);
    const value =
      owner && profile.store?.[list.field] === undefined
        ? target.template?.settings?.[owner]?.[list.option]
        : undefined;
    for (const id of list.templates)
      removePath(target, ["template", "settings", id, list.option]);
    if (value !== undefined) {
      if (target === profile) target.store ??= { locations: [] };
      else target.store ??= {};
      // The profile's own list is reshaped item by item; a translation
      // follows with the wording that reshaping adds.
      if (target === profile)
        target.store[list.field] =
          list.item && Array.isArray(value) ? value.map(list.item) : value;
      else
        target.store[list.field] = list.translatedItems
          ? list.translatedItems(
              value,
              profile.template.settings[owner][list.option],
            )
          : value;
    }
  }
  return target;
}

export const PROFILE_MIGRATIONS = [
  {
    id: "site-schema-name",
    description:
      "Point $schema at site.schema.json, the new name of portfolio.schema.json.",
    applies: (profile) => profile.$schema === "./portfolio.schema.json",
    apply(profile) {
      profile.$schema = "./site.schema.json";
      return profile;
    },
  },
  {
    id: "retire-example-routes",
    description:
      "Remove the switch and flags of the retired example case-study pages (features.demoRoutes, site.navigation[].demoOnly, seo.caseStudiesDescription).",
    applies: (profile) =>
      Object.hasOwn(profile.features ?? {}, "demoRoutes") ||
      Object.hasOwn(profile.seo ?? {}, "caseStudiesDescription") ||
      navigation(profile).some((item) => Object.hasOwn(item ?? {}, "demoOnly")),
    apply(profile) {
      if (profile.features) delete profile.features.demoRoutes;
      if (profile.seo) delete profile.seo.caseStudiesDescription;
      for (const item of navigation(profile)) delete item?.demoOnly;
      return profile;
    },
  },
  {
    id: "store-legal-and-rooms",
    description:
      "Move the registration details (template.settings.<template>.legal) and the rooms (template.settings.locanda.rooms, plugins.booking.options.rooms) into the store block, where every template and plugin reads them.",
    applies: (profile) =>
      legalOwners(profile).length > 0 ||
      lodgingRooms(profile) !== undefined ||
      bookingRooms(profile) !== undefined,
    apply(profile) {
      const owners = legalOwners(profile);
      const source = roomSource(profile);
      const store = () => (profile.store ??= { locations: [] });
      if (source === "locanda") store().rooms = lodgingRooms(profile);
      if (source === "booking")
        store().rooms = bookingRooms(profile).map(bookingRoom);
      if (owners.length && profile.store?.legal === undefined)
        store().legal = profile.template.settings[owners[0]].legal;
      for (const id of owners)
        removePath(profile, ["template", "settings", id, "legal"]);
      removePath(profile, ["template", "settings", "locanda", "rooms"]);
      if (isObject(profile.plugins?.booking?.options))
        delete profile.plugins.booking.options.rooms;
      return profile;
    },
    // Registration numbers are the same in every language; translated room
    // wording follows the rooms into the store block.
    translate(translation, profile) {
      const source = roomSource(profile);
      const fromLodging = translation.template?.settings?.locanda?.rooms;
      const fromBooking = translation.plugins?.booking?.options?.rooms;
      const moved =
        source === "locanda"
          ? fromLodging
          : source === "booking" && fromBooking !== undefined
            ? Array.isArray(fromBooking)
              ? fromBooking.map((room) =>
                  isObject(room) ? bookingRoom(room) : room,
                )
              : Object.fromEntries(
                  Object.entries(fromBooking ?? {}).map(([id, room]) => [
                    id,
                    isObject(room) ? bookingRoom(room) : room,
                  ]),
                )
            : undefined;
      for (const id of LEGAL_TEMPLATES)
        removePath(translation, ["template", "settings", id, "legal"]);
      removePath(translation, ["template", "settings", "locanda", "rooms"]);
      removePath(translation, ["plugins", "booking", "options", "rooms"]);
      if (moved !== undefined) {
        translation.store ??= {};
        translation.store.rooms = moved;
      }
      return translation;
    },
  },
  {
    id: "store-faqs-reviews-and-team",
    description:
      "Move the questions (template.settings.<template>.faqs) and client quotes (template.settings.<template>.quotes) of Tavola, Atelier and Locanda, and Atelier's team (template.settings.atelier.team), into the store block as store.faqs, store.reviews and store.team.",
    applies: (profile) =>
      STORE_LISTS.some((list) =>
        list.templates.some(
          (id) => profile.template?.settings?.[id]?.[list.option] !== undefined,
        ),
      ),
    apply: (profile) => moveStoreLists(profile),
    // Translated questions, quotes and people move with the list the
    // profile keeps.
    translate: (translation, profile) => moveStoreLists(profile, translation),
  },
];

export function pendingMigrations(profile, migrations = PROFILE_MIGRATIONS) {
  if (!profile || typeof profile !== "object") return [];
  return migrations.filter((migration) => migration.applies(profile));
}

/**
 * Returns a migrated copy, the ids of the migrations it applied and the
 * translation files they changed. `translations` maps each file name under
 * content/translations/ to its source; a migration that moves wording moves
 * it in every translation too, reading the profile as it was before that
 * migration.
 */
export function migrateProfile(
  profile,
  migrations = PROFILE_MIGRATIONS,
  translations = {},
) {
  let next = structuredClone(profile);
  const applied = [];
  const parsed = Object.fromEntries(
    Object.entries(translations).map(([name, source]) => [
      name,
      JSON.parse(source),
    ]),
  );
  for (const migration of migrations)
    if (migration.applies(next)) {
      if (migration.translate)
        for (const name of Object.keys(parsed))
          parsed[name] = migration.translate(parsed[name], next);
      next = migration.apply(next);
      applied.push(migration.id);
    }
  const changed = Object.fromEntries(
    Object.entries(parsed)
      .map(([name, value]) => [name, `${JSON.stringify(value, null, 2)}\n`])
      .filter(
        ([name, source]) =>
          JSON.stringify(JSON.parse(translations[name])) !==
          JSON.stringify(JSON.parse(source)),
      ),
  );
  return { profile: next, applied, translations: changed };
}
