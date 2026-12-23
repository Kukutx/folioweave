import Image from "next/image";
import Link from "next/link";
import { FaqSection } from "@/components/business/faq-section";
import { ReviewsSection } from "@/components/business/reviews-section";
import type { TemplateModule } from "@/extension";
import { OpenNow } from "./open-now";
import {
  Address,
  BookingActions,
  HoursSummary,
  HoursTable,
  Steps,
} from "./parts";
import styles from "./scrittoio.module.css";
import {
  external,
  initials,
  plainText,
  scrittoioOf,
  type Location,
  type Scrittoio,
} from "./scrittoio";

function Status({
  location,
  scrittoio,
}: {
  location: Location;
  scrittoio: Scrittoio;
}) {
  if (!location.openingHours?.length) return null;
  return (
    <OpenNow
      entries={location.openingHours}
      timeZone={scrittoio.timeZone}
      locale={scrittoio.locale}
      country={location.country}
      labels={scrittoio.copy}
    />
  );
}

/** Without a picture, the opening's second column is the practice's card:
 * where it is, whether it is open, how to reach it and its hours. */
function HeroCard({
  location,
  scrittoio,
}: {
  location: Location;
  scrittoio: Scrittoio;
}) {
  const phone = location.phone ?? scrittoio.phone;
  return (
    <aside className={styles.heroCard} aria-label={scrittoio.copy.visitTitle}>
      <p className={styles.heroCardName}>{location.name}</p>
      <Status location={location} scrittoio={scrittoio} />
      <Address location={location} scrittoio={scrittoio} />
      {phone && (
        <a href={`tel:${phone}`} className={styles.heroCardPhone}>
          {location.phone ?? scrittoio.displayPhone}
        </a>
      )}
      <HoursSummary location={location} scrittoio={scrittoio} />
    </aside>
  );
}

function Hero({
  scrittoio,
  summary,
}: {
  scrittoio: Scrittoio;
  summary: string;
}) {
  const image = scrittoio.options.heroImage;
  // The header already names the kind of practice; the opening says where.
  const eyebrow = scrittoio.primary?.city;
  return (
    <section
      id="home"
      className={styles.hero}
      data-aside={image || scrittoio.primary ? "" : undefined}
    >
      <div className={`${styles.container} ${styles.heroGrid}`}>
        <div className={styles.heroText}>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          <h1 className={styles.heroTitle}>{scrittoio.name}</h1>
          {scrittoio.store.tagline && (
            <p className={styles.heroTagline}>{scrittoio.store.tagline}</p>
          )}
          {summary && <p className={styles.lead}>{summary}</p>}
          {image && scrittoio.primary && (
            <Status location={scrittoio.primary} scrittoio={scrittoio} />
          )}
          <div className={styles.actions}>
            {scrittoio.reserveHref && (
              <a
                href={scrittoio.reserveHref}
                {...external(scrittoio.reserveHref)}
                className={`${styles.button} ${styles.buttonLarge}`}
              >
                {scrittoio.copy.book}
              </a>
            )}
            {scrittoio.servicesHref && (
              <Link
                href={scrittoio.servicesHref}
                className={`${styles.buttonOutline} ${styles.buttonLarge}`}
              >
                {scrittoio.copy.allServices}
              </Link>
            )}
          </div>
        </div>
        {image ? (
          <figure className={styles.heroFigure}>
            <Image
              src={image.src}
              alt={image.alt}
              fill
              unoptimized
              preload
              sizes="(max-width: 900px) 100vw, 42vw"
            />
          </figure>
        ) : (
          scrittoio.primary && (
            <HeroCard location={scrittoio.primary} scrittoio={scrittoio} />
          )
        )}
      </div>
    </section>
  );
}

/** Each area of practice as a card: what it covers and its first services,
 * with the way to the full list. Prices stay on the services page. */
