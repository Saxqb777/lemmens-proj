import { addBusinessDays, addDays, formatISO, parseISO } from 'date-fns'
import { useMemo } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { BUS, DEFAULT_OPTIONS, DEFAULT_SETTINGS, LEAD_NAME, PACK_BY_ID, SPECS, SUPPLIERS } from '../data/catalog'
import { seedTickets } from '../data/seed'
import type {
  AreaKey,
  AreaMeta,
  BU,
  ConfigLogEntry,
  MatchResult,
  PackOptions,
  PackTypeId,
  Quote,
  RequestDraft,
  Role,
  Settings,
  Spec,
  Supplier,
  Ticket,
} from '../data/types'
import { fitLead, leadFor, priceFor, urgencyFor } from '../lib/engine'
import { compareIntegrity } from '../lib/integrity'
import { AREA_LABEL, URGENCY_LABEL } from '../lib/labels'
import { codeProblem, specFromQuote } from '../lib/specs'

const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* storage unavailable — demo keeps working in memory */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
  },
}

export interface Toast {
  id: number
  text: string
  tone?: 'ok' | 'info'
}

/** everything the configuration controls — this is what migrates to production */
export interface ConfigData {
  bus: BU[]
  suppliers: Supplier[]
  packOptions: PackOptions
  specs: Spec[]
  settings: Settings
}

export const AREAS: AreaKey[] = ['bus', 'suppliers', 'options', 'specs', 'rates', 'rules', 'urgency', 'service', 'targets']

/** a configuration change; requests can be part of it (a renamed supplier code follows into their quotes) */
export type ConfigPatch = Partial<ConfigData> & { tickets?: Ticket[] }

/** the requests a change touched: as they were, and as the change left them */
interface TicketSnap {
  before: Record<string, Ticket>
  after: Record<string, Ticket>
}

interface UndoEntry {
  entryId: number
  before: Partial<ConfigData>
  tickets?: TicketSnap
  meta: Record<AreaKey, AreaMeta>
  summary: string
}

export interface RestoreResult {
  ok: boolean
  /** what to tell the person: the reason it was blocked, or what happened */
  text: string
}

