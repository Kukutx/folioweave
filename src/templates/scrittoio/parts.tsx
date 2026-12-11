import Link from "next/link";
import { legalLabels, legalLine } from "@/lib/legal";
import { fullAddress, hoursText, mapsUrl, weekOf } from "@/lib/places";
import { MobileMenu } from "./mobile-menu";
import styles from "./scrittoio.module.css";
import { external, type Scrittoio, type Location } from "./scrittoio";

/** The bar on every page: the name, the site's sections and the booking link. */
export function Header({ scrittoio }: { scrittoio: Scrittoio }) {
  const { copy } = scrittoio;
  return (
    <header className={styles.header}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <Link
          href={scrittoio.home}
          className={styles.brand}
          aria-label={`${[scrittoio.name, scrittoio.role].filter(Boolean).join(" ")} — ${copy.backToHomeLabel}`}
        >
          <span className={styles.brandName}>{scrittoio.name}</span>
          {scrittoio.role && (
            <>
              {" "}
              <span className={styles.brandRole}>{scrittoio.role}</span>
            </>
          )}
        </Link>
        <nav aria-label={copy.mainNavigation} className={styles.nav}>
          {scrittoio.nav.map((item) => (
            <a key={item.href} href={item.href} className={styles.navLink}>
              {item.label}
            </a>
          ))}
        </nav>
        {scrittoio.reserveHref && (
          <a
            href={scrittoio.reserveHref}
            {...external(scrittoio.reserveHref)}
            className={`${styles.button} ${styles.headerCta}`}
          >
            {copy.bookShort}
          </a>
        )}
        <MobileMenu
          items={scrittoio.nav}
          openLabel={copy.openMenu}
          closeLabel={copy.closeMenu}
          navLabel={copy.mobileNavigation}
        />
      </div>
    </header>
  );
}

export type ContactLink = { href: string; label: string; short: string };

/** Call, chat and email links, in the order a client reaches for them. */
export function contactLinks(scrittoio: Scrittoio): ContactLink[] {
  const chat = scrittoio.whatsapp();
  return [
    scrittoio.phone && {
      href: `tel:${scrittoio.phone}`,
      label: `${scrittoio.copy.call} ${scrittoio.displayPhone}`,
      short: scrittoio.copy.call,
    },
    chat && {
      href: chat,
      label: scrittoio.copy.whatsapp,
      short: scrittoio.copy.whatsapp,
    },
    scrittoio.email && {
      href: `mailto:${scrittoio.email}`,
      label: scrittoio.email,
      short: scrittoio.copy.email,
    },
  ].filter((link): link is ContactLink => Boolean(link));
}

// The year the site was built; a published site is rebuilt at least yearly.
const YEAR = String(new Date().getFullYear());

