import { addBusinessDays, addDays, addHours, addMinutes, addSeconds, formatISO, startOfDay, subDays } from 'date-fns'
import { BUS, LEAD_NAME, PACK_BY_ID } from './catalog'
import type { BU, BUId, RequestDraft, Settings, Spec, Supplier, Ticket, TicketEvent } from './types'
import { applyFixes, dimsLabel, fitLead, leadFor, matchRequest, priceFor, urgencyFor } from '../lib/engine'

function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PRODUCTS: Record<string, string[]> = {
  'alfoah:rigid': ['Medjool dates gift box', 'Ramadan gift box', 'Premium Sukkari gift box'],
  'alfoah:tray': ['Khalas dates tray', 'Medjool dates clamshell', 'Fard dates tray'],
  'alfoah:carton': ['Sukkari dates 400 g', 'Khalas dates 400 g'],
  'alfoah:flowwrap': ['Date bar 40 g', 'Date & almond bar'],
  'alfoah:label': ['Tray front label', 'Clamshell label'],
  'alfoah:shipper': ['Outer case · 12 × 500 g'],
  'alfoah:pouch': ['Date bites pouch 200 g'],
  'bmb:pouch': ['Al Rifai cashews', 'Kottouf mixed nuts', 'Salted pistachios', 'Almond dragées'],
  'bmb:flowwrap': ['Milk chocolate bar', 'Hazelnut wafer bar'],
  'bmb:carton': ['Milk chocolate pretzel box', 'Arabic sweets 250 g', 'Crêpe dentelle box'],
  'bmb:rigid': ['Arabic sweets assortment 1 kg', 'Eid sweets gift box'],
  'bmb:label': ['Nut jar label 400 ml'],
  'bmb:shipper': ['Outer case · 24 × 150 g', 'Outer case · 12 × 500 g'],
  'aafb:label': ['Juice 1 L label'],
  'aafb:shipper': ['Water 6 × 1.5 L case'],
  'gm:pouch': ['Flour 2 kg retail pack'],
  'gm:shipper': ['Flour 10 × 1 kg case'],
}

const VOLUME: Record<BUId, [number, number]> = {
  alfoah: [9, 11],
  bmb: [10, 12],
  aafb: [3, 4],
  gm: [2, 3],
}

/** recurring off-menu asks — they show up as "menu gaps" on the dashboard */
const CLUSTERS: { bu: BUId; product: string; base: string; dims: Record<string, number>; opts?: Record<string, string>; weeks: number[] }[] = [
  { bu: 'bmb', product: 'Kottouf mixed nuts 300 g', base: 'SUP-02', dims: { w: 165, h: 240, g: 92 }, weeks: [4, 6, 7, 8, 9, 9] },
  { bu: 'alfoah', product: 'Khalas dates 6-piece tray', base: 'TRY-01', dims: { l: 150, w: 100, d: 25 }, opts: { cavities: '6' }, weeks: [5, 7, 8, 9] },
  {
    bu: 'alfoah',
    product: 'Medjool gift box 750 g',
    base: 'RGD-02',
    dims: { l: 272, w: 192, h: 58 },
    opts: { construction: 'Lid & base', wrap: 'Soft-touch laminated', finish: 'Foil + emboss' },
    weeks: [6, 8, 9],
  },
]

const iso = (d: Date) => formatISO(d)
const isoDate = (d: Date) => formatISO(d, { representation: 'date' })

