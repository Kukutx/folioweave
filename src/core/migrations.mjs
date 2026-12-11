// Profile format migrations. Each release that changes what a profile may
// contain adds one entry here; `npm run folio -- upgrade` applies the pending
// entries in order to the author's profile, and the content build names them
// when an older profile no longer validates. A migration only removes or
// reshapes what the new format no longer accepts, and applying it twice
// changes nothing.

const navigation = (profile) =>
  Array.isArray(profile.site?.navigation) ? profile.site.navigation : [];

export const PROFILE_MIGRATIONS = [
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
];

export function pendingMigrations(profile, migrations = PROFILE_MIGRATIONS) {
  if (!profile || typeof profile !== "object") return [];
  return migrations.filter((migration) => migration.applies(profile));
}

/** Returns a migrated copy and the ids of the migrations it applied. */
export function migrateProfile(profile, migrations = PROFILE_MIGRATIONS) {
  let next = structuredClone(profile);
  const applied = [];
  for (const migration of migrations)
    if (migration.applies(next)) {
      next = migration.apply(next);
      applied.push(migration.id);
    }
  return { profile: next, applied };
}
