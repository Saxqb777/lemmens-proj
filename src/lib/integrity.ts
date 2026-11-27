/**
 * The one integrity check for the configuration and the requests that point into it.
 * Every change (editors, Excel upload, undo, restore) is checked against it, so a change
 * can never leave a spec, rate card or request pointing at something that isn't there.
 */
import { PACK_BY_ID } from '../data/catalog'
import type { AreaKey, Ticket } from '../data/types'
import type { ConfigData } from '../store/store'

type Kind = 'code-empty' | 'code-dup' | 'spec-supplier' | 'spec-option' | 'spec-nobu' | 'spec-bu' | 'spec-bands' | 'ticket-bu' | 'ticket-supplier'

export interface Problem {
  kind: Kind
  /** what is missing or broken (a supplier code, a BU id, an option value) */
  ref: string
  /** what is affected (a spec code or a request id) */
  subject: string
  area: AreaKey
}

const keyOf = (p: Problem) => `${p.kind}|${p.ref}|${p.subject}`

/** every atomic problem, so two states can be compared problem by problem */
export function findProblems(cfg: ConfigData, tickets: Ticket[]): Problem[] {
  const out: Problem[] = []
  const add = (kind: Kind, ref: string, subject: string, area: AreaKey) => out.push({ kind, ref, subject, area })
  const supIds = new Set(cfg.suppliers.map((s) => s.id))
  const buIds = new Set(cfg.bus.map((b) => b.id))
  const codes = new Map<string, number>()
  for (const s of cfg.specs) {
    const code = s.code.trim().toUpperCase()
    if (code) codes.set(code, (codes.get(code) ?? 0) + 1)
  }
  for (const s of cfg.specs) {
    const code = s.code.trim().toUpperCase()
    const who = code || s.name || s.id
    if (!code) add('code-empty', '', who, 'specs')
    else if ((codes.get(code) ?? 0) > 1) add('code-dup', code, s.id, 'specs')
    if (!supIds.has(s.supplierId)) add('spec-supplier', s.supplierId, who, 'suppliers')
    const pt = PACK_BY_ID[s.packType]
    for (const o of pt?.options ?? []) {
      const v = s.opts[o.key]
      const list = cfg.packOptions[s.packType]?.[o.key] ?? o.options
      if (v === undefined || !list.includes(v)) add('spec-option', `${s.packType}|${o.key}|${v ?? ''}`, who, 'options')
    }
    if (!s.bus.length) add('spec-nobu', '', who, 'specs')
    for (const b of s.bus) if (!buIds.has(b)) add('spec-bu', b, who, 'bus')
    const bands = s.bands ?? []
    const okBands = bands.length > 0 && bands.every((b, i) => b.min > 0 && b.price > 0 && Number.isFinite(b.min) && Number.isFinite(b.price) && (i === 0 || b.min > bands[i - 1].min))
    if (!okBands) add('spec-bands', '', who, 'rates')
  }
  for (const t of tickets) {
    if (!buIds.has(t.draft.bu)) add('ticket-bu', t.draft.bu, t.id, 'bus')
    if (t.quote && !supIds.has(t.quote.supplierId)) add('ticket-supplier', t.quote.supplierId, t.id, 'suppliers')
  }
  return out
}

const list = (xs: string[]) => (xs.length === 1 ? xs[0] : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs[0]} and ${xs.length - 1} more`)

export interface IntegrityMessage {
  area: AreaKey
  /** spec codes or request ids this message is about */
  subjects: string[]
  text: string
}

/** group atomic problems into readable sentences; `names` (usually the state before the change) names removed BUs */
export function describe(problems: Problem[], names?: ConfigData): IntegrityMessage[] {
  const groups = new Map<string, Problem[]>()
  for (const p of problems) {
    const g = `${p.kind}|${p.ref}`
    groups.set(g, [...(groups.get(g) ?? []), p])
  }
  const buName = (id: string) => {
    const b = names?.bus.find((x) => x.id === id)
    return b ? `${b.name} (${b.short})` : id
  }
  return [...groups.values()].map((ps) => {
    const p = ps[0]
    const subjects = [...new Set(ps.map((x) => x.subject))]
    const one = subjects.length === 1
    const who = list(subjects)
    let text = ''
    if (p.kind === 'code-empty') text = `${who} ${one ? 'has' : 'have'} no spec code. Give every spec a code.`
    else if (p.kind === 'code-dup') text = `Spec code ${p.ref} is used by ${subjects.length} specs. Each spec needs its own code.`
    else if (p.kind === 'spec-supplier') text = `${who} ${one ? 'uses' : 'use'} supplier ${p.ref || '(none)'}, which isn't on the supplier list. Move ${one ? 'it' : 'them'} to another supplier first.`
    else if (p.kind === 'spec-option') {
      const [type, key, value] = p.ref.split('|')
      const pt = PACK_BY_ID[type as keyof typeof PACK_BY_ID]
      const label = pt?.options.find((o) => o.key === key)?.label.toLowerCase() ?? key
      text = `${who} ${one ? 'uses' : 'use'} ${label} "${value}", which isn't an allowed value for ${pt?.name ?? type}. Keep it under Materials & options, or change ${one ? 'that spec' : 'those specs'} first.`
    } else if (p.kind === 'spec-nobu') text = `${who} ${one ? "isn't" : "aren't"} used by any business unit. Link ${one ? 'it' : 'them'} to one first.`
    else if (p.kind === 'spec-bu') text = `${who} ${one ? 'is' : 'are'} linked to business unit ${buName(p.ref)}, which isn't on the list. Give ${one ? 'it' : 'them'} another business unit first.`
    else if (p.kind === 'spec-bands') text = `${who} ${one ? 'has' : 'have'} no valid price bands. Each band needs a quantity above 0, rising band by band, and a price above 0.`
    else if (p.kind === 'ticket-bu') text = `${who} ${one ? 'was' : 'were'} raised by ${buName(p.ref)}, which isn't on the business unit list. Requests keep their business unit, so it has to stay.`
    else if (p.kind === 'ticket-supplier') text = `${who} ${one ? 'was' : 'were'} quoted with supplier ${p.ref}, which isn't on the supplier list. Requests keep their supplier, so it has to stay (rename it instead).`
    return { area: p.area, subjects, text }
  })
}

/** every integrity problem in this state, as readable messages */
export function checkIntegrity(cfg: ConfigData, tickets: Ticket[]): string[] {
  return describe(findProblems(cfg, tickets), cfg).map((m) => m.text)
}

/** problems a change would introduce, and problems that were already there */
export function compareIntegrity(before: { cfg: ConfigData; tickets: Ticket[] }, after: { cfg: ConfigData; tickets: Ticket[] }) {
  const old = new Set(findProblems(before.cfg, before.tickets).map(keyOf))
  const now = findProblems(after.cfg, after.tickets)
  return {
    added: describe(now.filter((p) => !old.has(keyOf(p))), before.cfg),
    kept: describe(now.filter((p) => old.has(keyOf(p))), before.cfg),
  }
}
