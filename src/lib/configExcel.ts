/**
 * Configuration ⇄ Excel.
 * - export: a workbook pre-filled with the current configuration, with dropdowns and instructions
 * - import: read a workbook, validate every row against the live configuration, and plan the change
 * The workbook is the migration package: the same file configures the live system.
 */
import { format } from 'date-fns'
import type { Cell, Workbook, Worksheet } from 'exceljs'
import { BU_COLORS, ERPS, ORIGINS, PACK_BY_ID, PACK_TYPES } from '../data/catalog'
import type { AreaKey, BU, PackOptions, PackTypeId, Spec, Supplier, Ticket } from '../data/types'
import type { ConfigData } from '../store/store'
import { compareIntegrity } from './integrity'
import { AREA_LABEL, count } from './labels'
import { LIMITS, RULES, ruleError } from './rules'
import { codeFormatProblem, nextCode, uniqueSpecId } from './specs'

export { AREA_LABEL, RULES }
export type { RuleDef } from './rules'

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

/* ── helpers ─────────────────────────────────────────── */
const norm = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[^a-z0-9%²]+/g, '')
/** Excel dates are calendar days, so they are written and read in UTC: the day never shifts with the time zone */
const isoDate = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
const utcDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const todayISO = () => format(new Date(), 'yyyy-MM-dd')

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
        const row: Record<string, unknown> = { code: s.code, per: s.packType === 'flowwrap' ? 'kg' : 'unit', tflat: s.tooling.flat ?? null, tcol: s.tooling.perColour ?? null, valid: s.validUntil ? utcDate(s.validUntil) : null }
        s.bands.slice(0, 4).forEach((b, i) => {
          row[`b${i + 1}from`] = b.min
          row[`b${i + 1}price`] = b.price
        })
        rows.push(row)
      }
    if (k === 'rules')
      for (const d of RULES) rows.push({ setting: d.label, value: d.date ? utcDate(String(cfg.settings[d.key])) : cfg.settings[d.key], unit: d.unit, meaning: d.meaning })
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
  /** the column keys each sheet actually has: a column that isn't there is left alone, never cleared */
  columns: Partial<Record<SheetKey, string[]>>
  missingColumns: { sheet: SheetKey; column: string }[]
  unknownColumns: { sheet: SheetKey; column: string; duplicate?: boolean }[]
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
  const out: RawBook = { fileName: file.name, sheets: {}, columns: {}, missingColumns: [], unknownColumns: [], ignored: [] }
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
      const text = String(cellValue(c) ?? '').replace(/\s*\*\s*$/, '').trim()
      if (!text) return
      const h = norm(text)
      const col = cols.find((x) => norm(x.header) === h || norm(x.key) === h || x.aliases?.some((a) => norm(a) === h))
      if (!col) out.unknownColumns.push({ sheet: key, column: text })
      else if ([...map.values()].includes(col.key)) out.unknownColumns.push({ sheet: key, column: text, duplicate: true })
      else map.set(i, col.key)
    })
    out.columns[key] = [...map.values()]
    for (const c of cols) if (c.required && ![...map.values()].includes(c.key)) out.missingColumns.push({ sheet: key, column: c.header })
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

