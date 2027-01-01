// Weekdays as the profile writes them (`openingHours[].days`) and the wording
// helpers every reader of opening hours shares: store templates, their client
// status line and the booking plugin. No React and no profile import, so a
// client component can take it without pulling in the configuration.
export const DAYS = ["mo", "tu", "we", "th", "fr", "sa", "su"] as const;
export type Day = (typeof DAYS)[number];

/** One opening of a location: these days, from `opens` to `closes`, in the
 * site's time zone. A `closes` before `opens` is past midnight, on the next
 * day; one equal to `opens` runs to midnight. */
export type OpeningEntry = {
  days: readonly Day[];
  opens: string;
  closes: string;
};

/** schema.org day names, Monday first, for structured data. */
export const SCHEMA_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** A weekday's name in the site language; Monday 1 January 2024 anchors the week. */
export function dayName(
  day: Day,
  locale: string,
  width: "long" | "short" = "long",
) {
  return new Intl.DateTimeFormat(locale, {
    weekday: width,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, 0, 1 + DAYS.indexOf(day))));
}

/** Fills `{key}` placeholders; an unknown key stays as written. */
export function fill(text: string, values: Record<string, string>) {
  return text.replace(
    /\{(\w+)\}/g,
    (match, key: string) => values[key] ?? match,
  );
}

/** "HH:MM" as minutes after midnight. */
export function minutesOf(time: string) {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

/** Minutes after midnight as "HH:MM". */
export function timeOf(minutes: number) {
  const hours = Math.floor(minutes / 60) % 24;
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** A day's openings in order, as minute ranges from its midnight; one that
 * closes the next day ends past 24 × 60. */
export function openingsOn(entries: readonly OpeningEntry[], day: Day) {
  return entries
    .filter((entry) => entry.days.includes(day))
    .map((entry) => {
      const opens = minutesOf(entry.opens);
      const closes = minutesOf(entry.closes);
      const midnight = 24 * 60;
      return {
        entry,
        opens,
        closes:
          closes > opens
            ? closes
            : closes === opens
              ? midnight
              : midnight + closes,
      };
    })
    .sort((a, b) => a.opens - b.opens);
}

/** What can be open during a day, from its midnight: the openings of the day
 * before that run past it (they start below zero), then the day's own. */
export function openingsAround(
  entries: readonly OpeningEntry[],
  day: Day,
  nightBefore = true,
) {
  const before = DAYS[(DAYS.indexOf(day) + 6) % 7];
  const spill = nightBefore
    ? openingsOn(entries, before)
        .filter((slot) => slot.closes > 24 * 60)
        .map(({ entry, opens, closes }) => ({
          entry,
          opens: opens - 24 * 60,
          closes: closes - 24 * 60,
        }))
    : [];
  return [...spill, ...openingsOn(entries, day)];
}
