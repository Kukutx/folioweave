import type { StoreView } from "@/core/contracts";
import { siteLanguage } from "@/lib/site-language";

/** The business's registration details from the store block. */
export type Legal = NonNullable<StoreView["legal"]>;

export type LegalLabels = { vat: string; cin: string; cir: string };

/** How each language names the registration numbers. A template that lets
 * authors rename them passes its own words instead. */
export const LEGAL_LABELS: Record<
  ReturnType<typeof siteLanguage>,
  LegalLabels
> = {
  it: { vat: "P.IVA", cin: "CIN", cir: "CIR" },
  en: { vat: "VAT no.", cin: "CIN", cir: "CIR" },
  zh: { vat: "增值税号", cin: "CIN 编码", cir: "CIR 编码" },
};

export const legalLabels = (locale: string) =>
  LEGAL_LABELS[siteLanguage(locale)];

/** The codes Italian accommodation shows wherever it is advertised (CIN,
 * and CIR where the region has one), each with its label. */
export function registrationCodes(
  legal: Legal | undefined,
  labels: Pick<LegalLabels, "cin" | "cir">,
) {
  return [
    legal?.cin && { label: labels.cin, code: legal.cin },
    legal?.cir && { label: labels.cir, code: legal.cir },
  ].filter((entry): entry is { label: string; code: string } => Boolean(entry));
}

/** The line at the foot of every page, one part per fact: the copyright
 * with the registered name (the site name without one), the VAT number,
 * further registration details and the accommodation codes. */
export function legalLine(
  legal: Legal | undefined,
  {
    holder,
    copyright,
    labels,
  }: { holder: string; copyright: string; labels: LegalLabels },
) {
  return [
    `${copyright} ${legal?.name || holder}`,
    legal?.vat && `${labels.vat} ${legal.vat}`,
    legal?.registry,
    ...registrationCodes(legal, labels).map(
      ({ label, code }) => `${label} ${code}`,
    ),
  ].filter((part): part is string => Boolean(part));
}
