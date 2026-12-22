# Tutorial: write a template

This tutorial builds **Postcard**, a small template for a personal site: one
card with the owner's name, role, introduction, links and contact address,
and plain pages for their writing. It touches every part of the template
contract: the manifest, the five views, the options, the slots, the page's
language and the checks a template must pass. The finished code is in
[`examples/src/templates/postcard/`](examples/src/templates/postcard/), and
CI installs, builds and serves it on every change (`npm run qa:tutorial`), so
what you read here works with this release.

You need a checkout of the framework with `npm ci` done, on a feature branch
from `develop`: templates are shared code, so they are written in the
framework and reach sites through a release ([SITES.md](../SITES.md)).

```bash
git fetch https://github.com/Kukutx/folioweave.git develop
git switch -c feature/postcard FETCH_HEAD
```

The fetch names the framework's repository, so it works in a fork, which
GitHub copies with `main` only.

## 1. Scaffold it

```bash
npm run folio -- template create postcard
```

This writes `src/templates/postcard/` with a manifest, one file per view
(Layout, Home, BlogIndex, BlogPost, BlogTag) and a CSS module,
`template.module.css`. It already builds; the steps below replace each file
with Postcard's own, and the stylesheet becomes `postcard.module.css` (delete
`template.module.css`).

## 2. The manifest

`manifest.json` tells FolioWeave what the template is and what it needs:

```json file=src/templates/postcard/manifest.json
{
  "id": "postcard",
  "name": "Postcard",
  "description": "A one-page personal card: name, role, a short introduction, links and contact, with a plain writing section.",
  "version": "1.0.0",
  "apiVersion": 1,
  "entries": {
    "Layout": "layout.tsx",
    "Home": "home.tsx",
    "BlogIndex": "blog-index.tsx",
    "BlogPost": "blog-post.tsx",
    "BlogTag": "blog-tag.tsx"
  },
  "slots": ["site.footer", "site.floating", "article.after"],
  "sections": ["home", "contact"],
  "requires": ["site.contact"],
  "optionsSchema": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "accent": {
        "type": "string",
        "pattern": "^#[0-9a-fA-F]{6}$",
        "default": "#145a73",
        "description": "The colour of links and the card's edge, as #rrggbb."
      }
    }
  }
}
```

- `apiVersion` is the extension API the template is written for
  ([EXTENSION-API.md](../EXTENSION-API.md)). The scaffold fills in the current one.
- `entries` maps each view to its file. `NotFound` is optional and Postcard
  leaves it to the core.
- `slots` are the places plugins can appear in this template's pages. Postcard
  offers the footer, the floating layer and the space after an article; a
  plugin that only fits `site.top` (the notice bar) is refused with a message
  when the author enables it.
- `requires` lists what the profile must have. Postcard shows the contact
  address, so a profile without `site.contact` is refused at build time
  instead of rendering an empty section.
- `optionsSchema` is a JSON Schema for the template's settings, which the
  author writes under `template.settings.postcard` in `site.json` (or edits in
  `npm run studio`). Unknown settings are rejected. `default` documents the
  value used when the author sets nothing; the view applies it, as Postcard's
  Layout does below.

## 3. Words in every language

The profile's text reaches the template already in the page's language. The
words the template adds itself, such as headings and labels, live beside its
code, one dictionary per language:

```ts file=src/templates/postcard/copy.ts
// The template's own words in each language it speaks. The profile's text
// arrives already translated; only these labels are the template's.
import { pickMessages } from "@/extension/i18n";

const copy = {
  en: { writing: "Writing", contact: "Write to me", minutes: "min read" },
  it: { writing: "Scritti", contact: "Scrivimi", minutes: "min di lettura" },
  zh: { writing: "文章", contact: "给我写信", minutes: "分钟读完" },
};

export const postcardCopy = (locale: string) => pickMessages(copy, locale);
```

`pickMessages` from `@/extension/i18n` picks the dictionary for the page's
locale and falls back to `en`, which every set must have. FolioWeave
maintains English, Italian and Chinese; add a language by adding its key.
Views run on the server, so the dictionaries never reach the browser.

## 4. The layout

The Layout wraps every page. It receives the page's `children`, the
`context` (the profile's content, the page's language and the template's
options) and the rendered `slots`:

