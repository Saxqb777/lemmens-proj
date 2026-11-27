import { differenceInMinutes, differenceInSeconds, parseISO } from 'date-fns'
import { motion } from 'motion/react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Mat } from '../components/dieline/Mat'
import { LeadRuler, fmtUnitPrice } from '../components/request/Rulers'
import { SpecSheet } from '../components/ticket/SpecSheet'
import { HelpButton } from '../components/guide/Guide'
import { Icon } from '../components/ui/Icon'
import { Button, Chip, Eyebrow } from '../components/ui/ui'
import { PACK_BY_ID } from '../data/catalog'
import { dueOf, fmtAED, fmtWeeks, leadFor, leadFromParts } from '../lib/engine'
import { download, poLine } from '../lib/erp'
import { fmtDate, fmtDateTime, OUTCOME_LABEL, STATUS_LABEL, STATUS_TONE, URGENCY_LABEL } from '../lib/labels'
import { useBUMap, useStore } from '../store/store'
import '../components/ticket/ticket.css'

export default function TicketPage() {
  const BU_BY_ID = useBUMap()
  const { id } = useParams()
  const [params] = useSearchParams()
  const isNew = params.get('new') === '1'
  const nav = useNavigate()
  const t = useStore((s) => s.tickets.find((x) => x.id === id))
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const role = useStore((s) => s.role)
  const order = useStore((s) => s.order)
  const cancel = useStore((s) => s.cancel)
  const toast = useStore((s) => s.toast)

  if (!t) {
    return (
      <div className="empty">
        <h1>That request doesn't exist</h1>
        <p>It may have been removed when the demo data was reset.</p>
        <Button onClick={() => nav('/tickets')}>Back to requests</Button>
      </div>
    )
  }

  const bu = BU_BY_ID[t.draft.bu]
  const pt = PACK_BY_ID[t.draft.packType]
  const spec = specs.find((s) => s.id === (t.specId ?? t.closestSpecId))
  // the code it was priced as stays on the ticket, even if that spec has since left the menu
  const code = t.outcome !== 'custom' ? (t.specCode ?? spec?.code) : spec?.code
  const supplier = suppliers.find((s) => s.id === (t.quote?.supplierId ?? spec?.supplierId))
  // lead time comes from what the request stored (the quote, or the estimate when it was made),
  // so a later change to freight or production times doesn't rewrite it
  // a procurement quote counts its lead time from the day it was quoted, like the ticket's earliest date and urgency
  const created = parseISO(t.createdAt)
  const leadFrom = t.quote?.by === 'procurement' ? parseISO(t.quote.at) : created
  const current = spec ? leadFor(spec, supplier, t.draft.artwork, settings, created) : undefined
  const lead = t.quote
    ? leadFromParts(t.quote.leadParts ?? current?.parts ?? [{ label: 'Supplier lead time', weeks: t.quote.leadWeeks, tone: 'make' }], leadFrom, t.quote.leadWeeks)
    : t.leadParts
      ? leadFromParts(t.leadParts, created)
      : current
  const up = t.quote ? fmtUnitPrice(t.quote.unit) : null
  const due = dueOf(t, settings.slaDays)
  const secs = t.pricedAt ? differenceInSeconds(parseISO(t.pricedAt), parseISO(t.createdAt)) : 0
  const canOrder = t.status === 'priced' || t.status === 'quoted'

  const raisePO = () => {
    const line = poLine(t, specs.find((s) => s.id === t.specId), supplier, bu)
    download(line.filename, line.csv)
    if (canOrder) order(t.id)
    toast(`PO line exported for ${line.erp} · ${line.filename}`)
  }

  return (
    <div className="tk">
      <Link to={role.kind === 'lead' && t.status === 'review' ? `/queue/${t.id}` : '/tickets'} className="back">
        <Icon name="back" size={15} /> {role.kind === 'lead' && t.status === 'review' ? 'Quote queue' : 'Requests'}
      </Link>

      {isNew && (
        <motion.div
          className={`stampbar stampbar--${t.status === 'priced' ? 'ok' : 'cyan'}`}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <motion.div
            className="stamp"
            initial={{ scale: 1.8, opacity: 0, rotate: -14 }}
            animate={{ scale: 1, opacity: 1, rotate: -6 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 380, damping: 18 }}
          >
            {t.status === 'priced' ? 'Priced' : 'Sent'}
          </motion.div>
          <div className="stampbar__text">
            {t.status === 'priced' ? (
              <>
                <b>Priced in {secs <= 1 ? 'about a second' : `${secs} seconds`}.</b> No email, no waiting. The price comes from the {code} rate card agreed with {supplier?.name}.
              </>
            ) : (
              <>
                <b>Sent to procurement.</b> You'll have a quote by {fmtDate(due.toISOString())}. Follow it here; there's no need to chase by email.
              </>
            )}
          </div>
        </motion.div>
      )}

      <header className="tk__head">
        <div>
          <Eyebrow>
            {bu.name} · {bu.erp} · {t.requester} · {fmtDateTime(t.createdAt)}
          </Eyebrow>
          <div className="ph__titlerow tk__titlerow">
            <h1 className="tk__title">{t.draft.product}</h1>
            <HelpButton />
          </div>
          <div className="tk__chips">
            <span className="tk__id mono">{t.id}</span>
            <Chip tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Chip>
            <Chip tone={t.urgency === 'urgent' ? 'urgent' : t.urgency === 'tight' ? 'near' : 'ok'} dot={false}>
              {URGENCY_LABEL[t.urgency]}
            </Chip>
            <Chip tone="muted" dot={false}>
              {OUTCOME_LABEL[t.outcome]}
            </Chip>
          </div>
        </div>
        <div className="tk__actions">
          {canOrder && (
            <Button variant="ok" size="lg" icon="download" onClick={raisePO}>
              Raise PO in {bu.erp}
            </Button>
          )}
          {(t.status === 'ordered' || t.status === 'delivered') && (
            <Button icon="download" onClick={raisePO}>
              Download PO line
            </Button>
          )}
          {role.kind === 'lead' && t.status === 'review' && (
            <Button variant="primary" iconRight="arrow" onClick={() => nav(`/queue/${t.id}`)}>
              Quote this request
            </Button>
          )}
          {(t.status === 'review' || t.status === 'priced' || t.status === 'quoted') && (
            <Button
              variant="ghost"
              onClick={() => {
                cancel(t.id)
                toast(`${t.id} cancelled`, 'info')
              }}
            >
              Cancel request
            </Button>
          )}
        </div>
      </header>

      <div className="tk__grid">
        <div className="tk__matwrap">
          <Mat
            type={t.draft.packType}
            dims={t.draft.dims}
            opts={t.draft.opts}
            ghost={t.outcome === 'custom' && spec ? { dims: spec.dims, opts: spec.opts } : null}
            status={t.outcome === 'custom' ? 'custom' : 'standard'}
            diffKeys={new Set(t.outcome === 'custom' ? t.diffs.map((d) => d.key) : [])}
            snap={t.outcome === 'custom' ? spec?.dims : undefined}
            header={
              <div className="mathead">
                <div className="mathead__l">
                  <span className="mathead__type">{pt.name}</span>
                  {code && (
                    <span className="mathead__legend">
                      {t.outcome === 'custom' ? `closest ${code}` : `standard ${code}`}
                    </span>
                  )}
                </div>
                <div className="mathead__bar" aria-hidden>
                  <i style={{ background: 'var(--process-c)' }} />
                  <i style={{ background: 'var(--process-m)' }} />
                  <i style={{ background: 'var(--process-y)' }} />
                  <i style={{ background: 'var(--process-k)' }} />
                </div>
              </div>
            }
          />
        </div>

        <div className="tk__side">
          <section className="card tk__price">
            {t.quote && up ? (
              <>
                <div className="tk__pricehead">
                  <span className="eyebrow">{t.quote.by === 'rate card' ? 'Indicative price · rate card' : 'Quoted by procurement'}</span>
                  {t.quote.by === 'rate card' && spec && <span className="mono tk__validity">valid to {fmtDate(spec.validUntil)}</span>}
                </div>
                <div className="tk__big mono num">
                  <span className="tk__cur">AED</span>
                  {up.value}
                  <span className="tk__per">{up.per === 'each' ? `per ${pt.noun}` : `per 1,000 ${pt.nounPlural}`}</span>
                </div>
                <dl className="tk__kv">
                  <div>
                    <dt>Total</dt>
                    <dd className="mono">AED {fmtAED(t.quote.total)}</dd>
                  </div>
                  <div>
                    <dt>Tooling</dt>
                    <dd className="mono">{t.quote.tooling ? `AED ${fmtAED(t.quote.tooling)}` : 'None'}</dd>
                  </div>
                  <div>
                    <dt>Lead time</dt>
                    <dd className="mono">{fmtWeeks(t.quote.leadWeeks)}</dd>
                  </div>
                  <div>
                    <dt>Supplier</dt>
                    <dd>
                      {supplier?.name} <span className="tk__muted">· {supplier?.city}</span>
                    </dd>
                  </div>
                </dl>
                {t.quote.note && <p className="tk__note">“{t.quote.note}”</p>}
              </>
            ) : t.status === 'review' ? (
              <>
                <div className="tk__pricehead">
                  <span className="eyebrow">Awaiting quote</span>
                  <span className="mono tk__validity">due {fmtDate(due.toISOString())}</span>
                </div>
                <div className="tk__waiting">
                  <div className="tk__waitbar">
                    <motion.i
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min(100, (differenceInMinutes(new Date(), parseISO(t.createdAt)) / Math.max(1, differenceInMinutes(due, parseISO(t.createdAt)))) * 100)}%`,
                      }}
                      transition={{ duration: 0.8 }}
                    />
                  </div>
                  <p>
                    Procurement has this in the quote queue. {spec ? `The nearest standard, ${spec.code}, is attached for reference.` : ''}
                  </p>
                </div>
              </>
            ) : (
              <p className="tk__muted">No price on this request.</p>
            )}
          </section>

          {lead && t.status !== 'cancelled' && (
            <section className="card">
              <div className="card__head">
                <h2 className="card__title">Lead time</h2>
                <span className="mono tk__muted">{fmtWeeks(lead.weeks)}</span>
              </div>
              <div className="card__body tk__leadbody">
                <LeadRuler lead={lead} needBy={t.draft.needBy} urgency={t.urgency} from={t.quote ? leadFrom : created} />
              </div>
            </section>
          )}
        </div>
      </div>

      <div className="tk__lower">
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">Specification</h2>
            {t.outcome === 'custom' && spec && <span className="tk__muted">differences from {spec.code} highlighted</span>}
          </div>
          <div className="card__body">
            <SpecSheet draft={t.draft} diffs={t.outcome === 'custom' ? t.diffs : undefined} compareCode={spec?.code} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">History</h2>
          </div>
          <div className="card__body">
            <ol className="timeline">
              {t.events.map((e, i) => (
                <li key={i} className={`timeline__ev timeline__ev--${e.kind}`}>
                  <span className="timeline__dot" />
                  <div>
                    <div className="timeline__text">{e.text}</div>
                    <div className="timeline__meta">
                      {e.by} · {fmtDateTime(e.at)}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </div>
  )
}