interface State extends ConfigData {
  role: Role
  tickets: Ticket[]
  configMeta: Record<AreaKey, AreaMeta>
  configLog: ConfigLogEntry[]
  undo: UndoEntry | null
  toasts: Toast[]
  help: boolean
  tour: { on: boolean; step: number }
  tourSeen: boolean
  helpSeen: boolean
  openHelp: () => void
  closeHelp: () => void
  startTour: (step?: number) => void
  setTourStep: (step: number) => void
  endTour: () => void
  markTourSeen: () => void
  setRole: (r: Role) => void
  submit: (draft: RequestDraft, m: MatchResult, switched: boolean) => Ticket
  /** sends the quote; returns why it was refused (an unusable spec code, say), or null */
  sendQuote: (id: string, q: Omit<Quote, 'at' | 'by' | 'total' | 'leadParts'>, addToMenu?: { code: string; name: string }) => string | null
  order: (id: string) => void
  cancel: (id: string) => void
  /** the one way configuration changes: logged, undoable, marks areas as "your data". Returns why it was refused, or null */
  applyConfig: (patch: ConfigPatch, areas: AreaKey[], method: 'app' | 'excel', summary: string) => string | null
  /** why the last change can't be undone right now, or null */
  undoBlocked: () => string | null
  /** undoes the last change; returns why it couldn't, or null */
  undoConfig: () => string | null
  restoreSample: (area: AreaKey) => RestoreResult
  toast: (text: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  reset: () => void
}

const sampleConfig = (): ConfigData => ({
  bus: BUS.map((b) => ({ ...b, requesters: [...b.requesters] })),
  suppliers: SUPPLIERS.map((s) => ({ ...s })),
  packOptions: JSON.parse(JSON.stringify(DEFAULT_OPTIONS)) as PackOptions,
  specs: SPECS.map((s) => ({ ...s, dims: { ...s.dims }, opts: { ...s.opts }, bands: s.bands.map((b) => ({ ...b })), tooling: { ...s.tooling } })),
  settings: { ...DEFAULT_SETTINGS },
})

const sampleMeta = () => Object.fromEntries(AREAS.map((a) => [a, { source: 'sample' }])) as Record<AreaKey, AreaMeta>

const fresh = () => {
  const cfg = sampleConfig()
  return { ...cfg, tickets: seedTickets(cfg.specs, cfg.suppliers, cfg.settings, cfg.bus), configMeta: sampleMeta(), configLog: [] as ConfigLogEntry[], undo: null }
}

/** which config slices each area writes to (for undo snapshots) */
const SLICES: Record<AreaKey, (keyof ConfigData)[]> = {
  bus: ['bus', 'specs'],
  suppliers: ['suppliers', 'specs'],
  options: ['packOptions'],
  specs: ['specs'],
  rates: ['specs'],
  rules: ['settings'],
  urgency: ['settings'],
  service: ['settings'],
  targets: ['settings'],
}

let logSeq = Date.now()

const nowISO = () => formatISO(new Date())

const cfgOf = (s: ConfigData): ConfigData => ({ bus: s.bus, suppliers: s.suppliers, packOptions: s.packOptions, specs: s.specs, settings: s.settings })

/** key order doesn't matter: specs built in different places list their fields differently */
const stable = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v
const same = (a: unknown, b: unknown) => JSON.stringify(stable(a)) === JSON.stringify(stable(b))

/** a requester whose business unit no longer exists moves to the first one */
function fixRole(role: Role, bus: BU[]): Role {
  if (role.kind !== 'requester' || bus.some((b) => b.id === role.bu)) return role
  return bus[0] ? { kind: 'requester', bu: bus[0].id } : { kind: 'lead' }
}

/** what a change did to requests, for undo: only the requests it touched */
function snapTickets(before: Ticket[], after: Ticket[]): TicketSnap | undefined {
  const old = new Map(before.map((t) => [t.id, t]))
  const snap: TicketSnap = { before: {}, after: {} }
  for (const t of after) {
    const o = old.get(t.id)
    if (o && o !== t && !same(o, t)) {
      snap.before[t.id] = o
      snap.after[t.id] = t
    }
  }
  return Object.keys(snap.before).length ? snap : undefined
}

/** undo a change to requests field by field, keeping anything that has changed since (a PO raised, say) */
function revertTickets(tickets: Ticket[], snap?: TicketSnap): Ticket[] {
  if (!snap) return tickets
  return tickets.map((t) => {
    const b = snap.before[t.id]
    const a = snap.after[t.id]
    if (!b || !a) return t
    const out = { ...t } as Record<string, unknown>
    const keys = new Set([...Object.keys(b), ...Object.keys(a)]) as Set<keyof Ticket>
    for (const k of keys) if (!same(b[k], a[k]) && same(t[k], a[k])) out[k] = b[k]
    return out as unknown as Ticket
  })
}

/** the first problem a change would introduce, as a sentence, or null */
function blocker(before: { cfg: ConfigData; tickets: Ticket[] }, after: { cfg: ConfigData; tickets: Ticket[] }) {
  const { added } = compareIntegrity(before, after)
  if (!added.length) return null
  return added[0].text + (added.length > 1 ? ` (and ${added.length - 1} more problem${added.length > 2 ? 's' : ''})` : '')
}

const lower = (a: AreaKey) => AREA_LABEL[a].charAt(0).toLowerCase() + AREA_LABEL[a].slice(1)

let toastSeq = 1

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      role: { kind: 'requester', bu: 'bmb' },
      ...fresh(),
      toasts: [],
      help: false,
      tour: { on: false, step: 0 },
      tourSeen: false,
      helpSeen: false,
      openHelp: () => set({ help: true, helpSeen: true }),
      closeHelp: () => set({ help: false }),
      startTour: (step = 0) => set({ tour: { on: true, step }, tourSeen: true, help: false }),
      setTourStep: (step) => set((s) => ({ tour: { ...s.tour, step } })),
      endTour: () => set((s) => ({ tour: { ...s.tour, on: false } })),
      markTourSeen: () => set({ tourSeen: true }),

      setRole: (role) => set({ role }),

