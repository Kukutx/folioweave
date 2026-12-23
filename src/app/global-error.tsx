"use client";

import { usePathname } from "next/navigation";
import { ErrorView } from "@/components/system/error-view";
import { coreMessages } from "@/i18n/messages";
import { splitPathname } from "@/i18n/site";
import "./globals.css";

/** The root layout failed, so this page brings its own document. */
export default function GlobalError({ retry }: { retry: () => void }) {
  const { language } = splitPathname(usePathname() ?? "/");
  return (
    <html
      lang={language.locale}
      {...(language.dir === "rtl" ? { dir: language.dir } : {})}
    >
      <body>
        <title>{coreMessages(language.locale).errorPageTitle}</title>
        <ErrorView retry={retry} />
      </body>
    </html>
  );
}
