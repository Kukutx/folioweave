- Contributing: release notes wait in `changelog.d/`, one file per change,
  and `npm run changelog -- release <version>` writes them into
  `CHANGELOG.md`; `npm run content:test` reads its suites from
  `qa/content-tests.txt`, one per line in alphabetical order. Branches that
  each add a note or a suite no longer conflict.
