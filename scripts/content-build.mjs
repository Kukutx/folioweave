import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import sharp from "sharp";
import {
  requireProfileBlocks,
  resolveExtensions,
  extensionOutputs,
  pluginPageRoutes,
  templatePages,
} from "../src/core/extensions.mjs";
import { withEmbeddedArtwork } from "../src/core/audio-artwork.mjs";
import {
  collectAssets,
  publishedProfile,
  validatePublicationLinks,
  validateContentLinks,
} from "../src/site/content-policy.mjs";
import {
  loadMarkdownBlogPosts,
  normalizeCustomBlogPosts,
  publishedMarkdownBlogPosts,
  publishedCustomBlogPosts,
} from "../src/blog/content-core.mjs";
import { resolvePublishedRoutes } from "../src/site/publication-policy.mjs";
import { taxonomyRoutes } from "../src/blog/taxonomy.mjs";
import { siteLanguages } from "../src/i18n/locales.mjs";

import { prepareContract } from "./generate-profile-contract.mjs";
import {
  describeLanguages,
  loadLanguagePosts,
  prepareLanguages,
  readTranslationSources,
  TRANSLATIONS_DIRECTORY,
} from "./languages.mjs";
import { PROFILE_FILE, PROFILE_OUTPUTS } from "../src/core/profile-files.mjs";
import { commitGeneratedOutputs } from "./atomic-output.mjs";
import { assertProfilePublicationAllowed } from "./profile-boundary.mjs";
import { createProjectContext } from "./project-context.mjs";
import {
  legacyProfileFiles,
  pendingMigrations,
} from "../src/core/migrations.mjs";
import {
  assertProjectLease,
  withProjectWriteLock,
  readOptional,
} from "./project-lock.mjs";
import { isEntry } from "./entry.mjs";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Size and integrity of one asset, with the dimensions and budget of an image. */
async function describeAsset(asset, bytes) {
  const entry = {
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  if (/\.(?:avif|gif|jpe?g|png|webp|svg)$/i.test(asset)) {
    const { width, height, orientation } = await sharp(bytes).metadata();
    if (!width || !height) throw new Error(`Cannot measure image ${asset}`);
    Object.assign(
      entry,
      orientation >= 5 ? { width: height, height: width } : { width, height },
    );
    const budget = asset.startsWith("/portfolio/photography/") ? 2 : 4;
    if (bytes.length > budget * 1024 * 1024)
      throw new Error(`Image exceeds ${budget} MiB: ${asset}`);
  }
  return entry;
}

/**
 * Reads and checks everything a build publishes. `candidate` replaces
 * `site.json`; `translations` replaces the translation files on disk, for a
 * change that rewrites them together with the profile; `languages: false`
 * leaves out the translation files and posts in other languages, which
 * belong to `site.json`'s languages (the demo profile check uses it).
 */
export async function prepareContent(
  root = projectRoot,
  candidate,
  { languages: withLanguages = true, translations } = {},
) {
  root = path.resolve(root);
  const [profileSource, publicationSource, translationSources] =
    await Promise.all([
      readOptional(path.join(root, PROFILE_FILE)),
      readOptional(path.join(root, ".generated/publication.json")),
      translations ?? (withLanguages ? readTranslationSources(root) : {}),
    ]);
  if (profileSource === null && candidate === undefined) {
    const legacy = legacyProfileFiles(root)[0];
    if (legacy)
      throw new Error(
        `${legacy[0]} is now ${legacy[1]}. Run npm run folio -- upgrade to rename it.`,
      );
  }
  const context = await createProjectContext(root);
  const read = async (name) =>
    JSON.parse(await fs.readFile(path.join(root, name), "utf8"));
  const config = candidate ?? JSON.parse(profileSource);
  const { validate } = context;
  // An older profile can fail the core schema or, when a release moved a
  // template or plugin option elsewhere, its options: name the upgrade.
  const olderFormat = (details) => {
    const pending = pendingMigrations(config);
    return pending.length
      ? new Error(
          `The profile uses an older format. Run npm run folio -- upgrade to apply: ${pending.map((item) => item.id).join(", ")}. Details: ${details}`,
        )
      : undefined;
  };
  if (!validate(config))
    throw (
      olderFormat(JSON.stringify(validate.errors)) ??
      new Error(`Invalid site profile: ${JSON.stringify(validate.errors)}`)
    );
  let extensions;
  try {
    extensions = resolveExtensions(config, context.catalog);
  } catch (error) {
    throw olderFormat(error.message) ?? error;
  }
  requireProfileBlocks(config, extensions.template);
  const custom = normalizeCustomBlogPosts([
    ...(await read("src/blog/custom-posts.json")),
  ]);
  const { posts } = loadMarkdownBlogPosts({
    blogsDir: path.join(root, "content/blogs"),
    reservedSlugs: custom.map((post) => post.slug),
  });
  const livePosts = posts.filter((post) => !post.draft);
  const liveCustom = publishedCustomBlogPosts(custom, context.routes);
  // Tag pages exist because posts carry tags; deriving them here also rejects
  // two tags that would collapse into one page.
  const blogRoutes = [
    ...[...livePosts, ...liveCustom].map((post) => post.href),
    ...taxonomyRoutes([...livePosts, ...liveCustom]),
  ];
  const pluginRoutes = [
    ...pluginPageRoutes(extensions),
    ...templatePages(extensions).map((page) => page.href),
  ];
  // Profile and plugin links may point to the template's and plugins' pages,
  // and to what an enabled plugin opens in place (#book, #cookies).
  const linkRoutes = [...blogRoutes, ...pluginRoutes];
  const linkSections = [
    ...extensions.template.sections,
    ...extensions.plugins.flatMap((plugin) =>
      plugin.manifest.action ? [plugin.manifest.action.hash] : [],
    ),
  ];
  validatePublicationLinks(
    config,
    linkRoutes,
    linkSections,
    context.routes,
    context.catalog.blocks,
  );
  const routes = resolvePublishedRoutes({
    blogRoutes,
    pluginRoutes,
    definitions: context.routes,
  });
  // A registered page wins over a template page at the same address.
  for (const page of templatePages(extensions))
    if (context.routes.some((route) => route.path.split("/")[1] === page.path))
      throw new Error(
        `${extensions.template.id}: page path /${page.path} is already a registered route`,
      );
  validateContentLinks(
    livePosts.flatMap((post) => post.bodyLinks),
    routes,
  );
  // Each additional language publishes the profile with its translation file
  // merged in, held to the same checks as the profile itself.
  const publicEntries = await fs
    .readdir(path.join(root, "public"))
    .catch(() => []);
  const languages = prepareLanguages({
    config,
    sources: translationSources,
    schema: context.schema,
    catalog: context.catalog,
    validate,
    check(localized) {
      requireProfileBlocks(
        localized,
        resolveExtensions(localized, context.catalog).template,
      );
      validatePublicationLinks(
        localized,
        linkRoutes,
        linkSections,
        context.routes,
        context.catalog.blocks,
      );
    },
    takenPaths: [
      ...context.routes.map((route) => route.path.split("/")[1]),
      ...templatePages(extensions).map((page) => page.path),
      ...publicEntries.map((entry) => entry.replace(/\.[^.]+$/, "")),
    ],
  });
  for (const warning of languages.warnings) console.warn(warning);
  // Each additional language's own posts (content/blogs/<locale>/): checked
  // like the default language's, published with the language, and listed in
  // the language manifest so links, hreflang and the sitemap find them.
  const languagePosts = withLanguages
    ? await loadLanguagePosts({
        root,
        languages,
        reservedSlugs: custom.map((post) => post.slug),
      })
    : {};
  const translatedPosts = {};
  const languageBlogRoutes = {};
  for (const [locale, entry] of Object.entries(languagePosts)) {
    const live = entry.posts.filter((post) => !post.draft);
    const own = live.length
      ? [
          "/blogs",
          ...live.map((post) => `/blogs/${post.slug}`),
          ...taxonomyRoutes(live),
        ]
      : [];
    const ownRoutes = [...localizedRoutes(routes, extensions), ...own];
    // A post may link to the default language's pages or to its own
    // language's, written with or without the language's prefix.
    validateContentLinks(
      live.flatMap((post) => post.bodyLinks),
      [
        ...routes,
        ...ownRoutes,
        ...ownRoutes.map(
          (route) => `/${entry.language.path}${route === "/" ? "" : route}`,
        ),
      ],
    );
    if (entry.language.draft) continue;
    translatedPosts[locale] = publishedMarkdownBlogPosts(entry.posts);
    languageBlogRoutes[locale] = own;
  }
  const allLanguagePosts = Object.values(languagePosts).flatMap(
    (entry) => entry.posts,
  );
  const translatedPublications = Object.values(languages.translations).map(
    (localized) =>
      publishedProfile(
        localized,
        extensions.template.sections,
        context.catalog.blocks,
      ),
  );
  const blogAssets = (items) =>
    items.flatMap((post) => [
      post.cover,
      ...(post.bodyImages ?? []).map((image) => image.url),
      ...(post.bodyLinks ?? []),
    ]);
  const publication = publishedProfile(
    config,
    extensions.template.sections,
    context.catalog.blocks,
  );
  const authored = collectAssets([
    // Dormant extension settings are retained for switching, and validated only
    // when activated. Ordinary author content (including drafts) still validates.
    { ...config, template: publication.template, plugins: publication.plugins },
    translatedPublications,
    blogAssets(posts),
    blogAssets(custom),
    blogAssets(allLanguagePosts),
  ]);
  const published = collectAssets([
    publication,
    translatedPublications,
    blogAssets(livePosts),
    blogAssets(liveCustom),
    blogAssets(
      Object.values(languagePosts)
        .filter((entry) => !entry.language.draft)
        .flatMap((entry) => entry.posts.filter((post) => !post.draft)),
    ),
  ]);
  const media = {};
  const assets = {};
  for (const asset of [...authored].sort()) {
    const source = path.join(
      root,
      asset.startsWith("/portfolio/") ? "content/assets" : "public",
      asset.slice(1),
    );
    const bytes = await fs.readFile(source).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      throw Object.assign(
        new Error(
          `Referenced asset ${asset} does not exist at ${path.relative(root, source).replaceAll("\\", "/")}.${[config.site.resume?.pdf, config.site.resume?.image].includes(asset) ? " If the resume is generated, run npm run resume:build first." : ""}`,
          { cause: error },
        ),
        { code: "ENOENT" },
      );
    });
    const entry = await describeAsset(asset, bytes);
    if (published.has(asset)) {
      media[asset] = entry;
      if (asset.startsWith("/portfolio/")) assets[asset] = bytes;
    }
  }
  // A plugin item that names a local audio file and no image takes the cover
  // the file itself carries, published beside it and held to the same limits.
  // The author did not write that picture: one that is too large or cannot be
  // read is left out with a notice, and never stops the build.
  for (const plugin of extensions.plugins)
    plugin.options = await withEmbeddedArtwork(
      plugin.manifest,
      plugin.options,
      (asset) => assets[asset],
      async (asset, bytes, audio) => {
        try {
          media[asset] = await describeAsset(asset, bytes);
        } catch (error) {
          console.warn(
            `The cover embedded in ${audio} is not used (${error.message}). Name an image for it in the plugin's options to choose one.`,
          );
          return false;
        }
        assets[asset] = bytes;
        return true;
      },
    );
  return {
    root,
    profileSource,
    publicationSource,
    translationSources,
    languages,
    translatedPublications: Object.fromEntries(
      Object.keys(languages.translations).map((locale, index) => [
        locale,
        translatedPublications[index],
      ]),
    ),
    extensions,
    contract: await prepareContract(root, config, context, extensions),
    config,
    media,
    assets,
    posts: publishedMarkdownBlogPosts(posts),
    translatedPosts,
    languageBlogRoutes,
    customPosts: liveCustom,
    routes,
  };
}

