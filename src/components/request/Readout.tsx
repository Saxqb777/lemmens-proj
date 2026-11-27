import { format } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { isImport } from '../../data/catalog'
import type { Diff, MatchResult, RequestDraft, Supplier, Urgency } from '../../data/types'
import { fmtAED, fmtInt, fmtWeeks, type LeadInfo, type PriceInfo } from '../../lib/engine'
import { URGENCY_LABEL, count } from '../../lib/labels'
import { Icon } from '../ui/Icon'
import { fmtUnitPrice } from './Rulers'
import './readout.css'

export function statusHeadline(m: MatchResult) {
  if (m.status === 'standard') return 'In register'
  if (m.status === 'custom') return 'Not on the menu'
  const dimDiffs = m.diffs.filter((d) => d.kind === 'dim')
  const others = m.diffs.filter((d) => d.kind !== 'dim' && d.kind !== 'qty')
  if (dimDiffs.length === 1 && others.length === 0) {
    const d = dimDiffs[0]
    const delta = Math.abs(parseInt(d.requested) - (d.fixValue as number))
    return `${delta} mm off standard`
  }
  const n = m.diffs.length
  return `${n} change${n > 1 ? 's' : ''} from standard`
}

export function Readout({
  m,
  draft,
  price,
  lead,
  urgency,
  supplier,
  noun,
  nounPlural,
  onFix,
  onSwitch,
  onStartFrom,
  slaDays,
}: {
  m: MatchResult
  draft: RequestDraft
  price?: PriceInfo
  lead?: LeadInfo
  urgency: Urgency
  supplier?: Supplier
  noun: string
  nounPlural: string
  onFix: (d: Diff) => void
  onSwitch: () => void
  onStartFrom: () => void
  slaDays: number
}) {
  const up = price ? fmtUnitPrice(price.unit) : null
  const spec = m.spec
  return (
    <div className={`ro ro--${m.status}`}>
      <div className="ro__status">
        <span className="ro__lamp" />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={statusHeadline(m)}
            className="ro__headline"
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            {statusHeadline(m)}
          </motion.span>
        </AnimatePresence>
        {spec && (
          <span className="ro__spec">
            <span className="mono">{spec.code}</span> {spec.name}
          </span>
        )}
      </div>

      {m.status === 'standard' && price && up && lead && (
        <motion.div className="ro__body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} key="std">
          <div className="ro__price">
            <div>
              <div className="ro__big mono num">
                <span className="ro__cur">AED</span>
                {up.value}
              </div>
              <div className="ro__per">
                {up.per === 'each' ? `per ${noun}` : `per 1,000 ${nounPlural}`} · rate card
              </div>
            </div>
            <div className="ro__total">
              <div className="mono num">AED {fmtAED(price.total)}</div>
              <div className="ro__per">
                {fmtInt(draft.qty)} {nounPlural}
                {price.tooling > 0 && ` + ${fmtAED(price.tooling)} tooling`}
              </div>
            </div>
          </div>
          <div className="ro__facts">
            <div>
              <span className="ro__k">Lead time</span>
              <span className="ro__v mono">{fmtWeeks(lead.weeks)}</span>
            </div>
            <div>
              <span className="ro__k">Earliest</span>
              <span className="ro__v mono">{format(lead.earliest, 'd MMM')}</span>
            </div>
            <div>
              <span className="ro__k">Need by</span>
              <span className={`ro__v ro__urg ro__urg--${urgency}`}>{URGENCY_LABEL[urgency]}</span>
            </div>
            <div>
              <span className="ro__k">Supplier</span>
              <span className="ro__v">
                {supplier?.name}
                {isImport(supplier) && <Icon name="ship" size={13} />}
              </span>
            </div>
          </div>
          <p className="ro__note">
            <Icon name="bolt" size={13} /> Priced instantly. Procurement won't need to be involved.
          </p>
        </motion.div>
      )}

      {m.status === 'near' && spec && (
        <motion.div className="ro__body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} key="near">
          <ul className="ro__diffs">
            {m.diffs.map((d) => (
              <li key={d.key}>
                <span className="ro__dk">{d.label}</span>
                <span className="ro__dv mono">
                  <s>{d.requested}</s> <Icon name="arrow" size={11} /> {d.standard}
                </span>
                <button type="button" className="ro__use" onClick={() => onFix(d)}>
                  Use
                </button>
              </li>
            ))}
          </ul>
          <div className="ro__compare">
            <div className="ro__opt ro__opt--std">
              <div className="ro__optk">Switch to {spec.code}</div>
              <div className="ro__optv mono">{up ? `AED ${up.value}` : '—'}</div>
              <div className="ro__optm">
                {up?.per === 'each' ? `per ${noun}` : 'per 1,000'} · {lead ? fmtWeeks(lead.weeks) : ''} · instant
              </div>
            </div>
            <div className="ro__opt">
              <div className="ro__optk">Keep your size</div>
              <div className="ro__optv">Quote</div>
              <div className="ro__optm">from procurement · about {count(slaDays, 'working day')}</div>
            </div>
          </div>
          <button type="button" className="ro__switch" onClick={onSwitch}>
            <Icon name="check" size={15} /> Switch to standard {spec.code}
          </button>
        </motion.div>
      )}

      {m.status === 'custom' && (
        <motion.div className="ro__body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} key="custom">
          <p className="ro__lead">
            This goes to procurement for a quote, usually within {count(slaDays, 'working day')}.
            {spec && price && (
              <>
                {' '}
                Similar packs cost around{' '}
                <b className="mono">
                  AED {fmtUnitPrice(price.unit * 1.08).value}–{fmtUnitPrice(price.unit * 1.26).value}
                </b>{' '}
                {fmtUnitPrice(price.unit).per === 'each' ? `per ${noun}` : 'per 1,000'}.
              </>
            )}
          </p>
          {spec && (
            <>
              <div className="ro__closest">
                Closest standard <span className="mono">{spec.code}</span> differs on {m.diffs.length} point{m.diffs.length > 1 ? 's' : ''}:
              </div>
              <ul className="ro__diffs ro__diffs--muted">
                {m.diffs.slice(0, 4).map((d) => (
                  <li key={d.key}>
                    <span className="ro__dk">{d.label}</span>
                    <span className="ro__dv mono">
                      {d.requested} <span className="ro__vs">vs</span> {d.standard}
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" className="ro__ghostbtn" onClick={onStartFrom}>
                Start from {spec.code} instead
              </button>
            </>
          )}
        </motion.div>
      )}
    </div>
  )
}
