import type { PluginPageProps } from "@/extension";
import { emojiCutCopy } from "./copy";
import { EmojiCutPage } from "./emojicut-page";
import type { EmojiCutOptions } from "./options.generated";

/** /tools/emojicut: the EmojiCut sticker printer, in the page's language. */
export default function EmojiCutPluginPage({
  options,
  context,
}: PluginPageProps<EmojiCutOptions>) {
  return <EmojiCutPage options={options} copy={emojiCutCopy(context.locale)} />;
}