export function seedTickets(specs: Spec[], suppliers: Supplier[], st: Settings, bus: BU[] = BUS, now = new Date()): Ticket[] {
  const BU_BY_ID = Object.fromEntries(bus.map((b) => [b.id, b])) as Record<BUId, BU>
  const rnd = mulberry32(20261127)
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const between = (a: number, b: number) => a + rnd() * (b - a)
  const supplierById = Object.fromEntries(suppliers.map((s) => [s.id, s]))
  const WEEKS = 10
  const start = startOfDay(subDays(now, WEEKS * 7 - 4))
  const raw: { at: Date; bu: BUId; draft: RequestDraft; kind: 'standard' | 'switched' | 'custom'; week: number; requester: string }[] = []

  const workTime = (day: Date) => addMinutes(addHours(startOfDay(day), 8), Math.floor(between(0, 9 * 60)))

  for (let w = 0; w < WEEKS; w++) {
    for (const bu of bus) {
      const [lo, hi] = VOLUME[bu.id] ?? [2, 3]
      const n = Math.round(between(lo, hi))
      const buSpecs = specs.filter((s) => s.bus.includes(bu.id))
      for (let i = 0; i < n; i++) {
        let day = addDays(start, w * 7 + Math.floor(between(0, 5)))
        if (day > now) day = subDays(now, 1)
        const at = workTime(day)
        if (at > now) continue
        const snacking = bu.segment === 'snacking'
        const pStd = snacking ? 0.22 + 0.055 * w : 0.58 + 0.03 * w
        const pSw = snacking ? 0.08 + 0.008 * w : 0.07
        const r = rnd()
        const kind = r < pStd ? 'standard' : r < pStd + pSw ? 'switched' : 'custom'
        const spec = pick(buSpecs)
        const pt = PACK_BY_ID[spec.packType]
        const lead = leadFor(spec, supplierById[spec.supplierId], 'repeat', st, at)
        const lo2 = snacking ? 0.45 + 0.04 * w : 1.05
        const hi2 = snacking ? 1.3 + 0.07 * w : 2.4
        const needBy = addDays(at, Math.round(lead.weeks * 7 * between(lo2, hi2)))
        const bands = priceFor(spec, 0, 'repeat', spec.colours).bandsAsUnits
        const band = bands[Math.floor(between(0, bands.length))]
        const qty = Math.round((band.atUnits * between(1, 1.7)) / 1000) * 1000
        const draft: RequestDraft = {
          bu: bu.id,
          product: pick(PRODUCTS[`${bu.id}:${spec.packType}`] ?? [spec.name]),
          packType: spec.packType,
          dims: { ...spec.dims },
          opts: { ...spec.opts },
          colours: pt.maxColours ? Math.max(1, spec.colours - Math.floor(between(0, 3))) : 0,
          artwork: rnd() < 0.72 ? 'repeat' : 'new',
          qty,
          needBy: isoDate(needBy),
          notes: '',
        }
        if (kind !== 'standard') {
          // perturb: switched requests start close; custom ones drift further
          const amt = kind === 'switched' ? between(0.03, 0.08) : between(0.13, 0.28)
          const dk = pick(pt.dims).key
          draft.dims[dk] = Math.round(draft.dims[dk] * (1 + (rnd() < 0.5 ? -amt : amt)))
          if (kind === 'custom' && rnd() < 0.5 && pt.options.length) {
            const o = pick(pt.options)
            draft.opts[o.key] = pick(o.options.filter((x) => x !== draft.opts[o.key]))
          }
        }
        raw.push({ at, bu: bu.id, draft, kind, week: w, requester: pick(bu.requesters) })
      }
    }
  }

  for (const c of CLUSTERS) {
    const base = specs.find((s) => s.code === c.base)!
    for (const w of c.weeks) {
      let day = addDays(start, w * 7 + Math.floor(between(0, 5)))
      if (day > now) day = subDays(now, 1)
      const at = workTime(day)
      if (at > now) continue
      const lead = leadFor(base, supplierById[base.supplierId], 'new', st, at)
      raw.push({
        at,
        bu: c.bu,
        week: w,
        kind: 'custom',
        requester: pick(BU_BY_ID[c.bu].requesters),
        draft: {
          bu: c.bu,
          product: c.product,
          packType: base.packType,
          dims: { ...base.dims, ...c.dims },
          opts: { ...base.opts, ...(c.opts ?? {}) },
          colours: base.colours,
          artwork: 'new',
          qty: base.bands[1].min,
          needBy: isoDate(addDays(at, Math.round(lead.weeks * 7 * between(0.7, 1.4)))),
          notes: '',
        },
      })
    }
  }

  raw.sort((a, b) => +a.at - +b.at)

  return raw.map((r, i): Ticket => {
    const id = `KL-${1040 + i}`
    const bu = BU_BY_ID[r.bu]
    const snacking = bu.segment === 'snacking'
    const events: TicketEvent[] = [{ at: iso(r.at), kind: 'created', text: 'Request submitted', by: r.requester }]
    const m = matchRequest(r.draft, specs, st)
    let draft = r.draft
    let outcome: Ticket['outcome'] = 'custom'
    let specId: string | undefined
    let closestSpecId: string | undefined = m.spec?.id
    let diffs = m.diffs
    if (r.kind !== 'custom' && m.spec) {
      if (m.status !== 'standard') {
        draft = applyFixes(r.draft, m.diffs)
        events.push({
          at: iso(addSeconds(r.at, 20)),
          kind: 'switched',
          text: `Switched to standard ${m.spec.code}`,
          by: r.requester,
        })
        outcome = 'switched'
      } else outcome = 'standard'
      specId = m.spec.id
      diffs = r.kind === 'switched' ? m.diffs : []
    } else if (m.status === 'standard' && m.spec) {
      // a "custom" perturbation that still landed on a standard spec
      outcome = 'standard'
      specId = m.spec.id
    }
    const ref = specs.find((s) => s.id === (specId ?? closestSpecId))!
    const sup = supplierById[ref.supplierId]
    const lead = leadFor(ref, sup, draft.artwork, st, r.at)
    const t: Ticket = {
      id,
      createdAt: iso(r.at),
      requester: r.requester,
      draft,
      outcome,
      specId,
      specCode: specId ? ref.code : undefined,
      closestSpecId,
      diffs,
      status: 'priced',
      urgency: urgencyFor(draft.needBy, lead.earliest, st),
      earliest: isoDate(lead.earliest),
      leadParts: lead.parts,
      events,
    }
    const age = (+now - +r.at) / 864e5
    if (outcome !== 'custom') {
      const p = priceFor(ref, draft.qty, draft.artwork, draft.colours, draft.dims)
      const pricedAt = addSeconds(r.at, outcome === 'switched' ? 24 : 2)
      t.pricedAt = iso(pricedAt)
      t.quote = { unit: p.unit, total: p.total, tooling: p.tooling, leadWeeks: lead.weeks, leadParts: lead.parts, supplierId: ref.supplierId, at: iso(pricedAt), by: 'rate card' }
      events.push({ at: iso(pricedAt), kind: 'priced', text: `Priced from rate card ${ref.code}`, by: 'Keyline' })
    } else {
      events.push({
        at: iso(addSeconds(r.at, 2)),
        kind: 'routed',
        text: closestSpecId ? `Routed to procurement · closest standard ${ref.code}` : 'Routed to procurement · nothing similar on the menu',
        by: 'Keyline',
      })
      t.status = 'review'
      t.dueAt = iso(addBusinessDays(r.at, st.slaDays))
      const delay = r.week >= WEEKS - 1 ? between(3.5, 8) : snacking ? (r.week < 4 ? between(2.5, 7) : between(1, 3.2)) : between(0.6, 1.8)
      const qAt = addHours(r.at, delay * 24)
      if (qAt < now && age > 1.2) {
        const p = priceFor(ref, draft.qty, draft.artwork, draft.colours, draft.dims)
        const prem = between(1.08, 1.26)
        const unit = Math.round(p.unit * prem * 1000) / 1000
        t.quote = {
          unit,
          total: unit * draft.qty + p.tooling,
          tooling: p.tooling,
          leadWeeks: lead.weeks + 0.5,
          leadParts: fitLead(lead.parts, lead.weeks + 0.5),
          supplierId: ref.supplierId,
          at: iso(qAt),
          by: 'procurement',
          note: 'Supplier quote against the requested size.',
        }
        t.pricedAt = iso(qAt)
        t.status = 'quoted'
        // like a live quote: earliest delivery and urgency now count from the quoted lead time
        const earliest = addDays(qAt, Math.round((lead.weeks + 0.5) * 7))
        t.earliest = isoDate(earliest)
        t.urgency = urgencyFor(draft.needBy, earliest, st)
        events.push({ at: iso(qAt), kind: 'quoted', text: `Quote sent · ${dimsLabel(draft.packType, draft.dims)}`, by: LEAD_NAME })
      }
    }
    if (t.pricedAt) {
      const priced = new Date(t.pricedAt)
      const ordAt = addHours(priced, between(4, 60))
      if (ordAt < now && rnd() < 0.78) {
        t.status = 'ordered'
        t.orderedAt = iso(ordAt)
        events.push({ at: iso(ordAt), kind: 'ordered', text: `PO raised in ${bu.erp}`, by: r.requester })
        const delAt = addDays(ordAt, Math.round((t.quote?.leadWeeks ?? 3) * 7))
        if (delAt < now) {
          t.status = 'delivered'
          events.push({ at: iso(delAt), kind: 'delivered', text: 'Delivered to warehouse', by: sup.name })
        }
      } else if ((+now - +priced) / 864e5 > 14) {
        t.status = 'cancelled'
        events.push({ at: iso(addDays(priced, 14)), kind: 'cancelled', text: 'Closed · no PO raised within 14 days', by: 'Keyline' })
      }
    }
    return t
  })
}