/** The default-language routes every additional language also has. */
function localizedRoutes(routes, extensions) {
  return [
    "/",
    ...templatePages(extensions).map((page) => page.href),
    ...pluginPageRoutes(extensions),
  ].filter((route) => routes.includes(route));
}

/**
 * The published languages and, for each additional one, the routes it has:
 * the home page, the template's and plugins' pages and its own posts.
 * `exclusive` lists the routes only additional languages have (a post written
 * in one language alone), which the default language lacks. Hand-authored
 * pages stay in the default language. Small enough for client code.
 */
export function languageManifest(
  languages,
  routes,
  extensions,
  blogRoutes = {},
) {
  const localized = localizedRoutes(routes, extensions);
  const own = (locale) => [...localized, ...(blogRoutes[locale] ?? [])];
  const exclusive = [
    ...new Set(
      Object.values(blogRoutes)
        .flat()
        .filter((route) => !routes.includes(route)),
    ),
  ].sort();
  return {
    defaultLocale: languages.defaultLocale,
    languages: languages.languages.map(({ locale, path, label, dir }) => ({
      locale,
      path,
      label,
      dir,
    })),
    routes: Object.fromEntries(
      languages.languages
        .filter((language) => !language.default)
        .map((language) => [language.locale, own(language.locale)]),
    ),
    ...(exclusive.length ? { exclusive } : {}),
  };
}