export function Footer({ scrittoio }: { scrittoio: Scrittoio }) {
  const { copy } = scrittoio;
  const address = scrittoio.primary ? fullAddress(scrittoio.primary) : "";
  const legal = legalLine(scrittoio.store.legal, {
    holder: scrittoio.name,
    copyright: copy.copyright.replace("{year}", YEAR),
    labels: { ...legalLabels(scrittoio.locale), vat: copy.vatLabel },
  });
  return (
    <footer className={styles.footer}>
      <div className={`${styles.container} ${styles.footerGrid}`}>
        <div className={styles.footerBrand}>
          <Link href={scrittoio.home} className={styles.footerName}>
            {scrittoio.name}
          </Link>
          {scrittoio.store.tagline && (
            <p className={styles.footerText}>{scrittoio.store.tagline}</p>
          )}
          {address && <p className={styles.footerText}>{address}</p>}
        </div>
        <div>
          <p className={styles.footerHeading}>{copy.navContact}</p>
          <ul className={styles.footerList}>
            {contactLinks(scrittoio).map((link) => (
              <li key={link.href}>
                <a href={link.href} {...external(link.href)}>
                  {link.label}
                </a>
              </li>
            ))}
            {scrittoio.pec && (
              <li>
                <a href={`mailto:${scrittoio.pec}`}>
                  {copy.pec} {scrittoio.pec}
                </a>
              </li>
            )}
            {scrittoio.links.map((link) => (
              <li key={link.href}>
                <a href={link.href} {...external(link.href)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <nav aria-label={copy.footerNavigation}>
          <p className={styles.footerHeading}>{copy.footerExplore}</p>
          <ul className={styles.footerList}>
            {scrittoio.nav.map((item) => (
              <li key={item.href}>
                <a href={item.href}>{item.label}</a>
              </li>
            ))}
            {scrittoio.actions.map((action) => (
              <li key={action.href}>
                <a href={action.href}>{action.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className={styles.container}>
        <p className={styles.legal}>
          {legal.map((part) => (
            <span key={part}>{part}</span>
          ))}
        </p>
      </div>
    </footer>
  );
}

/** The week from Monday, each day with its openings or "Closed". Without
 * machine-readable hours, the hours as written. */
export function HoursTable({
  location,
  scrittoio,
}: {
  location: Location;
  scrittoio: Scrittoio;
}) {
  const week = weekOf(location, scrittoio.locale);
  if (!week.length) {
    const text = hoursText(location, scrittoio.locale);
    if (!text) return null;
    return (
      <p className={styles.hoursText}>
        {text.split("\n").map((line, index) => (
          <span key={index}>{line}</span>
        ))}
      </p>
    );
  }
  return (
    <dl className={styles.hours}>
      {week.map((row) => (
        <div
          key={row.day}
          className={styles.hoursRow}
          data-closed={row.ranges.length ? undefined : ""}
        >
          <dt>{row.name}</dt>
          <dd>
            {row.ranges.length
              ? row.ranges.map((range) => <span key={range}>{range}</span>)
              : scrittoio.copy.closed}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The week in a few lines, days with the same hours together, such as
 * "Lunedì–venerdì: 09:00–13:00 · 14:30–18:30"; for the opening's card. */
export function HoursSummary({
  location,
  scrittoio,
}: {
  location: Location;
  scrittoio: Scrittoio;
}) {
  const lines = hoursText(location, scrittoio.locale)
    .split("\n")
    .filter(Boolean);
  if (!lines.length) return null;
  // hoursText writes each group's days, then its openings one per line.
  const groups: { days: string; ranges: string[] }[] = [];
  for (const line of lines) {
    if (/^\d/.test(line) && groups.length) groups.at(-1)!.ranges.push(line);
    else groups.push({ days: line, ranges: [] });
  }
  return (
    <dl className={styles.hoursSummary}>
      {groups.map((group) => (
        <div key={group.days}>
          <dt>{group.days}</dt>
          {group.ranges.length > 0 && <dd>{group.ranges.join(" · ")}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** A location's address with directions, or the note that it is on request. */
export function Address({
  location,
  scrittoio,
}: {
  location: Location;
  scrittoio: Scrittoio;
}) {
  const address = fullAddress(location);
  const map = mapsUrl(location);
  return (
    <div className={styles.address}>
      <p>{address || `${location.city} · ${scrittoio.copy.addressPending}`}</p>
      {map && (
        <a href={map} {...external(map)} className={styles.textLink}>
          {scrittoio.copy.directions} ↗
        </a>
      )}
    </div>
  );
}

/** The booking button and every way to get in touch, as one row. */
export function BookingActions({
  scrittoio,
  inverse = false,
}: {
  scrittoio: Scrittoio;
  inverse?: boolean;
}) {
  const primary = inverse ? styles.buttonInverse : styles.button;
  const secondary = inverse
    ? styles.buttonInverseOutline
    : styles.buttonOutline;
  const links = contactLinks(scrittoio).filter(
    (link) => link.href !== scrittoio.reserveHref,
  );
  return (
    <div className={styles.actions}>
      {scrittoio.reserveHref && (
        <a
          href={scrittoio.reserveHref}
          {...external(scrittoio.reserveHref)}
          className={`${primary} ${styles.buttonLarge}`}
        >
          {scrittoio.copy.book}
        </a>
      )}
      {links.map((link) => (
        <a
          key={link.href}
          href={link.href}
          {...external(link.href)}
          className={`${secondary} ${styles.buttonLarge}`}
        >
          {link.label}
        </a>
      ))}
    </div>
  );
}

/** How working with the practice goes, numbered; on the home page and the
 * services page. */
export function Steps({ scrittoio }: { scrittoio: Scrittoio }) {
  if (!scrittoio.steps.length) return null;
  return (
    <section
      id="steps"
      className={`${styles.section} ${styles.stepsSection}`}
      aria-labelledby="steps-title"
    >
      <div className={styles.container}>
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>{scrittoio.copy.stepsEyebrow}</p>
          <h2 id="steps-title" className={styles.sectionTitle}>
            {scrittoio.copy.stepsTitle}
          </h2>
        </div>
        <ol className={styles.steps} data-count={scrittoio.steps.length}>
          {scrittoio.steps.map((step, index) => (
            <li key={`${index}-${step.title}`} className={styles.step}>
              <span className={styles.stepNumber} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              {step.detail && <p className={styles.stepText}>{step.detail}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
