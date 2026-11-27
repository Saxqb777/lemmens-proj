import { format, parseISO } from 'date-fns'
import { PACK_BY_ID, isImport } from '../data/catalog'
import type { BU, ERP, Spec, Supplier, Ticket } from '../data/types'
import { dimsLabel } from './engine'

const esc = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const KNOWN: Record<string, string[]> = {
  SAP: ['Doc Type', 'Vendor', 'Purch Org', 'Plant', 'Material', 'Short Text', 'PO Quantity', 'Order Unit', 'Delivery Date', 'Net Price', 'Currency', 'Requisitioner'],
  Infor: ['Supplier', 'Item', 'Description', 'Ordered Qty', 'UoM', 'Price', 'Currency', 'Planned Receipt', 'Warehouse', 'Buyer Ref'],
  Epicor: ['VendorID', 'PartNum', 'LineDesc', 'OrderQty', 'IUM', 'UnitCost', 'CurrencyCode', 'DueDate', 'Site', 'Reference'],
}
const GENERIC = ['Supplier', 'Item', 'Description', 'Quantity', 'Unit', 'Unit price', 'Currency', 'Need by', 'Site', 'Reference']

export const erpColumns = (erp: ERP) => KNOWN[erp] ?? GENERIC
/** @deprecated use erpColumns */
export const ERP_COLUMNS = new Proxy(KNOWN, { get: (t, k: string) => t[k] ?? GENERIC }) as Record<string, string[]>

export function poLine(t: Ticket, spec: Spec | undefined, supplier: Supplier | undefined, bu: BU) {
  const pt = PACK_BY_ID[t.draft.packType]
  const desc = `${pt.name} ${dimsLabel(t.draft.packType, t.draft.dims)} · ${t.draft.product}`.slice(0, 60)
  // the code the request was priced as; only a one-off quote is a non-stock item
  const item = t.specCode ?? spec?.code ?? `NS-${t.id}`
  const vendor = supplier ? `V-${supplier.id}${isImport(supplier) ? '-IMP' : ''}` : 'TBC'
  const due = format(parseISO(t.draft.needBy), 'yyyy-MM-dd')
  const unit = t.quote?.unit ?? 0
  const qty = t.draft.qty
  let row: (string | number)[]
  if (bu.erp === 'SAP') row = ['NB', vendor, 'AG01', bu.plant, item, desc, qty, 'EA', due, unit.toFixed(4), 'AED', t.requester]
  else row = [vendor, item, desc, qty, 'EA', unit.toFixed(4), 'AED', due, bu.plant, t.id]
  const csv = [erpColumns(bu.erp).map(esc).join(','), row.map(esc).join(',')].join('\n')
  return { csv, filename: `${t.id}_${bu.erp}_PO-line.csv`, erp: bu.erp }
}

export function download(filename: string, content: string) {
  try {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch {
    /* download blocked — the toast still confirms the action */
  }
}
