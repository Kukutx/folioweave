# Languages

A site has one default language and can publish more. The default language is
`site.identity.locale` in `site.json`; its pages keep their addresses
(`/`, `/blogs`, `/products`). Each additional language is listed in
`site.languages` and gets its text from a translation file.

## Add a language

```bash
npm run folio -- language add it-IT
```

This lists `it-IT` in `site.languages` as a draft and writes
`content/translations/it-IT.json` with the profile's current wording. Replace
the wording with the translation, then check progress:

```bash
npm run folio -- languages
```

```text
* en-US / English — default language
  it-IT /it Italiano (draft) — 150 texts, 0 missing, 38 still worded as in en-US; 3 of 5 posts translated, 1 of its own
```

"Still worded as in en-US" counts texts that are identical to the default
language. Names, brands and product titles usually stay that way; everything
else is still to translate. Posts are counted once the site has any
([Posts](#posts)); `--json` lists which ones are not translated yet. When the
translation is done:

```bash
npm run folio -- language publish it-IT
```

Publishing removes `"draft": true`. From then on the build refuses the language
while any of its text is missing.

## What `site.languages` holds

```json
"languages": [
  { "locale": "it-IT" },
  { "locale": "zh-CN", "draft": true },
  { "locale": "en-GB", "path": "en-gb", "label": "English (UK)" }
]
```

| Field    | Meaning                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `locale` | BCP 47 tag. Dates, numbers and the interface wording follow it.                                                            |
| `path`   | Address prefix, such as `/it`. Default: the language code (`it`, `zh`). Two variants of one language need their own paths. |
| `label`  | Name in the language menu. Default: the language's own name, as the language writes it (Italiano, English, 中文).          |
| `draft`  | Check the translation but do not publish it. Missing text is a warning instead of an error.                                |

A path must look like a language code and cannot be an address the site
already uses: a registered page, a template page, a folder of `public/`,
`/blogs`, `/tools` or `/api`.

## Translation files

`content/translations/<locale>.json` repeats the parts of `site.json`
whose wording changes. Anything it leaves out is taken from the profile, so
links, images, switches and settings are written once and shared by every
language.

For example, `content/translations/zh-CN.json`:

```json
{
  "site": {
    "identity": { "role": "产品设计师" },
    "navigation": { "0": { "label": "关于我" }, "1": { "label": "作品" } }
  },
  "hero": {
    "roleLine": [
      {
        "brand": {
          "name": "Example Studio",
          "icon": "/assets/demo/logo-placeholder.svg"
        }
      },
      { "text": " 产品设计师" }
    ]
  },
  "projects": {
    "field-notes": { "description": "一个读书笔记应用，从设计到开发都由我一人完成。" }
  }
}
```

The file is matched to the profile this way:

- **Objects** match key by key. A key the profile does not have is an error.
- **Lists whose items have an `id`** (projects, shop locations) are written as
  an object keyed by those ids.
- **Other lists** are written either as an object keyed by position, when only
  some fields change (`"0": { "label": "关于我" }`), or whole. Write rich
  text, keywords and greetings whole: another language often needs a
  different word order, as in the role line above, where the studio's name
  moves to the front. The starting file that `language add` writes follows
  this: flowing text whole, links and images by position with only their
  text. If a list written whole has different links or images from the
  profile's, the build warns, because the profile's list has probably changed
  since.
- **Only text changes.** Addresses, ids, colours, numbers, switches and option
  values belong to the profile. Changing one in a translation is an error.

Template and plugin settings translate the same way: Bottega's
`template.settings.bottega.labels` and `quickActions`, the music plugin's
label. Which strings count as text comes from the schemas: a string with a
fixed list of values, a format or a pattern is a setting. An extension can
decide explicitly with `"x-translate": true` or `false` on a field of its
`optionsSchema`.

## Addresses and the language menu

The default language keeps its addresses. Another language's pages live under
its path: `/it` for the home page, `/it/products` for a template page,
`/it/tools/music` for a plugin page, and `/it/blogs` once the language has
posts of its own ([Posts](#posts)). Registered pages (the hand-authored routes
in `src/site/routes.json`) are published in the default language only; a
translated page that links to them leads to that version.

- The default language's prefix redirects to the plain address: `/en/blogs`
  goes to `/blogs`.
- Every page lists its versions in the other languages with
  `<link rel="alternate" hreflang>`, plus `x-default` for the default
  language's version when there is one, and the sitemap lists the same
  alternates.
- `<html lang>` is the page's language, and `dir="rtl"` is set for languages
  written right to left.
- With more than one published language, the template shows a language menu.
  Each entry links the current page in that language, or that language's home
  page when the page has no version there. A site with one language has no
  menu and ships no code for it.
- An address that matches no page shows the default language's "page not
  found".
- Links in a translated page stay in its language: links from the profile and
  the ones templates write in code alike. A link to a page the language does
  not have (a registered page, the blog of a language without posts) leads to
  the default language's version.

## Posts

Each additional language writes its posts in `content/blogs/<locale>/`, such
as `content/blogs/it-IT/viaggio.md` for `/it/blogs/viaggio`. They follow the
same rules as the default language's posts (`content/blogs/_README.md`).

- A file named like a default-language post is its translation: the two pages
  name each other with `hreflang`, and the language menu moves between them.
  A file with a new name is a post in that language alone; the default
  language has no page at its address.
- A language with posts has its own blog index and tag pages, for the tags its
  posts use, written in the language. Templates link there and list those
  posts.
- A language without posts has no blog of its own: its links to the blog lead
  to the default language's, and a template that lists recent posts shows the
  default language's.
- Internal links in a post, such as `/projects`, lead to that page in the
  post's language when the language has it. A link may also carry the prefix
  (`/it/projects`).
- Registered articles (hand-written pages) stay in the default language's
  blog. A draft language's posts are checked but not published, and
  `draft: true` holds back a single post, as in the default language.
- The folder is named with the language's tag as `site.languages` lists it
  (`it-IT`, not `it-it`). A folder for an unlisted language or for the default
  language fails the build.

## Interface wording

The words around the author's content (buttons, menus, labels read by screen
readers, error pages) ship with the code, one dictionary per language: the
core's in `src/i18n/messages.ts`, a template's or component's next to it
(Classic's in `src/templates/classic/messages.ts`). English, Italian and
Simplified Chinese are written; a language without a dictionary shows
English. A dictionary serves its language's regions in the same script:
`zh` covers `zh-CN` and `zh-SG`, while `zh-TW` and `zh-HK` show English until
a `zh-Hant` dictionary is added. `messageLanguage` and `pickMessages`
(`src/i18n/format.ts`) apply this rule; use them rather than testing a locale
by hand. The page picks its language's dictionary on the server, so the
browser receives only that one.

Plugins (badge, tools menu, comments, music player, EmojiCut, booking,
contact form, map, consent banner) choose their wording by the same rule from
the page's locale, in the same three languages; an option that names a label
still replaces it in every language. A plugin's server entry picks the wording
and hands its browser components the page's language alone
([PLUGINS.md](PLUGINS.md#what-a-plugin-can-read)).

Every template's own wording follows the page's language: Classic
(`messages.ts`), Refract and the shop templates Bottega, Atelier and Tavola
(`copy.ts`), Stack, Pond and Ticket Club (`data.ts`), as do the shared blog
components (article page, post cards, tag pages, search, heading links) and
the shared media components (gallery, carousel, resume preview, camera). A
template's `labels` option replaces an entry in every language; a label that
places a name or value (Stack's `showPhotos`, `{name}`) takes it as a
`{placeholder}` where the language puts it.

## What the build checks

`npm run content:build` (and every build) merges each translation onto the
profile and checks the result exactly as it checks the profile: the schema,
template and plugin options, links and assets. It fails when:

- a file does not fit the profile (unknown key, changed setting, wrong type);
- a published language misses text, listing each missing address, such as
  `projects[field-notes].description`;
- a translation file names a language that `site.languages` does not list, or
  a listed published language has no file;
- a language's path collides with another language or an address of the site.

The build output ends with one line per language:

```text
Languages: en-US (default); it-IT 100%, 38 worded as in en-US; zh-CN draft 64%, 54 missing.
```

Translation files and posts in other languages are author content, like
`content/blogs/`: they live on the `personal` branch, never on `develop` or
`main`.
