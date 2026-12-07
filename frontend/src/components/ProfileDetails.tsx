import { formatHeight, formatWeight } from '../lib/profileFields'
import type { UserProfile } from '../lib/users'

/**
 * A read-only view of someone's profile details: their bio, plus a coach's
 * location and certifications, or a trainee's body stats and best lifts.
 * Fields that haven't been filled in are left out.
 */
export function ProfileDetails({ profile }: { profile: UserProfile }) {
  const { units } = profile

  // [label, value] pairs. Blank ones are filtered out below.
  const coachFacts: [string, string | undefined][] = [
    ['Location', profile.location],
    ['Certifications', profile.certifications],
  ]
  const bodyStats: [string, string | undefined][] = [
    ['Height', profile.height ? formatHeight(profile.height, units) : undefined],
    ['Body weight', profile.bodyWeight ? formatWeight(profile.bodyWeight, units) : undefined],
    ['Weight class', profile.weightClass],
  ]
  const bestLifts: [string, string | undefined][] = [
    ['Squat', profile.bestSquat ? formatWeight(profile.bestSquat, units) : undefined],
    ['Bench', profile.bestBench ? formatWeight(profile.bestBench, units) : undefined],
    ['Deadlift', profile.bestDeadlift ? formatWeight(profile.bestDeadlift, units) : undefined],
  ]

  const filled = (facts: [string, string | undefined][]) => facts.filter(([, value]) => value)
  const sections =
    profile.role === 'coach'
      ? [{ title: 'Coaching', facts: filled(coachFacts) }]
      : [
          { title: 'Body stats', facts: filled(bodyStats) },
          { title: 'Best lifts', facts: filled(bestLifts) },
        ]
  const shown = sections.filter((section) => section.facts.length > 0)

  if (!profile.bio && shown.length === 0) {
    return <p className="muted">No profile details yet.</p>
  }

  return (
    <div className="profile-details-view">
      {profile.bio && <p className="profile-bio">{profile.bio}</p>}
      {shown.map((section) => (
        <section key={section.title} aria-label={section.title}>
          <h4>{section.title}</h4>
          <dl className="stat-grid">
            {section.facts.map(([label, value]) => (
              <div key={label} className="stat">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
