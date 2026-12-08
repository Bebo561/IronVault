import { useState } from 'react'
import { formatPrescription, formatSet } from '../lib/exerciseFormat'
import {
  createExercise,
  deleteExercise,
  moveExercise,
  updateExercise,
  type Exercise,
  type ExerciseForm,
} from '../lib/exercises'
import type { Units } from '../lib/users'
import { ExerciseCard } from './ExerciseCard'
import { ExerciseFormPanel } from './ExerciseFormPanel'

interface ProgramSectionProps {
  exercises: Exercise[]
  isCoach: boolean
  blockId: string
  week: number
  day: number
  /** The lifter's kg/lb setting (used when they log sets). */
  profileUnits?: Units
  /** Called with the day's new list of exercises after any change. */
  onChange: (exercises: Exercise[]) => void
}

/** The values of an exercise that the coach's form edits. */
function toForm(ex: Exercise): ExerciseForm {
  return {
    name: ex.name,
    sets: ex.sets,
    reps: ex.reps,
    load: ex.load,
    loadUnit: ex.loadUnit,
    targetRpe: ex.targetRpe,
    notes: ex.notes,
  }
}

/**
 * The "Program" part of a day page. Coaches plan the exercises (add, edit,
 * reorder, delete) and see what the lifter logged. Lifters see the plan and
 * log each set.
 */
export function ProgramSection({ exercises, isCoach, blockId, week, day, profileUnits, onChange }: ProgramSectionProps) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Replaces one exercise in the list. */
  function replace(updated: Exercise) {
    onChange(exercises.map((ex) => (ex.id === updated.id ? updated : ex)))
  }

  async function handleAdd(form: ExerciseForm) {
    const created = await createExercise(blockId, week, day, form)
    onChange([...exercises, created])
    setAdding(false)
  }

  async function handleEdit(id: string, form: ExerciseForm) {
    replace(await updateExercise(id, form))
    setEditingId('')
  }

  /** Runs a quick action (move or delete), showing any error above the list. */
  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  function handleMove(id: string, direction: 'up' | 'down') {
    return run(async () => onChange(await moveExercise(id, direction)))
  }

  function handleDelete(ex: Exercise) {
    const warning = ex.logged?.length ? ' The lifter has logged sets for it, and those will be deleted too.' : ''
    if (!window.confirm(`Delete "${ex.name}"?${warning}`)) return
    return run(async () => {
      await deleteExercise(ex.id)
      onChange(exercises.filter((e) => e.id !== ex.id))
    })
  }

  return (
    <section className="program" aria-label="Program">
      <div className="page-title-row spread">
        <h3>Program</h3>
        {isCoach && !adding && (
          <button type="button" className="secondary" onClick={() => setAdding(true)}>
            ＋ Add exercise
          </button>
        )}
      </div>

      {adding && <ExerciseFormPanel submitLabel="Add exercise" onSubmit={handleAdd} onCancel={() => setAdding(false)} />}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {exercises.length === 0 ? (
        <p className="muted">
          {isCoach ? 'Nothing planned yet. Add the first exercise.' : 'Your coach hasn’t planned this day yet.'}
        </p>
      ) : (
        <ol className="exercise-list">
          {exercises.map((ex, i) => {
            if (!isCoach) {
              return <ExerciseCard key={ex.id} exercise={ex} number={i + 1} profileUnits={profileUnits} onSaved={replace} />
            }
            if (ex.id === editingId) {
              return (
                <li key={ex.id} className="exercise-item">
                  <ExerciseFormPanel
                    initial={toForm(ex)}
                    submitLabel="Save changes"
                    onSubmit={(form) => handleEdit(ex.id, form)}
                    onCancel={() => setEditingId('')}
                  />
                </li>
              )
            }
            return (
              <li key={ex.id} className="exercise-item">
                <div className="exercise-head">
                  <span className="exercise-number">{i + 1}</span>
                  <div className="exercise-title">
                    <h4>{ex.name}</h4>
                    <span className="exercise-rx">{formatPrescription(ex)}</span>
                  </div>
                  <div className="exercise-actions">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${ex.name} up`}
                      disabled={busy || i === 0}
                      onClick={() => handleMove(ex.id, 'up')}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${ex.name} down`}
                      disabled={busy || i === exercises.length - 1}
                      onClick={() => handleMove(ex.id, 'down')}
                    >
                      ↓
                    </button>
                    <button type="button" className="link-button" onClick={() => setEditingId(ex.id)} disabled={busy}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="link-button danger-link"
                      onClick={() => handleDelete(ex)}
                      disabled={busy}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {ex.notes && <p className="exercise-notes">{ex.notes}</p>}
                <LoggedSets exercise={ex} />
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** What the lifter logged for an exercise, for the coach to read. */
function LoggedSets({ exercise }: { exercise: Exercise }) {
  const logged = exercise.logged ?? []
  if (logged.length === 0) return <p className="muted small">Not logged yet.</p>

  return (
    <ul className="logged-sets" aria-label={`${exercise.name} logged sets`}>
      {logged.map((s) => (
        <li key={s.set} className={s.done ? 'done' : 'muted'}>
          Set {s.set}: {formatSet(s, exercise.loggedUnit)} {s.done ? '✓' : '(not done)'}
        </li>
      ))}
    </ul>
  )
}
