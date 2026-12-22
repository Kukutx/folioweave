import Link from "next/link";
import type { TemplateModule } from "@/extension";
import { contactLinks } from "./parts";
import styles from "./scrittoio.module.css";
import { scrittoioOf, external } from "./scrittoio";

const NotFound: NonNullable<TemplateModule["NotFound"]> = ({ context }) => {
  const scrittoio = scrittoioOf(context);
  const { copy } = scrittoio;
  const contact = contactLinks(scrittoio).find(
    (link) => !link.href.startsWith("mailto:"),
  );
  return (
    <main id="content" className={`${styles.container} ${styles.notFound}`}>
      <p className={styles.eyebrow}>{copy.notFoundEyebrow}</p>
      <h1 className={styles.pageTitle}>{copy.notFoundTitle}</h1>
      <p className={styles.lead}>{copy.notFoundText}</p>
      <div className={styles.actions}>
        <Link
          href={scrittoio.home}
          className={`${styles.button} ${styles.buttonLarge}`}
        >
          {copy.notFoundHome}
        </Link>
        {scrittoio.servicesHref && (
          <Link
            href={scrittoio.servicesHref}
            className={`${styles.buttonOutline} ${styles.buttonLarge}`}
          >
            {copy.allServices}
          </Link>
        )}
        {contact && (
          <a
            href={contact.href}
            {...external(contact.href)}
            className={`${styles.buttonOutline} ${styles.buttonLarge}`}
          >
            {contact.label}
          </a>
        )}
      </div>
    </main>
  );
};
export default NotFound;
