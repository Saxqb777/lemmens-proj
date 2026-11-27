/** business units are configuration, so ids are plain strings */
export type BUId = string
export type ERP = string

export interface BU {
  id: BUId
  name: string
  /** short code, also the key in the Excel template */
  short: string
  what: string
  erp: ERP
  /** plant / site code written on PO lines */
  plant: string
  /** how this BU requests today: snacking = informal, organised = structured */
  segment: 'snacking' | 'organised'
  requesters: string[]
  color: string
}

export type PackTypeId = 'pouch' | 'flowwrap' | 'carton' | 'rigid' | 'tray' | 'label' | 'shipper'

export interface DimField {
  key: string
  label: string
  short: string
  min: number
  max: number
}

export interface OptionField {
  key: string
  label: string
  options: string[]
}

export interface PackType {
  id: PackTypeId
  name: string
  noun: string
  nounPlural: string
  blurb: string
  dims: DimField[]
  options: OptionField[]
  maxColours: number
  pricedBy: 'unit' | 'kg'
}

export interface PriceBand {
  /** minimum quantity for this band: units, or kg when pricedBy = kg */
  min: number
  /** AED per unit, or AED per kg when pricedBy = kg */
  price: number
}

export interface Spec {
  id: string
  code: string
  name: string
  packType: PackTypeId
  bus: BUId[]
  dims: Record<string, number>
  opts: Record<string, string>
  colours: number
  supplierId: string
  productionWeeks: number
  bands: PriceBand[]
  tooling: { perColour?: number; flat?: number }
  /** film grammage, flow-wrap only */
  gsm?: number
  validUntil: string
  sample: boolean
  addedFrom?: string
}

export interface Supplier {
  id: string
  name: string
  kind: string
  /** 'UAE' means local delivery; anything else is an import */
  origin: string
  city: string
  freightWeeks: number
  route: string
  sample: boolean
}

export type Artwork = 'repeat' | 'new'

export interface RequestDraft {
  bu: BUId
  product: string
  packType: PackTypeId
  dims: Record<string, number>
  opts: Record<string, string>
  colours: number
  artwork: Artwork
  qty: number
  needBy: string
  notes: string
}

export type MatchStatus = 'standard' | 'near' | 'custom'

export interface Diff {
  key: string
  kind: 'dim' | 'opt' | 'colours' | 'qty'
  label: string
  requested: string
  standard: string
  fixValue: number | string
}

export interface MatchResult {
  status: MatchStatus
  spec?: Spec
  diffs: Diff[]
}

export type Urgency = 'urgent' | 'tight' | 'planned'

/** one step of a lead time: artwork, production, freight */
export interface LeadPart {
  label: string
  weeks: number
  tone: 'art' | 'make' | 'ship'
}

export interface Quote {
  unit: number
  total: number
  tooling: number
  leadWeeks: number
  /** how leadWeeks breaks down, fixed when the quote is made so later config changes don't move it */
  leadParts?: LeadPart[]
  supplierId: string
  at: string
  by: 'rate card' | 'procurement'
  note?: string
}

export type TicketStatus = 'priced' | 'review' | 'quoted' | 'ordered' | 'delivered' | 'cancelled'

export interface TicketEvent {
  at: string
  kind:
    | 'created'
    | 'priced'
    | 'switched'
    | 'routed'
    | 'quoted'
    | 'ordered'
    | 'delivered'
    | 'cancelled'
    | 'menu'
  text: string
  by: string
}

export interface Ticket {
  id: string
  createdAt: string
  requester: string
  draft: RequestDraft
  outcome: 'standard' | 'switched' | 'custom'
  specId?: string
  /** the spec code it was priced or quoted as, kept even if that spec later leaves the menu */
  specCode?: string
  closestSpecId?: string
  diffs: Diff[]
  status: TicketStatus
  quote?: Quote
  pricedAt?: string
  orderedAt?: string
  urgency: Urgency
  earliest: string
  /** lead time estimate when the request was made */
  leadParts?: LeadPart[]
  /** when procurement's quote is due (set when the request is routed) */
  dueAt?: string
  events: TicketEvent[]
}

export interface Settings {
  tolMm: number
  nearPct: number
  minutesPerQuote: number
  baselineHours: number
  targetReductionPct: number
  targetDate: string
  slaDays: number
  tightBufferDays: number
  newArtworkWeeks: number
  maxOptionDiffs: number
}

/** allowed values for each option field, per pack type */
export type PackOptions = Record<PackTypeId, Record<string, string[]>>

export type AreaKey = 'bus' | 'suppliers' | 'options' | 'specs' | 'rates' | 'rules' | 'urgency' | 'service' | 'targets'

export interface AreaMeta {
  source: 'sample' | 'app' | 'excel'
  at?: string
}

export interface ConfigLogEntry {
  id: number
  at: string
  areas: AreaKey[]
  method: 'app' | 'excel' | 'undo' | 'reset'
  summary: string
}

export type Role = { kind: 'requester'; bu: BUId } | { kind: 'lead' }
