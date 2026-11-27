export type PageKey = 'request' | 'tickets' | 'ticket' | 'queue' | 'specs' | 'dashboard' | 'config'

export function pageKeyFor(pathname: string): PageKey {
  const [, a, b] = pathname.split('/')
  if (a === 'tickets') return b ? 'ticket' : 'tickets'
  if (a === 'queue' || a === 'specs' || a === 'dashboard' || a === 'config') return a
  if (a === 'setup') return 'config'
  return 'request'
}

export interface HelpPage {
  title: string
  purpose: string
  who: string
  whoTone: 'bu' | 'proc' | 'both'
  can: string[]
  tip: string
  flow: PageKey
}

export const HELP: Record<PageKey, HelpPage> = {
  request: {
    title: 'New request',
    purpose: 'Where a business unit asks for packaging. One form for everyone, instead of WhatsApp and email.',
    who: 'BU requesters: planners at Al Foah, BMB, AAFB and Grand Mills',
    whoTone: 'bu',
    can: [
      "Describe the pack: product, pack type, sizes, material, print colours, quantity and date needed. Required fields can't be skipped.",
      'Watch the drawing update as you type. Drag the pink handles on it to resize.',
      'If it matches the spec menu, the price and lead time appear straight away.',
      "If it's close, switch to the standard in one click. If it's new, it goes to procurement.",
    ],
    tip: 'Use the Try buttons at the top to load an example.',
    flow: 'request',
  },
  tickets: {
    title: 'Requests',
    purpose: 'Every request with its ticket number and status, so nobody chases by email.',
    who: 'Requesters see their business unit. The Category Lead sees every business unit.',
    whoTone: 'both',
    can: [
      'Filter by status: priced, with procurement, PO raised.',
      'Search by ticket number, product or pack type.',
      'Open a ticket to see its price, lead time and history.',
    ],
    tip: 'Requests that are priced but not ordered within 14 days close automatically.',
    flow: 'ticket',
  },
  ticket: {
    title: 'Ticket',
    purpose: 'One request: what was asked for, the price, the lead time and everything that happened to it.',
    who: 'The requester, and procurement for anything off-menu',
    whoTone: 'both',
    can: [
      "See the indicative price from the rate card, or procurement's quote.",
      'Read the lead-time bar: artwork, production, freight and the date needed.',
      "Raise the PO: downloads a ready-made line for the business unit's ERP (Infor, Epicor or SAP).",
      "Cancel the request if it's no longer needed.",
    ],
    tip: 'Urgent, Tight or Planned is worked out from the dates, never chosen by hand.',
    flow: 'ticket',
  },
  queue: {
    title: 'Quote queue',
    purpose: "Procurement's inbox. Only requests that don't match the spec menu arrive here.",
    who: 'Category Lead · Packaging',
    whoTone: 'proc',
    can: [
      'Work through requests by due date. Press j and k to move between them.',
      'Compare the request with the closest standard on the drawing.',
      'Send a quote: supplier, unit price, tooling and lead time.',
      'Tick "Add to the spec menu" so the next request like this is priced instantly.',
    ],
    tip: 'The numbers top right show how many requests this week were priced without you.',
    flow: 'queue',
  },
  specs: {
    title: 'Spec menu',
    purpose: 'The standard packs agreed with suppliers. A request that matches one of these is priced instantly.',
    who: 'Everyone can browse. Only the Category Lead can edit rate cards.',
    whoTone: 'both',
    can: [
      'Filter by pack type or business unit.',
      'Open a spec to see its price bands, supplier and lead time.',
      'Start a request from a spec in one click.',
      'As Category Lead: edit prices, and add or remove specs.',
    ],
    tip: 'Specs tagged Sample use placeholder figures until real rate cards are loaded.',
    flow: 'specs',
  },
  dashboard: {
    title: 'Dashboard',
    purpose: "The brief's objective, measured: how much procurement time goes on quoting, and why.",
    who: 'Category Lead and management',
    whoTone: 'proc',
    can: [
      'Compare quoting hours per week with the 15 h baseline and the target.',
      'Track self-service rate, quote wait, urgency and spend.',
      'Switch between informal BUs, structured BUs or all BUs. The headline quoting-time figure always measures the informal (snacking) BUs, where the brief’s baseline comes from.',
      'Add packs people keep asking for to the menu, from "Gaps in the spec menu".',
    ],
    tip: 'Hover any bar to see the numbers. "Table" shows the data behind a chart.',
    flow: 'dashboard',
  },
  config: {
    title: 'Configuration',
    purpose: 'The settings Keyline runs on. Business units, people, suppliers, materials, packs, prices and rules all live here, and every page follows them.',
    who: 'Category Lead (only procurement, in the live system)',
    whoTone: 'proc',
    can: [
      'Edit any area in the app: tables and forms, with Save and Discard.',
      'Or download the Excel workbook, already filled in, change it, and upload it back.',
      'Every upload is checked row by row before anything changes. Problems show the sheet, row and column, with suggestions.',
      'Every change is listed in Change history, and the last one can be undone.',
    ],
    tip: 'The workbook is the configuration itself. The same file sets up the live system.',
    flow: 'config',
  },
}

export const FLOW: { key: PageKey; label: string }[] = [
  { key: 'request', label: 'Request' },
  { key: 'ticket', label: 'Ticket' },
  { key: 'queue', label: 'Quote queue' },
  { key: 'specs', label: 'Spec menu' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'config', label: 'Configuration' },
]
