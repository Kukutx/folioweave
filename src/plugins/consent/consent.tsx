import type { PluginProps } from "@/extension";
import { defaultLanguage, localizeHref, siteLanguages } from "@/i18n/site";
import Banner from "./banner";
import { consentCopy } from "./copy";
import type { ConsentOptions } from "./options.generated";

/** Rendered on the server: the banner gets the page's wording and the policy's
 * address in the page's language alone, so no other language reaches the
 * browser. */
export default function Consent({
  options,
  context,
}: PluginProps<ConsentOptions>) {
  const language =
    siteLanguages.find(({ locale }) => locale === context.locale) ??
    defaultLanguage;
  return (
    <Banner
      options={{
        ...options,
        policyUrl: localizeHref(options.policyUrl, language),
      }}
      context={context}
      text={consentCopy(context.locale, options.copy)}
    />
  );
}