export function generatedOutputs(prepared, root = projectRoot) {
  // Integrity hashes and byte budgets are build-only; clients need geometry only.
  const dimensions = Object.fromEntries(
    Object.entries(prepared.media)
      .filter(([, image]) => image.width && image.height)
      .map(([asset, image]) => [
        asset,
        { width: image.width, height: image.height },
      ]),
  );
  const metadata = `// Generated by content:build. Do not edit.\nexport const mediaManifest: Record<string, { width: number; height: number }> = ${JSON.stringify(dimensions, null, 2)};\n`;
  return [
    ...extensionOutputs(prepared.extensions),
    ...(prepared.contract ?? []).map(([target, contents]) => ({
      target: path.relative(root, target),
      contents,
    })),
    {
      target: "public/portfolio",
      files: Object.keys(prepared.media)
        .filter((asset) => asset.startsWith("/portfolio/"))
        .map((asset) => [
          asset.slice("/portfolio/".length),
          prepared.assets[asset],
        ]),
    },
    { target: PROFILE_OUTPUTS.media, contents: metadata },
    {
      target: PROFILE_OUTPUTS.languages,
      contents: `${JSON.stringify(
        languageManifest(
          prepared.languages ?? siteLanguages(prepared.config),
          prepared.routes,
          prepared.extensions,
          prepared.languageBlogRoutes,
        ),
        null,
        2,
      )}\n`,
    },
    {
      target: PROFILE_OUTPUTS.languageMenu,
      contents:
        (prepared.languages ?? siteLanguages(prepared.config)).languages
          .length > 1
          ? `// Generated by content:build: the site publishes more than one language.\nexport { default } from "@/components/system/language-menu";\n`
          : `// Generated by content:build: one language, so no menu and no client code.\nexport default function LanguageMenu(_props: { label: string }) {\n  void _props;\n  return null;\n}\n`,
    },
    {
      target: PROFILE_OUTPUTS.translations,
      contents: `// Generated by content:build from ${TRANSLATIONS_DIRECTORY}/. Do not edit.\n// The published profile of each additional language; server code only.\nimport 'server-only';\nimport type { SiteProfile } from './schema';\n\nconst translations: Partial<Record<string, SiteProfile>> = ${JSON.stringify(prepared.translatedPublications ?? {}, null, 2)} satisfies Record<string, SiteProfile>;\n\nexport default translations;\n`,
    },
    {
      target: PROFILE_OUTPUTS.posts,
      contents: `// Generated by content:build. Published content only.\nimport type { MarkdownBlogPost } from './types';\nexport const markdownPosts = ${JSON.stringify(prepared.posts, null, 2)} satisfies MarkdownBlogPost[];\n\n// Each additional language's own posts (content/blogs/<locale>/), by locale.\nexport const translatedPosts: Partial<Record<string, MarkdownBlogPost[]>> = ${JSON.stringify(prepared.translatedPosts ?? {}, null, 2)} satisfies Partial<Record<string, MarkdownBlogPost[]>>;\n`,
    },
    {
      target: PROFILE_OUTPUTS.customPosts,
      contents: `// Generated by content:build. Published custom content only.\nimport type { CustomBlogPost } from './types';\nexport const customBlogPosts = ${JSON.stringify(prepared.customPosts, null, 2)} satisfies CustomBlogPost[];\n`,
    },
    {
      target: ".generated/publication.json",
      contents: JSON.stringify(
        {
          revision: createHash("sha256")
            .update(
              JSON.stringify([
                prepared.contract?.map(([, contents]) => contents),
                prepared.translatedPublications ?? {},
                prepared.extensions,
                prepared.posts,
                prepared.translatedPosts ?? {},
                prepared.customPosts,
                prepared.routes,
                prepared.media,
              ]),
            )
            .digest("hex"),
          // What decides the framework files the site publishes
          // (scripts/public-files.mjs).
          template: prepared.extensions.template.id,
          routes: prepared.routes,
          media: prepared.media,
        },
        null,
        2,
      ),
    },
  ];
}

