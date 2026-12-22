import { faqPage, type Faq } from "@/lib/business-data";
import { serializeJsonLd } from "@/lib/json-ld";

/** The template's class names for each part; the markup is the same in
 * every store template, the look is the template's own. */
export type FaqClasses = {
  section: string;
  container: string;
  head: string;
  title: string;
  list: string;
  item: string;
};

/** The store's questions (`store.faqs`), each opening to its answer, and the
 * same questions as schema.org FAQPage data. */
export function FaqSection({
  faqs = [],
  title,
  classes,
}: {
  faqs?: readonly Faq[];
  title: string;
  classes: FaqClasses;
}) {
  if (!faqs.length) return null;
  return (
    <section id="faq" className={classes.section} aria-labelledby="faq-title">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqPage(faqs)) }}
      />
      <div className={classes.container}>
        <div className={classes.head}>
          <h2 id="faq-title" className={classes.title}>
            {title}
          </h2>
        </div>
        <div className={classes.list}>
          {faqs.map((item) => (
            <details key={item.question} className={classes.item}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
