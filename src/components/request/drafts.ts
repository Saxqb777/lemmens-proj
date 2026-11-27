import { addDays, addWeeks, format } from 'date-fns'
import { PACK_BY_ID } from '../../data/catalog'
import type { BUId, PackTypeId, RequestDraft, Settings, Spec, Supplier } from '../../data/types'
import { priceFor } from '../../lib/engine'

const inWeeks = (n: number) => format(addWeeks(new Date(), n), 'yyyy-MM-dd')

/** what a draft needs to know to pick a sensible need-by date */
export interface DraftCtx {
  suppliers?: Supplier[]
  settings?: Pick<Settings, 'tightBufferDays'>
}

/** weeks until a comfortably planned need-by date: production, the supplier's freight, then a buffer beyond "tight" */
export function plannedWeeks(spec: Spec, ctx: DraftCtx = {}) {
  const freight = ctx.suppliers?.find((s) => s.id === spec.supplierId)?.freightWeeks ?? 0.5
  const buffer = Math.max(4, Math.ceil((ctx.settings?.tightBufferDays ?? 7) / 7) + 2)
  return Math.ceil(spec.productionWeeks + freight + buffer)
}

/** the earliest need-by that still counts as planned: delivery plus the "tight" buffer, plus a week to spare */
function earliestPlanned(spec: Spec, ctx: DraftCtx) {
  const freight = ctx.suppliers?.find((s) => s.id === spec.supplierId)?.freightWeeks ?? 0.5
  return format(addDays(new Date(), Math.round((spec.productionWeeks + freight) * 7) + (ctx.settings?.tightBufferDays ?? 7) + 7), 'yyyy-MM-dd')
}

/** the later of two ISO dates */
const later = (a: string, b: string) => (a > b ? a : b)

/** a default quantity in packs: the second price band (else the first), converted from kg for flow-wrap film */
function defaultQty(spec: Spec) {
  if (!spec.bands.length) return 10000
  const bands = priceFor(spec, 0, 'repeat', spec.colours).bandsAsUnits
  return (bands[1] ?? bands[0]).atUnits
}

const DEFAULT_TYPE: Record<string, PackTypeId> = {
  alfoah: 'tray',
  bmb: 'pouch',
  aafb: 'label',
  gm: 'pouch',
}

