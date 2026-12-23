"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { coreMessages } from "@/i18n/messages";
import { localizeHref, splitPathname } from "@/i18n/site";
import "@/styles/theme.css";
import "@/styles/system-state.css";

/**
 * What a visitor sees when a page, or the root layout, fails. Nothing from
 * the server reaches it: the language comes from the address, and the wording
 * from the core dictionary.
 */
export function ErrorView({ retry }: { retry: () => void }) {
  const { language } = splitPathname(usePathname() ?? "/");
  const messages = coreMessages(language.locale);
  return (
    <main className="system-state-page">
      <section className="system-state-card" aria-labelledby="error-title">
        <span className="system-state-code" aria-hidden>
          !
        </span>
        <h1 id="error-title" className="system-state-title">
          {messages.errorTitle}
        </h1>
        <p className="system-state-copy">{messages.errorDescription}</p>
        <div className="system-state-actions">
          <button className="system-state-action" type="button" onClick={retry}>
            {messages.retry}
          </button>
          <Link
            className="system-state-action system-state-action-secondary"
            href={localizeHref("/", language)}
          >
            {messages.backHome}
          </Link>
        </div>
      </section>
    </main>
  );
}
