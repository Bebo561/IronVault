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

/** Formats a moment like "Jan 4, 3:05 PM" in the viewer's own time zone (for comments). */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Turns "2027-01-04T00:00:00Z" into "2027-01-04", the format date inputs use. */
export function toDateInputValue(iso: string): string {
  return iso.slice(0, 10)
}

/** Formats "2027-01-04T00:00:00Z" as "Jan 4" (for chart labels). */
export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
