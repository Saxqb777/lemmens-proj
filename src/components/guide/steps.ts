import { useStore } from '../../store/store'
import type { PageKey } from './content'

export interface TourCtx {
  goto: (path: string) => Promise<void>
  click: (selector: string) => Promise<boolean>
  wait: (ms: number) => Promise<void>
  path: () => string
}

export interface TourStep {
  id: string
  page: PageKey
  title: string
  body: string
  hint?: string
  target?: string
  go: (c: TourCtx) => Promise<void>
}

const asRequester = () => {
  const s = useStore.getState()
  if (s.role.kind !== 'requester' || s.role.bu !== 'bmb') s.setRole({ kind: 'requester', bu: 'bmb' })
}
const asLead = () => {
  const s = useStore.getState()
  if (s.role.kind !== 'lead') s.setRole({ kind: 'lead' })
}
const onRequest = async (c: TourCtx) => {
  asRequester()
  await c.goto('/request')
}

export const STEPS: TourStep[] = [
  {
    id: 'welcome',
    page: 'request',
    title: 'Welcome to Keyline',
    body: 'One front door for packaging requests from all four business units. Standard packs are priced instantly. Only the unusual ones reach procurement. This tour clicks through the app for you, so just press Next.',
    go: onRequest,
  },
  {
    id: 'form',
    page: 'request',
    title: 'A complete request, every time',
    body: "Requests start here instead of WhatsApp or email. Required fields can't be skipped, so nothing reaches procurement half-filled.",
    target: '[data-tour="sec-1"]',
    go: onRequest,
  },
  {
    id: 'types',
    page: 'request',
    title: 'Pick the pack type',
    body: 'The form adapts to the pack: a pouch asks for width, height and gusset, a carton for length, width, height and board.',
    target: '[data-tour="tiles"]',
    go: onRequest,
  },
  {
    id: 'mat',
    page: 'request',
    title: 'The pack draws itself',
    body: "As you type, the pack is drawn like a printer's dieline. This one matches standard SUP-02, so the corner marks lock green: In register.",
    target: '[data-tour="mat"]',
    go: async (c) => {
      await onRequest(c)
      await c.click('[data-tour="ex-exact"]')
    },
  },
  {
    id: 'price',
    page: 'request',
    title: 'Instant price and lead time',
    body: "Straight from the supplier rate card. No email to procurement, no waiting. That's the self-service part of the brief.",
    target: '.ro',
    go: onRequest,
  },
  {
    id: 'near',
    page: 'request',
    title: 'Close, but not standard',
    body: "Now the pouch is 5 mm narrower. You can see that the two outlines don't line up. Normally this would become a manual quote.",
    target: '[data-tour="mat"]',
    go: async (c) => {
      await onRequest(c)
      await c.click('[data-tour="ex-near"]')
    },
  },
  {
    id: 'switch',
    page: 'request',
    title: 'The nudge',
    body: 'Keyline offers the standard instead: instant price, faster delivery. The standard option is always the quickest one, so people choose it themselves.',
    hint: 'Try it: drag the pink handle on the drawing until it snaps green, or press Switch to standard.',
    target: '.ro',
    go: onRequest,
  },
  {
    id: 'timing',
    page: 'request',
    title: 'Honest urgency',
    body: "Price breaks show what ordering more would save. Nobody ticks 'urgent': Keyline compares the date needed with the real lead time, including sea freight.",
    target: '[data-tour="timing"]',
    go: onRequest,
  },
  {
    id: 'submit',
    page: 'request',
    title: 'Submit',
    body: 'A standard request is priced on the spot and gets a ticket number. Press Next and the tour will submit this one for you.',
    target: '[data-tour="submitbar"]',
    go: async (c) => {
      await onRequest(c)
      await c.click('[data-tour="ex-exact"]')
    },
  },
  {
    id: 'ticket',
    page: 'ticket',
    title: 'Every request becomes a ticket',
    body: 'Number, status, price, lead time and history in one place. From here the requester raises the PO in their own ERP: Epicor for BMB.',
    target: '.tk__head',
    go: async (c) => {
      asRequester()
      if (c.path() === '/request') {
        await c.click('[data-tour="submit"]')
        await c.wait(500)
      }
      if (!c.path().startsWith('/tickets/')) {
        const t = [...useStore.getState().tickets].reverse().find((x) => x.draft.bu === 'bmb')
        if (t) await c.goto(`/tickets/${t.id}`)
      }
    },
  },
  {
    id: 'tickets',
    page: 'tickets',
    title: 'Tracked, not chased',
    body: 'All requests for the business unit in one list, with live status. No more "any update?" emails.',
    target: '.kpis',
    go: async (c) => {
      asRequester()
      await c.goto('/tickets')
    },
  },
  {
    id: 'role',
    page: 'queue',
    title: 'Now the procurement side',
    body: "We've switched you to the Category Lead. The role switcher here lets you see the app as any business unit or as procurement.",
    target: '.role',
    go: async (c) => {
      asLead()
      await c.goto('/queue')
    },
  },
  {
    id: 'queue',
    page: 'queue',
    title: 'Only the exceptions',
    body: 'The quote queue holds only off-menu requests. Each one arrives complete, with a drawing and the closest standard to compare against.',
    target: '.q__detail, .qempty',
    go: async (c) => {
      asLead()
      await c.goto('/queue')
    },
  },
  {
    id: 'menu',
    page: 'queue',
    title: 'Fix it once',
    body: "When the same pack keeps coming back, tick this when you quote it. It joins the spec menu and the next request like it is priced instantly.",
    target: '.qform__menu, .qempty',
    go: async (c) => {
      asLead()
      await c.goto('/queue')
    },
  },
  {
    id: 'specs',
    page: 'specs',
    title: 'The spec menu',
    body: 'The standard packs agreed with suppliers, each with price bands, supplier and lead time. This is what makes instant pricing possible.',
    target: '.specgrid',
    go: async (c) => {
      asLead()
      await c.goto('/specs')
    },
  },
  {
    id: 'dash',
    page: 'dashboard',
    title: 'The objective, measured',
    body: 'Procurement time spent quoting, week by week, against the 15 h baseline and the target from the brief.',
    target: '.hero',
    go: async (c) => {
      asLead()
      await c.goto('/dashboard')
    },
  },
  {
    id: 'gaps',
    page: 'dashboard',
    title: 'What to standardise next',
    body: "Off-menu packs people keep asking for, ranked. Agree one rate card and those requests stop reaching the queue.",
    target: '.gaps',
    go: async (c) => {
      asLead()
      await c.goto('/dashboard')
    },
  },
  {
    id: 'config',
    page: 'config',
    title: 'Your configuration',
    body: "Everything Keyline runs on lives here: business units, people, suppliers, materials, packs, prices, rules and the targets from the brief. Edit it in the app, or download one Excel file, fill it in and upload it. Keyline checks every row first.",
    target: '.cfg-hero',
    go: async (c) => {
      asLead()
      await c.goto('/config')
    },
  },
  {
    id: 'done',
    page: 'config',
    title: "That's Keyline",
    body: 'Structured intake, instant prices for standard packs, a short queue for the rest, and the numbers to prove it. Restart the tour any time from the sidebar, or press ? on any page for help.',
    go: async () => {},
  },
]
