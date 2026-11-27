/**
 * Configuration ⇄ Excel.
 * - export: a workbook pre-filled with the current configuration, with dropdowns and instructions
 * - import: read a workbook, validate every row against the live configuration, and plan the change
 * The workbook is the migration package: the same file configures the live system.
 */
import type { Cell, Workbook, Worksheet } from 'exceljs'
import { BU_COLORS, ERPS, ORIGINS, PACK_BY_ID, PACK_TYPES } from '../data/catalog'
import type { AreaKey, BU, PackOptions, PackTypeId, Settings, Spec, Supplier } from '../data/types'
import type { ConfigData } from '../store/store'

const loadExcel = async () => (await import('exceljs')).default

/* ── sheet + column definitions ──────────────────────── */
type SheetKey = 'bus' | 'suppliers' | 'options' | 'specs' | 'rates' | 'rules'

interface Col {
  key: string
  header: string
  required?: boolean
  width?: number
  note?: string
  list?: string
  kind?: 'number' | 'date' | 'text'
  aliases?: string[]
}

export const SHEET_NAME: Record<SheetKey, string> = {
  bus: 'Business units',
  suppliers: 'Suppliers',
  options: 'Materials & options',
  specs: 'Spec menu',
  rates: 'Rate cards',
  rules: 'Rules & targets',
}

/** which sheets each configuration area lives on */
export const AREA_SHEETS: Record<AreaKey, SheetKey[]> = {
  bus: ['bus'],
  suppliers: ['suppliers'],
  options: ['options'],
  specs: ['specs', 'rates'],
  rates: ['rates'],
  rules: ['rules'],
  urgency: ['rules'],
  service: ['rules'],
  targets: ['rules'],
}

const DIM_COL: Record<string, string> = { w: 'width', h: 'height', g: 'gusset', l: 'length', d: 'depth', c: 'cutoff' }
const OPT_COL: Record<string, string> = {
  structure: 'material',
  board: 'material',
  material: 'material',
  closure: 'closure',
  window: 'window',
  finish: 'finish',
  style: 'style',
  construction: 'construction',
  wrap: 'wrap',
  insert: 'insert',
  cavities: 'cavities',
  lid: 'lid',
  shape: 'shape',
  print: 'print',
}
const OPT_COLS = ['material', 'closure', 'window', 'finish', 'style', 'construction', 'wrap', 'insert', 'cavities', 'lid', 'shape', 'print']
const OPT_HEADER: Record<string, string> = {
  material: 'Material / laminate / board',
  closure: 'Closure',
  window: 'Window',
  finish: 'Finish',
  style: 'Style',
  construction: 'Construction',
  wrap: 'Wrap',
  insert: 'Insert',
  cavities: 'Cavities',
  lid: 'Lid',
  shape: 'Shape',
  print: 'Print',
}

const COLS: Record<SheetKey, Col[]> = {
  bus: [
    { key: 'code', header: 'BU code', required: true, width: 10, note: 'Short code, 2–4 letters. Used to link packs to business units.' },
    { key: 'name', header: 'Business unit', required: true, width: 20 },
    { key: 'what', header: 'Products', width: 30 },
    { key: 'erp', header: 'ERP', required: true, width: 14, list: 'erp' },
    { key: 'plant', header: 'Plant / site code', width: 16, note: 'Written on PO lines for this BU.' },
    { key: 'mode', header: 'Requests today', required: true, width: 16, list: 'mode', note: 'Informal = WhatsApp/email today. Structured = already through a process.' },
    { key: 'requesters', header: 'Requesters', width: 40, note: 'Names, separated by commas.' },
  ],
  suppliers: [
    { key: 'code', header: 'Supplier code', required: true, width: 14 },
    { key: 'name', header: 'Supplier name', required: true, width: 24 },
    { key: 'kind', header: 'Makes', width: 28 },
    { key: 'origin', header: 'Ships from', required: true, width: 14, list: 'origin' },
    { key: 'city', header: 'City', width: 18 },
    { key: 'freight', header: 'Freight (weeks)', required: true, width: 14, kind: 'number', note: 'Time from dispatch to your warehouse, including clearance.' },
    { key: 'route', header: 'Route', width: 34 },
  ],
  options: [
    { key: 'type', header: 'Pack type', required: true, width: 20, list: 'type' },
    { key: 'field', header: 'Field', required: true, width: 18, list: 'field' },
    { key: 'value', header: 'Allowed value', required: true, width: 34 },
  ],
  specs: [
    { key: 'code', header: 'Spec code', required: true, width: 11 },
    { key: 'name', header: 'Name', required: true, width: 30 },
    { key: 'type', header: 'Pack type', required: true, width: 18, list: 'type' },
    { key: 'usedby', header: 'Used by (BU codes)', required: true, width: 16, note: 'BU codes separated by commas, e.g. AF, BM' },
    { key: 'width', header: 'Width (mm)', width: 11, kind: 'number' },
    { key: 'height', header: 'Height (mm)', width: 11, kind: 'number' },
    { key: 'gusset', header: 'Gusset (mm)', width: 11, kind: 'number' },
    { key: 'length', header: 'Length (mm)', width: 11, kind: 'number' },
    { key: 'depth', header: 'Depth (mm)', width: 11, kind: 'number' },
    { key: 'cutoff', header: 'Cut-off (mm)', width: 11, kind: 'number' },
    ...OPT_COLS.map((k) => ({ key: k, header: OPT_HEADER[k], width: k === 'material' ? 30 : 18, list: `opt_${k}` })),
    { key: 'colours', header: 'Print colours', width: 12, kind: 'number' as const },
    { key: 'supplier', header: 'Supplier code', required: true, width: 13, list: 'supplier' },
    { key: 'prod', header: 'Production (weeks)', required: true, width: 15, kind: 'number' as const },
    { key: 'gsm', header: 'Film g/m²', width: 10, kind: 'number' as const, note: 'Flow-wrap only. Used to convert price per kg into price per pack.' },
  ],
  rates: [
    { key: 'code', header: 'Spec code', required: true, width: 11, list: 'spec' },
    { key: 'per', header: 'Priced per', required: true, width: 11, list: 'per', note: 'unit for everything except flow-wrap film, which is priced per kg.' },
    { key: 'b1from', header: 'Band 1 from qty', required: true, width: 14, kind: 'number' },
    { key: 'b1price', header: 'Band 1 price (AED)', required: true, width: 16, kind: 'number' },
    { key: 'b2from', header: 'Band 2 from qty', width: 14, kind: 'number' },
    { key: 'b2price', header: 'Band 2 price (AED)', width: 16, kind: 'number' },
    { key: 'b3from', header: 'Band 3 from qty', width: 14, kind: 'number' },
    { key: 'b3price', header: 'Band 3 price (AED)', width: 16, kind: 'number' },
    { key: 'b4from', header: 'Band 4 from qty', width: 14, kind: 'number' },
    { key: 'b4price', header: 'Band 4 price (AED)', width: 16, kind: 'number' },
    { key: 'tflat', header: 'Tooling one-off (AED)', width: 18, kind: 'number', note: 'Charged once when the artwork is new: dies, foil blocks.' },
    { key: 'tcol', header: 'Tooling per colour (AED)', width: 20, kind: 'number', note: 'Plates or cylinders, per print colour, for new artwork.' },
    { key: 'valid', header: 'Valid until', required: true, width: 13, kind: 'date' },
  ],
  rules: [
    { key: 'setting', header: 'Setting', required: true, width: 38 },
    { key: 'value', header: 'Value', required: true, width: 14 },
    { key: 'unit', header: 'Unit', width: 14 },
    { key: 'meaning', header: 'What it means', width: 70 },
  ],
}

