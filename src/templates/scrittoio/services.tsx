import { notFound } from "next/navigation";
import type { TemplateContext, TemplatePageModule } from "@/extension";
import { BookingActions, Steps } from "./parts";
import styles from "./scrittoio.module.css";
import { scrittoioOf } from "./scrittoio";

export function describe(context: TemplateContext) {
  const scrittoio = scrittoioOf(context);
  const services = scrittoio.store.services;
  return {
    title: services?.title ?? scrittoio.copy.servicesPageEyebrow,
    description: services?.intro,
  };
}

/** Every service, area by area, with its fee and how working together goes.
 * Published only with a services block. */
const ServicesPage: TemplatePageModule["default"] = ({ context }) => {
  const scrittoio = scrittoioOf(context);
  const services = scrittoio.store.services;
  if (!services) notFound();
  const { copy } = scrittoio;
  return (
    <main id="content" className={styles.servicesPage}>
      <header className={`${styles.container} ${styles.pageHead}`}>
        <p className={styles.eyebrow}>{copy.servicesPageEyebrow}</p>
        <h1 className={styles.pageTitle}>{services.title}</h1>
        {services.intro && <p className={styles.lead}>{services.intro}</p>}
        <BookingActions scrittoio={scrittoio} />
      </header>

      {services.groups.length > 1 && (
        <nav aria-label={copy.servicesPageEyebrow} className={styles.groupNav}>
          <ul className={styles.container}>
            {services.groups.map((group) => (
              <li key={group.id}>
                <a href={`#${group.id}`}>{group.name}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className={`${styles.container} ${styles.priceGroups}`}>
        {services.groups.map((group, index) => (
          <section
            key={group.id}
            id={group.id}
            className={styles.priceGroup}
            aria-labelledby={`title-${group.id}`}
          >
            <span className={styles.groupNumber} aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className={styles.groupHead}>
              <h2 id={`title-${group.id}`} className={styles.groupTitle}>
                {group.name}
              </h2>
              {group.summary && (
                <p className={styles.groupSummary}>{group.summary}</p>
              )}
            </div>
            <dl className={styles.priceList}>
              {group.items.map((item, itemIndex) => (
                <div
                  key={`${itemIndex}-${item.name}`}
                  className={styles.priceRow}
                >
                  <dt>
                    {item.name}
                    {item.note && (
                      <span className={styles.itemNote}>{item.note}</span>
                    )}
                  </dt>
                  <dd>{item.price}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {services.note && <p className={styles.priceNote}>{services.note}</p>}
      </div>

      <Steps scrittoio={scrittoio} />
    </main>
  );
};
export default ServicesPage;
