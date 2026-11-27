import { differenceInSeconds, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackGlyph } from '../components/dieline/Mat'
import { fmtUnitPrice } from '../components/request/Rulers'
import { Icon } from '../components/ui/Icon'
import { Avatar, Button, Chip, PageHeader, Segmented } from '../components/ui/ui'
import { PACK_BY_ID } from '../data/catalog'
import type { BUId, Ticket } from '../data/types'
import { dimsLabel, fmtInt } from '../lib/engine'
import { ago, fmtDay, STATUS_LABEL, STATUS_TONE, URGENCY_LABEL } from '../lib/labels'
import { useBUMap, useBUs, useStore } from '../store/store'
import './lists.css'

type Filter = 'all' | 'open' | 'priced' | 'review' | 'ordered'

const match = (t: Ticket, f: Filter) =>
  f === 'all' ||
  (f === 'open' && (t.status === 'priced' || t.status === 'review' || t.status === 'quoted')) ||
  (f === 'priced' && (t.status === 'priced' || t.status === 'quoted')) ||
  (f === 'review' && t.status === 'review') ||
  (f === 'ordered' && (t.status === 'ordered' || t.status === 'delivered'))

export default function Tickets() {
  const BU_BY_ID = useBUMap()
  const BUS = useBUs()
  const role = useStore((s) => s.role)
  const all = useStore((s) => s.tickets)
  const nav = useNavigate()
  const [f, setF] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [bu, setBu] = useState<BUId | 'all'>('all')
  const [limit, setLimit] = useState(40)

  const scope = useMemo(() => {
    const mine = role.kind === 'requester' ? all.filter((t) => t.draft.bu === role.bu) : bu === 'all' ? all : all.filter((t) => t.draft.bu === bu)
    return [...mine].reverse()
  }, [all, role, bu])

  const list = scope.filter((t) => match(t, f)).filter((t) => {
    if (!q) return true
    const s = `${t.id} ${t.draft.product} ${PACK_BY_ID[t.draft.packType].name}`.toLowerCase()
    return s.includes(q.toLowerCase())
  })

  const recent = scope.filter((t) => +parseISO(t.createdAt) > Date.now() - 28 * 864e5)
  const self = recent.filter((t) => t.outcome !== 'custom').length
  const quoted = recent.filter((t) => t.outcome === 'custom' && t.pricedAt)
  const avgQuoteDays = quoted.length ? quoted.reduce((a, t) => a + differenceInSeconds(parseISO(t.pricedAt!), parseISO(t.createdAt)), 0) / quoted.length / 86400 : 0
  const open = scope.filter((t) => match(t, 'open')).length

  const title = role.kind === 'lead' ? 'All requests' : 'My requests'
  const unit = role.kind === 'requester' ? BU_BY_ID[role.bu] : null

  return (
    <div>
      <PageHeader
        eyebrow={unit ? `${unit.name} · ${unit.erp}` : 'All business units'}
        title={title}
        desc="Every packaging request in one place, each with a ticket number. You can see where each one stands without chasing anyone."
        actions={
          <Button variant="primary" icon="plus" onClick={() => nav('/request')}>
            New request
          </Button>
        }
      />

      <div className="kpis">
        <div className="kpi">
          <span className="kpi__v mono">{open}</span>
          <span className="kpi__k">open requests</span>
        </div>
        <div className="kpi">
          <span className="kpi__v mono">{recent.length ? Math.round((self / recent.length) * 100) : 0}%</span>
          <span className="kpi__k">priced instantly · last 4 weeks</span>
        </div>
        <div className="kpi">
          <span className="kpi__v mono">{avgQuoteDays ? avgQuoteDays.toFixed(1) : '—'} d</span>
          <span className="kpi__k">average wait for a procurement quote</span>
        </div>
        <div className="kpi">
          <span className="kpi__v mono">{recent.filter((t) => t.urgency === 'urgent').length}</span>
          <span className="kpi__k">urgent · last 4 weeks</span>
        </div>
      </div>

      <div className="filters">
        <Segmented<Filter>
          value={f}
          onChange={setF}
          label="Status"
          options={[
            { value: 'all', label: 'All' },
            { value: 'open', label: 'Open' },
            { value: 'priced', label: 'Priced' },
            { value: 'review', label: 'With procurement' },
            { value: 'ordered', label: 'PO raised' },
          ]}
        />
        {role.kind === 'lead' && (
          <select className="input" value={bu} onChange={(e) => setBu(e.target.value as BUId | 'all')} aria-label="Business unit">
            <option value="all">All business units</option>
            {BUS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <label className="search">
          <Icon name="search" size={15} />
          <input placeholder="Search by ticket, product or pack" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="rows card">
        {list.length === 0 && (
          <div className="rows__empty">
            <p>No requests match. Clear the search or pick another status.</p>
          </div>
        )}
        {list.slice(0, limit).map((t) => {
          const pt = PACK_BY_ID[t.draft.packType]
          const up = t.quote ? fmtUnitPrice(t.quote.unit) : null
          return (
            <button key={t.id} className="row" onClick={() => nav(`/tickets/${t.id}`)}>
              <span className="row__glyph">
                <PackGlyph type={t.draft.packType} dims={t.draft.dims} opts={t.draft.opts} size={36} />
              </span>
              <span className="row__main">
                <span className="row__title">
                  {t.draft.product}
                  {role.kind === 'lead' && <Avatar text={BU_BY_ID[t.draft.bu].short} tone={BU_BY_ID[t.draft.bu].color} />}
                </span>
                <span className="row__sub">
                  <span className="mono row__id">{t.id}</span> · {pt.name} · {dimsLabel(t.draft.packType, t.draft.dims)} · {fmtInt(t.draft.qty)}
                </span>
              </span>
              <span className="row__chips">
                <Chip tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Chip>
                {t.urgency !== 'planned' && (
                  <Chip tone={t.urgency === 'urgent' ? 'urgent' : 'near'} dot={false}>
                    {URGENCY_LABEL[t.urgency]}
                  </Chip>
                )}
              </span>
              <span className="row__price mono">{up ? `AED ${up.value}${up.per === 'each' ? '' : '/k'}` : '—'}</span>
              <span className="row__date">
                <span>need {fmtDay(t.draft.needBy)}</span>
                <span className="row__ago">{ago(t.createdAt)}</span>
              </span>
              <Icon name="chevron" size={15} className="row__chev" />
            </button>
          )
        })}
      </div>
      {list.length > limit && (
        <div className="more">
          <Button onClick={() => setLimit((l) => l + 40)}>Show more ({list.length - limit} left)</Button>
        </div>
      )}
    </div>
  )
}
