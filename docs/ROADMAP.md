<!-- site-names: keep: this page names the files as they were before. -->

# Roadmap

Where FolioWeave stands, where it does not yet match its purpose, and the order
in which the gaps are planned to close. Update this page when an item ships or
a priority changes; the history of what shipped is in [CHANGELOG.md](../CHANGELOG.md).

## Purpose

FolioWeave is a base for building websites for individuals and small
businesses: site templates, feature plugins, a content pipeline and
deployment, plus the concrete sites delivered with it. One reusable framework
carries different kinds of site:

- a design arrives as a template;
- a feature is a plugin that a site turns on;
- content is kept apart from code and is validated and published by one
  pipeline;
- a new kind of site, a new feature or a new site is added as an extension,
  without changing what already exists.

## Current state (1.5.2, December 2026)

What is in place and working:

| Area       | State                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stack      | Next.js 16 (App Router), React 19, TypeScript strict, Node 24; three.js, framer-motion, anime.js and Lenis for motion                                                  |
| Templates  | Seven, selected through the CLI: Classic, Refract Light, Refract Dark, Stack, Pond, Ticket Club (personal sites) and Bottega (small shop)                              |
| Plugins    | Five: music, comments (own guest UI or Giscus), EmojiCut, tool launcher, work badge                                                                                    |
| Contracts  | Template manifests with `apiVersion`, views, optional pages, slots and an options schema; plugin manifests with slots, pages and a bundle budget; generated registries |
| Content    | `site.json` checked against `site.schema.json`; Markdown blog; one-source resume (JSON to PDF, preview, DOCX); atomic publication with asset, route, link checks       |
| Tooling    | `folio` CLI (templates, plugins, doctor, scaffolding), `personalize`, `studio` (local web UI), template previews                                                       |
| Quality    | 137 unit tests, runtime and bundle budgets, visual regression, Chromium/Firefox/WebKit, sandboxed profile fixtures, branch-boundary checks                             |
| Deployment | Vercel, Cloudflare (OpenNext Workers) and Firebase (static export) from one `deployment` block; GitHub Actions deploy on `personal`                                    |
| Repository | `develop` → `main` (release, tagged) → `personal` (the author's production site), protected by `validate` and `visual-regression`                                      |

## Gaps against the purpose

1. **One repository delivers one site.** The topology has a single public
   repository whose `personal` branch is the one production site. There is no
   supported way to deliver and maintain several sites, and a client's content
   cannot live in a public repository.
2. **Adding a kind of site changes the core schema.** Template options are
   already declared by each template, but content blocks that only some
   templates use (`store` for Bottega; `photography`, `footerBook` and
   `interlude` for Classic) sit in the core `site.schema.json`. A new
   business template, such as a restaurant menu, would have to edit it.
3. **Names said "portfolio"** (closed). The profile is now `site.json`, its
   schema `site.schema.json` and its module `src/site/`; published URLs
   under `/portfolio/` keep their name.
4. **Template code is not all inside its template.** Refract's implementation
   lives in `src/components/refract/` and `src/components/refract-blog/`
   instead of under `src/templates/`.
5. **The starter demo carried third-party product pages** (closed).
   The branded example routes, their privacy policies and the photographs
   inherited from the original portfolio are gone; the example profile uses
   generated artwork only.
6. **Small-business needs are thin.** Bottega is the only business template.
   There is no contact or booking form, no cookie consent for analytics, and no
   multilingual content: Bottega switches only its interface wording between
   Italian and English.
7. **Editing needs a developer.** A shop owner cannot be expected to edit JSON.
   `studio` now edits the profile block by block as validated JSON, which
   suits a developer or a careful owner, not yet a shop owner.

## Priorities

### P0: keep the base healthy

- Done in December 2026: the queued Dependabot updates, Next.js 16.5,
  `cross-spawn` 7.1.2 and ESLint 10. Next.js 16.5's runtime adds about
  2.5 KB gzip to every page, so the base bundle budget moved from 260 KB to
  265 KB; the site's own chunks did not grow.
- Keep updates flowing through `develop` and watch the remaining headroom of
  the bundle budget.

### P1: make one framework deliver many sites

These change the profile schema. Each change that does ships a migration that
`npm run folio -- upgrade` applies (see [UPGRADING.md](UPGRADING.md)).

1. **Site delivery model.** Keep the framework in this repository and give
   each delivered site its own repository (private for clients) that tracks
   tagged releases, with commands to create a site and to upgrade it. The
   author's site becomes the first of these. Later, consider publishing the
   core as a package so a site holds only its content and configuration.
   Done: `npm run folio -- site create` and `site upgrade`
   ([SITES.md](SITES.md)); moving the author's site into its own repository
   is the remaining step.
2. **Content modules.** Let templates and plugins declare the content blocks
   they need, with their own schema fragments, the way they already declare
   options. The core schema keeps only what every site has: identity,
   location, links, SEO, deployment, template and plugins.
3. **Neutral names.** Rename `portfolio.json` to a site profile and the
   matching schema, folders and documentation. Done: `site.json`,
   `site.schema.json`, `src/site/` and the `SiteProfile` types;
   `npm run folio -- upgrade` renames an existing profile and
   `scripts/codemods/site-names.mjs` updates a site's own code.
4. **Self-contained templates.** Move Refract into its template folder and
   replace the branded demo routes with neutral example content. Done:
   Refract is the `src/templates/_refract/` family, and the example
   profile is a placeholder author with generated, shape-only artwork and no
   example routes.

### P2: serve small businesses

- More business templates, for example a restaurant or café with a menu and a
  studio or service business with bookings.
- Plugins for a contact or booking form, maps and opening hours as structured
  data, privacy-friendly analytics with cookie consent, and reviews.
- Multilingual content (Italian, English, Chinese) with localized routes and
  `hreflang`, not only interface wording.

### P3: let site owners edit

- Done: `studio` edits `portfolio.json` one block at a time, validated and
  published by the same pipeline as a build.
- Next: forms generated from the schema for the common blocks (identity,
  contacts, opening hours, products and services), image upload into
  `content/assets/`, and a Git-based CMS or a hosted Studio so an owner's
  edit becomes a pull request that runs the same checks.
