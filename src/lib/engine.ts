import { addBusinessDays, addDays, differenceInCalendarDays, parseISO } from 'date-fns'
import { PACK_BY_ID, isImport } from '../data/catalog'
import type {
  Diff,
  LeadPart,
  MatchResult,
  PriceBand,
  RequestDraft,
  Settings,
  Spec,
  Supplier,
  Ticket,
  Urgency,
} from '../data/types'

/* ── matching ─────────────────────────────────────────── */

interface Scored {
  spec: Spec
  diffs: Diff[]
  score: number
  near: boolean
}

function compare(draft: RequestDraft, spec: Spec, st: Settings): Scored {
  const pt = PACK_BY_ID[draft.packType]
  const diffs: Diff[] = []
  let score = 0
  let near = true

  for (const d of pt.dims) {
    const req = draft.dims[d.key] ?? 0
    const std = spec.dims[d.key] ?? 0
    const delta = req - std
    if (Math.abs(delta) > st.tolMm) {
      diffs.push({
        key: d.key,
        kind: 'dim',
        label: d.label,
        requested: `${req} mm`,
        standard: `${std} mm`,
        fixValue: std,
      })
      const rel = Math.abs(delta) / Math.max(std, 1)
      score += rel * 4
      if (rel > st.nearPct / 100) near = false
    }
  }

  let optMiss = 0
  for (const o of pt.options) {
    const req = draft.opts[o.key]
    const std = spec.opts[o.key]
    if (req !== std) {
      optMiss++
      diffs.push({ key: o.key, kind: 'opt', label: o.label, requested: req ?? '—', standard: std ?? '—', fixValue: std })
      score += 0.45
    }
  }

  if (pt.maxColours > 0 && draft.colours > spec.colours) {
    diffs.push({
      key: 'colours',
      kind: 'colours',
      label: 'Print colours',
      requested: `${draft.colours}`,
      standard: `up to ${spec.colours}`,
      fixValue: spec.colours,
    })
    score += 0.2
    optMiss++
  }

  const moq = minUnits(spec)
  if (draft.qty < moq) {
    diffs.push({
      key: 'qty',
      kind: 'qty',
      label: 'Quantity',
      requested: fmtInt(draft.qty),
      standard: `min ${fmtInt(moq)}`,
      fixValue: moq,
    })
    score += 0.1
  }

  if (optMiss > st.maxOptionDiffs) near = false
  const material = diffs.filter((d) => d.kind !== 'qty').length
  if (material > 3) near = false

  return { spec, diffs, score, near }
}

export function matchRequest(draft: RequestDraft, specs: Spec[], st: Settings): MatchResult {
  const candidates = specs.filter((s) => s.packType === draft.packType)
  if (!candidates.length) return { status: 'custom', diffs: [] }
  const scored = candidates.map((s) => compare(draft, s, st)).sort((a, b) => a.score - b.score)
  const exact = scored.find((x) => x.diffs.length === 0)
  if (exact) return { status: 'standard', spec: exact.spec, diffs: [] }
  // prefer specs used by the requesting BU when scores are close
  const best = scored[0]
  const status = best.near ? 'near' : 'custom'
  return { status, spec: best.spec, diffs: best.diffs }
}

export function applyFixes(draft: RequestDraft, diffs: Diff[]): RequestDraft {
  const next: RequestDraft = { ...draft, dims: { ...draft.dims }, opts: { ...draft.opts } }
  for (const d of diffs) applyFix(next, d)
  return next
}

export function applyFix(draft: RequestDraft, d: Diff) {
  if (d.kind === 'dim') draft.dims[d.key] = d.fixValue as number
  else if (d.kind === 'opt') draft.opts[d.key] = d.fixValue as string
  else if (d.kind === 'colours') draft.colours = d.fixValue as number
  else if (d.kind === 'qty') draft.qty = d.fixValue as number
}

/* ── pricing ──────────────────────────────────────────── */

/** film kg per pack: web = 2 × width + fin seal allowance */
export function kgPerPack(spec: Pick<Spec, 'gsm'>, dims: Record<string, number>) {
  const web = 2 * (dims.w ?? 0) + 30
  const area = (web / 1000) * ((dims.c ?? 0) / 1000)
  return (area * (spec.gsm ?? 38)) / 1000
}

export function minUnits(spec: Spec) {
  const first = spec.bands[0]?.min ?? 0
  if (spec.packType === 'flowwrap') {
    const kg = kgPerPack(spec, spec.dims)
    return Math.ceil(first / kg / 1000) * 1000
  }
  return first
}

export function bandFor(bands: PriceBand[], q: number) {
  let b = bands[0]
  for (const x of bands) if (q >= x.min) b = x
  return b
}

export interface PriceInfo {
  unit: number
  total: number
  tooling: number
  bandIndex: number
  basisQty: number
  basisUnit: 'units' | 'kg'
  next?: { atUnits: number; unit: number; pctLower: number }
  bandsAsUnits: { atUnits: number; unit: number }[]
}

