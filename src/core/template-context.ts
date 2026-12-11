import "server-only";
import { profile } from "@/site";
import { CONTENT_BLOCK_KEYS } from "@/site/schema.generated";
import { templateOptions } from "@/site/template.generated";
import type { TemplateContext } from "./contracts";
import { getBlogIndexPosts } from "@/blog";

// Publication fills every content block, so a block is never absent here.
const blocks = Object.fromEntries(
  CONTENT_BLOCK_KEYS.map((key) => [key, profile[key]]),
) as TemplateContext["blocks"];

export const templateContext: TemplateContext = {
  site: profile.site,
  introduction: profile.hero,
  biography: profile.about,
  projects: profile.projects,
  photography: blocks.photography,
  writing: profile.blog,
  features: profile.features,
  blocks,
  store: blocks.store,
  closingQuote: blocks.footerBook,
  options: templateOptions,
  capabilities: { writing: getBlogIndexPosts().length > 0 },
};
