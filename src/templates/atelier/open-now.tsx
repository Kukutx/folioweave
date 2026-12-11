"use client";

import { useMinute } from "@/hooks/use-minute";
import {
  statusAt,
  type Entry,
  type StatusLabels,
} from "@/lib/opening-hours/status";
import styles from "./atelier.module.css";

/** "Open now · closes at 23:00": worked out in the visitor's browser against
 * the studio’s own time zone, and shown only once the page is interactive. */
export function OpenNow({
  entries,
  timeZone,
  locale,
  country,
  labels,
}: {
  entries: Entry[];
  timeZone: string;
  locale: string;
  country?: string;
  labels: StatusLabels;
}) {
  const minute = useMinute();
  const status =
    minute === null
      ? null
      : statusAt(minute, entries, timeZone, locale, country, labels);
  // until the page is interactive an invisible badge holds its line, so the
  // real one does not push what follows down (hidden without JavaScript)
  if (minute === null)
    return (
      <p className={styles.status} data-pending="" aria-hidden="true">
        {"\u00a0"}
      </p>
    );
  if (!status) return null;
  return (
    <p className={styles.status} data-open={status.open ? "" : undefined}>
      <span aria-hidden="true" className={styles.statusDot} />
      {status.text}
    </p>
  );
}