export function priceFor(spec: Spec, qty: number, artwork: 'repeat' | 'new', colours: number, dims = spec.dims): PriceInfo {
  const isKg = spec.packType === 'flowwrap'
  const kgEach = isKg ? kgPerPack(spec, dims) : 0
  const basisQty = isKg ? qty * kgEach : qty
  const band = bandFor(spec.bands, basisQty)
  const bandIndex = spec.bands.indexOf(band)
  const toUnit = (p: number) => (isKg ? p * kgEach : p)
  const unit = toUnit(band.price)
  const tooling =
    artwork === 'new' ? (spec.tooling.flat ?? 0) + (spec.tooling.perColour ?? 0) * Math.max(colours || spec.colours, 1) : 0
  const bandsAsUnits = spec.bands.map((b) => ({
    atUnits: isKg ? Math.ceil(b.min / kgEach / 1000) * 1000 : b.min,
    unit: toUnit(b.price),
  }))
  const nb = bandsAsUnits[bandIndex + 1]
  const next = nb ? { atUnits: nb.atUnits, unit: nb.unit, pctLower: Math.round((1 - nb.unit / unit) * 100) } : undefined
  return {
    unit,
    total: unit * Math.max(qty, 0) + tooling,
    tooling,
    bandIndex,
    basisQty,
    basisUnit: isKg ? 'kg' : 'units',
    next,
    bandsAsUnits,
  }
}

/* ── lead time & urgency ──────────────────────────────── */

export interface LeadInfo {
  weeks: number
  parts: LeadPart[]
  earliest: Date
}

export function leadFor(spec: Spec, supplier: Supplier | undefined, artwork: 'repeat' | 'new', st: Settings, from = new Date()): LeadInfo {
  const parts: LeadInfo['parts'] = []
  if (artwork === 'new') parts.push({ label: 'Artwork & proof', weeks: st.newArtworkWeeks, tone: 'art' })
  parts.push({ label: 'Production', weeks: spec.productionWeeks, tone: 'make' })
  const fw = supplier?.freightWeeks ?? 0.5
  parts.push({ label: isImport(supplier) ? supplier?.route || `Freight from ${supplier?.origin}` : 'Delivery', weeks: fw, tone: 'ship' })
  const weeks = parts.reduce((a, p) => a + p.weeks, 0)
  return { weeks, parts, earliest: addDays(from, Math.round(weeks * 7)) }
}

/** make the parts add up to a quoted total: production absorbs the difference, or every part scales if it can't */
export function fitLead(parts: LeadPart[], total: number): LeadPart[] {
  const sum = parts.reduce((a, p) => a + p.weeks, 0)
  if (Math.abs(sum - total) < 1e-9) return parts.map((p) => ({ ...p }))
  const make = parts.find((p) => p.tone === 'make')
  if (make && make.weeks + (total - sum) >= 0.5) return parts.map((p) => (p === make ? { ...p, weeks: +(p.weeks + total - sum).toFixed(2) } : { ...p }))
  const k = sum > 0 ? total / sum : 0
  return parts.map((p) => ({ ...p, weeks: +(p.weeks * k).toFixed(2) }))
}

/** a lead time from stored parts, counted from a fixed date */
export function leadFromParts(parts: LeadPart[], from: Date, total?: number): LeadInfo {
  const fitted = total === undefined ? parts : fitLead(parts, total)
  const weeks = total ?? fitted.reduce((a, p) => a + p.weeks, 0)
  return { weeks, parts: fitted, earliest: addDays(from, Math.round(weeks * 7)) }
}

/** when procurement's quote is due: fixed when the request was routed (older requests fall back to the current response time) */
export const dueOf = (t: Pick<Ticket, 'dueAt' | 'createdAt'>, slaDays: number) => (t.dueAt ? parseISO(t.dueAt) : addBusinessDays(parseISO(t.createdAt), slaDays))

export function urgencyFor(needBy: string, earliest: Date, st: Settings): Urgency {
  const nb = parseISO(needBy)
  const gap = differenceInCalendarDays(nb, earliest)
  if (gap < 0) return 'urgent'
  if (gap < st.tightBufferDays) return 'tight'
  return 'planned'
}

/* ── formatting ───────────────────────────────────────── */

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US')

export function fmtAED(n: number, opts: { unit?: boolean } = {}) {
  if (opts.unit) {
    const d = n < 0.1 ? 3 : 2
    return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
  }
  return Math.round(n).toLocaleString('en-US')
}

export function fmtWeeks(w: number) {
  const r = Math.round(w * 2) / 2
  return `${r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)} wk${r === 1 ? '' : 's'}`
}

export function dimsLabel(packType: RequestDraft['packType'], dims: Record<string, number>) {
  return PACK_BY_ID[packType].dims.map((d) => dims[d.key]).join(' × ') + ' mm'
}