      submit: (draft, m, switched) => {
        const { tickets, specs, suppliers, settings } = get()
        const bu = get().bus.find((b) => b.id === draft.bu)
        const role = get().role
        const requester = role.kind === 'requester' ? bu?.requesters[0] ?? `${bu?.name ?? 'BU'} requester` : LEAD_NAME
        const n = tickets.reduce((a, t) => Math.max(a, Number(t.id.slice(3))), 1000) + 1
        const at = new Date()
        const ref = m.spec ?? specs.find((s) => s.packType === draft.packType)
        const sup = suppliers.find((s) => s.id === ref?.supplierId)
        const lead = ref ? leadFor(ref, sup, draft.artwork, settings, at) : undefined
        const earliest = lead?.earliest ?? addDays(at, 35)
        const standard = m.status === 'standard' && !!m.spec
        const t: Ticket = {
          id: `KL-${n}`,
          createdAt: formatISO(at),
          requester,
          draft,
          outcome: standard ? (switched ? 'switched' : 'standard') : 'custom',
          specId: standard ? m.spec!.id : undefined,
          specCode: standard ? m.spec!.code : undefined,
          closestSpecId: m.spec?.id,
          diffs: m.diffs,
          status: standard ? 'priced' : 'review',
          urgency: urgencyFor(draft.needBy, earliest, settings),
          earliest: formatISO(earliest, { representation: 'date' }),
          leadParts: lead?.parts,
          events: [{ at: formatISO(at), kind: 'created', text: 'Request submitted', by: requester }],
        }
        if (switched && m.spec) t.events.push({ at: formatISO(at), kind: 'switched', text: `Switched to standard ${m.spec.code}`, by: requester })
        if (standard && m.spec && lead) {
          const p = priceFor(m.spec, draft.qty, draft.artwork, draft.colours, draft.dims)
          t.pricedAt = formatISO(at)
          t.quote = { unit: p.unit, total: p.total, tooling: p.tooling, leadWeeks: lead.weeks, leadParts: lead.parts, supplierId: m.spec.supplierId, at: t.pricedAt, by: 'rate card' }
          t.events.push({ at: t.pricedAt, kind: 'priced', text: `Priced from rate card ${m.spec.code}`, by: 'Keyline' })
        } else {
          // the due date is fixed now, so a later change to the response time doesn't move it
          t.dueAt = formatISO(addBusinessDays(at, settings.slaDays))
          t.events.push({
            at: formatISO(at),
            kind: 'routed',
            text: m.spec ? `Routed to procurement · closest standard ${m.spec.code}` : 'Routed to procurement · nothing similar on the menu',
            by: 'Keyline',
          })
        }
        set({ tickets: [...tickets, t] })
        return t
      },

