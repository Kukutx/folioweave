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
