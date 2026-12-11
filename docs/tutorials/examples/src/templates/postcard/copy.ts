// The template's own words in each language it speaks. The profile's text
// arrives already translated; only these labels are the template's.
import { pickMessages } from "@/extension/i18n";

const copy = {
  en: { writing: "Writing", contact: "Write to me", minutes: "min read" },
  it: { writing: "Scritti", contact: "Scrivimi", minutes: "min di lettura" },
  zh: { writing: "文章", contact: "给我写信", minutes: "分钟读完" },
};

export const postcardCopy = (locale: string) => pickMessages(copy, locale);
