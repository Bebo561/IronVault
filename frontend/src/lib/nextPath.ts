/**
 * The sign-in and sign-up pages accept "?next=/somewhere" so they can send
 * people back where they came from (for example an invite link) afterwards.
 *
 * nextPath returns that path, or "/" if it's missing or unsafe. Only paths on
 * this site are allowed: "/invite/abc" is fine, but "https://evil.example",
 * "//evil.example" and "/\evil.example" are not, so nobody can make a link that
 * signs you in and then sends you to another website.
 */
export function nextPath(search: URLSearchParams): string {
  const next = search.get('next') ?? ''
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return '/'
  }
  return next
}

/** Adds "?next=..." to a page link, unless next is just "/". */
export function withNext(path: string, next: string): string {
  return next === '/' ? path : `${path}?next=${encodeURIComponent(next)}`
}
