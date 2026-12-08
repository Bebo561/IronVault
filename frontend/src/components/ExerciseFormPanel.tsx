import { useState, type FormEvent } from 'react'
import { checkExerciseForm } from '../lib/exerciseFormat'
import type { ExerciseForm, LoadUnit } from '../lib/exercises'

interface ExerciseFormPanelProps {
  /** The values to start with (when editing). Leave out for a new exercise. */
  initial?: ExerciseForm
  /** The button text, e.g. "Add exercise" or "Save changes". */
  submitLabel: string
  /** Saves the exercise. If it throws, the error is shown in the form. */
  onSubmit: (form: ExerciseForm) => Promise<void>
  onCancel: () => void
}

/** Turns an optional number input into a number ("" counts as 0). */
function toNumber(text: string): number {
  return text.trim() === '' ? 0 : Number(text)
}

/** Shows 0 as an empty box, so optional fields start blank. */
function toText(n: number | undefined): string {
  return n ? String(n) : ''
}

/** The form a coach fills in to add or edit one exercise on a training day. */
export function ExerciseFormPanel({ initial, submitLabel, onSubmit, onCancel }: ExerciseFormPanelProps) {
  const [name, setName] = useState(initial?.name ?? '')
  // Number inputs are kept as text while typing, then turned into numbers on save.
  const [sets, setSets] = useState(String(initial?.sets ?? 3))
  const [reps, setReps] = useState(String(initial?.reps ?? 5))
  const [load, setLoad] = useState(toText(initial?.load))
  const [loadUnit, setLoadUnit] = useState<LoadUnit>(initial?.loadUnit ?? 'kg')
  const [targetRpe, setTargetRpe] = useState(toText(initial?.targetRpe))
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    const form: ExerciseForm = {
      name: name.trim(),
      sets: Number(sets),
      reps: Number(reps),
      load: toNumber(load),
      loadUnit,
      targetRpe: toNumber(targetRpe),
      notes: notes.trim(),
    }
    const problem = checkExerciseForm(form)
    if (problem) return setError(problem)

    setSaving(true)
    try {
      await onSubmit(form)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the exercise')
      setSaving(false)
    }
  }

  return (
    <form className="upload-panel exercise-form" onSubmit={handleSubmit} noValidate>
      <label>
        Exercise
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Back squat" />
      </label>
      <div className="form-row">
        <label>
          Sets
          <input type="number" min={1} max={20} value={sets} onChange={(e) => setSets(e.target.value)} />
        </label>
        <label>
          Reps
          <input type="number" min={1} max={100} value={reps} onChange={(e) => setReps(e.target.value)} />
        </label>
        <label>
          Target RPE
          <input
            type="number"
            min={5}
            max={10}
            step={0.5}
            value={targetRpe}
            onChange={(e) => setTargetRpe(e.target.value)}
            placeholder="Optional"
          />
        </label>
      </div>
      <div className="form-row load-row">
        <label>
          Load
          <input
            type="number"
            min={0}
            step={0.5}
            value={load}
            onChange={(e) => setLoad(e.target.value)}
            placeholder="Optional"
          />
        </label>
        <label>
          Unit
          <select value={loadUnit} onChange={(e) => setLoadUnit(e.target.value as LoadUnit)}>
            <option value="kg">kg</option>
            <option value="lb">lb</option>
            <option value="%">% of max</option>
          </select>
        </label>
      </div>
      <label>
        Notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder="Cues, tempo, rest… (optional)"
        />
      </label>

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
