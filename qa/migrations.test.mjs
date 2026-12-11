import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  PROFILE_MIGRATIONS,
  migrateProfile,
  pendingMigrations,
} from "../src/core/migrations.mjs";
import { prepareContent } from "../scripts/content-build.mjs";

const demo = JSON.parse(
  fs.readFileSync("governance/demo-portfolio.json", "utf8"),
);

const olderProfile = () => {
  const profile = structuredClone(demo);
  profile.features.demoRoutes = false;
  profile.seo.caseStudiesDescription = "Selected work.";
  profile.site.navigation[0].demoOnly = false;
  return profile;
};

test("migration ids are unique and the demo profile is current", () => {
  const ids = PROFILE_MIGRATIONS.map((migration) => migration.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(pendingMigrations(demo), []);
});

test("an older profile is migrated to the current format once, without touching the original", () => {
  const older = olderProfile();
  const before = structuredClone(older);
  const { profile, applied } = migrateProfile(older);
  assert.deepEqual(applied, ["retire-example-routes"]);
  assert.deepEqual(profile, demo);
  assert.deepEqual(older, before);
  assert.deepEqual(migrateProfile(profile).applied, []);
});

test("the content build names the upgrade when an older profile no longer validates", async () => {
  await assert.rejects(
    prepareContent(process.cwd(), olderProfile()),
    /older format\. Run npm run folio -- upgrade to apply: retire-example-routes/,
  );
});