      sendQuote: (id, q, addToMenu) => {
        const s = get()
        const t = s.tickets.find((x) => x.id === id)
        if (!t) return 'That request no longer exists.'
        const at = nowISO()
        let spec: Spec | undefined
        if (addToMenu) {
          const bad = codeProblem(addToMenu.code, s.specs, { type: t.draft.packType })
          if (bad) return bad
          if (!addToMenu.name.trim()) return 'Give the new spec a name.'
          spec = specFromQuote(t, q, addToMenu, s)
          const why = blocker({ cfg: cfgOf(s), tickets: s.tickets }, { cfg: { ...cfgOf(s), specs: [...s.specs, spec] }, tickets: s.tickets })
          if (why) return `Can't add ${spec.code} to the menu: ${why}`
        }
        // the lead time breakdown is fixed with the quote: production absorbs the difference from the rate card
        const ref = spec ?? s.specs.find((x) => x.id === t.closestSpecId)
        const sup = s.suppliers.find((x) => x.id === q.supplierId)
        const leadParts = ref ? fitLead(leadFor(ref, sup, t.draft.artwork, s.settings).parts, q.leadWeeks) : [{ label: 'Supplier lead time', weeks: q.leadWeeks, tone: 'make' as const }]
        const total = q.unit * t.draft.qty + q.tooling
        // the quoted lead time replaces the estimate: earliest delivery and urgency count from the quote
        const earliest = addDays(parseISO(at), Math.round(q.leadWeeks * 7))
        const urgency = urgencyFor(t.draft.needBy, earliest, s.settings)
        const events = [...t.events, { at, kind: 'quoted' as const, text: `Quote sent to requester${urgency !== t.urgency ? ` · now ${URGENCY_LABEL[urgency]} on the quoted lead time` : ''}`, by: LEAD_NAME }]
        if (spec) events.push({ at, kind: 'menu', text: `Added to spec menu as ${spec.code}`, by: LEAD_NAME })
        const next: Ticket = {
          ...t,
          status: 'quoted',
          pricedAt: at,
          specId: spec ? spec.id : t.specId,
          specCode: spec ? spec.code : t.specCode,
          urgency,
          earliest: formatISO(earliest, { representation: 'date' }),
          quote: { ...q, total, leadParts, at, by: 'procurement' },
          events,
        }
        const tickets = s.tickets.map((x) => (x.id === id ? next : x))
        if (!spec) {
          set({ tickets })
          return null
        }
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas: ['specs', 'rates'], method: 'app', summary: `Added ${spec.code} · ${spec.name} to the spec menu from ${id}` }
        set({
          tickets,
          specs: [...s.specs, spec],
          configLog: [entry, ...s.configLog].slice(0, 60),
          configMeta: { ...s.configMeta, specs: { source: 'app', at }, rates: { source: 'app', at } },
          undo: { entryId: entry.id, before: { specs: s.specs }, meta: s.configMeta, summary: entry.summary },
        })
        return null
      },

      order: (id) => {
        const at = nowISO()
        set((s) => ({
          tickets: s.tickets.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status: 'ordered',
                  orderedAt: at,
                  events: [...t.events, { at, kind: 'ordered', text: `PO line exported for ${s.bus.find((b) => b.id === t.draft.bu)?.erp ?? 'ERP'}`, by: t.requester }],
                }
              : t,
          ),
        }))
      },

      cancel: (id) => {
        const at = nowISO()
        set((s) => ({
          tickets: s.tickets.map((t) =>
            t.id === id ? { ...t, status: 'cancelled', events: [...t.events, { at, kind: 'cancelled', text: 'Request cancelled', by: t.requester }] } : t,
          ),
        }))
      },

      applyConfig: (patch, areas, method, summary) => {
        const at = nowISO()
        const s = get()
        const { tickets: nextTickets, ...cfgPatch } = patch
        const cur = { cfg: cfgOf(s), tickets: s.tickets }
        const after = { cfg: { ...cur.cfg, ...cfgPatch }, tickets: nextTickets ?? s.tickets }
        const why = blocker(cur, after)
        if (why) return why
        const keys = [...new Set(areas.flatMap((a) => SLICES[a]))]
        const before: Partial<ConfigData> = {}
        for (const k of keys) (before as Record<string, unknown>)[k] = s[k]
        for (const k of Object.keys(cfgPatch) as (keyof ConfigData)[]) (before as Record<string, unknown>)[k] = s[k]
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas, method, summary }
        const meta = { ...s.configMeta }
        for (const a of areas) meta[a] = { source: method, at }
        set({
          ...cfgPatch,
          ...(nextTickets ? { tickets: nextTickets } : {}),
          role: fixRole(s.role, after.cfg.bus),
          configMeta: meta,
          configLog: [entry, ...s.configLog].slice(0, 60),
          undo: { entryId: entry.id, before, tickets: nextTickets ? snapTickets(s.tickets, nextTickets) : undefined, meta: s.configMeta, summary },
        })
        return null
      },

      undoBlocked: () => {
        const s = get()
        if (!s.undo) return null
        const cur = { cfg: cfgOf(s), tickets: s.tickets }
        const why = blocker(cur, { cfg: { ...cur.cfg, ...s.undo.before }, tickets: revertTickets(s.tickets, s.undo.tickets) })
        return why ? `Can't undo "${s.undo.summary}": ${why}` : null
      },

      undoConfig: () => {
        const s = get()
        if (!s.undo) return null
        const why = s.undoBlocked()
        if (why) return why
        const at = nowISO()
        const cfg = { ...cfgOf(s), ...s.undo.before }
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas: [], method: 'undo', summary: `Undid: ${s.undo.summary}` }
        set({
          ...s.undo.before,
          tickets: revertTickets(s.tickets, s.undo.tickets),
          role: fixRole(s.role, cfg.bus),
          configMeta: s.undo.meta,
          configLog: [entry, ...s.configLog].slice(0, 60),
          undo: null,
        })
        return null
      },

      restoreSample: (area) => {
        const sample = sampleConfig()
        const s = get()
        const at = nowISO()
        let patch: Partial<ConfigData> = {}
        let summary = `Restored sample data: ${AREA_LABEL[area]}`
        let note = ''
        const meta = { ...s.configMeta, [area]: { source: 'sample' as const } }
        if (area === 'bus') patch = { bus: sample.bus }
        else if (area === 'suppliers') patch = { suppliers: sample.suppliers }
        else if (area === 'options') patch = { packOptions: sample.packOptions }
        else if (area === 'specs') {
          patch = { specs: sample.specs }
          meta.specs = meta.rates = { source: 'sample' }
          // requests keep their own data; just say how many open ones pointed at specs that go away
          const kept = new Set(sample.specs.map((x) => x.id))
          const open = s.tickets.filter((t) => ['review', 'priced', 'quoted'].includes(t.status) && [t.specId, t.closestSpecId].some((x) => x && !kept.has(x)))
          if (open.length) note = ` ${open.length} open request${open.length > 1 ? 's' : ''} referred to specs that are no longer on the menu. They keep their own details and prices.`
        } else if (area === 'rates') {
          // prices only: specs keep their sizes, and specs you added stay with their own rate cards
          const byCode = new Map(sample.specs.map((x) => [x.code, x]))
          let n = 0
          const specs = s.specs.map((x) => {
            const smp = byCode.get(x.code)
            if (!smp) return x
            n++
            const next = { ...x, bands: smp.bands, tooling: smp.tooling, validUntil: smp.validUntil }
            return { ...next, sample: same({ ...next, sample: true }, { ...smp, id: x.id }) }
          })
          patch = { specs }
          const own = s.specs.length - n
          if (own) {
            meta.rates = s.configMeta.rates
            note = ` ${own} spec${own > 1 ? 's' : ''} you added keep${own > 1 ? '' : 's'} ${own > 1 ? 'their' : 'its'} own rate card${own > 1 ? 's' : ''}.`
          }
          summary = `Restored sample prices for ${n} rate card${n === 1 ? '' : 's'}`
        } else {
          const keys: Record<string, (keyof Settings)[]> = {
            rules: ['tolMm', 'nearPct', 'maxOptionDiffs'],
            urgency: ['newArtworkWeeks', 'tightBufferDays'],
            service: ['slaDays', 'minutesPerQuote', 'baselineHours'],
            targets: ['targetReductionPct', 'targetDate'],
          }
          const next = { ...s.settings }
          for (const k of keys[area]) (next as Record<string, unknown>)[k] = sample.settings[k]
          patch = { settings: next }
        }
        const cur = { cfg: cfgOf(s), tickets: s.tickets }
        const nextCfg = { ...cur.cfg, ...patch }
        const why = blocker(cur, { cfg: nextCfg, tickets: s.tickets })
        if (why) return { ok: false, text: `Can't restore ${lower(area)}: ${why}` }
        const before: Partial<ConfigData> = {}
        for (const k of Object.keys(patch) as (keyof ConfigData)[]) (before as Record<string, unknown>)[k] = s[k]
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas: area === 'specs' ? ['specs', 'rates'] : [area], method: 'reset', summary }
        set({
          ...patch,
          role: fixRole(s.role, nextCfg.bus),
          configMeta: meta,
          configLog: [entry, ...s.configLog].slice(0, 60),
          undo: { entryId: entry.id, before, meta: s.configMeta, summary: entry.summary },
        })
        return { ok: true, text: `${AREA_LABEL[area]} restored to sample data.${note}` }
      },

      toast: (text, tone = 'ok') => {
        const id = toastSeq++
        set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }))
        setTimeout(() => get().dismissToast(id), 3600)
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      reset: () => set({ ...fresh(), role: { kind: 'requester', bu: 'bmb' } }),
    }),
    {
      name: 'keyline-demo-v4',
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        role: s.role,
        bus: s.bus,
        packOptions: s.packOptions,
        specs: s.specs,
        suppliers: s.suppliers,
        tickets: s.tickets,
        settings: s.settings,
        configMeta: s.configMeta,
        configLog: s.configLog,
        undo: s.undo,
        tour: s.tour,
        tourSeen: s.tourSeen,
        helpSeen: s.helpSeen,
      }),
    },
  ),
)