export function assertProjectPublicationAllowed(
  prepared,
  root = projectRoot,
  options,
) {
  assertProfilePublicationAllowed(root, prepared.config, options);
}

export async function publishContent(prepared, root = projectRoot, options) {
  root = path.resolve(root);
  if (prepared.root !== root)
    throw new Error("Prepared content belongs to another project");
  const publish = async (lease) => {
    assertProjectLease(root, lease);
    assertProjectPublicationAllowed(prepared, root, options);
    const verify = async () => {
      const [source, publication, translations] = await Promise.all([
        readOptional(path.join(root, PROFILE_FILE)),
        readOptional(path.join(root, ".generated/publication.json")),
        readTranslationSources(root),
      ]);
      if (
        source !== (options?.profileSource ?? prepared.profileSource) ||
        publication !== prepared.publicationSource ||
        !isDeepStrictEqual(translations, prepared.translationSources)
      )
        throw new Error(
          "Content changed after preparation. Retry with the current source and publication.",
        );
      if (
        source !== null &&
        JSON.stringify(JSON.parse(source)) !== JSON.stringify(prepared.config)
      )
        throw new Error(
          "Prepared configuration does not match the current profile. Use updateProfile to change author configuration.",
        );
    };
    await verify();
    await commitGeneratedOutputs(root, generatedOutputs(prepared, root), {
      beforeCommit: verify,
    });
  };
  return options?.lease
    ? publish(options.lease)
    : withProjectWriteLock(root, publish);
}