/** a number from a cell: "0,55" is a decimal comma, "10,000" a thousands separator */
export const num = (v: CellV): number | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return v
  if (v instanceof Date) return NaN
  let t = String(v).trim().replace(/aed/gi, '').replace(/\s+/g, '')
  if (/^-?\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.')
  else t = t.replace(/,/g, '')
  if (!t) return NaN
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const realDay = (y: number, m: number, d: number) => {
  if (y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/**
 * A calendar date from a cell. Real Excel dates and YYYY-MM-DD text are read as they are.
 * Day/month text is only accepted when it can't be misread (31/12/2027 or 12/31/2027); 05/06/2027 is refused.
 */
export function parseDate(v: CellV): { iso?: string; error?: string } {
  if (v === null || v === undefined || v === '') return {}
  // Keyline writes dates at UTC midnight; rounding to the nearest UTC day also reads files saved at local midnight anywhere
  if (v instanceof Date) return Number.isNaN(+v) ? { error: "isn't a date. Use YYYY-MM-DD." } : { iso: isoDate(new Date(Math.round(+v / 864e5) * 864e5)) }
  if (typeof v === 'number') {
    if (!(v > 0 && v < 2958466)) return { error: "isn't a date. Use YYYY-MM-DD." }
    return { iso: isoDate(new Date(Math.round((v - 25569) * 864e5))) }
  }
  const s = String(v).trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/)
  if (m) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]]
    return realDay(y, mo, d) ? { iso: ymd(y, mo, d) } : { error: "isn't a real date (check the month and the day). Use YYYY-MM-DD." }
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (m) {
    const [a, b, y] = [+m[1], +m[2], +m[3]]
    let day: number, month: number
    if (a > 12 && b <= 12) [day, month] = [a, b]
    else if (b > 12 && a <= 12) [day, month] = [b, a]
    else if (a === b) [day, month] = [a, a]
    else if (a > 12 && b > 12) return { error: "isn't a real date. Use YYYY-MM-DD." }
    else return { error: `could be ${a} ${MONTHS[b - 1]} or ${b} ${MONTHS[a - 1]}. Write it as YYYY-MM-DD so it can't be misread.` }
    return realDay(y, month, day) ? { iso: ymd(y, month, day) } : { error: "isn't a real date (check the month and the day). Use YYYY-MM-DD." }
  }
  return { error: "isn't a date. Use YYYY-MM-DD." }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bu'
const fmtBands = (s: Spec) => s.bands.map((b) => `${b.min.toLocaleString('en-US')} @ ${b.price}`).join(', ')
const header = (k: SheetKey, key: string) => COLS[k].find((c) => c.key === key)?.header ?? key
const AREA_SHEET: Record<AreaKey, SheetKey> = { bus: 'bus', suppliers: 'suppliers', options: 'options', specs: 'specs', rates: 'rates', rules: 'rules', urgency: 'rules', service: 'rules', targets: 'rules' }

export function planImport(
  raw: RawBook,
  cur: ConfigData,
  opts: { mode: 'merge' | 'replace'; only?: AreaKey[]; ticketsByBU: Record<string, number>; ticketsBySpec: Record<string, number>; tickets?: Ticket[] },
): ImportPlan {
  const issues: Issue[] = []
  const err = (sheet: SheetKey, row: number | undefined, column: string | undefined, message: string) => issues.push({ level: 'error', sheet: SHEET_NAME[sheet], row, column, message })
  const warn = (sheet: SheetKey, row: number | undefined, column: string | undefined, message: string) => issues.push({ level: 'warning', sheet: SHEET_NAME[sheet], row, column, message })
  const allowed = (k: SheetKey) => !opts.only || opts.only.some((a) => AREA_SHEETS[a].includes(k))
  const present = (Object.keys(raw.sheets) as SheetKey[]).filter(allowed)
  const has = (k: SheetKey, col: string) => !raw.columns?.[k] || raw.columns[k]!.includes(col)
  const tickets = opts.tickets ?? []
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

  /* the file as a whole: right sheets, right columns */
  if (!present.length) {
    if (opts.only) {
      const a = opts.only[0]
      const k = AREA_SHEETS[a][0]
      err(k, undefined, undefined, `This file has no ${SHEET_NAME[k]} sheet. Download the ${AREA_LABEL[a]} template.`)
    } else issues.push({ level: 'error', sheet: 'Workbook', message: "This file has no sheets Keyline recognises. Download the configuration workbook and fill that in." })
  }
  const skipped = new Set<SheetKey>()
  for (const k of present) {
    const missing = raw.missingColumns.filter((m) => m.sheet === k).map((m) => m.column)
    if (!missing.length) continue
    skipped.add(k)
    err(k, 1, missing.join(', '), `Required column${missing.length > 1 ? 's' : ''} ${missing.map((c) => `'${c}'`).join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing, so nothing on this sheet was read. Download a fresh template to get the right headers.`)
  }
  for (const u of raw.unknownColumns ?? [])
    if (allowed(u.sheet) && !skipped.has(u.sheet))
      warn(u.sheet, 1, u.column, u.duplicate ? `Column '${u.column}' appears twice. Only the first one was read.` : `Column '${u.column}' isn't recognised and was ignored.`)
  const sheets = present.filter((k) => !skipped.has(k))
  const reads = (k: SheetKey) => sheets.includes(k)
  /** specs whose rows already carry an issue: the final cross-check doesn't repeat it */
  const flagged = new Set<string>()

  /* business units */
  if (reads('bus')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.bus!) {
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
      const ex = next.bus.find((b) => b.short.toUpperCase() === code)
      const requesters = has('bus', 'requesters')
        ? str(v.requesters)
            .split(/[,;\n]/)
            .map((x) => x.trim())
            .filter(Boolean)
        : ex?.requesters ?? []
      if (has('bus', 'requesters') && !requesters.length) warn('bus', row, 'Requesters', `No requesters for ${name || code}. Nobody from this BU can be selected yet.`)
      const data = {
        short: code,
        name,
        what: has('bus', 'what') ? str(v.what) : ex?.what ?? '',
        erp,
        plant: has('bus', 'plant') ? str(v.plant) : ex?.plant ?? '',
        segment,
        requesters,
      }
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
          if (n) err('bus', undefined, undefined, `${b.short} · ${b.name} isn't in the file, but it has ${count(n, 'request')}, so it can't be removed. Keep its row, or use Merge.`)
          else {
            next.bus = next.bus.filter((x) => x.id !== b.id)
            changes.bus.removed.push(`${b.short} · ${b.name}`)
            for (const s of next.specs) s.bus = s.bus.filter((x) => x !== b.id)
          }
        }
  }

  /* suppliers */
  if (reads('suppliers')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.suppliers!) {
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
      const { min: fMin, max: fMax } = LIMITS.freightWeeks
      if (fw === null) err('suppliers', row, 'Freight (weeks)', 'Freight time is required (use 0.5 for local delivery).')
      else if (Number.isNaN(fw) || fw < fMin || fw > fMax) err('suppliers', row, 'Freight (weeks)', `"${str(v.freight)}" should be a number of weeks between ${fMin} and ${fMax}.`)
      const ex = next.suppliers.find((s) => s.id.toLowerCase() === code.toLowerCase())
      const keep = (key: 'kind' | 'city' | 'route', col: string) => (has('suppliers', col) ? str(v[col]) : ex?.[key] ?? '')
      const okFreight = fw !== null && !Number.isNaN(fw) && fw >= fMin && fw <= fMax
      const data = { name, kind: keep('kind', 'kind'), origin, city: keep('city', 'city'), freightWeeks: okFreight ? fw : ex?.freightWeeks ?? 0.5, route: keep('route', 'route'), sample: false }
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
          const n = tickets.filter((t) => t.quote?.supplierId === s.id).length
          if (n) err('suppliers', undefined, undefined, `${s.id} · ${s.name} isn't in the file, but ${n} request${n > 1 ? 's were' : ' was'} quoted with it, so it can't be removed. Keep its row, or use Merge.`)
          else {
            next.suppliers = next.suppliers.filter((x) => x.id !== s.id)
            changes.suppliers.removed.push(`${s.id} · ${s.name}`)
          }
        }
  }

  /* materials & options: Merge adds values, Replace makes each listed field exactly the file's list */
  if (reads('options')) {
    const lists = new Map<string, string[]>()
    for (const { row, v } of raw.sheets.options!) {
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
      // keep the spelling already in use when only the capitals differ
      const own = vals.map((x) => before.find((b) => b.toLowerCase() === x.toLowerCase()) ?? x)
      const after = opts.mode === 'replace' ? own : [...before, ...own.filter((x) => !before.includes(x))]
      const added = after.filter((x) => !before.includes(x))
      const removed = before.filter((x) => !after.includes(x))
      next.packOptions[type] = { ...next.packOptions[type], [key]: after }
      const label = `${PACK_BY_ID[type].name} · ${PACK_BY_ID[type].options.find((o) => o.key === key)?.label}`
      changes.options.added.push(...added.map((x) => `${label}: ${x}`))
      changes.options.removed.push(...removed.map((x) => `${label}: ${x}`))
      if (!added.length && !removed.length) changes.options.unchanged++
    })
  }

  /* spec menu */
  const rateCodes = new Set((reads('rates') ? raw.sheets.rates! : []).map((r) => str(r.v.code).toUpperCase()))
  if (reads('specs')) {
    const seen = new Set<string>()
    const kept = new Set<string>()
    for (const { row, v } of raw.sheets.specs!) {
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
      const before = issues.length
      const name = str(v.name)
      if (!name) err('specs', row, 'Name', 'Name is required.')
      const type = typeOf(str(v.type))
      if (!type) {
        const s = matchList(str(v.type), PACK_TYPES.map((p) => p.name)).suggestion
        err('specs', row, 'Pack type', `"${str(v.type)}" isn't a pack type.${s ? ` Did you mean "${s}"?` : ` Use: ${PACK_TYPES.map((p) => p.name).join(', ')}.`}`)
        flagged.add(code)
        continue
      }
      const pt = PACK_BY_ID[type]
      const ex = next.specs.find((s) => s.code.toUpperCase() === code)
      const sameType = !!ex && ex.packType === type
      // the same code rule as the spec editor and the quote queue
      const badCode = codeFormatProblem(code, nextCode(next.specs, type))
      if (badCode) {
        if (!ex) {
          err('specs', row, 'Spec code', badCode)
          flagged.add(code)
          continue
        }
        warn('specs', row, 'Spec code', `Already in your configuration: ${badCode} Rename ${ex.name} in the spec editor.`)
      }
      const bus: string[] = []
      for (const tok of str(v.usedby).split(/[,;/]/).map((x) => x.trim()).filter(Boolean)) {
        const b = next.bus.find((x) => x.short.toLowerCase() === tok.toLowerCase() || x.name.toLowerCase() === tok.toLowerCase())
        if (b) bus.push(b.id)
        else if (ex?.bus.includes(tok) && !cur.bus.some((x) => x.id === tok)) {
          bus.push(tok)
          warn('specs', row, 'Used by (BU codes)', `Already in your configuration: "${tok}" isn't a business unit any more. Change ${code}'s business units.`)
        } else err('specs', row, 'Used by (BU codes)', `"${tok}" isn't a business unit. Use codes like ${next.bus.map((x) => x.short).join(', ')}.`)
      }
      if (!str(v.usedby)) {
        if (ex && !ex.bus.length) warn('specs', row, 'Used by (BU codes)', `Already in your configuration: ${code} isn't used by any business unit. Add one.`)
        else err('specs', row, 'Used by (BU codes)', 'Say which business units use this spec.')
      }
      const dims: Record<string, number> = {}
      for (const d of pt.dims) {
        const col = DIM_COL[d.key]
        const h = header('specs', col)
        if (!has('specs', col)) {
          if (sameType) dims[d.key] = ex.dims[d.key]
          else err('specs', row, h, `${pt.name} needs ${d.label.toLowerCase()} in mm, but the sheet has no ${h} column.`)
          continue
        }
        const n = num(v[col])
        if (n === null) err('specs', row, h, `${pt.name} needs ${d.label.toLowerCase()} in mm.`)
        else if (Number.isNaN(n)) err('specs', row, h, `"${str(v[col])}" isn't a number.`)
        else if (n < d.min || n > d.max) err('specs', row, h, `${n} mm is outside the range for ${pt.name} (${d.min}–${d.max} mm).`)
        else dims[d.key] = Math.round(n)
        // an unusable size keeps the current one, so the preview doesn't show a gap
        if (dims[d.key] === undefined && sameType) dims[d.key] = ex.dims[d.key]
      }
      for (const col of ['width', 'height', 'gusset', 'length', 'depth', 'cutoff'])
        if (has('specs', col) && num(v[col]) !== null && !pt.dims.some((d) => DIM_COL[d.key] === col)) warn('specs', row, header('specs', col), `Ignored: ${pt.name} doesn't use this size.`)
      const optsOut: Record<string, string> = {}
      for (const o of pt.options) {
        const col = OPT_COL[o.key]
        const list = next.packOptions[type]?.[o.key] ?? o.options
        if (!has('specs', col)) {
          if (sameType && ex.opts[o.key]) optsOut[o.key] = ex.opts[o.key]
          else err('specs', row, OPT_HEADER[col], `${pt.name} needs ${o.label.toLowerCase()}, but the sheet has no ${OPT_HEADER[col]} column.`)
          continue
        }
        const val = str(v[col])
        if (!val) {
          err('specs', row, OPT_HEADER[col], `${pt.name} needs ${o.label.toLowerCase()}. Allowed: ${list.join(', ')}.`)
          continue
        }
        const m = matchList(val, list)
        const wasAllowed = (cur.packOptions[type]?.[o.key] ?? o.options).some((x) => x.toLowerCase() === val.toLowerCase())
        if (m.hit) optsOut[o.key] = m.hit
        else if (sameType && ex.opts[o.key]?.toLowerCase() === val.toLowerCase() && !wasAllowed) {
          optsOut[o.key] = ex.opts[o.key]
          warn('specs', row, OPT_HEADER[col], `Already in your configuration: "${val}" isn't an allowed ${o.label.toLowerCase()} for ${pt.name} any more. Add it under Materials & options, or change ${code}.`)
        } else err('specs', row, OPT_HEADER[col], `"${val}" isn't an allowed ${o.label.toLowerCase()} for ${pt.name}.${m.suggestion ? ` Did you mean "${m.suggestion}"?` : ` Add it under Materials & options first.`}`)
      }
      let colours = 0
      if (pt.maxColours > 0) {
        if (!has('specs', 'colours') && sameType) colours = ex.colours
        else {
          const n = num(v.colours)
          if (n === null || Number.isNaN(n)) err('specs', row, 'Print colours', `${pt.name} needs the number of print colours (1–${pt.maxColours}).`)
          else if (n < 1 || n > pt.maxColours || !Number.isInteger(n)) err('specs', row, 'Print colours', `${n} isn't valid. Use a whole number from 1 to ${pt.maxColours}.`)
          else colours = n
        }
      }
      let supplierId = ''
      const supCode = str(v.supplier)
      const sup = next.suppliers.find((s) => s.id.toLowerCase() === supCode.toLowerCase())
      if (!supCode) err('specs', row, 'Supplier code', 'Supplier is required.')
      else if (sup) supplierId = sup.id
      else if (ex && ex.supplierId.toLowerCase() === supCode.toLowerCase() && !cur.suppliers.some((x) => x.id.toLowerCase() === supCode.toLowerCase())) {
        supplierId = ex.supplierId
        warn('specs', row, 'Supplier code', `Already in your configuration: supplier "${supCode}" isn't on the supplier list. Move ${code} to another supplier.`)
      } else err('specs', row, 'Supplier code', `Supplier "${supCode}" doesn't exist. Add it on the Suppliers sheet first.`)
      const prod = num(v.prod)
      const P = LIMITS.productionWeeks
      if (prod === null || Number.isNaN(prod) || prod < P.min || prod > P.max) err('specs', row, 'Production (weeks)', `Production time in weeks is required (${P.min} to ${P.max}).`)
      // film grammage: flow-wrap only
      let gsm: number | undefined
      if (type === 'flowwrap') {
        const g = has('specs', 'gsm') ? num(v.gsm) : null
        const G = LIMITS.gsm
        if (!has('specs', 'gsm') || g === null) {
          gsm = sameType ? ex.gsm ?? 38 : 38
          if (has('specs', 'gsm') && !(sameType && ex.gsm)) warn('specs', row, 'Film g/m²', 'Not filled in: 38 g/m² is assumed.')
        } else if (Number.isNaN(g)) err('specs', row, 'Film g/m²', `"${str(v.gsm)}" isn't a number. Give the film weight in g/m², e.g. 38.`)
        else if (g < G.min || g > G.max) err('specs', row, 'Film g/m²', `${g} g/m² is outside the range for film (${G.min}–${G.max}).`)
        else gsm = g
      } else if (has('specs', 'gsm') && num(v.gsm) !== null) warn('specs', row, 'Film g/m²', `Ignored: only flow-wrap film uses g/m², not ${pt.name}.`)
      if (issues.length > before) flagged.add(code)
      const data = { name, packType: type, bus, dims, opts: optsOut, colours, supplierId, productionWeeks: prod ?? 0, gsm }
      if (ex) {
        kept.add(ex.id)
        const diff: string[] = []
        if (ex.name !== name) diff.push(`name → "${name}"`)
        if (ex.packType !== type) diff.push(`pack type → ${pt.name}`)
        if (ex.bus.join() !== bus.join()) diff.push(`used by → ${bus.map((b) => next.bus.find((x) => x.id === b)?.short ?? b).join(', ')}`)
        if (ex.packType !== type || pt.dims.some((d) => ex.dims[d.key] !== dims[d.key])) diff.push(`size ${PACK_BY_ID[ex.packType].dims.map((d) => ex.dims[d.key] ?? '—').join('×')} → ${pt.dims.map((d) => dims[d.key]).join('×')} mm`)
        for (const o of pt.options) if (ex.opts[o.key] !== optsOut[o.key] && optsOut[o.key]) diff.push(`${o.label.toLowerCase()} → ${optsOut[o.key]}`)
        if (pt.maxColours && ex.colours !== colours) diff.push(`colours ${ex.colours} → ${colours}`)
        if (ex.supplierId !== data.supplierId) diff.push(`supplier → ${data.supplierId}`)
        if (ex.productionWeeks !== data.productionWeeks) diff.push(`production ${ex.productionWeeks} → ${data.productionWeeks} wks`)
        if (type === 'flowwrap' && gsm !== undefined && ex.gsm !== gsm) diff.push(`film weight ${ex.gsm ?? '—'} → ${gsm} g/m²`)
        // only a spec the file actually changes becomes "your data"
        Object.assign(ex, data, diff.length ? { sample: false } : {})
        if (diff.length) changes.specs.updated.push({ key: `${code} · ${name}`, changes: diff })
        else changes.specs.unchanged++
      } else {
        if (!rateCodes.has(code)) {
          err('specs', row, 'Spec code', `New spec ${code} has no prices. Add a row for it on the Rate cards sheet.`)
          flagged.add(code)
        }
        const id = uniqueSpecId(next.specs, code)
        next.specs.push({ id, code, ...data, bands: [], tooling: {}, validUntil: '', sample: false })
        kept.add(id)
        changes.specs.added.push(`${code} · ${name}`)
      }
    }
    if (opts.mode === 'replace')
      for (const s of [...next.specs])
        if (!kept.has(s.id)) {
          next.specs = next.specs.filter((x) => x.id !== s.id)
          changes.specs.removed.push(`${s.code} · ${s.name}`)
          const n = opts.ticketsBySpec[s.id] ?? 0
          if (n) warn('specs', undefined, undefined, `${s.code} is removed, but ${count(n, 'past request')} ${n === 1 ? 'was' : 'were'} priced from it. ${n === 1 ? 'It keeps its price' : 'They keep their prices'}.`)
        }
  }

  /* rate cards */
  if (reads('rates')) {
    const seen = new Set<string>()
    for (const { row, v } of raw.sheets.rates!) {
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
        if (cur.specs.some((s) => s.code.toUpperCase() === code)) warn('rates', row, 'Spec code', `Skipped: ${code} is removed from the spec menu by this upload, so its rate card isn't needed.`)
        else if (!reads('specs') && raw.sheets.specs?.some((r) => str(r.v.code).toUpperCase() === code))
          warn('rates', row, 'Spec code', `Skipped: ${code} is a new spec on the Spec menu sheet, which this upload doesn't read. Upload the file under Spec menu to add it with its prices.`)
        else err('rates', row, 'Spec code', `${code} isn't on the spec menu. Add it on the Spec menu sheet first.`)
        continue
      }
      const before = issues.length
      const per = str(v.per).toLowerCase()
      const wantKg = spec.packType === 'flowwrap'
      if (!per) err('rates', row, 'Priced per', `Say how ${code} is priced: "${wantKg ? 'kg' : 'unit'}".`)
      else if (per !== 'unit' && per !== 'kg') err('rates', row, 'Priced per', `Use "unit" or "kg", not "${str(v.per)}".`)
      else if ((per === 'kg') !== wantKg) err('rates', row, 'Priced per', wantKg ? 'Flow-wrap film is priced per kg.' : `${PACK_BY_ID[spec.packType].name} is priced per unit, not per kg.`)
      const bands: { min: number; price: number }[] = []
      let bad = false
      for (let i = 1; i <= 4; i++) {
        const fk = `b${i}from`, pk = `b${i}price`
        const col = `Band ${i}`
        // a band whose columns aren't in the file keeps its current values
        if (!has('rates', fk) && !has('rates', pk)) {
          const old = spec.bands[i - 1]
          if (old) bands.push({ ...old })
          continue
        }
        const f = has('rates', fk) ? num(v[fk]) : spec.bands[i - 1]?.min ?? null
        const p = has('rates', pk) ? num(v[pk]) : spec.bands[i - 1]?.price ?? null
        if (f === null && p === null) continue
        if (f === null || p === null) {
          err('rates', row, col, `Band ${i} needs both a quantity and a price.`)
          bad = true
          continue
        }
        if (Number.isNaN(f) || f <= 0) {
          err('rates', row, `${col} from qty`, `"${str(v[fk])}" isn't a valid quantity.`)
          bad = true
          continue
        }
        if (Number.isNaN(p) || p <= 0) {
          err('rates', row, `${col} price (AED)`, `"${str(v[pk])}" isn't a valid price. Prices must be above 0.`)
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
      const tf = has('rates', 'tflat') ? num(v.tflat) : spec.tooling.flat ?? null
      const tc = has('rates', 'tcol') ? num(v.tcol) : spec.tooling.perColour ?? null
      if (tf !== null && (Number.isNaN(tf) || tf < 0)) err('rates', row, 'Tooling one-off (AED)', 'Tooling must be 0 or more.')
      if (tc !== null && (Number.isNaN(tc) || tc < 0)) err('rates', row, 'Tooling per colour (AED)', 'Tooling must be 0 or more.')
      const d = parseDate(v.valid)
      if (!str(v.valid)) err('rates', row, 'Valid until', 'Validity date is required (YYYY-MM-DD).')
      else if (d.error) err('rates', row, 'Valid until', `"${str(v.valid)}" ${d.error}`)
      else if (d.iso! < todayISO()) warn('rates', row, 'Valid until', `${code}'s rate card expired on ${d.iso}. Prices will still show, but it's worth renewing.`)
      const rowErr = issues.slice(before).some((i) => i.level === 'error')
      if (rowErr) flagged.add(code)
      if (bad || !bands.length || rowErr) continue
      const was = { bands: fmtBands(spec), tooling: `${spec.tooling.flat ?? 0}/${spec.tooling.perColour ?? 0}`, valid: spec.validUntil }
      const wasNew = !spec.bands.length
      spec.bands = bands
      spec.tooling = { ...(tf ? { flat: tf } : {}), ...(tc ? { perColour: tc } : {}) }
      spec.validUntil = d.iso ?? spec.validUntil
      const diff: string[] = []
      if (was.bands !== fmtBands(spec)) diff.push(`prices ${was.bands || '—'} → ${fmtBands(spec)}`)
      if (was.tooling !== `${spec.tooling.flat ?? 0}/${spec.tooling.perColour ?? 0}`) diff.push('tooling')
      if (was.valid !== spec.validUntil) diff.push(`valid until ${spec.validUntil}`)
      if (wasNew || diff.length) spec.sample = false
      if (wasNew) changes.rates.added.push(`${code} · ${fmtBands(spec)}`)
      else if (diff.length) changes.rates.updated.push({ key: `${code} · ${spec.name}`, changes: diff })
      else changes.rates.unchanged++
    }
  }

  /* rules & targets */
  if (reads('rules')) {
    const other: string[] = []
    for (const { row, v } of raw.sheets.rules!) {
      const def = RULES.find((d) => norm(d.label) === norm(v.setting) || norm(d.key) === norm(v.setting))
      if (!def) {
        warn('rules', row, 'Setting', `"${str(v.setting)}" isn't a setting Keyline knows. Ignored.`)
        continue
      }
      if (opts.only && !opts.only.includes(def.area)) {
        other.push(def.label)
        continue
      }
      if (def.date) {
        const d = parseDate(v.value)
        if (!d.iso) {
          err('rules', row, 'Value', `${def.label}: "${str(v.value)}" ${d.error ?? "isn't a date. Use YYYY-MM-DD."}`)
          continue
        }
        if (d.iso !== next.settings[def.key]) {
          changes[def.area].updated.push({ key: def.label, changes: [`${next.settings[def.key]} → ${d.iso}`] })
          ;(next.settings as unknown as Record<string, unknown>)[def.key] = d.iso
        } else changes[def.area].unchanged++
        continue
      }
      const n = num(v.value)
      if (n === null || Number.isNaN(n)) {
        err('rules', row, 'Value', `${def.label} needs a number.`)
        continue
      }
      const bad = ruleError(def, n)
      if (bad) {
        err('rules', row, 'Value', bad)
        continue
      }
      if (n !== next.settings[def.key]) {
        changes[def.area].updated.push({ key: def.label, changes: [`${next.settings[def.key]} → ${n} ${def.unit}`] })
        ;(next.settings as unknown as Record<string, unknown>)[def.key] = n
      } else changes[def.area].unchanged++
    }
    if (other.length)
      warn(
        'rules',
        undefined,
        undefined,
        `${other.length} row${other.length > 1 ? 's are' : ' is'} for other areas and ${other.length > 1 ? 'were' : 'was'} ignored (${other.length > 3 ? `${other.slice(0, 2).join(', ')} and ${other.length - 2} more` : other.join(', ')}). Only ${opts.only!.map((a) => AREA_LABEL[a]).join(', ')} ${opts.only!.length > 1 ? 'are' : 'is'} read from this upload.`,
      )
  }

  /* cross-check the whole result: only problems this upload introduces block it */
  const { added, kept } = compareIntegrity({ cfg: cur, tickets }, { cfg: next, tickets })
  const fresh = (subjects: string[]) => !subjects.every((x) => flagged.has(x))
  for (const m of added) if (fresh(m.subjects)) err(AREA_SHEET[m.area], undefined, undefined, m.text)
  for (const m of kept) if (fresh(m.subjects)) warn(AREA_SHEET[m.area], undefined, undefined, `Already in your configuration: ${m.text}`)

  const out = (Object.values(changes) as AreaChange[]).filter((c) => c.added.length || c.updated.length || c.removed.length)
  const areas = out.map((c) => c.area)
  const parts = out.map((c) => {
    const bits = [c.added.length && `${c.added.length} added`, c.updated.length && `${c.updated.length} updated`, c.removed.length && `${c.removed.length} removed`].filter(Boolean)
    return `${AREA_LABEL[c.area]}: ${bits.join(', ')}`
  })
  return {
    fileName: raw.fileName,
    sheets: present.map((k) => SHEET_NAME[k]),
    ignored: raw.ignored,
    issues,
    changes: out,
    areas,
    next,
    summary: `${raw.fileName} · ${parts.join(' · ') || 'no changes'}`,
  }
}

export type { PackOptions, Supplier }
