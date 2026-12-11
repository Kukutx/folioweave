# FolioWeave in five minutes

FolioWeave builds websites for people and small businesses from one framework: templates give the design, plugins add features, and your content stays in a few files. You customize content and media; each template provides its own layout and interactions.

## 1. Install

Requirements: Node.js 24, npm and Git. The repository carries an `.nvmrc`, so `nvm use` or `fnm use` selects the right version.

```bash
npm ci
git fetch --tags
```

## 2. Create your site

Every site lives in a repository of its own that follows FolioWeave's releases ([SITES.md](SITES.md)):

```bash
npm run folio -- site create ../my-site
```

It creates the repository from the latest release, installs it and asks for your identity, links and location, the template, the plugins, the host and any other languages, then commits the answers on the site's `personal` branch. Continue in the new folder:

```bash
cd ../my-site
```

To try FolioWeave without a new repository, personalize this checkout on its own branch instead: `main` and `develop` keep the canonical demo profile, and the content build refuses to publish anything else there.

```bash
git switch -c personal
npm run personalize
```

Then edit the authoring surfaces directly:

```text
site.json
content/assets/portfolio/
content/blogs/
content/resume/            optional, see RECIPES.md
```

Do not edit `public/portfolio/` or `src/site/*.generated.ts`. They are generated publication output.

## 3. Choose a template and start development

The setup already asked for a template. To see the designs or switch later:

```bash
npm run folio -- templates
npm run folio -- template use refract-light
npm run studio                 # the same choices, with previews, in the browser
```

Classic is the default. Each template is a separate choice made before building the site, with no visitor-facing switcher. Selection retains your content and each template's saved settings.

```bash
npm run dev
```

Open `http://localhost:3000`.

Development watches `site.json`, portfolio assets, Markdown posts, the custom-blog registry, the schema, and the route registry. Valid changes are rebuilt atomically while Next dev keeps running. If a content edit is invalid, FolioWeave prints the validation error and keeps serving the last valid generated output.

Stop development before switching templates or enabling plugins, then restart it so generated imports and security headers agree. See [TEMPLATES.md](TEMPLATES.md) for selection options and [PLUGINS.md](PLUGINS.md) for the plugins and their settings.

## 4. Replace the starter content

The common edits are:

- identity, location, links, SEO, feature switches: `site.json`
- portraits, project art, photography, resume, blog media: `content/assets/portfolio/`
- articles: `content/blogs/*.md`
- projects: `site.json > projects`
- About timeline/story: `site.json > about`

Image dimensions are measured automatically. Use browser paths such as `/portfolio/projects/my-app/main.webp`; the source file belongs under `content/assets/portfolio/projects/my-app/main.webp`.

## 5. Validate and publish

```bash
npm run folio -- launch
```

`launch` builds the site the way its host serves it, which publishes and
validates your content first, serves that build at a local address for a last
look and publishes it when you answer `y`; the host's command line asks for
its sign-in the first time ([DEPLOYMENT.md](DEPLOYMENT.md)). `npm run build`
alone validates and compiles; if it passes, the site is deployable. `npm run folio -- doctor` checks the selected
template and plugins without building. `npm run check` is the maintainers' gate
for changes to shared code and is not needed for a personal site.

On Vercel, set the project's production branch to `personal`
(Settings → Environments → Production → Branch Tracking); a new project tracks
`main`, which carries the bundled demo profile.

For ordinary content editing, `npm run content:check` is a faster sanity check.
For design verification, `npm run qa:refract` builds and checks both Refract styles
in isolated fixtures. Classic's `npm run qa:maintainer` suite runs against a Classic
build and adds runtime budgets, accessibility/interaction checks, visual regression,
profile fixtures, and Chromium/Firefox/WebKit coverage. Do not run Classic's visual
baselines against Refract or replace your profile just to perform a check.

## Next steps

- [Personalization reference](PERSONALIZATION.md)
- [Template selection](TEMPLATES.md)
- [Refract configuration and content mapping](REFRACT.md)
- [Shared plugins](PLUGINS.md)
- [Common recipes](RECIPES.md)
- [Design system and visual contract](DESIGN-SYSTEM.md)
- [Architecture](ARCHITECTURE.md)
- [Repository and branch model](REPOSITORY-MODEL.md)
- [Deployment](DEPLOYMENT.md)
- [Upgrading](UPGRADING.md)
