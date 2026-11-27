import { addDays, formatISO } from 'date-fns'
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
import { leadFor, priceFor, urgencyFor } from '../lib/engine'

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

interface State extends ConfigData {
  role: Role
  tickets: Ticket[]
  configMeta: Record<AreaKey, AreaMeta>
  configLog: ConfigLogEntry[]
  undo: { entryId: number; before: Partial<ConfigData>; meta: Record<AreaKey, AreaMeta>; summary: string } | null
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
  sendQuote: (id: string, q: Omit<Quote, 'at' | 'by' | 'total'>, addToMenu?: { code: string; name: string }) => void
  order: (id: string) => void
  cancel: (id: string) => void
  /** the one way configuration changes: logged, undoable, marks areas as "your data" */
  applyConfig: (patch: Partial<ConfigData>, areas: AreaKey[], method: 'app' | 'excel', summary: string) => void
  undoConfig: () => void
  restoreSample: (area: AreaKey) => void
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
          closestSpecId: m.spec?.id,
          diffs: m.diffs,
          status: standard ? 'priced' : 'review',
          urgency: urgencyFor(draft.needBy, earliest, settings),
          earliest: formatISO(earliest, { representation: 'date' }),
          events: [{ at: formatISO(at), kind: 'created', text: 'Request submitted', by: requester }],
        }
        if (switched && m.spec) t.events.push({ at: formatISO(at), kind: 'switched', text: `Switched to standard ${m.spec.code}`, by: requester })
        if (standard && m.spec && lead) {
          const p = priceFor(m.spec, draft.qty, draft.artwork, draft.colours, draft.dims)
          t.pricedAt = formatISO(at)
          t.quote = { unit: p.unit, total: p.total, tooling: p.tooling, leadWeeks: lead.weeks, supplierId: m.spec.supplierId, at: t.pricedAt, by: 'rate card' }
          t.events.push({ at: t.pricedAt, kind: 'priced', text: `Priced from rate card ${m.spec.code}`, by: 'Keyline' })
        } else {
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
        const at = nowISO()
        set((s) => {
          let specs = s.specs
          const tickets = s.tickets.map((t) => {
            if (t.id !== id) return t
            const total = q.unit * t.draft.qty + q.tooling
            const events = [...t.events, { at, kind: 'quoted' as const, text: 'Quote sent to requester', by: LEAD_NAME }]
            let specId = t.specId
            if (addToMenu) {
              const base = s.specs.find((x) => x.id === t.closestSpecId)
              const spec: Spec = {
                id: addToMenu.code,
                code: addToMenu.code,
                name: addToMenu.name,
                packType: t.draft.packType,
                bus: [t.draft.bu],
                dims: { ...t.draft.dims },
                opts: { ...t.draft.opts },
                colours: Math.max(t.draft.colours, base?.colours ?? 0),
                supplierId: q.supplierId,
                productionWeeks: Math.max(1, q.leadWeeks - (s.suppliers.find((x) => x.id === q.supplierId)?.freightWeeks ?? 0.5)),
                bands: base
                  ? base.bands.map((b, i) => ({ min: b.min, price: +(q.unit * (1 - i * 0.09)).toFixed(3) }))
                  : [{ min: t.draft.qty, price: q.unit }],
                tooling: base?.tooling ?? {},
                gsm: base?.gsm,
                validUntil: base?.validUntil ?? '2027-03-31',
                sample: false,
                addedFrom: t.id,
              }
              specs = [...specs, spec]
              specId = spec.id
              events.push({ at, kind: 'menu', text: `Added to spec menu as ${spec.code}`, by: LEAD_NAME })
            }
            return {
              ...t,
              status: 'quoted' as const,
              pricedAt: at,
              specId,
              quote: { ...q, total, at, by: 'procurement' as const },
              events,
            }
          })
          if (!addToMenu) return { tickets, specs }
          const entry: ConfigLogEntry = { id: ++logSeq, at, areas: ['specs', 'rates'], method: 'app', summary: `Added ${addToMenu.code} to the spec menu from ${id}` }
          return {
            tickets,
            specs,
            configLog: [entry, ...s.configLog].slice(0, 60),
            configMeta: { ...s.configMeta, specs: { source: 'app', at }, rates: { source: 'app', at } },
            undo: { entryId: entry.id, before: { specs: s.specs }, meta: s.configMeta, summary: entry.summary },
          }
        })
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
        const keys = [...new Set(areas.flatMap((a) => SLICES[a]))]
        const before: Partial<ConfigData> = {}
        for (const k of keys) (before as Record<string, unknown>)[k] = s[k]
        for (const k of Object.keys(patch) as (keyof ConfigData)[]) (before as Record<string, unknown>)[k] = s[k]
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas, method, summary }
        const meta = { ...s.configMeta }
        for (const a of areas) meta[a] = { source: method, at }
        set({
          ...patch,
          configMeta: meta,
          configLog: [entry, ...s.configLog].slice(0, 60),
          undo: { entryId: entry.id, before, meta: s.configMeta, summary },
        })
      },

      undoConfig: () => {
        const s = get()
        if (!s.undo) return
        const at = nowISO()
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas: [], method: 'undo', summary: `Undid: ${s.undo.summary}` }
        set({ ...s.undo.before, configMeta: s.undo.meta, configLog: [entry, ...s.configLog].slice(0, 60), undo: null })
      },

      restoreSample: (area) => {
        const sample = sampleConfig()
        const s = get()
        const at = nowISO()
        let patch: Partial<ConfigData> = {}
        if (area === 'bus') patch = { bus: sample.bus }
        else if (area === 'suppliers') patch = { suppliers: sample.suppliers }
        else if (area === 'options') patch = { packOptions: sample.packOptions }
        else if (area === 'specs' || area === 'rates') patch = { specs: sample.specs }
        else {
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
        const before: Partial<ConfigData> = {}
        for (const k of Object.keys(patch) as (keyof ConfigData)[]) (before as Record<string, unknown>)[k] = s[k]
        const entry: ConfigLogEntry = { id: ++logSeq, at, areas: [area], method: 'reset', summary: `Restored sample data` }
        const meta = { ...s.configMeta, [area]: { source: 'sample' as const } }
        if (area === 'specs' || area === 'rates') meta.specs = meta.rates = { source: 'sample' }
        set({ ...patch, configMeta: meta, configLog: [entry, ...s.configLog].slice(0, 60), undo: { entryId: entry.id, before, meta: s.configMeta, summary: entry.summary } })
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
      name: 'keyline-demo-v3',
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
