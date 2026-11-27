import { differenceInSeconds, format, parseISO, startOfDay, subDays } from 'date-fns'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { HBars, Legend, OUTCOME_COLORS, SplitBars, StackedColumns, URGENCY_COLORS, WeeklyColumns } from '../components/charts/charts'
import { PackGlyph } from '../components/dieline/Mat'
import { fmtUnitPrice } from '../components/request/Rulers'
import { SpecEditor } from '../components/spec/SpecEditor'
import { Icon } from '../components/ui/Icon'
import { Avatar, Button, Drawer, PageHeader, Segmented } from '../components/ui/ui'
import { PACK_BY_ID, PACK_TYPES } from '../data/catalog'
import type { BUId, Spec, Ticket } from '../data/types'
import { dimsLabel, fmtAED, leadFor, matchRequest, priceFor } from '../lib/engine'
import { SEGMENT_LABEL, count, fmtDate } from '../lib/labels'
import { nextCode, specFromQuote } from '../lib/specs'
import { useBUMap, useBUs, useStore } from '../store/store'
import './dashboard.css'

type Seg = 'all' | 'snacking' | 'organised'
const WEEKS = 10

const median = (a: number[]) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export default function Dashboard() {
  const BU_BY_ID = useBUMap()
  const BUS = useBUs()
  const tickets = useStore((s) => s.tickets)
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const [seg, setSeg] = useState<Seg>('snacking')
  const [table, setTable] = useState(false)
  const [newSpec, setNewSpec] = useState<Spec | null>(null)

  const d = useMemo(() => {
    const now = new Date()
    const end = startOfDay(subDays(now, -1))
    const weekStart = (i: number) => subDays(end, (WEEKS - i) * 7)
    const inSeg = (t: Ticket) => seg === 'all' || BU_BY_ID[t.draft.bu].segment === seg
    const weekly = (list: Ticket[]) =>
      Array.from({ length: WEEKS }, (_, i) => {
        const a = weekStart(i), b = weekStart(i + 1)
        return list.filter((t) => {
          const c = parseISO(t.createdAt)
          return c >= a && c < b
        })
      })
    const byWeek = weekly(tickets.filter(inSeg))
    const labels = byWeek.map((_, i) => format(weekStart(i), 'd MMM'))
    const mpq = settings.minutesPerQuote / 60
    // the brief's quoting baseline is for the snacking (informal) BUs, so the headline always measures them, whatever the filter
    const heroOnSnacking = BUS.some((b) => b.segment === 'snacking')
    const heroWeeks = weekly(heroOnSnacking ? tickets.filter((t) => BU_BY_ID[t.draft.bu].segment === 'snacking') : tickets)
    const heroQuotes = heroWeeks.map((w) => w.filter((t) => t.outcome === 'custom').length)
    const hours = heroQuotes.map((n) => n * mpq)
    const recentHours = (hours[WEEKS - 1] + hours[WEEKS - 2]) / 2
    const reduction = settings.baselineHours ? Math.round((1 - recentHours / settings.baselineHours) * 100) : 0
    const target = settings.baselineHours * (1 - settings.targetReductionPct / 100)
    const outcome = [
      byWeek.map((w) => w.filter((t) => t.outcome === 'standard').length),
      byWeek.map((w) => w.filter((t) => t.outcome === 'switched').length),
      byWeek.map((w) => w.filter((t) => t.outcome === 'custom').length),
    ]
    const last4 = byWeek.slice(-4).flat()
    const first4 = byWeek.slice(0, 4).flat()
    const self = last4.filter((t) => t.outcome !== 'custom').length
    const selfRate = last4.length ? self / last4.length : 0
    const firstSelf = first4.length ? first4.filter((t) => t.outcome !== 'custom').length / first4.length : 0
    const qdays = (arr: Ticket[]) =>
      arr.filter((t) => t.outcome === 'custom' && t.pricedAt).map((t) => differenceInSeconds(parseISO(t.pricedAt!), parseISO(t.createdAt)) / 86400)
    const medQuote = median(qdays(last4))
    const medQuoteFirst = median(qdays(first4))
    const urgentShare = last4.length ? last4.filter((t) => t.urgency === 'urgent').length / last4.length : 0
    const urgentFirst = first4.length ? first4.filter((t) => t.urgency === 'urgent').length / first4.length : 0
    const spendTickets = last4.filter((t) => t.quote && t.status !== 'cancelled')
    const spend = spendTickets.reduce((a, t) => a + (t.quote?.total ?? 0), 0)
    const spendByType = PACK_TYPES.map((p) => ({
      label: p.name,
      value: spendTickets.filter((t) => t.draft.packType === p.id).reduce((a, t) => a + (t.quote?.total ?? 0), 0),
    }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value)

    // per BU — always every BU, so snacking and organised can be compared
    const all4 = tickets.filter((t) => parseISO(t.createdAt) >= weekStart(WEEKS - 4))
    const allFirst = tickets.filter((t) => parseISO(t.createdAt) < weekStart(4))
    const perBU = BUS.map((b) => {
      const mine = all4.filter((t) => t.draft.bu === b.id)
      const mineFirst = allFirst.filter((t) => t.draft.bu === b.id)
      return {
        bu: b,
        self: mine.length ? mine.filter((t) => t.outcome !== 'custom').length / mine.length : 0,
        waitNow: median(qdays(mine)),
        waitThen: median(qdays(mineFirst)),
        urg: [mine.filter((t) => t.urgency === 'urgent').length, mine.filter((t) => t.urgency === 'tight').length, mine.filter((t) => t.urgency === 'planned').length],
        n: mine.length,
      }
    })

    // menu gaps: recurring off-menu asks
    const groups = new Map<string, Ticket[]>()
    for (const t of tickets) {
      if (t.outcome !== 'custom' || t.status === 'cancelled') continue
      // only asks the menu still can't price: once a spec covers them, the gap is closed
      if (specs.some((s) => s.addedFrom === t.id) || matchRequest(t.draft, specs, settings).status === 'standard') continue
      const pt = PACK_BY_ID[t.draft.packType]
      const key = `${t.draft.packType}|${pt.dims.map((x) => Math.round(t.draft.dims[x.key] / 10) * 10).join('x')}|${pt.options.map((o) => t.draft.opts[o.key]).join('/')}`
      groups.set(key, [...(groups.get(key) ?? []), t])
    }
    const gaps = [...groups.values()]
      .filter((g) => g.length >= 3)
      .sort((a, b) => b.length - a.length)
      .slice(0, 4)
      .map((g) => {
        const last = g[g.length - 1]
        const quoted = g.filter((t) => t.quote)
        return {
          tickets: g,
          last,
          bus: [...new Set(g.map((t) => t.draft.bu))] as BUId[],
          avgUnit: quoted.length ? quoted.reduce((a, t) => a + (t.quote?.unit ?? 0), 0) / quoted.length : 0,
          hoursPerMonth: (g.length / WEEKS) * 4.33 * mpq,
        }
      })

    return {
      labels,
      heroOnSnacking,
      heroQuotes,
      hours,
      recentHours,
      reduction,
      target,
      outcome,
      byWeek,
      last4,
      selfRate,
      firstSelf,
      medQuote,
      medQuoteFirst,
      urgentShare,
      urgentFirst,
      spend,
      spendByType,
      perBU,
      gaps,
    }
  }, [tickets, specs, settings, seg, BUS, BU_BY_ID])

  const onTrack = d.reduction >= settings.targetReductionPct

  const addGap = (g: (typeof d.gaps)[number]) => {
    const t = g.last
    const closest = specs.find((s) => s.id === t.closestSpecId)
    const avgDims = Object.fromEntries(PACK_BY_ID[t.draft.packType].dims.map((x) => [x.key, Math.round(g.tickets.reduce((a, k) => a + k.draft.dims[x.key], 0) / g.tickets.length)]))
    const supplierId = closest?.supplierId ?? suppliers[0]?.id ?? ''
    const sup = suppliers.find((x) => x.id === supplierId)
    const leadWeeks = closest ? leadFor(closest, sup, t.draft.artwork, settings).weeks : 4
    // price it like a quote added to the menu: the closest rate card, scaled so this request costs what was quoted
    const draft = { ...t, draft: { ...t.draft, dims: avgDims } }
    const unit = g.avgUnit || (closest ? priceFor(closest, t.draft.qty, t.draft.artwork, t.draft.colours, avgDims).unit * 1.1 : 1)
    const spec = specFromQuote(draft, { unit, leadWeeks, supplierId }, { code: nextCode(specs, t.draft.packType), name: t.draft.product.replace(/^(Al Rifai|Kottouf)\s+/i, '') }, { specs, suppliers, settings })
    setNewSpec({ ...spec, id: '', bus: g.bus, productionWeeks: closest?.productionWeeks ?? spec.productionWeeks })
  }

  return (
    <div className="dash">
      <PageHeader
        eyebrow="Overview · last 10 weeks"
        title="Dashboard"
        desc={`Volume, urgency, cycle time and self-service across ${BUS.length === 1 ? 'your business unit' : `all ${BUS.length} business units`}, measured against the target in the brief.`}
        actions={
          <Segmented<Seg>
            value={seg}
            onChange={setSeg}
            label="Business units"
            options={[
              { value: 'snacking', label: `${SEGMENT_LABEL.snacking} BUs` },
              { value: 'organised', label: `${SEGMENT_LABEL.organised} BUs` },
              { value: 'all', label: 'All BUs' },
            ]}
          />
        }
      />

      <section className="hero card">
        <div className="hero__text">
          <div className="eyebrow">Procurement time spent quoting · {d.heroOnSnacking ? `${SEGMENT_LABEL.snacking.toLowerCase()} (snacking) business units` : 'all business units'}</div>
          <motion.div className="hero__fig" key={d.reduction} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {d.reduction >= 0 ? '−' : '+'}
            {Math.abs(d.reduction)}%
          </motion.div>
          <p className="hero__sentence">
            <b>{d.recentHours.toFixed(1)} h a week</b> over the last fortnight{d.heroOnSnacking ? ` for the ${SEGMENT_LABEL.snacking.toLowerCase()} (snacking) BUs` : ''}, against <b>{settings.baselineHours} h</b> before Keyline. That time now goes to strategic sourcing.
            {seg !== 'snacking' && d.heroOnSnacking ? ' The charts below follow your filter.' : ''}
          </p>
          <div className={`hero__target ${onTrack ? 'is-ok' : ''}`}>
            <div className="hero__meter">
              <i style={{ width: `${Math.max(0, Math.min(100, (d.reduction / Math.max(1, settings.targetReductionPct)) * 100))}%` }} />
            </div>
            <span>
              <Icon name={onTrack ? 'check' : 'flag'} size={14} /> Target −{settings.targetReductionPct}% by {fmtDate(settings.targetDate)} ·{' '}
              <b>{onTrack ? 'on track' : 'not yet'}</b>
            </span>
          </div>
        </div>
        <div className="hero__chart">
          <div className="hero__charthead">
            <span className="card__title">Quoting hours per week{d.heroOnSnacking ? ` · ${SEGMENT_LABEL.snacking} BUs` : ''}</span>
            <span className="hero__cap">{settings.minutesPerQuote} min per manual quote</span>
          </div>
          <WeeklyColumns
            labels={d.labels}
            values={d.hours}
            unit=" h"
            fmt={(v) => (v % 1 ? v.toFixed(1) : String(v))}
            refs={[
              { value: settings.baselineHours, label: `Before Keyline · ${settings.baselineHours} h`, tone: 'muted' },
              { value: d.target, label: `Target · ${d.target.toFixed(1)} h`, tone: 'ok' },
            ]}
            tip={(i) => (
              <>
                <div className="tip__head">Week of {d.labels[i]}</div>
                <div className="tip__row">
                  <span>Quoting time</span>
                  <b className="mono">{d.hours[i].toFixed(1)} h</b>
                </div>
                <div className="tip__row">
                  <span>Manual quotes</span>
                  <b className="mono">{d.heroQuotes[i]}</b>
                </div>
              </>
            )}
          />
        </div>
      </section>

      <section className="kstrip">
        <Kpi label="Requests" value={String(d.last4.length)} sub="last 4 weeks" />
        <Kpi label="Self-service rate" value={`${Math.round(d.selfRate * 100)}%`} sub={`was ${Math.round(d.firstSelf * 100)}% in the first 4 weeks`} good={d.selfRate > d.firstSelf} />
        <Kpi label="Wait for a manual quote" value={`${d.medQuote.toFixed(1)} d`} sub={`median · was ${d.medQuoteFirst.toFixed(1)} d`} good={d.medQuote < d.medQuoteFirst} />
        <Kpi label="Urgent requests" value={`${Math.round(d.urgentShare * 100)}%`} sub={`was ${Math.round(d.urgentFirst * 100)}%`} good={d.urgentShare < d.urgentFirst} />
        <Kpi label="Indicative spend" value={`AED ${d.spend >= 1e6 ? (d.spend / 1e6).toFixed(2) + 'M' : Math.round(d.spend / 1000) + 'K'}`} sub="priced, last 4 weeks" />
      </section>

      <div className="dgrid">
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">How requests were priced</h2>
            <Button size="sm" variant="ghost" icon={table ? 'chart' : 'doc'} onClick={() => setTable((v) => !v)}>
              {table ? 'Chart' : 'Table'}
            </Button>
          </div>
          <div className="card__body">
            <Legend
              items={[
                { label: 'Self-served', color: OUTCOME_COLORS[0] },
                { label: 'Switched to standard', color: OUTCOME_COLORS[1] },
                { label: 'Procurement quote', color: OUTCOME_COLORS[2] },
              ]}
            />
            {table ? (
              <div className="dtable__wrap">
              <table className="tbl dtable">
                <thead>
                  <tr>
                    <th>Week of</th>
                    <th className="r">Self-served</th>
                    <th className="r">Switched</th>
                    <th className="r">Procurement</th>
                    <th className="r">Self-service</th>
                  </tr>
                </thead>
                <tbody>
                  {d.labels.map((l, i) => {
                    const tot = d.outcome[0][i] + d.outcome[1][i] + d.outcome[2][i]
                    return (
                      <tr key={l}>
                        <td>{l}</td>
                        <td className="r mono">{d.outcome[0][i]}</td>
                        <td className="r mono">{d.outcome[1][i]}</td>
                        <td className="r mono">{d.outcome[2][i]}</td>
                        <td className="r mono">{tot ? Math.round(((d.outcome[0][i] + d.outcome[1][i]) / tot) * 100) : 0}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              </div>
            ) : (
              <StackedColumns
                labels={d.labels}
                series={d.outcome}
                colors={OUTCOME_COLORS}
                tip={(i) => {
                  const tot = d.outcome[0][i] + d.outcome[1][i] + d.outcome[2][i]
                  return (
                    <>
                      <div className="tip__head">
                        Week of {d.labels[i]} · {count(tot, 'request')}
                      </div>
                      {['Self-served', 'Switched', 'Procurement'].map((n, k) => (
                        <div className="tip__row" key={n}>
                          <span>
                            <i style={{ background: OUTCOME_COLORS[k] }} />
                            {n}
                          </span>
                          <b className="mono">{d.outcome[k][i]}</b>
                        </div>
                      ))}
                    </>
                  )
                }}
              />
            )}
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2 className="card__title">Self-service by business unit</h2>
            <span className="hero__cap">last 4 weeks</span>
          </div>
          <div className="card__body">
            <HBars
              rows={d.perBU.map((r) => ({
                label: (
                  <span className="bulabel">
                    <Avatar text={r.bu.short} tone={BU_BY_ID[r.bu.id].color} /> {r.bu.name}
                  </span>
                ),
                value: Math.round(r.self * 100),
                note:
                  r.waitThen || r.waitNow ? (
                    <>
                      Manual quote wait <b className="mono">{r.waitThen ? `${r.waitThen.toFixed(1)} d` : '—'}</b> → <b className="mono">{r.waitNow ? `${r.waitNow.toFixed(1)} d` : 'none open'}</b> · {SEGMENT_LABEL[r.bu.segment]}
                    </>
                  ) : (
                    SEGMENT_LABEL[r.bu.segment]
                  ),
              }))}
              max={100}
              fmt={(v) => `${v}%`}
            />
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2 className="card__title">Urgency by business unit</h2>
            <span className="hero__cap">from need-by date vs lead time</span>
          </div>
          <div className="card__body">
            <Legend
              items={[
                { label: 'Urgent', color: URGENCY_COLORS[0] },
                { label: 'Tight', color: URGENCY_COLORS[1] },
                { label: 'Planned', color: URGENCY_COLORS[2] },
              ]}
            />
            <div style={{ height: 12 }} />
            <SplitBars
              rows={d.perBU.map((r) => ({
                label: (
                  <span className="bulabel">
                    <Avatar text={r.bu.short} tone={BU_BY_ID[r.bu.id].color} /> {r.bu.name}
                  </span>
                ),
                parts: r.urg,
              }))}
              colors={URGENCY_COLORS}
              names={['Urgent', 'Tight', 'Planned']}
            />
            <p className="dnote">
              <Icon name="info" size={13} /> Nobody ticks an "urgent" box. A request counts as urgent when it's needed before the supplier's earliest delivery date.
            </p>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2 className="card__title">Indicative spend by pack type</h2>
            <span className="hero__cap">AED · last 4 weeks</span>
          </div>
          <div className="card__body">
            <HBars rows={d.spendByType.map((r) => ({ label: r.label, value: r.value }))} fmt={(v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(Math.round(v)))} accentIndex={[0]} />
          </div>
        </section>
      </div>

      <section className="card gaps">
        <div className="card__head">
          <div>
            <h2 className="card__title">Gaps in the spec menu</h2>
            <p className="gaps__sub">Off-menu packs people keep asking for. Agree a rate card for one, and every future request for it is priced instantly.</p>
          </div>
        </div>
        <div className="card__body">
          {d.gaps.length === 0 ? (
            <p className="gaps__sub">No recurring off-menu requests right now.</p>
          ) : (
            <div className="gaps__list">
              {d.gaps.map((g) => (
                <div className="gap" key={g.last.id}>
                  <span className="gap__glyph">
                    <PackGlyph type={g.last.draft.packType} dims={g.last.draft.dims} opts={g.last.draft.opts} size={40} />
                  </span>
                  <div className="gap__main">
                    <div className="gap__title">
                      {PACK_BY_ID[g.last.draft.packType].name} · {dimsLabel(g.last.draft.packType, g.last.draft.dims)}
                    </div>
                    <div className="gap__sub">
                      e.g. {g.last.draft.product} · {g.bus.map((b) => BU_BY_ID[b].name).join(', ')}
                      {g.avgUnit ? (
                        <>
                          {' '}
                          · quoted around <b className="mono">AED {fmtUnitPrice(g.avgUnit).value}</b>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="gap__count">
                    <b className="mono">{g.tickets.length}×</b>
                    <span>{g.hoursPerMonth.toFixed(1)} h/month of quoting</span>
                  </div>
                  <Button size="sm" icon="plus" onClick={() => addGap(g)}>
                    Add to menu
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <p className="dfoot">
        Sample data generated for this prototype · spend shown is indicative (rate card or quote × quantity) · AED {fmtAED(d.spend)} in the last 4 weeks.
      </p>

      <Drawer open={!!newSpec} onClose={() => setNewSpec(null)} width={620} label="Add spec">
        {newSpec && <SpecEditor spec={newSpec} isNew onDone={() => setNewSpec(null)} />}
      </Drawer>
    </div>
  )
}

function Kpi({ label, value, sub, good }: { label: string; value: string; sub: string; good?: boolean }) {
  return (
    <div className="kp">
      <div className="kp__label">{label}</div>
      <div className="kp__value">{value}</div>
      <div className={`kp__sub ${good ? 'is-good' : ''}`}>
        {good && <Icon name="check" size={12} />}
        {sub}
      </div>
    </div>
  )
}
