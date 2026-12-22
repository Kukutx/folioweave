import type { PluginProps } from "@/extension";
import CommentsProvider from "./comments-provider";
import { commentWords } from "./copy";
import type { CommentsOptions } from "./options.generated";

/** Rendered on the server: the comments get the page's wording alone, so no
 * other language reaches the browser. */
export default function Comments(props: PluginProps<CommentsOptions>) {
  if (!props.context.article) return null;
  const words = commentWords(props.context.locale, props.options.lang);
  return <CommentsProvider {...props} words={words} />;
}