export async function checkGeneratedContent(prepared, root = projectRoot) {
  for (const output of generatedOutputs(prepared, root)) {
    if (output.files) {
      const directory = path.join(root, output.target);
      const files = await fs
        .readdir(directory, { recursive: true, withFileTypes: true })
        .catch(() => []);
      const actual = files
        .filter((entry) => entry.isFile())
        .map((entry) =>
          path
            .relative(directory, path.join(entry.parentPath, entry.name))
            .split(path.sep)
            .join("/"),
        )
        .sort();
      const expected = output.files.map(([relative]) => relative).sort();
      if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw new Error("Published asset set is stale. Run content:build.");
      for (const [relative, bytes] of output.files) {
        if (!(await fs.readFile(path.join(directory, relative))).equals(bytes))
          throw new Error(`Stale published asset: ${relative}`);
      }
    } else {
      const actual = await fs
        .readFile(path.join(root, output.target), "utf8")
        .catch(() => "");
      if (
        actual.replaceAll("\r\n", "\n") !==
        output.contents.replaceAll("\r\n", "\n")
      )
        throw new Error(
          `Stale generated file: ${output.target}. Run content:build.`,
        );
    }
  }
}

if (isEntry(import.meta)) {
  const prepared = await prepareContent();
  if (!process.argv.includes("--check")) {
    await publishContent(prepared);
  } else await checkGeneratedContent(prepared);
  console.log(
    `Content ${process.argv.includes("--check") ? "validated" : "built"}: ${prepared.routes.length} routes, ${Object.keys(prepared.media).length} published assets.`,
  );
  if (prepared.languages.report.length)
    console.log(`Languages: ${describeLanguages(prepared.languages)}.`);
}
