import "server-only";
import { portfolio } from "@/portfolio";
import { CONTENT_BLOCK_KEYS } from "@/portfolio/schema.generated";
import { templateOptions } from "@/portfolio/template.generated";
import type { TemplateContext } from "./contracts";
import { getBlogIndexPosts } from "@/blog";

// Publication fills every content block, so a block is never absent here.
const blocks = Object.fromEntries(
  CONTENT_BLOCK_KEYS.map((key) => [key, portfolio[key]]),
) as TemplateContext["blocks"];

export const templateContext: TemplateContext = {
  site: portfolio.site,
  introduction: portfolio.hero,
  biography: portfolio.about,
  projects: portfolio.projects,
  photography: blocks.photography,
  writing: portfolio.blog,
  features: portfolio.features,
  blocks,
  store: blocks.store,
  closingQuote: blocks.footerBook,
  options: templateOptions,
  capabilities: { writing: getBlogIndexPosts().length > 0 },
};
