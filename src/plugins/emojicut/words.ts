/**
 * Fills the page's words where they are shown. It carries no dictionary, so
 * the browser keeps only the language the server picked (copy.ts).
 */
import { format } from "../../i18n/format.ts";
import type { Copy, Rich } from "./copy";

export { format };

/** How many stickers there are, in the page's language. */
export function countText(copy: Copy, n: number): string {
  return format(n === 1 ? copy.count.one : copy.count.other, { n });
}

/** The prompt that asks the AI for a sheet in the visitor's style, or the default one. */
export function sheetPrompt(copy: Copy, style?: string): string {
  return format(copy.sheetPrompt, {
    style: style?.trim() || copy.defaultStyle,
  });
}

/** Rich text with its placeholders filled, link addresses included. */
export function formatRich(
  value: Rich,
  values: Readonly<Record<string, string>>,
): Rich {
  return value.map((part) =>
    typeof part === "string"
      ? format(part, values)
      : "b" in part
        ? { b: format(part.b, values) }
        : { link: format(part.link, values), href: format(part.href, values) },
  );
}
