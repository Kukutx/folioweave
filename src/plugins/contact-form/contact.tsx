import type { PluginProps } from "@/extension";
import ContactSection from "./contact-section";
import { contactWords } from "./copy";
import type { ContactFormOptions } from "./options.generated";

/** Rendered on the server: the form gets the page's wording alone, so no
 * other language reaches the browser. */
export default function Contact(props: PluginProps<ContactFormOptions>) {
  const words = contactWords(props.context.locale, props.options.copy);
  return <ContactSection {...props} words={words} />;
}
