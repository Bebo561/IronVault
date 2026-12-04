/**
 * Formats "2027-01-04T00:00:00Z" as "Jan 4, 2027".
 * We use UTC because dates are saved in UTC; otherwise people in other time
 * zones could see the day before.
 */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** Formats two dates as a range, e.g. "Jan 4 – Jan 10, 2027". */
export function formatDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  return `${start} – ${formatDate(endIso)}`
}

/** "1 video", "3 videos" */
export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}