export interface RuleDef {
  key: keyof Settings
  area: AreaKey
  label: string
  unit: string
  min?: number
  max?: number
  date?: boolean
  meaning: string
}
export const RULES: RuleDef[] = [
  { key: 'tolMm', area: 'rules', label: 'Exact match tolerance', unit: 'mm', min: 0, max: 20, meaning: 'A size within this many mm of a standard counts as the standard.' },
  { key: 'nearPct', area: 'rules', label: 'Close-to-standard range', unit: '%', min: 1, max: 50, meaning: 'Within this % of a standard, the requester is offered a switch.' },
  { key: 'maxOptionDiffs', area: 'rules', label: 'Option differences allowed for a switch', unit: 'count', min: 0, max: 4, meaning: 'How many materials or options may differ and still offer a switch.' },
  { key: 'newArtworkWeeks', area: 'urgency', label: 'New artwork adds', unit: 'weeks', min: 0, max: 8, meaning: 'Extra time for proofs and tooling when the artwork is new.' },
  { key: 'tightBufferDays', area: 'urgency', label: 'Tight if buffer is under', unit: 'days', min: 0, max: 60, meaning: 'Spare days after earliest delivery below which a request is Tight.' },
  { key: 'slaDays', area: 'service', label: 'Quote response time', unit: 'working days', min: 1, max: 15, meaning: 'How fast procurement promises to quote off-menu requests.' },
  { key: 'minutesPerQuote', area: 'service', label: 'Time per manual quote', unit: 'minutes', min: 5, max: 480, meaning: 'Used to measure procurement time spent quoting.' },
  { key: 'baselineHours', area: 'service', label: 'Quoting time before Keyline', unit: 'hours per week', min: 1, max: 80, meaning: 'The starting point the dashboard compares against.' },
  { key: 'targetReductionPct', area: 'targets', label: 'Target reduction in quoting time', unit: '%', min: 1, max: 95, meaning: 'The [X]% in the objective.' },
  { key: 'targetDate', area: 'targets', label: 'Target date', unit: 'date', date: true, meaning: 'The [date] in the objective.' },
]

/* ── helpers ─────────────────────────────────────────── */
const norm = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[^a-z0-9%²]+/g, '')
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function lev(a: string, b: string) {
  const m = a.length, n = b.length
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[m][n]
}
/** exact (case-insensitive) match, or a "did you mean" suggestion */
export function matchList(value: string, list: string[]): { hit?: string; suggestion?: string } {
  const v = value.trim()
  const hit = list.find((x) => x.toLowerCase() === v.toLowerCase()) ?? list.find((x) => norm(x) === norm(v))
  if (hit) return { hit }
  let best: string | undefined
  let bestD = Infinity
  for (const x of list) {
    const d = lev(norm(x), norm(v))
    if (d < bestD) {
      bestD = d
      best = x
    }
  }
  const starts = list.find((x) => norm(x).startsWith(norm(v)) && norm(v).length >= 3)
  if (starts) return { suggestion: starts }
  return bestD <= Math.max(2, Math.floor(norm(v).length / 3)) ? { suggestion: best } : {}
}
const typeOf = (v: string): PackTypeId | undefined => {
  const t = PACK_TYPES.find((p) => norm(p.name) === norm(v) || norm(p.id) === norm(v))
  return t?.id
}
const fieldKey = (type: PackTypeId, v: string) => PACK_BY_ID[type].options.find((o) => norm(o.label) === norm(v) || norm(o.key) === norm(v) || norm(OPT_HEADER[OPT_COL[o.key]]) === norm(v))?.key
const ORIGIN_ALIASES: Record<string, string> = { eu: 'Europe', europe: 'Europe', local: 'UAE', uae: 'UAE', china: 'Asia', india: 'Asia', asia: 'Asia', gcc: 'GCC', ksa: 'GCC', oman: 'GCC' }

/* ── export ──────────────────────────────────────────── */
function styleHeader(ws: Worksheet, cols: Col[]) {
  ws.columns = cols.map((c) => ({ key: c.key, width: c.width ?? 16 }))
  const row = ws.getRow(1)
  cols.forEach((c, i) => {
    const cell = row.getCell(i + 1)
    cell.value = c.header + (c.required ? ' *' : '')
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? 'FFD6136E' : 'FF1C362F' } }
    cell.alignment = { vertical: 'middle', wrapText: true }
    if (c.note) cell.note = c.note
  })
  row.height = 30
  ws.views = [{ state: 'frozen', ySplit: 1 }]
}

function addValidation(ws: Worksheet, cols: Col[], lists: Record<string, string>, rows = 400) {
  cols.forEach((c, i) => {
    const col = i + 1
    for (let r = 2; r <= rows; r++) {
      const cell: Cell = ws.getCell(r, col)
      if (c.list && lists[c.list]) {
        cell.dataValidation = { type: 'list', allowBlank: true, formulae: [lists[c.list]], showErrorMessage: false }
      } else if (c.kind === 'number') {
        cell.dataValidation = {
          type: 'decimal',
          operator: 'greaterThanOrEqual',
          allowBlank: true,
          formulae: [0],
          showErrorMessage: true,
          errorTitle: 'Number needed',
          error: 'Please enter a number (0 or more).',
        }
      } else if (c.kind === 'date') {
        cell.numFmt = 'yyyy-mm-dd'
      }
    }
  })
}

