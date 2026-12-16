# Release notes waiting for the next release

Describe a change that users, site owners or extension authors will notice in
a new file here, not in `CHANGELOG.md`. Branches that each add their own file
never touch the same lines, so they merge without changelog conflicts.

- Name the file after the change, in lowercase with hyphens:
  `studio-translations.md`, `ci-browser-install.md`. Names only set the order
  in which notes appear.
- Write one or more list entries, as in `CHANGELOG.md`: each starts with `- `,
  wraps at about 78 characters and continues with two spaces.

```markdown
- Studio: the Content section also edits each language's translation file
  and publishes a finished draft.
```

`npm run changelog` prints what the next release will say, and
`npm run changelog -- check` refuses a malformed note (`npm run content:test`
runs the same check). A release runs
`npm run changelog -- release <version>`, which writes the notes, after any
entries still under "Unreleased" in `CHANGELOG.md`, as that version's section
dated today (or `--date YYYY-MM-DD`) and removes these files
([docs/REPOSITORY-MODEL.md](../docs/REPOSITORY-MODEL.md), "Releases").
