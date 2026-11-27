import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns'
import { motion } from 'motion/react'
import type { Urgency } from '../../data/types'
import { fmtAED, fmtInt, type LeadInfo, type PriceInfo } from '../../lib/engine'
import { Icon } from '../ui/Icon'
import './rulers.css'

/* ── print colours as ink swatches ──────────────────── */
const INKS = ['#00a0d8', '#e2187f', '#f5d300', '#1b1b1b', '#f26b21', '#00965e', '#6a3d9a', '#b8973e', '#d52b1e', '#0047bb']
const INK_NAMES = ['Cyan', 'Magenta', 'Yellow', 'Black', 'Orange', 'Green', 'Violet', 'Gold', 'Red', 'Blue']

export function InkSwatches({ value, max, onChange, highlight, standard }: { value: number; max: number; onChange: (n: number) => void; highlight?: boolean; standard?: number }) {
  return (
    <div className={`inks ${highlight ? 'inks--near' : ''}`}>
      <div className="inks__head">
        <span className="inks__label">Print colours</span>
        <span className="inks__count mono">
          {value} {value === 1 ? 'colour' : 'colours'}
          {value === 4 ? ' · CMYK' : value > 4 ? ` · CMYK + ${value - 4} spot` : ''}
        </span>
      </div>
      <div className="inks__row" role="radiogroup" aria-label="Number of print colours">
        {INKS.slice(0, max).map((c, i) => {
          const on = i < value
          const isStd = standard !== undefined && i === standard - 1
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={i + 1 === value}
              aria-label={`${i + 1} colour${i ? 's' : ''} (${INK_NAMES[i]})`}
              className={`inks__ink ${on ? 'is-on' : ''} ${isStd ? 'is-std' : ''}`}
              style={{ '--ink-c': c } as React.CSSProperties}
              onClick={() => onChange(i + 1)}
              title={INK_NAMES[i]}
            >
              <span />
            </button>
          )
        })}
      </div>
      {standard !== undefined && highlight && <div className="inks__hint">Standard spec prints up to {standard}.</div>}
    </div>
  )
}