function Services({ scrittoio }: { scrittoio: Scrittoio }) {
  const services = scrittoio.store.services;
  const limit = scrittoio.servicesPreview;
  if (!services || limit === 0) return null;
  return (
    <section
      id="services"
      className={styles.section}
      aria-labelledby="services-title"
    >
      <div className={styles.container}>
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>{scrittoio.copy.servicesEyebrow}</p>
          <h2 id="services-title" className={styles.sectionTitle}>
            {services.cardTitle ?? services.title}
          </h2>
          {(services.cardText ?? services.intro) && (
            <p className={styles.lead}>{services.cardText ?? services.intro}</p>
          )}
        </div>
        <ol className={styles.areas}>
          {services.groups.map((group, index) => (
            <li key={group.id} className={styles.area}>
              <span className={styles.areaNumber} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className={styles.areaName}>
                {scrittoio.servicesHref ? (
                  <Link href={`${scrittoio.servicesHref}#${group.id}`}>
                    {group.name}
                  </Link>
                ) : (
                  group.name
                )}
              </h3>
              {group.summary && (
                <p className={styles.areaSummary}>{group.summary}</p>
              )}
              <ul className={styles.areaItems}>
                {group.items.slice(0, limit).map((item, itemIndex) => (
                  <li key={`${itemIndex}-${item.name}`}>{item.name}</li>
                ))}
                {group.items.length > limit && (
                  <li className={styles.areaMore}>
                    {scrittoio.copy.moreServices}
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ol>
        {scrittoio.servicesHref && (
          <Link
            href={scrittoio.servicesHref}
            className={`${styles.textLink} ${styles.more}`}
          >
            {scrittoio.copy.allServices} →
          </Link>
        )}
      </div>
    </section>
  );
}

/** The professionals, each with role, credentials and a few words. */
function Team({ scrittoio }: { scrittoio: Scrittoio }) {
  if (!scrittoio.team.length) return null;
  // Once anyone has a photo, initials take a photo's place and size.
  const photos = scrittoio.team.some((person) => person.image);
  return (
    <section id="team" className={styles.section} aria-labelledby="team-title">
      <div className={styles.container}>
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>{scrittoio.copy.teamEyebrow}</p>
          <h2 id="team-title" className={styles.sectionTitle}>
            {scrittoio.copy.teamTitle}
          </h2>
        </div>
        <ul className={styles.team}>
          {scrittoio.team.map((person) => (
            <li key={person.name} className={styles.person}>
              {person.image ? (
                <figure className={styles.portrait}>
                  <Image
                    src={person.image.src}
                    alt={person.image.alt}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  />
                </figure>
              ) : (
                <span
                  className={styles.initials}
                  data-portrait={photos ? "" : undefined}
                  aria-hidden="true"
                >
                  {initials(person.name)}
                </span>
              )}
              <div className={styles.personText}>
                <h3 className={styles.personName}>{person.name}</h3>
                {person.role && (
                  <p className={styles.personRole}>{person.role}</p>
                )}
                {person.credentials && (
                  <p className={styles.personCredentials}>
                    {person.credentials}
                  </p>
                )}
                {person.bio && <p className={styles.personBio}>{person.bio}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Clients' words and ratings; left out of health practices' pages unless
 * the author turns them on (see PRACTICES). */
function Quotes({ scrittoio }: { scrittoio: Scrittoio }) {
  return (
    <ReviewsSection
      reviews={scrittoio.reviews}
      ratings={scrittoio.ratings}
      title={scrittoio.copy.quotesEyebrow}
      locale={scrittoio.locale}
      classes={{
        section: `${styles.section} ${styles.quotesSection}`,
        container: styles.container,
        head: styles.sectionHead,
        title: styles.sectionTitle,
        ratings: styles.ratings,
        list: styles.quotes,
        item: styles.quote,
      }}
    />
  );
}

/** Questions that open to their answers, given to search engines as well. */
function Faq({ scrittoio }: { scrittoio: Scrittoio }) {
  return (
    <FaqSection
      faqs={scrittoio.faqs}
      title={scrittoio.copy.faqEyebrow}
      classes={{
        section: styles.section,
        container: `${styles.container} ${styles.faqGrid}`,
        head: styles.sectionHead,
        title: styles.sectionTitle,
        list: styles.faqs,
        item: styles.faq,
      }}
    />
  );
}

function Visit({ scrittoio }: { scrittoio: Scrittoio }) {
  if (!scrittoio.locations.length) return null;
  const { copy } = scrittoio;
  return (
    <section
      id="stores"
      className={`${styles.section} ${styles.visit}`}
      aria-labelledby="stores-title"
    >
      <div className={styles.container}>
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>{copy.visitEyebrow}</p>
          <h2 id="stores-title" className={styles.sectionTitle}>
            {copy.visitTitle}
          </h2>
        </div>
        <div className={styles.places} data-count={scrittoio.locations.length}>
          {scrittoio.locations.map((location) => {
            const phone = location.phone ?? scrittoio.phone;
            return (
              <article key={location.id} className={styles.place}>
                {location.image && (
                  <figure className={styles.placeFigure}>
                    <Image
                      src={location.image}
                      alt={location.imageAlt ?? ""}
                      fill
                      unoptimized
                      sizes="(max-width: 900px) 100vw, 50vw"
                    />
                    {location.imageCredit && (
                      <figcaption className={styles.placeCredit}>
                        {location.imageCredit}
                      </figcaption>
                    )}
                  </figure>
                )}
                <div className={styles.placeBody}>
                  <p className={styles.eyebrow}>{location.city}</p>
                  <h3 className={styles.placeName}>{location.name}</h3>
                  {location.tagline && (
                    <p className={styles.placeTagline}>{location.tagline}</p>
                  )}
                  <Status location={location} scrittoio={scrittoio} />
                  <div className={styles.placeColumns}>
                    <div>
                      <p className={styles.label}>{copy.address}</p>
                      <Address location={location} scrittoio={scrittoio} />
                      {phone && (
                        <>
                          <p className={styles.label}>{copy.phone}</p>
                          <a href={`tel:${phone}`} className={styles.textLink}>
                            {location.phone ?? scrittoio.displayPhone}
                          </a>
                        </>
                      )}
                    </div>
                    <div>
                      <p className={styles.label}>{copy.hours}</p>
                      <HoursTable location={location} scrittoio={scrittoio} />
                    </div>
                  </div>
                  {location.note && (
                    <p className={styles.placeNote}>{location.note}</p>
                  )}
                  {location.links?.length ? (
                    <ul className={styles.inlineLinks}>
                      {location.links.map((link) => (
                        <li key={link.href}>
                          <a
                            href={link.href}
                            {...external(link.href)}
                            className={styles.textLink}
                          >
                            {link.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Contact({ scrittoio }: { scrittoio: Scrittoio }) {
  const { copy } = scrittoio;
  return (
    <section
      id="contact"
      className={styles.contact}
      aria-labelledby="contact-title"
    >
      <div className={`${styles.container} ${styles.contactInner}`}>
        <p className={styles.eyebrow}>{copy.contactEyebrow}</p>
        <h2 id="contact-title" className={styles.contactTitle}>
          {copy.contactTitle}
        </h2>
        <p className={styles.contactText}>{copy.contactText}</p>
        <BookingActions scrittoio={scrittoio} inverse />
        {scrittoio.pec && (
          <p className={styles.contactPec}>
            {copy.pec}{" "}
            <a href={`mailto:${scrittoio.pec}`} className={styles.textLink}>
              {scrittoio.pec}
            </a>
          </p>
        )}
        {scrittoio.links.length > 0 && (
          <div className={styles.follow}>
            <span>{copy.follow}</span>
            <ul className={styles.inlineLinks}>
              {scrittoio.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} {...external(link.href)}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

const Home: TemplateModule["Home"] = ({ context }) => {
  const scrittoio = scrittoioOf(context);
  const summary = plainText(context.introduction.summary ?? []);
  return (
    <main id="content">
      <Hero scrittoio={scrittoio} summary={summary} />
      <Services scrittoio={scrittoio} />
      <Team scrittoio={scrittoio} />
      <Steps scrittoio={scrittoio} />
      <Quotes scrittoio={scrittoio} />
      <Faq scrittoio={scrittoio} />
      <Visit scrittoio={scrittoio} />
      <Contact scrittoio={scrittoio} />
    </main>
  );
};
export default Home;
