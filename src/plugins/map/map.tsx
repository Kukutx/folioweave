import type { PluginProps } from "@/extension";
import { mapCopy } from "./copy";
import MapSection from "./map-section";
import type { MapOptions } from "./options.generated";

/** Rendered on the server: the section gets the page's wording alone, so no
 * other language reaches the browser. */
export default function MapPlugin(props: PluginProps<MapOptions>) {
  const text = mapCopy(props.context.locale, props.options.copy);
  return <MapSection {...props} text={text} />;
}
