# Tutorial: write a plugin

This tutorial builds **Share link**, a plugin that puts a link under each
article: it opens the device's share menu, or copies the article's address
where there is none. It covers the plugin contract: the manifest, options and
their generated type, the slot, the context a plugin reads, the split between
server and browser code, and the checks. The finished code is in
[`examples/src/plugins/share-link/`](examples/src/plugins/share-link/), and
CI installs, builds and serves it with the [template tutorial](template.md)'s
Postcard on every change (`npm run qa:tutorial`).

Work on a feature branch from `develop`, as for a template: plugins are
shared code and reach sites through a release.

## 1. The manifest

Create `src/plugins/share-link/manifest.json`:

```json file=src/plugins/share-link/manifest.json
{
  "id": "share-link",
  "name": "Share link",
  "description": "A link under each article that shares it through the device's share menu, or copies its address.",
  "version": "1.0.0",
  "apiVersion": 1,
  "entry": "share-link.tsx",
  "slots": ["article.after"],
  "generateOptions": true,
  "optionsSchema": {
    "title": "ShareLinkOptions",
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "label": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40,
        "description": "The link's text; “Share this article” in the page's language when omitted."
      }
    }
  }
}
```

- `entry` is the component the core renders; `slots` the places it can
  appear. `article.after` is the space under an article. A plugin mounts in
  the first slot its manifest lists, and the author can pick another of them
  with `plugins.<id>.slot` in `site.json`; a template that does not offer the
  chosen slot refuses the plugin when the site is built.
- `optionsSchema` validates what the author writes under
  `plugins.share-link.options`. Its `title` names the TypeScript type that
  `generateOptions` produces.
- A plugin in a site-wide slot (`site.floating`, `site.footer`, `site.top`)
  also declares a `budget` in gzip bytes, which the bundle checks hold it to
  ([PLUGINS.md](../PLUGINS.md)). `translations` can give the name and
  description in other languages for Studio's list.

## 2. Generate the options type

```bash
npm run plugins:generate
```

This writes the options type and their defaults from the schema. Commit it;
`npm run lint` fails when it no longer matches the manifest.

```ts file=src/plugins/share-link/options.generated.ts
// Generated from manifest.json by scripts/plugin-contracts.mjs. Do not edit.

export interface ShareLinkOptions {
  /**
   * The link's text; “Share this article” in the page's language when omitted.
   */
  label?: string;
}

export const optionDefaults = {} satisfies Partial<ShareLinkOptions>;
```

## 3. The component

The entry runs on the server. It receives the validated `options` and a
`context`: the page's `locale`, public site facts in `site`, and in
`article.after` the `article` with its title and address.

```tsx file=src/plugins/share-link/share-link.tsx
import type { PluginProps } from "@/extension";
import { pickMessages } from "@/extension/i18n";
import type { ShareLinkOptions } from "./options.generated";
import { ShareButton } from "./share-button";

// Picked here, on the server: the browser receives one language's words.
const copy = {
  en: { share: "Share this article", copied: "Link copied" },
  it: { share: "Condividi l'articolo", copied: "Link copiato" },
  zh: { share: "分享这篇文章", copied: "链接已复制" },
};

export default function ShareLink({
  options,
  context,
}: PluginProps<ShareLinkOptions>) {
  // article.after receives the article; elsewhere there is nothing to share.
  if (!context.article) return null;
  const words = pickMessages(copy, context.locale);
  return (
    <ShareButton
      href={context.article.href}
      title={context.article.title}
      label={options.label ?? words.share}
      copied={words.copied}
    />
  );
}
```

The words are picked here, with `pickMessages`, so the browser receives one
language's strings instead of every dictionary. An author can still set their
own `label`; translation files translate plugin options like the rest of the
profile ([LANGUAGES.md](../LANGUAGES.md)).

## 4. The part that runs in the browser

Sharing needs the browser, so it lives in a client component of its own:

```tsx file=src/plugins/share-link/share-button.tsx
"use client";

import { useState } from "react";
import { trackEvent } from "@/extension/analytics";
import styles from "./share-link.module.css";

type Props = { href: string; title: string; label: string; copied: string };

/** A link to the article that, with JavaScript, opens the device's share
 * menu or copies the address. Without JavaScript it stays a plain link the
 * visitor can copy. */
export function ShareButton({ href, title, label, copied }: Props) {
  const [message, setMessage] = useState("");

  async function share() {
    const url = new URL(href, window.location.href).href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        trackEvent("share", { method: "menu" });
        return;
      } catch (error) {
        // The visitor closed the menu; any other refusal falls back to a copy.
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      }
    }
    // Cleared first, so a second copy is announced again.
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      setMessage(copied);
      trackEvent("share", { method: "copy" });
    } catch {
      // No clipboard here (a page served without HTTPS) or the copy was
      // refused: show the address, for the visitor to copy by hand.
      setMessage(url);
    }
  }

  return (
    <p className={styles.share}>
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          void share();
        }}
      >
        {label}
      </a>
      <span role="status">{message}</span>
    </p>
  );
}
```

- It starts as a plain link to the article, which works and can be copied
  without JavaScript; the script then adds the share menu or the copy.
- When the share menu is missing or fails for another reason than the
  visitor closing it, the address is copied; where the browser cannot copy
  either (a page without HTTPS), the address is shown to copy by hand.
- `role="status"` announces "Link copied" to screen readers, again on every
  copy, since the message is cleared first.
- `trackEvent` from `@/extension/analytics` reports the share to whichever
  analytics plugin the site enables, once the visitor allows statistics, and
  goes nowhere otherwise. It never carries what a visitor typed.

```css file=src/plugins/share-link/share-link.module.css
.share {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: baseline;
  margin: 2rem 0;
}

/* An address shown to copy by hand breaks anywhere rather than overflow. */
.share [role="status"] {
  overflow-wrap: anywhere;
}
```

## 5. Try it

The link shows under articles, and the example profile has none. Put one in
`content/blogs/` first, since the preview reads articles when it starts, and
delete it before you commit: articles belong to sites, not to the framework.

```bash
cp qa/fixtures/smoke-article.md content/blogs/
```

Enable the plugin in a profile merged into a preview, so `site.json` stays as
it is. Save this as `share.json`:

```json
{ "plugins": { "share-link": { "enabled": true } } }
```

```bash
npm run preview:template -- classic --profile demo --merge share.json
```

Open the article at `/blogs/smoke-article`. Any template that offers
`article.after` works, Postcard from the template tutorial included.

## 6. Check it

```bash
npm run lint            # imports, boundaries and the generated options type
npx tsc --noEmit
npm run content:test    # manifests, options and slots of every plugin
```

`npm run lint` refuses imports from `src/core/`: plugins use `@/extension`
for types and `@/extension/<module>` for the client services
([EXTENSION-API.md](../EXTENSION-API.md)). A setting that names a secret
does not belong in options: everything in `site.json` is public.

## 7. Ship it

Describe the plugin in a new release note under `changelog.d/`
([changelog.d/README.md](../../changelog.d/README.md)) and add a section to
[PLUGINS.md](../PLUGINS.md) describing the options, then open a pull request
into `develop`. After the next release, a site turns it on with
`npm run folio -- plugin enable share-link` or in Studio.