```tsx file=src/templates/postcard/layout.tsx
import Link from "next/link";
import type { CSSProperties } from "react";
import type { TemplateModule } from "@/extension";
import { localizeHref } from "@/extension/i18n";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => {
  const copy = postcardCopy(context.language.locale);
  // Options arrive validated against the manifest's optionsSchema.
  const accent = String(context.options.accent ?? "#145a73");
  return (
    <div
      className={styles.site}
      style={{ "--postcard-accent": accent } as CSSProperties}
    >
      {slots.top}
      <header className={styles.header}>
        <Link href={localizeHref("/", context.language)}>
          {context.site.identity.name}
        </Link>
        {context.capabilities.writing && (
          <Link href={localizeHref("/blogs", context.language)}>
            {copy.writing}
          </Link>
        )}
        {slots.languages}
      </header>
      {children}
      <footer className={styles.footer}>{slots.footer}</footer>
      {slots.floating}
    </div>
  );
};
export default Layout;
```

- `context.options` holds the validated settings. The accent becomes a CSS
  custom property, so the stylesheet stays static.
- `localizeHref` keeps a visitor in the language they are reading: on the
  Italian pages `/blogs` becomes `/it/blogs`.
- `context.capabilities.writing` is true when the site publishes articles.
- Render every slot the manifest lists, and `slots.languages` (the language
  menu, empty on a one-language site). `slots.top` is always passed; it is
  empty unless the manifest lists `site.top`.

## 5. The home page

```tsx file=src/templates/postcard/home.tsx
import type { TemplateModule } from "@/extension";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const Home: TemplateModule["Home"] = ({ context }) => {
  const { identity, socialLinks, contact } = context.site;
  const copy = postcardCopy(context.language.locale);
  // The summary is a list of segments: plain text, or a brand with its name.
  const summary = context.introduction.summary
    .map((part) => ("text" in part ? part.text : part.brand.name))
    .join("");
  return (
    <main id="home" className={styles.card}>
      <h1>{identity.name}</h1>
      <p className={styles.role}>{identity.role}</p>
      <p>{summary}</p>
      <ul className={styles.links}>
        {socialLinks
          .filter((link) => link.icon !== "email")
          .map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
      </ul>
      {contact && (
        <section id="contact">
          <h2>{copy.contact}</h2>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
        </section>
      )}
    </main>
  );
};
export default Home;
```

`context.site` holds the identity, links and contact details, and
`context.introduction` the opening text. The introduction is a list of
segments, plain text or a brand with its name, so that templates which show
brands as logos can; Postcard joins them into one paragraph. The home page's
`id="home"` and the section's `id="contact"` match the manifest's `sections`,
which menus and links use to point into the page.

## 6. The writing pages

The index, an article and a tag page receive their posts ready to render;
`post.href` is already in the page's language.

```tsx file=src/templates/postcard/blog-index.tsx
import Link from "next/link";
import type { TemplateModule } from "@/extension";
import styles from "./postcard.module.css";

const BlogIndex: TemplateModule["BlogIndex"] = ({ posts, context }) => (
  <main className={styles.page}>
    <h1>{context.writing.title}</h1>
    <ul className={styles.posts}>
      {posts.map((post) => (
        <li key={post.slug}>
          <Link href={post.href}>{post.title}</Link>
          <p>{post.description}</p>
        </li>
      ))}
    </ul>
  </main>
);
export default BlogIndex;
```

```tsx file=src/templates/postcard/blog-post.tsx
import type { TemplateModule } from "@/extension";
import { ArticleBody } from "@/components/blog/article-body";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const BlogPost: TemplateModule["BlogPost"] = ({
  post,
  afterArticle,
  context,
}) => {
  const copy = postcardCopy(context.language.locale);
  return (
    <main className={styles.page}>
      <article>
        <h1>{post.title}</h1>
        <p className={styles.role}>
          {post.displayDate ?? post.date} · {post.readingMinutes} {copy.minutes}
        </p>
        <ArticleBody post={post} />
      </article>
      {afterArticle}
    </main>
  );
};
export default BlogPost;
```

