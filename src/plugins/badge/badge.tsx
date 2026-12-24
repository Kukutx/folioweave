import type { PluginProps } from "@/extension";
import { badgeCopy } from "./copy";
import type { BadgeOptions } from "./options.generated";
import { badgeSettings } from "./settings";
import BadgeTrigger from "./trigger";

/** Rendered on the server: the badge gets the page's wording and the finished
 * settings alone, so no other language or look reaches the browser. */
export default function Badge({ options, context }: PluginProps<BadgeOptions>) {
  return (
    <BadgeTrigger
      settings={badgeSettings(options)}
      text={badgeCopy(context.locale, options.copy, options.cards)}
    />
  );
}
