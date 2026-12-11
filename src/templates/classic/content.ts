import "server-only";
import type { TemplateContext } from "@/core/contracts";
import { profileFor } from "@/i18n/server";
import { contactOf } from "@/portfolio/contact";
import { resolveNavigation } from "@/portfolio/publication-policy.mjs";
import { mediaMessages } from "@/components/media/messages";
import { classicMessages } from "./messages";

/**
 * What Classic's home page shows, in the page's language: the author's text
 * from the template context and Classic's own wording. Built on the server
 * and handed to the client sections through `ClassicContentProvider`, so the
 * browser receives one language and the sections import no profile module.
 * Settings that every language shares (features, assets, the time zone) come
 * along, so the client needs nothing else.
 */
export function classicContent(context: TemplateContext) {
  const { site, introduction, biography, photography, features } = context;
  const resume = site.resume;
  return {
    locale: context.language.locale,
    /** The language's home address: `/` or `/it`. */
    home: context.language.default ? "/" : `/${context.language.path}`,
    features,
    identity: site.identity,
    location: site.location,
    contact: contactOf(site),
    socialLinks: site.socialLinks,
    assets: site.assets,
    navigation: resolveNavigation(site.navigation, features),
    resume: features.resume && resume ? resume : null,
    greetings: introduction.greetings,
    roleLine: introduction.roleLine,
    summary: introduction.summary,
    portraits: introduction.portraits,
    story: biography.story,
    timeline: biography.timeline,
    galleryImages: biography.galleryImages,
    photographyIntro: photography.intro,
    photographs: photography.images,
    projects: context.projects.filter((project) => project.enabled),
    closingQuote: context.closingQuote,
    interlude: profileFor(context.language).interlude,
    messages: classicMessages(context.language.locale),
    media: mediaMessages(context.language.locale),
  };
}

export type ClassicContent = ReturnType<typeof classicContent>;
