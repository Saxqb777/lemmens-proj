import { format, parseISO } from 'date-fns'
import { BU_BY_ID, PACK_BY_ID } from '../data/catalog'
import type { ERP, Spec, Supplier, Ticket } from '../data/types'
import { dimsLabel } from './engine'

const PLANT: Record<string, string> = { alfoah: 'AF01', bmb: 'BM01', aafb: 'AA10', gm: 'GM20' }

const esc = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const ERP_COLUMNS: Record<ERP, string[]> = {
  SAP: ['Doc Type', 'Vendor', 'Purch Org', 'Plant', 'Material', 'Short Text', 'PO Quantity', 'Order Unit', 'Delivery Date', 'Net Price', 'Currency', 'Requisitioner'],
  Infor: ['Supplier', 'Item', 'Description', 'Ordered Qty', 'UoM', 'Price', 'Currency', 'Planned Receipt', 'Warehouse', 'Buyer Ref'],
  Epicor: ['VendorID', 'PartNum', 'LineDesc', 'OrderQty', 'IUM', 'UnitCost', 'CurrencyCode', 'DueDate', 'Site', 'Reference'],
}

export function poLine(t: Ticket, spec: Spec | undefined, supplier: Supplier | undefined) {
  const bu = BU_BY_ID[t.draft.bu]
  const pt = PACK_BY_ID[t.draft.packType]
  const desc = `${pt.name} ${dimsLabel(t.draft.packType, t.draft.dims)} · ${t.draft.product}`.slice(0, 60)
  const item = spec?.code ?? `NS-${t.id}`
  const vendor = supplier ? `V-${supplier.id}00${supplier.origin === 'EU' ? '9' : '1'}` : 'TBC'
  const due = format(parseISO(t.draft.needBy), 'yyyy-MM-dd')
  const unit = t.quote?.unit ?? 0
  const qty = t.draft.qty
  let row: (string | number)[]
  if (bu.erp === 'SAP') row = ['NB', vendor, 'AG01', PLANT[bu.id], item, desc, qty, 'EA', due, unit.toFixed(4), 'AED', t.requester]
  else if (bu.erp === 'Infor') row = [vendor, item, desc, qty, 'EA', unit.toFixed(4), 'AED', due, PLANT[bu.id], t.id]
  else row = [vendor, item, desc, qty, 'EA', unit.toFixed(4), 'AED', due, PLANT[bu.id], t.id]
  const csv = [ERP_COLUMNS[bu.erp].map(esc).join(','), row.map(esc).join(',')].join('\n')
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