/** a BU's usual pack type: preset for the sample BUs, otherwise its most common spec */
export function defaultTypeFor(bu: BUId, specs: Spec[]): PackTypeId {
  const own = specs.filter((s) => s.bus.includes(bu))
  if (DEFAULT_TYPE[bu] && own.some((s) => s.packType === DEFAULT_TYPE[bu])) return DEFAULT_TYPE[bu]
  const counts = new Map<PackTypeId, number>()
  for (const s of own) counts.set(s.packType, (counts.get(s.packType) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_TYPE[bu] ?? 'pouch'
}

export function fromSpec(spec: Spec, bu: BUId, product = '', ctx: DraftCtx = {}): RequestDraft {
  return {
    bu,
    product,
    packType: spec.packType,
    dims: { ...spec.dims },
    opts: { ...spec.opts },
    colours: spec.colours,
    artwork: 'repeat',
    qty: defaultQty(spec),
    needBy: inWeeks(plannedWeeks(spec, ctx)),
    notes: '',
  }
}

export function blankFor(type: PackTypeId, bu: BUId, specs: Spec[], keep?: Partial<RequestDraft>, ctx: DraftCtx = {}): RequestDraft {
  const pick = specs.find((s) => s.packType === type && s.bus.includes(bu)) ?? specs.find((s) => s.packType === type)
  if (pick) return { ...fromSpec(pick, bu, '', ctx), ...(keep ?? {}), packType: type, dims: { ...pick.dims }, opts: { ...pick.opts }, colours: pick.colours }
  const pt = PACK_BY_ID[type]
  return {
    bu,
    product: '',
    packType: type,
    dims: Object.fromEntries(pt.dims.map((d) => [d.key, Math.round((d.min + d.max) / 2)])),
    opts: Object.fromEntries(pt.options.map((o) => [o.key, o.options[0]])),
    colours: Math.min(4, pt.maxColours),
    artwork: 'repeat',
    qty: 10000,
    needBy: inWeeks(8),
    notes: '',
    ...(keep ?? {}),
  }
}

export interface Example {
  key: 'exact' | 'near' | 'new'
  label: string
  hint: string
  make: (specs: Spec[]) => RequestDraft
}

const bySpec = (specs: Spec[], code: string) => specs.find((s) => s.code === code) ?? specs[0]

/** examples for a BU without presets: built from its own specs */
function genericExamples(bu: BUId, specs: Spec[], ctx: DraftCtx): Example[] {
  const base = specs.find((s) => s.bus.includes(bu)) ?? specs[0]
  if (!base) return []
  const pt = PACK_BY_ID[base.packType]
  const k = pt.dims[0].key
  return [
    { key: 'exact', label: 'Exact match', hint: `${base.name}, standard size`, make: () => fromSpec(base, bu, base.name, ctx) },
    {
      key: 'near',
      label: 'Close to standard',
      hint: `${pt.dims[0].label} 6 mm bigger`,
      make: () => {
        const d = fromSpec(base, bu, base.name, ctx)
        return { ...d, dims: { ...d.dims, [k]: d.dims[k] + 6 } }
      },
    },
    {
      key: 'new',
      label: 'Something new',
      hint: 'A bigger size, new artwork',
      make: () => {
        const d = fromSpec(base, bu, `${base.name} · new size`, ctx)
        return { ...d, dims: Object.fromEntries(Object.entries(d.dims).map(([kk, v]) => [kk, Math.round(v * 1.2)])), artwork: 'new' }
      },
    },
  ]
}

export function examplesFor(bu: BUId, specs: Spec[] = [], ctx: DraftCtx = {}): Example[] {
  const ex = presetExamples(bu, specs, ctx)
  // an "exact match" example is meant to be planned: never earlier than production, freight and a buffer allow
  return ex.map((e) =>
    e.key !== 'exact'
      ? e
      : {
          ...e,
          make: (s: Spec[]) => {
            const d = e.make(s)
            const spec = s.find((x) => x.packType === d.packType && PACK_BY_ID[d.packType].dims.every((dd) => x.dims[dd.key] === d.dims[dd.key]))
            return spec ? { ...d, needBy: later(d.needBy, earliestPlanned(spec, ctx)) } : d
          },
        },
  )
}

function presetExamples(bu: BUId, specs: Spec[], ctx: DraftCtx): Example[] {
  const PRESET = ['alfoah', 'bmb', 'aafb', 'gm']
  const presetCodes: Record<string, string> = { alfoah: 'TRY-01', bmb: 'SUP-02', aafb: 'LBL-03', gm: 'SUP-05' }
  if (!PRESET.includes(bu) || (specs.length && !specs.some((s) => s.code === presetCodes[bu]))) return genericExamples(bu, specs, ctx)
  if (bu === 'alfoah')
    return [
      {
        key: 'exact',
        label: 'Exact match',
        hint: '9-cavity date tray, standard size',
        make: (s) => ({ ...fromSpec(bySpec(s, 'TRY-01'), bu, 'Khalas dates 9-piece tray', ctx), qty: 25000, needBy: inWeeks(7) }),
      },
      {
        key: 'near',
        label: 'Close to standard',
        hint: 'Tray 6 mm longer than standard',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'TRY-01'), bu, 'Medjool dates 9-piece tray', ctx)
          return { ...d, dims: { ...d.dims, l: 186 }, qty: 25000, needBy: inWeeks(5) }
        },
      },
      {
        key: 'new',
        label: 'Something new',
        hint: '750 g soft-touch gift box for Ramadan',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'RGD-02'), bu, 'Medjool gift box 750 g · Ramadan', ctx)
          return {
            ...d,
            dims: { l: 272, w: 192, h: 58 },
            opts: { ...d.opts, wrap: 'Soft-touch laminated', finish: 'Foil + emboss' },
            artwork: 'new',
            qty: 5000,
            needBy: inWeeks(6),
            notes: 'For Ramadan retail. Needs to sit with the 500 g box on shelf.',
          }
        },
      },
    ]
  if (bu === 'bmb')
    return [
      {
        key: 'exact',
        label: 'Exact match',
        hint: '250 g zip pouch, standard size',
        make: (s) => ({ ...fromSpec(bySpec(s, 'SUP-02'), bu, 'Al Rifai roasted cashews 250 g', ctx), qty: 25000, needBy: inWeeks(8) }),
      },
      {
        key: 'near',
        label: 'Close to standard',
        hint: 'Pouch 5 mm narrower than standard',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'SUP-02'), bu, 'Salted pistachios 250 g', ctx)
          return { ...d, dims: { ...d.dims, w: 145 }, qty: 25000, needBy: inWeeks(6) }
        },
      },
      {
        key: 'new',
        label: 'Something new',
        hint: '300 g pouch — between two standards',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'SUP-02'), bu, 'Kottouf mixed nuts 300 g', ctx)
          return { ...d, dims: { w: 165, h: 240, g: 92 }, artwork: 'new', qty: 20000, needBy: inWeeks(4), notes: 'New SKU for the Eid range.' }
        },
      },
    ]
  if (bu === 'aafb')
    return [
      {
        key: 'exact',
        label: 'Exact match',
        hint: '1 L juice label',
        make: (s) => ({ ...fromSpec(bySpec(s, 'LBL-03'), bu, 'Juice 1 L label', ctx), qty: 100000, needBy: inWeeks(8) }),
      },
      {
        key: 'near',
        label: 'Close to standard',
        hint: 'Label 6 mm taller',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'LBL-03'), bu, 'Juice 1 L label · new flavour', ctx)
          return { ...d, dims: { ...d.dims, h: 86 }, qty: 100000, needBy: inWeeks(6) }
        },
      },
      {
        key: 'new',
        label: 'Something new',
        hint: 'Oval paper label',
        make: (s) => {
          const d = fromSpec(bySpec(s, 'LBL-03'), bu, 'Labneh tub lid label', ctx)
          return { ...d, dims: { w: 110, h: 80 }, opts: { shape: 'Oval', material: 'Semi-gloss paper', finish: 'Matt varnish' }, artwork: 'new', qty: 50000 }
        },
      },
    ]
  return [
    {
      key: 'exact',
      label: 'Exact match',
      hint: '2 kg flour pouch',
      make: (s) => ({ ...fromSpec(bySpec(s, 'SUP-05'), bu, 'Flour 2 kg retail pack', ctx), qty: 50000, needBy: inWeeks(9) }),
    },
    {
      key: 'near',
      label: 'Close to standard',
      hint: 'Shipper 10 mm taller',
      make: (s) => {
        const d = fromSpec(bySpec(s, 'SHP-04'), bu, 'Flour 10 × 1 kg case', ctx)
        return { ...d, dims: { ...d.dims, h: 260 }, qty: 5000 }
      },
    },
    {
      key: 'new',
      label: 'Something new',
      hint: '5 kg flour pouch with handle',
      make: (s) => {
        const d = fromSpec(bySpec(s, 'SUP-05'), bu, 'Flour 5 kg family pack', ctx)
        return { ...d, dims: { w: 280, h: 420, g: 130 }, artwork: 'new', qty: 20000, notes: 'Needs a carry handle.' }
      },
    },
  ]
}
