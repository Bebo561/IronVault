import { useState, type FormEvent } from 'react'
import { formatNumber, formatPrescription, isValidRpe, LIFT_NAMES, logUnitFor } from '../lib/exerciseFormat'
import { logSets, type Exercise, type SetLog } from '../lib/exercises'
import type { PersonalRecord } from '../lib/progress'
import type { Units } from '../lib/users'

interface ExerciseCardProps {
  exercise: Exercise
  /** Its position on the day (1, 2, 3, ...). */
  number: number
  /** The lifter's kg/lb setting from their profile. */
  profileUnits?: Units
  /** Called with the saved exercise after the lifter saves their sets. */
  onSaved: (exercise: Exercise) => void
}

/** One set row while the lifter is typing. Numbers are kept as text until saving. */
interface SetRow {
  weight: string
  reps: string
  rpe: string
  done: boolean
}

/**
 * The rows to start with: what the lifter logged before, or else the coach's
 * plan (the planned load and reps) so they only need to tick "Done".
 */
function startingRows(ex: Exercise): SetRow[] {
  const plannedWeight = ex.loadUnit !== '%' && ex.load > 0 ? formatNumber(ex.load) : ''
  const rows: SetRow[] = []
  for (let set = 1; set <= ex.sets; set++) {
    const logged = ex.logged?.find((s) => s.set === set)
    rows.push(
      logged
        ? {
            weight: formatNumber(logged.weight),
            reps: String(logged.reps),
            rpe: logged.rpe ? formatNumber(logged.rpe) : '',
            done: logged.done,
          }
        : { weight: plannedWeight, reps: String(ex.reps), rpe: '', done: false },
    )
  }
  return rows
}

/** Turns the rows into sets for the backend, or returns an error message. */
function rowsToSets(rows: SetRow[]): SetLog[] | string {
  const sets: SetLog[] = []
  for (const [i, row] of rows.entries()) {
    const weight = row.weight.trim() === '' ? 0 : Number(row.weight)
    const reps = row.reps.trim() === '' ? 0 : Number(row.reps)
    const rpe = row.rpe.trim() === '' ? 0 : Number(row.rpe)
    if (Number.isNaN(weight) || weight < 0 || weight > 1500) return `Set ${i + 1}: weight must be between 0 and 1500.`
    if (!Number.isInteger(reps) || reps < 0 || reps > 100) return `Set ${i + 1}: reps must be a whole number up to 100.`
    if (Number.isNaN(rpe) || !isValidRpe(rpe)) return `Set ${i + 1}: RPE must be between 5 and 10, in steps of 0.5.`
    sets.push({ set: i + 1, weight, reps, rpe, done: row.done })
  }
  return sets
}

/**
 * One exercise on the lifter's day page: what the coach planned, and a row
 * for each set where the lifter fills in what they actually did.
 */
export function ExerciseCard({ exercise, number, profileUnits, onSaved }: ExerciseCardProps) {
  const unit = logUnitFor(exercise, profileUnits)
  const [rows, setRows] = useState(() => startingRows(exercise))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  // New best lifts from the last save, shown as a "New PR!" badge.
  const [newPRs, setNewPRs] = useState<PersonalRecord[]>([])

  /** Changes one field of one row. */
  function updateRow(index: number, change: Partial<SetRow>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)))
    setMessage('')
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setError('')
    setMessage('')
    setNewPRs([])
    const sets = rowsToSets(rows)
    if (typeof sets === 'string') return setError(sets)

    setSaving(true)
    try {
      const result = await logSets(exercise.id, unit, sets)
      onSaved(result.exercise)
      setNewPRs(result.newPRs)
      setMessage('Sets saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your sets')
    } finally {
      setSaving(false)
    }
  }

  const doneCount = rows.filter((r) => r.done).length

  return (
    <li className="exercise-item">
      <div className="exercise-head">
        <span className="exercise-number">{number}</span>
        <div className="exercise-title">
          <h4>{exercise.name}</h4>
          <span className="exercise-rx">{formatPrescription(exercise)}</span>
        </div>
        <span className={doneCount > 0 ? 'done' : 'muted'}>
          {doneCount}/{exercise.sets} sets
        </span>
      </div>
      {exercise.notes && <p className="exercise-notes">{exercise.notes}</p>}

      <form onSubmit={handleSave} noValidate>
        <div className="set-table" role="group" aria-label={`${exercise.name} sets`}>
          <div className="set-row set-header" aria-hidden="true">
            <span>Set</span>
            <span>Weight ({unit})</span>
            <span>Reps</span>
            <span>RPE</span>
            <span>Done</span>
          </div>
          {rows.map((row, i) => {
            const label = `Set ${i + 1}`
            return (
              <div key={i} className={row.done ? 'set-row set-done' : 'set-row'}>
                <span className="set-number">{i + 1}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  aria-label={`${label} weight`}
                  value={row.weight}
                  onChange={(e) => updateRow(i, { weight: e.target.value })}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  aria-label={`${label} reps`}
                  value={row.reps}
                  onChange={(e) => updateRow(i, { reps: e.target.value })}
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min={5}
                  max={10}
                  step={0.5}
                  aria-label={`${label} RPE`}
                  placeholder="–"
                  value={row.rpe}
                  onChange={(e) => updateRow(i, { rpe: e.target.value })}
                />
                <input
                  type="checkbox"
                  aria-label={`${label} done`}
                  checked={row.done}
                  onChange={(e) => updateRow(i, { done: e.target.checked })}
                />
              </div>
            )
          })}
        </div>

        {newPRs.map((pr) => (
          <p key={pr.lift} className="pr-badge">
            🏆 New PR! {LIFT_NAMES[pr.lift]} {formatNumber(pr.weight)} {pr.units}
            {pr.previous > 0 && (
              <span className="muted">
                {' '}
                (was {formatNumber(pr.previous)} {pr.units})
              </span>
            )}
          </p>
        ))}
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
          <button type="submit" className="secondary" disabled={saving}>
            {saving ? 'Saving…' : 'Save sets'}
          </button>
        </div>
      </form>
    </li>
  )
}
