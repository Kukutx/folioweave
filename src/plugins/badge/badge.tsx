import type { PluginProps } from "@/extension";
import { badgeCopy } from "./copy";
import type { BadgeOptions } from "./options.generated";
import BadgeTrigger from "./trigger";

/** Rendered on the server: the badge gets the page's wording alone, so no
 * other language reaches the browser. */
export default function Badge({ options, context }: PluginProps<BadgeOptions>) {
  return (
    <BadgeTrigger
      options={options}
      text={badgeCopy(context.locale, options.copy)}
    />
  );
}