export async function buildWorkbook(cfg: ConfigData, areas: AreaKey[] | 'all'): Promise<Blob> {
  const ExcelJS = await loadExcel()
  const wb: Workbook = new ExcelJS.Workbook()
  wb.creator = 'Keyline'
  wb.created = new Date()
  const sheets: SheetKey[] =
    areas === 'all' ? ['bus', 'suppliers', 'options', 'specs', 'rates', 'rules'] : ([...new Set(areas.flatMap((a) => AREA_SHEETS[a]))] as SheetKey[])

  // instructions first
  const ins = wb.addWorksheet('Instructions', { properties: { tabColor: { argb: 'FF1C362F' } } })
  ins.columns = [{ width: 4 }, { width: 30 }, { width: 90 }]
  const put = (r: number, b: string, c = '', bold = false, size = 11, color = 'FF131719') => {
    const row = ins.getRow(r)
    row.getCell(2).value = b
    row.getCell(3).value = c
    row.getCell(2).font = { bold: true, size, color: { argb: color } }
    row.getCell(3).font = { bold, size: 11, color: { argb: 'FF4A5155' } }
    row.getCell(3).alignment = { wrapText: true, vertical: 'top' }
  }
  put(2, 'Keyline configuration', '', true, 18)
  put(3, '', 'This file is the configuration of your Keyline system. The same file sets up the live (production) version.')
  put(5, 'How to use it', '', true, 13, 'FFD6136E')
  put(6, '1. Edit', 'Change, add or remove rows on the sheets below. The file already contains the current configuration.')
  put(7, '2. Keep the headers', "Don't rename sheets or column headers. Columns marked * (pink) are required.")
  put(8, '3. Use the dropdowns', 'Pack types, ERPs, origins, suppliers and materials have dropdown lists.')
  put(9, '4. Upload', 'Configuration → Upload. Keyline checks every row and shows you the changes before anything is applied.')
  put(11, 'Units', 'Sizes in mm · prices in AED · lead times in weeks · dates as YYYY-MM-DD.')
  put(13, 'Sheets in this file', '', true, 13, 'FFD6136E')
  const desc: Record<SheetKey, string> = {
    bus: 'Your business units: ERP, plant code, how they request today, and who can raise requests.',
    suppliers: 'Your packaging suppliers and how long freight takes from each.',
    options: 'The allowed materials and options per pack type (one row per allowed value).',
    specs: 'Your standard packs: one row per spec. Fill only the size columns that apply to its pack type.',
    rates: 'Agreed prices per volume band for each spec, with tooling and a validity date.',
    rules: 'Matching, urgency, service and target settings.',
  }
  sheets.forEach((k, i) => put(14 + i, SHEET_NAME[k], desc[k]))
  let r = 15 + sheets.length
  if (sheets.includes('specs')) {
    put(r++, 'Sizes per pack type', '', true, 13, 'FFD6136E')
    for (const p of PACK_TYPES) put(r++, p.name, p.dims.map((d) => `${DIM_COL[d.key]} (${d.min}–${d.max} mm)`).join(' · ') + '   |   ' + p.options.map((o) => OPT_HEADER[OPT_COL[o.key]]).join(', '))
  }

  // lists (hidden) for dropdowns
  const listWs = wb.addWorksheet('Lists', { state: 'hidden' })
  const lists: Record<string, string> = {}
  let colIdx = 1
  const addList = (key: string, title: string, values: string[]) => {
    const col = listWs.getColumn(colIdx)
    col.width = 26
    listWs.getCell(1, colIdx).value = title
    values.forEach((v, i) => (listWs.getCell(i + 2, colIdx).value = v))
    const letter = col.letter
    lists[key] = `Lists!$${letter}$2:$${letter}$${Math.max(2, values.length + 1)}`
    colIdx++
  }
  addList('type', 'Pack types', PACK_TYPES.map((p) => p.name))
  addList('field', 'Fields', [...new Set(PACK_TYPES.flatMap((p) => p.options.map((o) => o.label)))])
  addList('erp', 'ERPs', ERPS)
  addList('origin', 'Ships from', ORIGINS)
  addList('mode', 'Requests today', ['Informal', 'Structured'])
  addList('per', 'Priced per', ['unit', 'kg'])
  addList('supplier', 'Supplier codes', cfg.suppliers.map((s) => s.id))
  addList('spec', 'Spec codes', cfg.specs.map((s) => s.code))
  for (const k of OPT_COLS) {
    const vals = new Set<string>()
    for (const p of PACK_TYPES) for (const o of p.options) if (OPT_COL[o.key] === k) (cfg.packOptions[p.id]?.[o.key] ?? o.options).forEach((v) => vals.add(v))
    addList(`opt_${k}`, OPT_HEADER[k], [...vals])
  }

  const buByCode = (id: string) => cfg.bus.find((b) => b.id === id)
  for (const k of sheets) {
    const ws = wb.addWorksheet(SHEET_NAME[k], { properties: { tabColor: { argb: 'FFD6136E' } } })
    const cols = COLS[k]
    styleHeader(ws, cols)
    const rows: Record<string, unknown>[] = []
    if (k === 'bus')
      for (const b of cfg.bus)
        rows.push({ code: b.short, name: b.name, what: b.what, erp: b.erp, plant: b.plant, mode: b.segment === 'snacking' ? 'Informal' : 'Structured', requesters: b.requesters.join(', ') })
    if (k === 'suppliers') for (const s of cfg.suppliers) rows.push({ code: s.id, name: s.name, kind: s.kind, origin: s.origin, city: s.city, freight: s.freightWeeks, route: s.route })
    if (k === 'options')
      for (const p of PACK_TYPES) for (const o of p.options) for (const v of cfg.packOptions[p.id]?.[o.key] ?? o.options) rows.push({ type: p.name, field: o.label, value: v })
    if (k === 'specs')
      for (const s of cfg.specs) {
        const row: Record<string, unknown> = {
          code: s.code,
          name: s.name,
          type: PACK_BY_ID[s.packType].name,
          usedby: s.bus.map((b) => buByCode(b)?.short ?? b).join(', '),
          supplier: s.supplierId,
          prod: s.productionWeeks,
          colours: PACK_BY_ID[s.packType].maxColours ? s.colours : null,
          gsm: s.packType === 'flowwrap' ? s.gsm ?? 38 : null,
        }
        for (const [dk, v] of Object.entries(s.dims)) row[DIM_COL[dk]] = v
        for (const [ok, v] of Object.entries(s.opts)) row[OPT_COL[ok]] = v
        rows.push(row)
      }
    if (k === 'rates')
      for (const s of cfg.specs) {
        const row: Record<string, unknown> = { code: s.code, per: s.packType === 'flowwrap' ? 'kg' : 'unit', tflat: s.tooling.flat ?? null, tcol: s.tooling.perColour ?? null, valid: new Date(s.validUntil + 'T00:00:00') }
        s.bands.slice(0, 4).forEach((b, i) => {
          row[`b${i + 1}from`] = b.min
          row[`b${i + 1}price`] = b.price
        })
        rows.push(row)
      }
    if (k === 'rules')
      for (const d of RULES) rows.push({ setting: d.label, value: d.date ? new Date(String(cfg.settings[d.key]) + 'T00:00:00') : cfg.settings[d.key], unit: d.unit, meaning: d.meaning })
    rows.forEach((row) => ws.addRow(row))
    if (k === 'rules') ws.getColumn(2).numFmt = '0.##'
    addValidation(ws, cols, lists, k === 'rules' ? 1 : 400)
    ws.eachRow((row, n) => {
      if (n > 1 && n % 2 === 0) row.eachCell({ includeEmpty: false }, (c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F7F4' } }))
    })
    if (k === 'rules') {
      ws.getColumn(2).eachCell((c, n) => {
        if (n > 1 && c.value instanceof Date) c.numFmt = 'yyyy-mm-dd'
      })
    }
  }
  wb.views = [{ activeTab: 0, x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, visibility: 'visible' }]
  const buf = await wb.xlsx.writeBuffer()
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export async function downloadWorkbook(cfg: ConfigData, areas: AreaKey[] | 'all', filename: string) {
  const blob = await buildWorkbook(cfg, areas)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

/* ── import: read ────────────────────────────────────── */
type CellV = string | number | Date | null
interface RawRow {
  row: number
  v: Record<string, CellV>
}
export interface RawBook {
  fileName: string
  sheets: Partial<Record<SheetKey, RawRow[]>>
  missingColumns: { sheet: string; column: string }[]
  ignored: string[]
}

function cellValue(c: Cell): CellV {
  const v = c.value as unknown
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return v
  if (typeof v === 'number' || typeof v === 'string') return typeof v === 'string' ? v.trim() || null : v
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  if (typeof v === 'object') {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] }
    if (o.result !== undefined) return o.result instanceof Date ? o.result : (o.result as string | number) ?? null
    if (o.richText) return o.richText.map((t) => t.text).join('').trim() || null
    if (o.text !== undefined) return String(o.text).trim() || null
  }
  return String(v)
}

export async function readWorkbook(file: File): Promise<RawBook> {
  const ExcelJS = await loadExcel()
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const out: RawBook = { fileName: file.name, sheets: {}, missingColumns: [], ignored: [] }
  wb.eachSheet((ws) => {
    const key = (Object.keys(SHEET_NAME) as SheetKey[]).find((k) => norm(SHEET_NAME[k]) === norm(ws.name))
    if (!key) {
      if (!['instructions', 'lists'].includes(norm(ws.name))) out.ignored.push(ws.name)
      return
    }
    const cols = COLS[key]
    const header = ws.getRow(1)
    const map = new Map<number, string>()
    header.eachCell((c, i) => {
      const h = norm(cellValue(c))
      const col = cols.find((x) => norm(x.header) === h || norm(x.key) === h || x.aliases?.some((a) => norm(a) === h))
      if (col) map.set(i, col.key)
    })
    for (const c of cols) if (c.required && ![...map.values()].includes(c.key)) out.missingColumns.push({ sheet: ws.name, column: c.header })
    const rows: RawRow[] = []
    ws.eachRow((row, n) => {
      if (n === 1) return
      const v: Record<string, CellV> = {}
      let any = false
      map.forEach((k, i) => {
        const x = cellValue(row.getCell(i))
        v[k] = x
        if (x !== null) any = true
      })
      if (any) rows.push({ row: n, v })
    })
    out.sheets[key] = rows
  })
  return out
}

/* ── import: plan ────────────────────────────────────── */
export interface Issue {
  level: 'error' | 'warning'
  sheet: string
  row?: number
  column?: string
  message: string
}
export interface AreaChange {
  area: AreaKey
  added: string[]
  updated: { key: string; changes: string[] }[]
  removed: string[]
  unchanged: number
}
export interface ImportPlan {
  fileName: string
  sheets: string[]
  ignored: string[]
  issues: Issue[]
  changes: AreaChange[]
  areas: AreaKey[]
  next: ConfigData
  summary: string
}

const str = (v: CellV) => (v === null || v === undefined ? '' : v instanceof Date ? isoDate(v) : String(v).trim())
const num = (v: CellV): number | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return v
  const n = Number(String(v).replace(/[, ]/g, '').replace(/aed/i, ''))
  return Number.isFinite(n) ? n : NaN
}
const date = (v: CellV): string | null => {
  if (v === null) return null
  if (v instanceof Date) return isoDate(v)
  if (typeof v === 'number') return isoDate(new Date(Math.round((v - 25569) * 864e5)))
  const s = String(v).trim()
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/) ?? s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/)
  if (!m) return null
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]]
  const dt = new Date(+y, +mo - 1, +d)
  return Number.isNaN(+dt) ? null : isoDate(dt)
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bu'
const fmtBands = (s: Spec) => s.bands.map((b) => `${b.min.toLocaleString('en-US')} @ ${b.price}`).join(', ')

