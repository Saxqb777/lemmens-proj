import { addDays, formatISO } from 'date-fns'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { BU_BY_ID, DEFAULT_SETTINGS, LEAD_NAME, SPECS, SUPPLIERS } from '../data/catalog'
import { seedTickets } from '../data/seed'
import type { MatchResult, Quote, RequestDraft, Role, Settings, Spec, Supplier, Ticket } from '../data/types'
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

interface State {
  role: Role
  specs: Spec[]
  suppliers: Supplier[]
  tickets: Ticket[]
  settings: Settings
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
  updateSpec: (id: string, patch: Partial<Spec>) => void
  addSpec: (spec: Spec) => void
  removeSpec: (id: string) => void
  updateSupplier: (id: string, patch: Partial<Supplier>) => void
  updateSettings: (patch: Partial<Settings>) => void
  confirm: (key: string, v: boolean) => void
  toast: (text: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  reset: () => void
}

const fresh = () => {
  const settings: Settings = { ...DEFAULT_SETTINGS, confirmed: { ...DEFAULT_SETTINGS.confirmed } }
  const specs = SPECS.map((s) => ({ ...s, dims: { ...s.dims }, opts: { ...s.opts }, bands: s.bands.map((b) => ({ ...b })) }))
  const suppliers = SUPPLIERS.map((s) => ({ ...s }))
  return { settings, specs, suppliers, tickets: seedTickets(specs, suppliers, settings) }
}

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
        const bu = BU_BY_ID[draft.bu]
        const role = get().role
        const requester = role.kind === 'requester' ? bu.requesters[0] : LEAD_NAME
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
          return { tickets, specs }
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
                  events: [...t.events, { at, kind: 'ordered', text: `PO line exported for ${BU_BY_ID[t.draft.bu].erp}`, by: t.requester }],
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

      updateSpec: (id, patch) => set((s) => ({ specs: s.specs.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      addSpec: (spec) => set((s) => ({ specs: [...s.specs, spec] })),
      removeSpec: (id) => set((s) => ({ specs: s.specs.filter((x) => x.id !== id) })),
      updateSupplier: (id, patch) => set((s) => ({ suppliers: s.suppliers.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      confirm: (key, v) => set((s) => ({ settings: { ...s.settings, confirmed: { ...s.settings.confirmed, [key]: v } } })),

      toast: (text, tone = 'ok') => {
        const id = toastSeq++
        set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }))
        setTimeout(() => get().dismissToast(id), 3600)
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      reset: () => set({ ...fresh(), role: { kind: 'requester', bu: 'bmb' } }),
    }),
    {
      name: 'keyline-demo-v2',
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        role: s.role,
        specs: s.specs,
        suppliers: s.suppliers,
        tickets: s.tickets,
        settings: s.settings,
        tour: s.tour,
        tourSeen: s.tourSeen,
        helpSeen: s.helpSeen,
      }),
    },
  ),
)

export const useSpec = (id?: string) => useStore((s) => s.specs.find((x) => x.id === id))
export const useSupplier = (id?: string) => useStore((s) => s.suppliers.find((x) => x.id === id))
