import { PACK_BY_ID } from '../../data/catalog'
import type { Diff, RequestDraft } from '../../data/types'
import { fmtInt } from '../../lib/engine'
import { fmtDate } from '../../lib/labels'
import './ticket.css'

export function SpecSheet({ draft, diffs, compareCode }: { draft: RequestDraft; diffs?: Diff[]; compareCode?: string }) {
  const pt = PACK_BY_ID[draft.packType]
  const dk = new Map((diffs ?? []).map((d) => [d.key, d]))
  const rows: { k: string; v: string; key?: string }[] = [
    { k: 'Product', v: draft.product || '—' },
    { k: 'Pack type', v: pt.name },
    ...pt.dims.map((d) => ({ k: `${d.label} (${d.short})`, v: `${draft.dims[d.key]} mm`, key: d.key })),
    ...pt.options.map((o) => ({ k: o.label, v: draft.opts[o.key], key: o.key })),
    ...(pt.maxColours ? [{ k: 'Print colours', v: String(draft.colours), key: 'colours' }] : []),
    { k: 'Artwork', v: draft.artwork === 'new' ? 'New artwork' : 'Repeat existing' },
    { k: 'Quantity', v: `${fmtInt(draft.qty)} ${pt.nounPlural}`, key: 'qty' },
    { k: 'Date needed', v: fmtDate(draft.needBy) },
  ]
  return (
    <dl className="sheet">
      {rows.map((r) => {
        const d = r.key ? dk.get(r.key) : undefined
        return (
          <div key={r.k} className={`sheet__row ${d ? 'is-diff' : ''}`}>
            <dt>{r.k}</dt>
            <dd>
              <span>{r.v}</span>
              {d && (
                <span className="sheet__std mono" title={compareCode ? `Standard ${compareCode}` : 'Standard'}>
                  std {d.standard}
                </span>
              )}
            </dd>
          </div>
        )
      })}
      {draft.notes && (
        <div className="sheet__row sheet__row--notes">
          <dt>Notes</dt>
          <dd>{draft.notes}</dd>
        </div>
      )}
    </dl>
  )
}
