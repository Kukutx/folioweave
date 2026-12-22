"use client";

import { useMinute } from "@/hooks/use-minute";
import styles from "./bottega.module.css";
import {
  statusAt,
  type Entry,
  type StatusLabels,
} from "@/lib/opening-hours/status";

export type { StatusLabels } from "@/lib/opening-hours/status";

/** "Open now · closes at 13:00": worked out in the visitor's browser against
 * the shop's own time zone, and shown only once the page is interactive. */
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
  // until the page is interactive, and on days with nothing to say (a public
  // holiday), an invisible badge holds its line, so what follows never moves
  // when the time is worked out (hidden without JavaScript)
  if (!status)
    return (
      <p className={styles.status} data-pending="" aria-hidden="true">
        {"\u00a0"}
      </p>
    );
  return (
    <p className={styles.status}>
      <span
        aria-hidden="true"
        className={status.open ? styles.statusOpen : styles.statusClosed}
      />
      {status.text}
    </p>
  );
}
