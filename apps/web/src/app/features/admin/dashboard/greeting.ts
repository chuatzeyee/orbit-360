import { formatTime } from '../../../shared/ui';
import { HERO } from './dashboard-words';

// The hero's opening words, from the moment the server read the figures and the date it
// gave for product time: never from the device's clock.

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "Good morning, Barnaby Quillfeather", by the hour in product time when the figures were read. */
export function greeting(readAt: string, name: string | null): string {
  const hour = Number.parseInt(formatTime(readAt).slice(0, 2), 10);
  const words = Number.isNaN(hour)
    ? HERO.plain
    : hour < 12
      ? HERO.morning
      : hour < 18
        ? HERO.afternoon
        : HERO.evening;
  return name ? `${words}, ${name}` : words;
}

/** "Friday 27 November 2026" from "2026-11-27", read by its three numbers. */
export function longDate(value: string): string {
  const match = DATE_ONLY.exec(value);
  if (!match) {
    return '';
  }
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${DAYS[weekday]} ${day} ${MONTHS[month - 1] ?? ''} ${year}`;
}
