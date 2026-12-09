import { apiFetch } from './api'
import type { UserProfile } from './users'
import type { UserSummary } from './workouts'

/** A coach's invite link (Go: models.Invite). */
export interface Invite {
  code: string
  coachId: string
  createdAt: string
  expiresAt: string
  /** The lifter who used it. Missing until someone does. */
  usedBy?: string
}

export type InviteStatus = 'valid' | 'expired' | 'used'

/** What anyone opening the link can see (Go: models.InviteInfo). */
export interface InviteInfo {
  coach: UserSummary
  status: InviteStatus
  expiresAt: string
}

/** Coach only: makes a new invite link. It expires after 7 days and works once. */
export function createInvite(): Promise<Invite> {
  return apiFetch<Invite>('/api/v1/coach/invites', { method: 'POST' })
}

/** Looks up an invite. Works signed out, so the page can say who sent it. */
export function getInvite(code: string): Promise<InviteInfo> {
  return apiFetch<InviteInfo>(`/api/v1/invites/${encodeURIComponent(code)}`)
}

/** Joins the invite's coach. Returns the updated profile. */
export function acceptInvite(code: string): Promise<UserProfile> {
  return apiFetch<UserProfile>(`/api/v1/invites/${encodeURIComponent(code)}/accept`, { method: 'POST' })
}

/** The full link a coach shares, e.g. https://ironvault.app/invite/abc123. */
export function inviteUrl(code: string): string {
  return `${window.location.origin}/invite/${code}`
}
