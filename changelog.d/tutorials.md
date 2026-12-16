- Docs: two step-by-step tutorials, [write a template](docs/tutorials/template.md)
  (Postcard) and [write a plugin](docs/tutorials/plugin.md) (Share link). Their
  code lives in `docs/tutorials/examples/`; `npm run qa:tutorial` (a new CI job,
  `tutorial`) installs it in a copy of the project with the example profile,
  builds and serves it, and a test keeps the tutorials' code blocks equal to
  the files.
- Extension API: `@/extension/i18n` makes `pickMessages` (an extension's own
  wording in the page's language) and `localizeHref` (a template's internal
  links in the page's language) public.
