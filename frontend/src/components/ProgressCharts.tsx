import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatShortDate } from '../lib/dates'
import { formatNumber } from '../lib/exerciseFormat'
import type { LiftProgress, VolumePoint, WeekCompletion } from '../lib/progress'
import type { Units } from '../lib/users'

// The charts on the progress page, drawn with Recharts (https://recharts.org).
// Each chart sits in a ResponsiveContainer, which makes it as wide as its box.

// Chart colors, matching the theme in index.css.
const RED = '#dc2626'
const GRID = '#3f3f46'
const TEXT = '#a1a1aa'
const PLANNED = '#52525b'

/** Settings shared by every x and y axis. */
const axisProps = {
  stroke: TEXT,
  tick: { fill: TEXT, fontSize: 12 },
  tickLine: false,
}

/** The box shown when hovering (or tapping) a point. */
function TooltipBox({ lines }: { lines: string[] }) {
  return (
    <div className="chart-tooltip">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}

/** A line of estimated 1-rep max over time, for one lift. */
export function E1rmChart({ lift, units }: { lift: LiftProgress; units: Units }) {
  const data = lift.points.map((p) => ({ ...p, label: formatShortDate(p.date) }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} />
          {/* "dataMin - 5" leaves a little space below the lowest point. */}
          <YAxis {...axisProps} width={48} domain={['dataMin - 5', 'dataMax + 5']} allowDecimals={false} />
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !point) return null
              return (
                <TooltipBox
                  lines={[
                    `${point.label} · Week ${point.week}, day ${point.day}`,
                    `${formatNumber(point.weight)} ${units} × ${point.reps}`,
                    `e1RM ${formatNumber(point.e1rm)} ${units}`,
                  ]}
                />
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="e1rm"
            name="Estimated 1RM"
            stroke={RED}
            strokeWidth={3}
            dot={{ r: 4, fill: RED }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Bars of total weight lifted (weight × reps) each week. */
export function VolumeChart({ points, units }: { points: VolumePoint[]; units: Units }) {
  const data = points.map((p) => ({ ...p, label: formatShortDate(p.weekStart) }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={56} />
          <Tooltip
            cursor={{ fill: 'rgb(255 255 255 / 0.05)' }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !point) return null
              return (
                <TooltipBox
                  lines={[`Week of ${point.label}`, `${Math.round(point.volume).toLocaleString()} ${units} lifted`]}
                />
              )
            }}
          />
          <Bar dataKey="volume" name="Volume" fill={RED} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Side-by-side bars of exercises planned vs done, for each recent week. */
export function PlannedVsDoneChart({ weeks }: { weeks: WeekCompletion[] }) {
  const data = weeks.map((w) => ({ ...w, label: `W${w.week}` }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={32} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgb(255 255 255 / 0.05)' }}
            content={({ active, payload }) => {
              const week = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !week) return null
              return (
                <TooltipBox
                  lines={[`${week.blockTitle} · Week ${week.week}`, `${week.done} of ${week.planned} exercises done`]}
                />
              )
            }}
          />
          <Legend wrapperStyle={{ color: TEXT, fontSize: 13 }} />
          <Bar dataKey="planned" name="Planned" fill={PLANNED} radius={[4, 4, 0, 0]} />
          <Bar dataKey="done" name="Done" fill={RED} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
