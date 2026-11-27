/**
 * One set of ranges for every place a setting or spec value is entered:
 * the in-app editors and the Excel upload both read them from here.
 */
import type { AreaKey, Settings } from '../data/types'

export interface RuleDef {
  key: keyof Settings
  area: AreaKey
  label: string
  unit: string
  min?: number
  max?: number
  /** values must be a multiple of this: 1 means whole numbers only */
  step?: number
  date?: boolean
  meaning: string
}

export const RULES: RuleDef[] = [
  { key: 'tolMm', area: 'rules', label: 'Exact match tolerance', unit: 'mm', min: 0, max: 10, step: 1, meaning: 'A size within this many mm of a standard counts as the standard.' },
  { key: 'nearPct', area: 'rules', label: 'Close-to-standard range', unit: '%', min: 1, max: 30, step: 1, meaning: 'Within this % of a standard, the requester is offered a switch.' },
  { key: 'maxOptionDiffs', area: 'rules', label: 'Option differences allowed for a switch', unit: 'count', min: 0, max: 3, step: 1, meaning: 'How many materials or options may differ and still offer a switch.' },
  { key: 'newArtworkWeeks', area: 'urgency', label: 'New artwork adds', unit: 'weeks', min: 0, max: 8, step: 0.5, meaning: 'Extra time for proofs and tooling when the artwork is new.' },
  { key: 'tightBufferDays', area: 'urgency', label: 'Tight if buffer is under', unit: 'days', min: 0, max: 60, step: 1, meaning: 'Spare days after earliest delivery below which a request is Tight.' },
  { key: 'slaDays', area: 'service', label: 'Quote response time', unit: 'working days', min: 1, max: 15, step: 1, meaning: 'How fast procurement promises to quote off-menu requests.' },
  { key: 'minutesPerQuote', area: 'service', label: 'Time per manual quote', unit: 'minutes', min: 5, max: 240, step: 1, meaning: 'Used to measure procurement time spent quoting.' },
  { key: 'baselineHours', area: 'service', label: 'Quoting time before Keyline', unit: 'hours per week', min: 1, max: 80, step: 0.5, meaning: 'The starting point the dashboard compares against.' },
  { key: 'targetReductionPct', area: 'targets', label: 'Target reduction in quoting time', unit: '%', min: 1, max: 95, step: 1, meaning: 'The [X]% in the objective.' },
  { key: 'targetDate', area: 'targets', label: 'Target date', unit: 'date', date: true, meaning: 'The [date] in the objective.' },
]

export const RULE = Object.fromEntries(RULES.map((r) => [r.key, r])) as Record<keyof Settings, RuleDef>

/** ranges for values that live on specs and suppliers */
export const LIMITS = {
  productionWeeks: { min: 0.5, max: 40, step: 0.5 },
  freightWeeks: { min: 0, max: 26, step: 0.5 },
  gsm: { min: 10, max: 200 },
}

const isMultiple = (n: number, step: number) => Math.abs(n / step - Math.round(n / step)) < 1e-9

const validISO = (v: string) => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return false
  const [y, mo, d] = [+m[1], +m[2], +m[3]]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

const withUnit = (unit: string) => (unit === 'count' ? '' : unit === '%' ? '%' : ` ${unit}`)
export const rangeText = (def: Pick<RuleDef, 'min' | 'max' | 'unit'>) => `${def.min}–${def.max}${withUnit(def.unit)}`

/** why a setting value isn't allowed, or null when it is */
export function ruleError(def: RuleDef, v: unknown): string | null {
  if (def.date) return typeof v === 'string' && validISO(v) ? null : `${def.label}: pick a date.`
  const n = typeof v === 'number' ? v : NaN
  if (!Number.isFinite(n)) return `${def.label} needs a number.`
  if ((def.min !== undefined && n < def.min) || (def.max !== undefined && n > def.max)) return `${def.label}: ${n} is outside the allowed range (${rangeText(def)}).`
  if (def.step && !isMultiple(n, def.step)) return def.step === 1 ? `${def.label}: use a whole number, not ${n}.` : `${def.label}: use steps of ${def.step}, not ${n}.`
  return null
}

/** a human summary of changed settings, e.g. "Quote response time 2 → 3 working days" */
export function settingsDiff(before: Settings, after: Partial<Settings>): string[] {
  return RULES.filter((r) => r.key in after && after[r.key] !== before[r.key]).map((r) => `${r.label} ${before[r.key]} → ${after[r.key]}${r.date ? '' : withUnit(r.unit)}`)
}