/* ── quantity price-break ruler ─────────────────────── */
export function BandRuler({ price, qty, noun, onPick }: { price: PriceInfo; qty: number; noun: string; onPick: (q: number) => void }) {
  const bands = price.bandsAsUnits
  const first = bands[0].atUnits
  const last = bands[bands.length - 1].atUnits
  const lo = Math.log(first * 0.7)
  const hi = Math.log(last * 1.6)
  const pos = (q: number) => Math.max(0, Math.min(1, (Math.log(Math.max(q, 1)) - lo) / (hi - lo)))
  const per1000 = price.unit < 0.05
  const show = (u: number) => (per1000 ? fmtAED(u * 1000) : fmtAED(u, { unit: true }))
  return (
    <div className="bands">
      <div className="bands__track">
        {bands.map((b, i) => {
          const x0 = pos(b.atUnits)
          const x1 = i < bands.length - 1 ? pos(bands[i + 1].atUnits) : 1
          const on = i === price.bandIndex && qty >= first
          return (
            <button
              type="button"
              key={i}
              className={`bands__seg ${on ? 'is-on' : ''}`}
              style={{ left: `${x0 * 100}%`, width: `${(x1 - x0) * 100}%` }}
              onClick={() => onPick(b.atUnits)}
              title={`Set quantity to ${fmtInt(b.atUnits)}`}
            >
              <span className="bands__price mono">
                {show(b.unit)}
                {per1000 ? '/k' : ''}
              </span>
              <span className="bands__min mono">{fmtInt(b.atUnits)}+</span>
            </button>
          )
        })}
        <div className="bands__below" style={{ width: `${pos(first) * 100}%` }}>
          <span className="mono">below min</span>
        </div>
        <motion.div className="bands__pin" animate={{ left: `${pos(qty) * 100}%` }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
          <span className="bands__pinlabel mono">{fmtInt(qty)}</span>
        </motion.div>
      </div>
      <div className="bands__note">
        {qty < first ? (
          <span className="tone-near">
            Below the minimum order of {fmtInt(first)} {noun}.{' '}
            <button type="button" className="linkish" onClick={() => onPick(first)}>
              Use {fmtInt(first)}
            </button>
          </span>
        ) : price.next ? (
          <span>
            Next price break at <b className="mono">{fmtInt(price.next.atUnits)}</b>: {show(price.next.unit)}
            {per1000 ? ' per 1,000' : ' each'} <span className="tone-ok">(−{price.next.pctLower}%)</span>.{' '}
            <button type="button" className="linkish" onClick={() => onPick(price.next!.atUnits)}>
              Use {fmtInt(price.next.atUnits)}
            </button>
          </span>
        ) : (
          <span className="tone-ok">Best price band reached.</span>
        )}
      </div>
    </div>
  )
}

/* ── lead time ruler with the need-by pin ───────────── */
export function LeadRuler({
  lead,
  needBy,
  urgency,
  onPick,
  compact,
  from,
}: {
  lead: LeadInfo
  needBy: string
  urgency: Urgency
  onPick?: (iso: string) => void
  compact?: boolean
  from?: Date
}) {
  const today = startOfDay(from ?? new Date())
  const nb = parseISO(needBy)
  const leadDays = Math.round(lead.weeks * 7)
  const span = Math.max(leadDays, differenceInCalendarDays(nb, today)) + 10
  const x = (d: number) => Math.max(0, Math.min(1, d / span)) * 100
  let acc = 0
  const gap = differenceInCalendarDays(nb, lead.earliest)
  // the wording follows the drawn lead time: a quoted lead can differ from the one the urgency was set on
  const say: Urgency = gap < 0 ? 'urgent' : urgency === 'urgent' ? 'tight' : urgency
  const weeksTicks = Array.from({ length: Math.floor(span / 7) + 1 }, (_, i) => i * 7)
  return (
    <div className={`lead lead--${urgency} ${compact ? 'lead--compact' : ''}`}>
      <div className="lead__track">
        {weeksTicks.map((d) => (
          <span key={d} className="lead__tick" style={{ left: `${x(d)}%` }}>
            {!compact && d > 0 && d % 14 === 0 && <span className="mono">{d / 7}w</span>}
          </span>
        ))}
        {lead.parts.map((p, i) => {
          const d0 = acc
          acc += p.weeks * 7
          return (
            <motion.div
              key={i}
              className={`lead__part lead__part--${p.tone}`}
              initial={false}
              animate={{ left: `${x(d0)}%`, width: `${x(acc) - x(d0)}%` }}
              transition={{ type: 'spring', stiffness: 300, damping: 34 }}
              title={`${p.label} · ${p.weeks} wk`}
            >
              {!compact && (
                <span className="lead__partlabel">
                  {p.tone === 'ship' && <Icon name={p.label === 'Delivery' ? 'truck' : 'ship'} size={12} />}
                  {p.label}
                </span>
              )}
            </motion.div>
          )
        })}
        <motion.div className="lead__pin" initial={false} animate={{ left: `${x(differenceInCalendarDays(nb, today))}%` }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
          <span className="lead__pinlabel mono">Need by {format(nb, 'd MMM')}</span>
        </motion.div>
        <div className="lead__earliest" style={{ left: `${x(leadDays)}%` }} />
      </div>
      {!compact && (
        <div className="lead__legend">
          <span className="lead__verdict">
            {say === 'urgent' && (
              <>
                <b>Urgent.</b> Needed {Math.abs(gap)} days before the earliest delivery ({format(lead.earliest, 'd MMM')}). Expediting costs extra and weakens our negotiating position.
              </>
            )}
            {say === 'tight' && (
              <>
                <b>Tight.</b> Only {gap} days of buffer after the earliest delivery ({format(lead.earliest, 'd MMM')}).
              </>
            )}
            {say === 'planned' && (
              <>
                <b>Planned.</b> {Math.floor(gap / 7) >= 1 ? `${Math.floor(gap / 7)} wk${gap >= 14 ? 's' : ''}` : `${gap} days`} of buffer after the earliest delivery ({format(lead.earliest, 'd MMM')}).
              </>
            )}
          </span>
          {onPick && urgency !== 'planned' && (
            <button type="button" className="linkish" onClick={() => onPick(format(addDays(lead.earliest, 14), 'yyyy-MM-dd'))}>
              Plan for {format(addDays(lead.earliest, 14), 'd MMM')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function fmtUnitPrice(unit: number) {
  return unit < 0.05 ? { value: fmtAED(unit * 1000), per: 'per 1,000' } : { value: fmtAED(unit, { unit: true }), per: 'each' }
}