export function planImport(
  raw: RawBook,
  cur: ConfigData,
  opts: { mode: 'merge' | 'replace'; only?: AreaKey[]; ticketsByBU: Record<string, number>; ticketsBySpec: Record<string, number> },
): ImportPlan {
  const issues: Issue[] = []
  const err = (sheet: SheetKey, row: number | undefined, column: string | undefined, message: string) => issues.push({ level: 'error', sheet: SHEET_NAME[sheet], row, column, message })
  const warn = (sheet: SheetKey, row: number | undefined, column: string | undefined, message: string) => issues.push({ level: 'warning', sheet: SHEET_NAME[sheet], row, column, message })
  const allowed = (k: SheetKey) => !opts.only || opts.only.some((a) => AREA_SHEETS[a].includes(k))
  const sheets = (Object.keys(raw.sheets) as SheetKey[]).filter(allowed)
  const next: ConfigData = {
    bus: cur.bus.map((b) => ({ ...b, requesters: [...b.requesters] })),
    suppliers: cur.suppliers.map((s) => ({ ...s })),
    packOptions: JSON.parse(JSON.stringify(cur.packOptions)),
    specs: cur.specs.map((s) => ({ ...s, dims: { ...s.dims }, opts: { ...s.opts }, bands: s.bands.map((b) => ({ ...b })), tooling: { ...s.tooling }, bus: [...s.bus] })),
    settings: { ...cur.settings },
  }
  const changes: Record<AreaKey, AreaChange> = Object.fromEntries(
    (['bus', 'suppliers', 'options', 'specs', 'rates', 'rules', 'urgency', 'service', 'targets'] as AreaKey[]).map((a): [AreaKey, AreaChange] => [a, { area: a, added: [], updated: [], removed: [], unchanged: 0 }]),
  ) as unknown as Record<AreaKey, AreaChange>
  for (const m of raw.missingColumns) {
    const k = (Object.keys(SHEET_NAME) as SheetKey[]).find((x) => SHEET_NAME[x] === m.sheet)
    if (k && allowed(k)) err(k, 1, m.column, `Required column "${m.column}" is missing. Download a fresh template to get the right headers.`)
  }

  /* business units */
  if (raw.sheets.bus && allowed('bus')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.bus) {
      const code = str(v.code).toUpperCase()
      const name = str(v.name)
      if (!code) {
        err('bus', row, 'BU code', 'BU code is required.')
        continue
      }
      if (!/^[A-Z0-9]{2,4}$/.test(code)) err('bus', row, 'BU code', `"${code}" should be 2–4 letters or numbers.`)
      if (seen.has(code)) {
        err('bus', row, 'BU code', `${code} appears twice. Each BU needs one row.`)
        continue
      }
      seen.add(code)
      if (!name) err('bus', row, 'Business unit', 'Name is required.')
      let erp = str(v.erp)
      const em = matchList(erp, ERPS)
      if (!erp) err('bus', row, 'ERP', 'ERP is required.')
      else if (em.hit) erp = em.hit
      else err('bus', row, 'ERP', `"${erp}" isn't a known ERP.${em.suggestion ? ` Did you mean "${em.suggestion}"?` : ` Use one of: ${ERPS.join(', ')}.`}`)
      const mode = str(v.mode).toLowerCase()
      const segment: BU['segment'] = mode.startsWith('inf') ? 'snacking' : 'organised'
      if (!mode) warn('bus', row, 'Requests today', 'Not filled in: treated as Structured.')
      else if (!mode.startsWith('inf') && !mode.startsWith('str')) err('bus', row, 'Requests today', `Use "Informal" or "Structured", not "${str(v.mode)}".`)
      const requesters = str(v.requesters)
        .split(/[,;\n]/)
        .map((x) => x.trim())
        .filter(Boolean)
      if (!requesters.length) warn('bus', row, 'Requesters', `No requesters for ${name || code}. Nobody from this BU can be selected yet.`)
      const ex = next.bus.find((b) => b.short.toUpperCase() === code)
      const data = { short: code, name, what: str(v.what), erp, plant: str(v.plant), segment, requesters }
      if (ex) {
        kept.add(ex.id)
        const diff: string[] = []
        if (ex.name !== name) diff.push(`name "${ex.name}" → "${name}"`)
        if (ex.what !== data.what) diff.push('products')
        if (ex.erp !== erp) diff.push(`ERP ${ex.erp} → ${erp}`)
        if (ex.plant !== data.plant) diff.push(`plant ${ex.plant || '—'} → ${data.plant || '—'}`)
        if (ex.segment !== segment) diff.push(`requests today → ${segment === 'snacking' ? 'Informal' : 'Structured'}`)
        if (ex.requesters.join('|') !== requesters.join('|')) diff.push(`requesters (${requesters.length})`)
        Object.assign(ex, data)
        if (diff.length) changes.bus.updated.push({ key: `${code} · ${name}`, changes: diff })
        else changes.bus.unchanged++
      } else {
        let id = slug(name || code)
        while (next.bus.some((b) => b.id === id)) id += '-2'
        next.bus.push({ id, ...data, color: BU_COLORS[next.bus.length % BU_COLORS.length] })
        kept.add(id)
        changes.bus.added.push(`${code} · ${name}`)
      }
    }
    if (opts.mode === 'replace')
      for (const b of [...next.bus])
        if (!kept.has(b.id)) {
          const n = opts.ticketsByBU[b.id] ?? 0
          if (n) err('bus', undefined, undefined, `${b.short} · ${b.name} isn't in the file, but it has ${n} requests, so it can't be removed. Keep its row, or use Merge.`)
          else {
            next.bus = next.bus.filter((x) => x.id !== b.id)
            changes.bus.removed.push(`${b.short} · ${b.name}`)
            for (const s of next.specs) s.bus = s.bus.filter((x) => x !== b.id)
          }
        }
  }

  /* suppliers */
  if (raw.sheets.suppliers && allowed('suppliers')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.suppliers) {
      const code = str(v.code)
      if (!code) {
        err('suppliers', row, 'Supplier code', 'Supplier code is required.')
        continue
      }
      if (seen.has(code.toLowerCase())) {
        err('suppliers', row, 'Supplier code', `${code} appears twice.`)
        continue
      }
      seen.add(code.toLowerCase())
      const name = str(v.name)
      if (!name) err('suppliers', row, 'Supplier name', 'Name is required.')
      let origin = str(v.origin)
      const om = matchList(origin, ORIGINS)
      if (!origin) err('suppliers', row, 'Ships from', 'Required: where the supplier ships from.')
      else if (om.hit) origin = om.hit
      else if (ORIGIN_ALIASES[norm(origin)]) origin = ORIGIN_ALIASES[norm(origin)]
      else err('suppliers', row, 'Ships from', `"${origin}" isn't a known origin.${om.suggestion ? ` Did you mean "${om.suggestion}"?` : ` Use: ${ORIGINS.join(', ')}.`}`)
      const fw = num(v.freight)
      if (fw === null) err('suppliers', row, 'Freight (weeks)', 'Freight time is required (use 0.5 for local delivery).')
      else if (Number.isNaN(fw) || fw < 0 || fw > 26) err('suppliers', row, 'Freight (weeks)', `"${str(v.freight)}" should be a number of weeks between 0 and 26.`)
      const ex = next.suppliers.find((s) => s.id.toLowerCase() === code.toLowerCase())
      const data = { name, kind: str(v.kind), origin, city: str(v.city), freightWeeks: fw ?? 0.5, route: str(v.route), sample: false }
      if (ex) {
        kept.add(ex.id)
        const diff: string[] = []
        if (ex.name !== name) diff.push(`name → "${name}"`)
        if (ex.kind !== data.kind) diff.push('makes')
        if (ex.origin !== origin) diff.push(`ships from ${ex.origin} → ${origin}`)
        if (ex.city !== data.city) diff.push('city')
        if (ex.freightWeeks !== data.freightWeeks) diff.push(`freight ${ex.freightWeeks} → ${data.freightWeeks} wks`)
        if (ex.route !== data.route) diff.push('route')
        Object.assign(ex, data)
        if (diff.length) changes.suppliers.updated.push({ key: `${ex.id} · ${name}`, changes: diff })
        else changes.suppliers.unchanged++
      } else {
        next.suppliers.push({ id: code, ...data })
        kept.add(code)
        changes.suppliers.added.push(`${code} · ${name}`)
      }
    }
    if (opts.mode === 'replace')
      for (const s of [...next.suppliers])
        if (!kept.has(s.id)) {
          next.suppliers = next.suppliers.filter((x) => x.id !== s.id)
          changes.suppliers.removed.push(`${s.id} · ${s.name}`)
        }
  }

  /* materials & options */
  if (raw.sheets.options && allowed('options')) {
    const lists = new Map<string, string[]>()
    for (const { row, v } of raw.sheets.options) {
      const type = typeOf(str(v.type))
      if (!type) {
        const s = matchList(str(v.type), PACK_TYPES.map((p) => p.name)).suggestion
        err('options', row, 'Pack type', `"${str(v.type)}" isn't a pack type.${s ? ` Did you mean "${s}"?` : ''}`)
        continue
      }
      const key = fieldKey(type, str(v.field))
      if (!key) {
        err('options', row, 'Field', `"${str(v.field)}" isn't a field of ${PACK_BY_ID[type].name}. Use: ${PACK_BY_ID[type].options.map((o) => o.label).join(', ')}.`)
        continue
      }
      const val = str(v.value)
      if (!val) {
        err('options', row, 'Allowed value', 'Value is empty.')
        continue
      }
      const k = `${type}|${key}`
      const arr = lists.get(k) ?? []
      if (arr.some((x) => x.toLowerCase() === val.toLowerCase())) warn('options', row, 'Allowed value', `"${val}" is listed twice for ${PACK_BY_ID[type].name} · ${PACK_BY_ID[type].options.find((o) => o.key === key)?.label}.`)
      else arr.push(val)
      lists.set(k, arr)
    }
    lists.forEach((vals, k) => {
      const [type, key] = k.split('|') as [PackTypeId, string]
      const before = next.packOptions[type]?.[key] ?? []
      const added = vals.filter((x) => !before.includes(x))
      const removed = before.filter((x) => !vals.includes(x))
      next.packOptions[type] = { ...next.packOptions[type], [key]: vals }
      const label = `${PACK_BY_ID[type].name} · ${PACK_BY_ID[type].options.find((o) => o.key === key)?.label}`
      if (added.length || removed.length) changes.options.updated.push({ key: label, changes: [...added.map((x) => `+ ${x}`), ...removed.map((x) => `− ${x}`)] })
      else changes.options.unchanged++
    })
  }

  /* spec menu */
  const rateCodes = new Set((raw.sheets.rates && allowed('rates') ? raw.sheets.rates : []).map((r) => str(r.v.code).toUpperCase()))
  if (raw.sheets.specs && allowed('specs')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.specs) {
      const code = str(v.code).toUpperCase()
      if (!code) {
        err('specs', row, 'Spec code', 'Spec code is required.')
        continue
      }
      if (seen.has(code)) {
        err('specs', row, 'Spec code', `${code} appears twice. Each spec needs one row.`)
        continue
      }
      seen.add(code)
      const name = str(v.name)
      if (!name) err('specs', row, 'Name', 'Name is required.')
      const type = typeOf(str(v.type))
      if (!type) {
        const s = matchList(str(v.type), PACK_TYPES.map((p) => p.name)).suggestion
        err('specs', row, 'Pack type', `"${str(v.type)}" isn't a pack type.${s ? ` Did you mean "${s}"?` : ` Use: ${PACK_TYPES.map((p) => p.name).join(', ')}.`}`)
        continue
      }
      const pt = PACK_BY_ID[type]
      const bus: string[] = []
      for (const tok of str(v.usedby).split(/[,;/]/).map((x) => x.trim()).filter(Boolean)) {
        const b = next.bus.find((x) => x.short.toLowerCase() === tok.toLowerCase() || x.name.toLowerCase() === tok.toLowerCase())
        if (b) bus.push(b.id)
        else err('specs', row, 'Used by (BU codes)', `"${tok}" isn't a business unit. Use codes like ${next.bus.map((x) => x.short).join(', ')}.`)
      }
      if (!str(v.usedby)) err('specs', row, 'Used by (BU codes)', 'Say which business units use this spec.')
      const dims: Record<string, number> = {}
      for (const d of pt.dims) {
        const col = DIM_COL[d.key]
        const n = num(v[col])
        const header = COLS.specs.find((c) => c.key === col)!.header
        if (n === null) err('specs', row, header, `${pt.name} needs ${d.label.toLowerCase()} in mm.`)
        else if (Number.isNaN(n)) err('specs', row, header, `"${str(v[col])}" isn't a number.`)
        else if (n < d.min || n > d.max) err('specs', row, header, `${n} mm is outside the range for ${pt.name} (${d.min}–${d.max} mm).`)
        else dims[d.key] = Math.round(n)
      }
      for (const col of ['width', 'height', 'gusset', 'length', 'depth', 'cutoff'])
        if (num(v[col]) !== null && !pt.dims.some((d) => DIM_COL[d.key] === col))
          warn('specs', row, COLS.specs.find((c) => c.key === col)!.header, `Ignored: ${pt.name} doesn't use this size.`)
      const optsOut: Record<string, string> = {}
      for (const o of pt.options) {
        const col = OPT_COL[o.key]
        const val = str(v[col])
        const list = next.packOptions[type]?.[o.key] ?? o.options
        if (!val) {
          err('specs', row, OPT_HEADER[col], `${pt.name} needs ${o.label.toLowerCase()}. Allowed: ${list.join(', ')}.`)
          continue
        }
        const m = matchList(val, list)
        if (m.hit) optsOut[o.key] = m.hit
        else err('specs', row, OPT_HEADER[col], `"${val}" isn't an allowed ${o.label.toLowerCase()} for ${pt.name}.${m.suggestion ? ` Did you mean "${m.suggestion}"?` : ` Add it under Materials & options first.`}`)
      }
      let colours = 0
      if (pt.maxColours > 0) {
        const n = num(v.colours)
        if (n === null || Number.isNaN(n)) err('specs', row, 'Print colours', `${pt.name} needs the number of print colours (1–${pt.maxColours}).`)
        else if (n < 1 || n > pt.maxColours || !Number.isInteger(n)) err('specs', row, 'Print colours', `${n} isn't valid. Use a whole number from 1 to ${pt.maxColours}.`)
        else colours = n
      }
      const sup = next.suppliers.find((s) => s.id.toLowerCase() === str(v.supplier).toLowerCase())
      if (!str(v.supplier)) err('specs', row, 'Supplier code', 'Supplier is required.')
      else if (!sup) err('specs', row, 'Supplier code', `Supplier "${str(v.supplier)}" doesn't exist. Add it on the Suppliers sheet first.`)
      const prod = num(v.prod)
      if (prod === null || Number.isNaN(prod) || prod <= 0 || prod > 40) err('specs', row, 'Production (weeks)', 'Production time in weeks is required (more than 0, up to 40).')
      const gsm = type === 'flowwrap' ? num(v.gsm) ?? 38 : undefined
      const ex = next.specs.find((s) => s.code.toUpperCase() === code)
      const data = { name, packType: type, bus, dims, opts: optsOut, colours, supplierId: sup?.id ?? '', productionWeeks: prod ?? 0, gsm: gsm ?? undefined }
      if (ex) {
        kept.add(ex.id)
        const diff: string[] = []
        if (ex.name !== name) diff.push(`name → "${name}"`)
        if (ex.packType !== type) diff.push(`pack type → ${pt.name}`)
        if (ex.bus.join() !== bus.join()) diff.push(`used by → ${bus.map((b) => next.bus.find((x) => x.id === b)?.short).join(', ')}`)
        if (pt.dims.some((d) => ex.dims[d.key] !== dims[d.key])) diff.push(`size ${pt.dims.map((d) => ex.dims[d.key]).join('×')} → ${pt.dims.map((d) => dims[d.key]).join('×')} mm`)
        for (const o of pt.options) if (ex.opts[o.key] !== optsOut[o.key] && optsOut[o.key]) diff.push(`${o.label.toLowerCase()} → ${optsOut[o.key]}`)
        if (pt.maxColours && ex.colours !== colours) diff.push(`colours ${ex.colours} → ${colours}`)
        if (ex.supplierId !== data.supplierId) diff.push(`supplier → ${data.supplierId}`)
        if (ex.productionWeeks !== data.productionWeeks) diff.push(`production ${ex.productionWeeks} → ${data.productionWeeks} wks`)
        Object.assign(ex, data, { sample: false })
        if (diff.length) changes.specs.updated.push({ key: `${code} · ${name}`, changes: diff })
        else changes.specs.unchanged++
      } else {
        if (!rateCodes.has(code)) err('specs', row, 'Spec code', `New spec ${code} has no prices. Add a row for it on the Rate cards sheet.`)
        next.specs.push({ id: code, code, ...data, bands: [], tooling: {}, validUntil: '', sample: false })
        kept.add(code)
        changes.specs.added.push(`${code} · ${name}`)
      }
    }
    if (opts.mode === 'replace')
      for (const s of [...next.specs])
        if (!kept.has(s.id)) {
          next.specs = next.specs.filter((x) => x.id !== s.id)
          changes.specs.removed.push(`${s.code} · ${s.name}`)
          const n = opts.ticketsBySpec[s.id] ?? 0
          if (n) warn('specs', undefined, undefined, `${s.code} is removed, but ${n} past requests were priced from it. They keep their prices.`)
        }
  }

  /* rate cards */
  if (raw.sheets.rates && allowed('rates')) {
    const seen = new Set<string>()
    for (const { row, v } of raw.sheets.rates) {
      const code = str(v.code).toUpperCase()
      if (!code) {
        err('rates', row, 'Spec code', 'Spec code is required.')
        continue
      }
      if (seen.has(code)) {
        err('rates', row, 'Spec code', `${code} has two rate card rows. Put all bands on one row.`)
        continue
      }
      seen.add(code)
      const spec = next.specs.find((s) => s.code.toUpperCase() === code)
      if (!spec) {
        err('rates', row, 'Spec code', `${code} isn't on the spec menu. Add it on the Spec menu sheet first.`)
        continue
      }
      const per = str(v.per).toLowerCase()
      const wantKg = spec.packType === 'flowwrap'
      if (per && per !== 'unit' && per !== 'kg') err('rates', row, 'Priced per', `Use "unit" or "kg", not "${str(v.per)}".`)
      else if (per && (per === 'kg') !== wantKg) err('rates', row, 'Priced per', wantKg ? 'Flow-wrap film is priced per kg.' : `${PACK_BY_ID[spec.packType].name} is priced per unit, not per kg.`)
      const bands: { min: number; price: number }[] = []
      let bad = false
      for (let i = 1; i <= 4; i++) {
        const f = num(v[`b${i}from`])
        const p = num(v[`b${i}price`])
        if (f === null && p === null) continue
        const col = `Band ${i}`
        if (f === null || p === null) {
          err('rates', row, col, `Band ${i} needs both a quantity and a price.`)
          bad = true
          continue
        }
        if (Number.isNaN(f) || f <= 0) {
          err('rates', row, `${col} from qty`, `"${str(v[`b${i}from`])}" isn't a valid quantity.`)
          bad = true
          continue
        }
        if (Number.isNaN(p) || p <= 0) {
          err('rates', row, `${col} price (AED)`, `"${str(v[`b${i}price`])}" isn't a valid price. Prices must be above 0.`)
          bad = true
          continue
        }
        const prev = bands[bands.length - 1]
        if (prev && f <= prev.min) {
          err('rates', row, `${col} from qty`, `Band ${i} starts at ${f.toLocaleString('en-US')}, which isn't above band ${i - 1} (${prev.min.toLocaleString('en-US')}).`)
          bad = true
        }
        if (prev && p >= prev.price) warn('rates', row, `${col} price (AED)`, `${code}: the price doesn't drop at a higher quantity (${prev.price} → ${p}). Is that right?`)
        bands.push({ min: f, price: p })
      }
      if (!bands.length && !bad) err('rates', row, 'Band 1', 'At least one price band is needed.')
      const tf = num(v.tflat)
      const tc = num(v.tcol)
      if (tf !== null && (Number.isNaN(tf) || tf < 0)) err('rates', row, 'Tooling one-off (AED)', 'Tooling must be 0 or more.')
      if (tc !== null && (Number.isNaN(tc) || tc < 0)) err('rates', row, 'Tooling per colour (AED)', 'Tooling must be 0 or more.')
      const valid = date(v.valid)
      if (!str(v.valid)) err('rates', row, 'Valid until', 'Validity date is required (YYYY-MM-DD).')
      else if (!valid) err('rates', row, 'Valid until', `"${str(v.valid)}" isn't a date. Use YYYY-MM-DD.`)
      else if (valid < isoDate(new Date())) warn('rates', row, 'Valid until', `${code}'s rate card expired on ${valid}. Prices will still show, but it's worth renewing.`)
      if (bad || !bands.length) continue
      const before = { bands: fmtBands(spec), tooling: `${spec.tooling.flat ?? 0}/${spec.tooling.perColour ?? 0}`, valid: spec.validUntil }
      const wasNew = !spec.bands.length
      spec.bands = bands
      spec.tooling = { ...(tf ? { flat: tf } : {}), ...(tc ? { perColour: tc } : {}) }
      spec.validUntil = valid ?? spec.validUntil
      spec.sample = false
      const diff: string[] = []
      if (before.bands !== fmtBands(spec)) diff.push(`prices ${before.bands || '—'} → ${fmtBands(spec)}`)
      if (before.tooling !== `${spec.tooling.flat ?? 0}/${spec.tooling.perColour ?? 0}`) diff.push('tooling')
      if (before.valid !== spec.validUntil) diff.push(`valid until ${spec.validUntil}`)
      if (wasNew) changes.rates.added.push(`${code} · ${fmtBands(spec)}`)
      else if (diff.length) changes.rates.updated.push({ key: `${code} · ${spec.name}`, changes: diff })
      else changes.rates.unchanged++
    }
  }

  /* rules & targets */
  if (raw.sheets.rules && allowed('rules')) {
    for (const { row, v } of raw.sheets.rules) {
      const def = RULES.find((d) => norm(d.label) === norm(v.setting) || norm(d.key) === norm(v.setting))
      if (!def) {
        warn('rules', row, 'Setting', `"${str(v.setting)}" isn't a setting Keyline knows. Ignored.`)
        continue
      }
      if (opts.only && !opts.only.includes(def.area)) continue
      if (def.date) {
        const d = date(v.value)
        if (!d) {
          err('rules', row, 'Value', `${def.label}: "${str(v.value)}" isn't a date. Use YYYY-MM-DD.`)
          continue
        }
        if (d !== next.settings[def.key]) {
          changes[def.area].updated.push({ key: def.label, changes: [`${next.settings[def.key]} → ${d}`] })
          ;(next.settings as unknown as Record<string, unknown>)[def.key] = d
        } else changes[def.area].unchanged++
        continue
      }
      const n = num(v.value)
      if (n === null || Number.isNaN(n)) {
        err('rules', row, 'Value', `${def.label} needs a number.`)
        continue
      }
      if ((def.min !== undefined && n < def.min) || (def.max !== undefined && n > def.max)) {
        err('rules', row, 'Value', `${def.label}: ${n} is outside the allowed range (${def.min}–${def.max} ${def.unit}).`)
        continue
      }
      if (n !== next.settings[def.key]) {
        changes[def.area].updated.push({ key: def.label, changes: [`${next.settings[def.key]} → ${n} ${def.unit}`] })
        ;(next.settings as unknown as Record<string, unknown>)[def.key] = n
      } else changes[def.area].unchanged++
    }
  }

  /* cross-checks on the final configuration */
  for (const s of next.specs) {
    const pt = PACK_BY_ID[s.packType]
    for (const o of pt.options) {
      const list = next.packOptions[s.packType]?.[o.key] ?? o.options
      if (s.opts[o.key] && !list.includes(s.opts[o.key]))
        err('options', undefined, undefined, `${s.code} uses ${o.label.toLowerCase()} "${s.opts[o.key]}", which is no longer allowed for ${pt.name}. Keep it in the list, or change ${s.code} first.`)
    }
    if (s.supplierId && !next.suppliers.some((x) => x.id === s.supplierId))
      err('suppliers', undefined, undefined, `${s.code} is supplied by ${s.supplierId}, which would be removed. Keep the supplier, or move ${s.code} to another supplier.`)
    if (!s.bus.length) err('specs', undefined, undefined, `${s.code} would no longer be used by any business unit.`)
  }

  const out = (Object.values(changes) as AreaChange[]).filter((c) => c.added.length || c.updated.length || c.removed.length)
  const areas = out.map((c) => c.area)
  const parts = out.map((c) => {
    const bits = [c.added.length && `${c.added.length} added`, c.updated.length && `${c.updated.length} updated`, c.removed.length && `${c.removed.length} removed`].filter(Boolean)
    return `${AREA_LABEL[c.area]}: ${bits.join(', ')}`
  })
  return {
    fileName: raw.fileName,
    sheets: sheets.map((k) => SHEET_NAME[k]),
    ignored: raw.ignored,
    issues,
    changes: out,
    areas,
    next,
    summary: `${raw.fileName} · ${parts.join(' · ') || 'no changes'}`,
  }
}

export const AREA_LABEL: Record<AreaKey, string> = {
  bus: 'Business units',
  suppliers: 'Suppliers',
  options: 'Materials & options',
  specs: 'Spec menu',
  rates: 'Rate cards',
  rules: 'Matching rules',
  urgency: 'Lead time & urgency',
  service: 'Procurement service',
  targets: 'Targets',
}

export type { PackOptions, Supplier }
