import { addYears, format } from 'date-fns'
import { PACK_BY_ID } from '../data/catalog'
import type { PackTypeId, PriceBand, Settings, Spec, Supplier, Ticket } from '../data/types'
import { bandFor, kgPerPack } from './engine'
import { LIMITS } from './rules'

export const SPEC_PREFIX: Record<PackTypeId, string> = { pouch: 'SUP', flowwrap: 'FLW', carton: 'CTN', rigid: 'RGD', tray: 'TRY', label: 'LBL', shipper: 'SHP' }

export function nextCode(specs: Spec[], type: PackTypeId) {
  const p = SPEC_PREFIX[type]
  const n = specs.filter((s) => s.code.startsWith(p)).reduce((a, s) => Math.max(a, Number(s.code.split('-')[1]) || 0), 0) + 1
  return `${p}-${String(n).padStart(2, '0')}`
}

/** a spec id that no other spec has, based on its code */
export function uniqueSpecId(specs: Spec[], code: string) {
  const base = code.trim().toUpperCase() || 'SPEC'
  let id = base
  for (let n = 2; specs.some((s) => s.id === id); n++) id = `${base}-${n}`
  return id
}

/** why a code isn't a well-formed spec code, or null. The same rule applies in the editor, the quote queue and Excel */
export function codeFormatProblem(code: string, example: string): string | null {
  const c = code.trim()
  if (!c) return `Add a spec code, e.g. ${example}.`
  if (c !== c.toUpperCase()) return 'Use capital letters for the spec code.'
  if (!/^[A-Z0-9][A-Z0-9-]*$/.test(c)) return `"${c}" can only use capital letters, numbers and dashes, e.g. ${example}.`
  return null
}

/**
 * why a spec code can't be used, or null. `selfId` is the spec being edited, which may keep its own code;
 * `type` picks the example code shown, the next free one for that pack type.
 */
export function codeProblem(code: string, specs: Spec[], opts: { selfId?: string; type?: PackTypeId } = {}): string | null {
  const bad = codeFormatProblem(code, nextCode(specs, opts.type ?? 'pouch'))
  if (bad) return bad
  const c = code.trim()
  const clash = specs.find((s) => s.id !== opts.selfId && s.code.trim().toUpperCase() === c)
  if (clash) return `${c} is already on the spec menu (${clash.name}). Pick another code.`
  return null
}

/** why a set of price bands can't be saved, or null */
export function bandsProblem(bands: PriceBand[]): string | null {
  if (!bands.length) return 'Add at least one price band.'
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i]
    if (!(b.min > 0)) return `Band ${i + 1} needs a quantity above 0.`
    if (!(b.price > 0)) return `Band ${i + 1} needs a price above 0.`
    if (i > 0 && !(b.min > bands[i - 1].min)) return `Band ${i + 1} must start above band ${i} (${bands[i - 1].min.toLocaleString('en-US')}).`
  }
  return null
}

const tidy = (n: number) => +n.toPrecision(4)

/**
 * The spec procurement adds to the menu from a quote. Its rate card is the closest spec's,
 * scaled by one ratio so the band the request falls in prices it at exactly the quoted unit price.
 * Production time is the quoted lead time less freight and artwork, so the lead time matches too.
 */
export function specFromQuote(
  t: Ticket,
  q: { unit: number; leadWeeks: number; supplierId: string },
  menu: { code: string; name: string },
  cfg: { specs: Spec[]; suppliers: Supplier[]; settings: Settings },
): Spec {
  const pt = PACK_BY_ID[t.draft.packType]
  const base = cfg.specs.find((x) => x.id === t.closestSpecId && x.packType === t.draft.packType)
  const isKg = t.draft.packType === 'flowwrap'
  const gsm = isKg ? (base?.gsm ?? 38) : undefined
  const kgEach = isKg ? kgPerPack({ gsm }, t.draft.dims) : 1
  const basis = t.draft.qty * kgEach
  // per kg for flow-wrap film, per unit for everything else
  // film is rounded to 4 decimals per kg so the rate card stays readable; the re-price differs by a fraction of a fils
  const target = isKg ? +(q.unit / kgEach).toFixed(4) : q.unit
  let bands: PriceBand[]
  if (base?.bands.length) {
    const hit = bandFor(base.bands, basis)
    const i = base.bands.indexOf(hit)
    const ratio = target / hit.price
    bands = base.bands.map((b, j) => ({ min: b.min, price: j === i ? target : tidy(b.price * ratio) }))
  } else bands = [{ min: basis, price: target }]
  // a quantity the supplier has just quoted is orderable: don't leave it below the minimum
  if (basis < bands[0].min) {
    const packs = Math.floor(t.draft.qty / 1000) * 1000
    bands[0].min = isKg ? (packs > 0 ? Math.floor(packs * kgEach * 100) / 100 : basis) : t.draft.qty
  }
  const freight = cfg.suppliers.find((x) => x.id === q.supplierId)?.freightWeeks ?? 0.5
  const art = t.draft.artwork === 'new' ? cfg.settings.newArtworkWeeks : 0
  const productionWeeks = Math.min(LIMITS.productionWeeks.max, Math.max(LIMITS.productionWeeks.min, +(q.leadWeeks - freight - art).toFixed(2)))
  const code = menu.code.trim().toUpperCase()
  return {
    id: uniqueSpecId(cfg.specs, code),
    code,
    name: menu.name.trim() || t.draft.product,
    packType: t.draft.packType,
    bus: [t.draft.bu],
    dims: Object.fromEntries(Object.entries(t.draft.dims).map(([k, v]) => [k, Math.round(v)])),
    opts: { ...t.draft.opts },
    colours: pt.maxColours ? Math.max(t.draft.colours, base?.colours ?? 0) : 0,
    supplierId: q.supplierId,
    productionWeeks,
    bands,
    tooling: { ...(base?.tooling ?? {}) },
    gsm,
    validUntil: base?.validUntil ?? format(addYears(new Date(), 1), 'yyyy-MM-dd'),
    sample: false,
    addedFrom: t.id,
  }
}
