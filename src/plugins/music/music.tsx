import type { PluginProps } from "@/extension";
import { musicCopy } from "./copy";
import MusicPlayer from "./player";
import type { MusicOptions } from "./types";

/** Rendered on the server: the player gets the page's wording alone, so no
 * other language reaches the browser. */
export default function Music({ options, context }: PluginProps<MusicOptions>) {
  return <MusicPlayer options={options} text={musicCopy(context.locale)} />;
}
