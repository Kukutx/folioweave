import type { PluginProps } from "@/extension";
import { launcherCopy } from "./copy";
import FanMenu from "./fan-menu";
import type { LauncherOptions } from "./options.generated";

/** Rendered on the server: the menu gets the page's wording alone, so no
 * other language reaches the browser. */
export default function Launcher(props: PluginProps<LauncherOptions>) {
  return <FanMenu {...props} text={launcherCopy(props.context.locale)} />;
}
