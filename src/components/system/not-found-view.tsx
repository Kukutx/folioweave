import Link from "next/link";
import type { TemplateModule } from "@/core/contracts";
import { coreMessages } from "@/i18n/messages";
import { localizeHref } from "@/i18n/site";
import "@/styles/theme.css";
import "@/styles/system-state.css";

/** The core's 404 page, used by templates that do not bring their own. */
const NotFoundView: NonNullable<TemplateModule["NotFound"]> = ({ context }) => {
  const messages = coreMessages(context.language.locale);
  return (
    <main className="system-state-page">
      <section className="system-state-card" aria-labelledby="not-found-title">
        <span className="system-state-code" aria-hidden>
          404
        </span>
        <h1 id="not-found-title" className="system-state-title">
          {messages.notFoundHeading}
        </h1>
        <p className="system-state-copy">{messages.notFoundCopy}</p>
        <div className="system-state-actions">
          <Link
            className="system-state-action"
            href={localizeHref("/", context.language)}
          >
            {messages.backHome}
          </Link>
          <Link
            className="system-state-action system-state-action-secondary"
            href={localizeHref("/#work", context.language)}
          >
            {messages.viewWork}
          </Link>
        </div>
      </section>
    </main>
  );
};
export default NotFoundView;
