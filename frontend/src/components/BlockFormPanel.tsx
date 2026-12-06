import { useState, type FormEvent } from 'react'
import type { BlockForm } from '../lib/coach'

interface BlockFormPanelProps {
  /** The values to start with (when editing). Leave out for a new block. */
  initial?: BlockForm
  /** The button text, e.g. "Create block" or "Save changes". */
  submitLabel: string
  /** Saves the block. If it throws, the error is shown in the form. */
  onSubmit: (form: BlockForm) => Promise<void>
  onCancel: () => void
}

/** Today's date as "YYYY-MM-DD", used as the default start date. */
function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** The form a coach fills in to create or edit a workout block. */
export function BlockFormPanel({ initial, submitLabel, onSubmit, onCancel }: BlockFormPanelProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [startDate, setStartDate] = useState(initial?.startDate ?? today())
  // Number inputs are kept as text while typing, then turned into numbers on save.
  const [weeks, setWeeks] = useState(String(initial?.weeks ?? 4))
  const [daysPerWeek, setDaysPerWeek] = useState(String(initial?.daysPerWeek ?? 4))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    const form: BlockForm = {
      title: title.trim(),
      description: description.trim(),
      startDate,
      weeks: Number(weeks),
      daysPerWeek: Number(daysPerWeek),
    }
    // Quick checks so the coach gets a clear message right away.
    // (The backend checks the same things.)
    if (!form.title) return setError('Please enter a title.')
    if (!Number.isInteger(form.weeks) || form.weeks < 1 || form.weeks > 52) {
      return setError('Weeks must be between 1 and 52.')
    }
    if (!Number.isInteger(form.daysPerWeek) || form.daysPerWeek < 1 || form.daysPerWeek > 7) {
      return setError('Days per week must be between 1 and 7.')
    }

    setSaving(true)
    try {
      await onSubmit(form)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the block')
      setSaving(false)
    }
  }

  return (
    <form className="upload-panel block-form" onSubmit={handleSubmit} noValidate>
      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Strength Block 1" />
      </label>
      <label>
        Description
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="What this block is about (optional)"
        />
      </label>
      <div className="form-row">
        <label>
          Start date
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </label>
        <label>
          Weeks
          <input type="number" min={1} max={52} value={weeks} onChange={(e) => setWeeks(e.target.value)} />
        </label>
        <label>
          Days per week
          <input
            type="number"
            min={1}
            max={7}
            value={daysPerWeek}
            onChange={(e) => setDaysPerWeek(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