```tsx file=src/templates/postcard/blog-tag.tsx
import Link from "next/link";
import type { TemplateModule } from "@/extension";
import styles from "./postcard.module.css";

const BlogTag: TemplateModule["BlogTag"] = ({ tag }) => (
  <main className={styles.page}>
    <h1>{tag.label}</h1>
    <ul className={styles.posts}>
      {tag.posts.map((post) => (
        <li key={post.slug}>
          <Link href={post.href}>{post.title}</Link>
        </li>
      ))}
    </ul>
  </main>
);
export default BlogTag;
```

`ArticleBody` renders an article's Markdown with the site's image sizes and
heading anchors. It is one of the shared building blocks under
`src/components/`, which the bundled templates use too; unlike
`@/extension`, those can change in any release, so check them after an
upgrade ([EXTENSION-API.md](../EXTENSION-API.md)). `afterArticle` is the
`article.after` slot: comments and Share link from the
[plugin tutorial](plugin.md) appear there.

## 7. Styles

```css file=src/templates/postcard/postcard.module.css
.site {
  --postcard-paper: #fbf8f3;
  --postcard-ink: #1f2328;
  --postcard-muted: #5b6168;
  /* What plugins in this template's slots paint with (TEMPLATES.md). */
  --fw-font: system-ui, sans-serif;
  --fw-surface: #ffffff;
  --fw-text: var(--postcard-ink);
  --fw-border: #d8d2c8;
  --fw-accent: var(--postcard-accent);
  --fw-on-accent: #ffffff;
  --fw-radius: 12px;
  box-sizing: border-box;
  min-height: 100vh;
  padding: 1.5rem;
  color-scheme: light;
  background: var(--postcard-paper);
  color: var(--postcard-ink);
  font:
    18px/1.6 system-ui,
    sans-serif;
}

.site a {
  color: var(--postcard-accent);
}

.header {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  max-width: 40rem;
  margin: 0 auto;
}

.card,
.page {
  max-width: 40rem;
  margin: 3rem auto;
}

.card {
  padding: 2rem;
  border: 2px solid var(--postcard-accent);
  border-radius: 12px;
  background: #ffffff;
}

.role {
  color: var(--postcard-muted);
}

.links,
.posts {
  padding: 0;
  list-style: none;
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.posts li + li {
  margin-top: 1rem;
}

.footer {
  max-width: 40rem;
  margin: 0 auto;
}
```

A CSS module keeps the class names to this template. Postcard paints one light
scheme and says so with `color-scheme`, so form controls and scroll bars match
it. The `--fw-*` properties are the plugin tokens: comments, forms and other
plugins rendered in Postcard's slots take its font, colours and corners from
them instead of their own defaults. Dialogs and banners that open over the
page, such as the consent banner, sit outside `.site`; a template reaches them
by setting the same tokens on `html[data-template="postcard"]` in a global
stylesheet, as the bundled templates' `host.css` files do
([TEMPLATES.md](../TEMPLATES.md)). Text must keep
a contrast of at least 4.5:1 against its background: the template checks in
the next step measure it.

## 8. Try it

Preview the template with the example profile, in a sandbox that leaves
`site.json` alone:

```bash
npm run preview:template -- postcard --profile demo
```

Pass settings with a file merged into the profile, such as
`{ "template": { "settings": { "postcard": { "accent": "#7a3e12" } } } }`:

```bash
npm run preview:template -- postcard --profile demo --merge accent.json
```

`npm run studio` lists the template in its gallery and previews it with the
author's own content. `npm run templates:previews -- postcard` captures the
gallery's preview image (`"preview"` in the manifest); without an id it
recaptures every template's.

## 9. Check it

```bash
npm run lint                                  # imports and boundaries
npx tsc --noEmit                              # types
npm run qa:templates -- --template=postcard   # build, pages, layout and accessibility in a browser
```

`npm run lint` refuses imports from `src/core/`: a template uses
`@/extension`, `@/extension/i18n` and the other public modules. `qa:templates`
builds the template with the example profile and a sample article, opens every
page it publishes at four widths with and without JavaScript, and runs axe;
CI runs it for every template in the catalog.

## 10. Ship it

Commit the template on your feature branch with a release note in a new file
under `changelog.d/` ([changelog.d/README.md](../../changelog.d/README.md)),
and open a pull request into `develop`. It reaches sites in
the next release; a site switches to it with
`npm run folio -- template use postcard`.

Next: [write a plugin](plugin.md).
