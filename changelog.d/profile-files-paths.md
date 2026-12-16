- Internals: the deploy script, the generated-file allowlist, the visual
  fixtures and the remaining tests also take the profile's file names from
  `src/core/profile-files.mjs`, which now names the plugins' policy sources
  as well; a test keeps `next.config.ts`'s imports in step with it.
