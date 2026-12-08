import { useState, type FormEvent } from 'react'
import { copyWeek } from '../lib/exercises'

interface CopyWeekPanelProps {
  blockId: string
  /** The week to copy from. */
  week: number
  /** How many weeks the block has. */
  totalWeeks: number
  onClose: () => void
}

/**
 * Lets a coach copy this week's program into other weeks of the block, so
 * they don't have to type the same exercises again.
 */
export function CopyWeekPanel({ blockId, week, totalWeeks, onClose }: CopyWeekPanelProps) {
  // Every other week of the block, e.g. [1, 3, 4] when copying week 2.
  const otherWeeks = Array.from({ length: totalWeeks }, (_, i) => i + 1).filter((w) => w !== week)

  // Start with every LATER week ticked: copying week 1 forward is the usual case.
  const [chosen, setChosen] = useState<number[]>(otherWeeks.filter((w) => w > week))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function toggle(w: number) {
    setChosen((current) => (current.includes(w) ? current.filter((x) => x !== w) : [...current, w].sort((a, b) => a - b)))
    setMessage('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setMessage('')
    if (chosen.length === 0) return setError('Choose at least one week.')

    const names = chosen.join(', ')
    const sure = window.confirm(
      `Copy week ${week} to week ${names}? This replaces the exercises already planned in those weeks, ` +
        'including any sets the lifter logged for them.',
    )
    if (!sure) return

    setSaving(true)
    try {
      await copyWeek(blockId, week, chosen)
      setMessage(`Copied to week ${names}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not copy the week')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="upload-panel copy-week-panel" onSubmit={handleSubmit} noValidate>
      <h3>Copy week {week}’s program</h3>
      <fieldset className="week-checkboxes">
        <legend className="muted small-text">Copy to:</legend>
        {otherWeeks.map((w) => (
          <label key={w}>
            <input type="checkbox" checked={chosen.includes(w)} onChange={() => toggle(w)} />
            Week {w}
          </label>
        ))}
      </fieldset>
      <p className="muted small-text">
        This replaces the program in the weeks you choose. Videos and notes aren’t changed.
      </p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="button-row">
        {message && (
          <span role="status" className="done">
            ✓ {message}
          </span>
        )}
        <button type="button" className="secondary" onClick={onClose} disabled={saving}>
          Close
        </button>
        <button type="submit" disabled={saving}>
          {saving ? 'Copying…' : 'Copy'}
        </button>
      </div>
    </form>
  )
}
