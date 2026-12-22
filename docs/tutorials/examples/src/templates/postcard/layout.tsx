import Link from "next/link";
import type { CSSProperties } from "react";
import type { TemplateModule } from "@/extension";
import { localizeHref } from "@/extension/i18n";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const Layout: TemplateModule["Layout"] = ({ children, context, slots }) => {
  const copy = postcardCopy(context.language.locale);
  // Options arrive validated against the manifest's optionsSchema.
  const accent = String(context.options.accent ?? "#145a73");
  return (
    <div
      className={styles.site}
      style={{ "--postcard-accent": accent } as CSSProperties}
    >
      {slots.top}
      <header className={styles.header}>
        <Link href={localizeHref("/", context.language)}>
          {context.site.identity.name}
        </Link>
        {context.capabilities.writing && (
          <Link href={localizeHref("/blogs", context.language)}>
            {copy.writing}
          </Link>
        )}
        {slots.languages}
      </header>
      {children}
      <footer className={styles.footer}>{slots.footer}</footer>
      {slots.floating}
    </div>
  );
};
export default Layout;
