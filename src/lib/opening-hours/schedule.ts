// Bookable dates and times derived from opening hours: what a booking form
// offers. Pure and time-zone aware, so the client form and the tests share it.
import {
  addDays,
  isHoliday,
  isoDate,
  wallClock,
  type CalendarDate,
} from "./calendar";
import { openingsAround, timeOf, type OpeningEntry } from "./days";

export type ScheduleRules = {
  /** Minutes between offered times, such as 15 or 30. */
  interval: number;
  /** Minutes the visit lasts at least: the last time offered ends by closing. */
  duration: number;
  /** Minutes of notice the business needs before a booked time. */
  notice: number;
  /** How many days ahead, today included, can be booked. */
  horizon: number;
  /** ISO dates on which nothing can be booked, such as holidays or closures. */
  closedDates?: readonly string[];
  /** Whether the country's public holidays close the business. */
  closedOnHolidays?: boolean;
};

export type BookableDay = { date: CalendarDate; iso: string; times: string[] };

/** The times offered on one date: every `interval` from each opening, up to
 * the last that still leaves `duration` before closing, and none sooner than
 * `notice` minutes after `now` when the date is today. Times after midnight
 * of an opening that started the day before belong to this date, unless that
 * day was closed (`nightBefore`). */
export function timesOn(
  entries: readonly OpeningEntry[],
  date: CalendarDate,
  rules: Pick<ScheduleRules, "interval" | "duration" | "notice">,
  earliest = -Infinity,
  nightBefore = true,
) {
  const times: string[] = [];
  for (const slot of openingsAround(entries, date.weekday, nightBefore))
    for (
      let minute = slot.opens;
      minute + rules.duration <= slot.closes;
      minute += rules.interval
    )
      if (minute >= Math.max(0, earliest) && minute < 24 * 60)
        times.push(timeOf(minute));
  return [...new Set(times)];
}

/** The days that can be booked, from today in the business's time zone up to
 * the horizon, each with its times. Days without a time are left out. */
export function bookableDays(
  entries: readonly OpeningEntry[],
  rules: ScheduleRules,
  timeZone: string,
  country: string | undefined,
  now: Date,
): BookableDay[] {
  const clock = wallClock(now, timeZone);
  if (!clock || rules.interval <= 0) return [];
  const closed = new Set(rules.closedDates ?? []);
  const shut = (date: CalendarDate) =>
    closed.has(isoDate(date)) ||
    Boolean(
      rules.closedOnHolidays &&
        isHoliday(country, date.year, date.month, date.day),
    );
  const days: BookableDay[] = [];
  for (let ahead = 0; ahead < rules.horizon; ahead++) {
    const date = addDays(clock.date, ahead);
    const iso = isoDate(date);
    if (shut(date)) continue;
    // Notice can reach past midnight: later days start that much later too.
    const earliest = clock.minute + rules.notice - ahead * 24 * 60;
    const times = timesOn(
      entries,
      date,
      rules,
      earliest,
      !shut(addDays(date, -1)),
    );
    if (times.length) days.push({ date, iso, times });
  }
  return days;
}