export const useSpec = (id?: string) => useStore((s) => s.specs.find((x) => x.id === id))
export const useSupplier = (id?: string) => useStore((s) => s.suppliers.find((x) => x.id === id))

/* ── configuration lookups — every page reads business units and options from here ── */
const UNKNOWN_BU = (id: string): BU => ({ id, name: id, short: id.slice(0, 2).toUpperCase(), what: '', erp: 'Other', plant: '', segment: 'organised', requesters: [], color: '#82898c' })

export const useBUs = () => useStore((s) => s.bus)
export function useBUMap() {
  const bus = useBUs()
  return useMemo(() => {
    const m = Object.fromEntries(bus.map((b) => [b.id, b])) as Record<string, BU>
    return new Proxy(m, { get: (t, k: string) => t[k] ?? UNKNOWN_BU(String(k)) })
  }, [bus])
}
export const buOf = (id: string) => useStore.getState().bus.find((b) => b.id === id) ?? UNKNOWN_BU(id)

/** pack type with its option lists taken from configuration */
export function usePackType(type: PackTypeId) {
  const opts = useStore((s) => s.packOptions[type])
  return useMemo(() => {
    const base = PACK_BY_ID[type]
    return { ...base, options: base.options.map((o) => ({ ...o, options: opts?.[o.key]?.length ? opts[o.key] : o.options })) }
  }, [type, opts])
}
