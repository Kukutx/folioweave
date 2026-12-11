import type { PluginProps } from "@/extension";
import Banner from "./banner";
import { consentCopy } from "./copy";
import type { ConsentOptions } from "./options.generated";

/** Rendered on the server: the banner gets the page's wording alone, so no
 * other language reaches the browser. */
export default function Consent(props: PluginProps<ConsentOptions>) {
  const text = consentCopy(props.context.locale, props.options.copy);
  return <Banner {...props} text={text} />;
}
