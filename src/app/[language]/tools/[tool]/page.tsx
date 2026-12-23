import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exportableParams } from "@/lib/static-params.mjs";
import { createRouteMetadata } from "@/config/seo";
import { getTemplateContext } from "@/core/template-context";
import { coreMessages } from "@/i18n/messages";
import { pluginOptions } from "@/i18n/server";
import { PluginBoundary } from "@/core/plugin-boundary";
import { pluginContext } from "@/core/plugin-context";
import { pluginPages } from "@/site/plugin-pages.generated";

// Only pages of enabled plugins exist; publication follows the plugin selection.
export const dynamicParams = false;

export function generateStaticParams() {
  return exportableParams(
    pluginPages.map((page) => ({ tool: page.path })),
    "tool",
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const page = pluginPages.find((item) => item.path === tool);
  if (!page) return {};
  const context = await getTemplateContext();
  return createRouteMetadata({
    title: `${page.title} | ${context.site.identity.name}`,
    description: page.description ?? page.title,
    path: page.href,
    language: context.language,
  });
}

export default async function PluginPageRoute({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const page = pluginPages.find((item) => item.path === tool);
  if (!page) notFound();
  const { Page } = page;
  const { language } = await getTemplateContext();
  const { partFailed: failed, retry } = coreMessages(language.locale);
  return (
    <PluginBoundary key={page.id} words={{ failed, retry }}>
      <Page
        options={pluginOptions(page.id, language.locale, page.options)}
        context={pluginContext(language)}
      />
    </PluginBoundary>
  );
}
