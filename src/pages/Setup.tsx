import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui/Icon'
import { Avatar, Button, Chip, PageHeader, Segmented } from '../components/ui/ui'
import { BUS, PACK_TYPES } from '../data/catalog'
import type { ERP } from '../data/types'
import { BU_TONE } from '../lib/bu'
import { ERP_COLUMNS } from '../lib/erp'
import { fmtDate } from '../lib/labels'
import { useStore } from '../store/store'
import './setup.css'

const ITEMS: { key: string; title: string }[] = [
  { key: 'bus', title: 'Business units and ERPs' },
  { key: 'specs', title: 'Spec menu' },
  { key: 'rates', title: 'Rate cards' },
  { key: 'lead', title: 'Suppliers and lead times' },
  { key: 'rules', title: 'Matching rules' },
  { key: 'urgency', title: 'Urgency rule' },
  { key: 'sla', title: 'Procurement response time' },
  { key: 'targets', title: 'Targets' },
  { key: 'erp', title: 'ERP export' },
]

export default function Setup() {
  const settings = useStore((s) => s.settings)
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const update = useStore((s) => s.updateSettings)
  const updateSupplier = useStore((s) => s.updateSupplier)
  const reset = useStore((s) => s.reset)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const done = ITEMS.filter((i) => settings.confirmed[i.key]).length
  const [delta, setDelta] = useState(5)
  const [erp, setErp] = useState<ERP>('Epicor')

  const sampleSpecs = specs.filter((s) => s.sample).length
  const verdict = delta <= settings.tolMm ? 'standard' : (delta / 150) * 100 <= settings.nearPct ? 'near' : 'custom'

  return (
    <div className="setup">
      <PageHeader
        eyebrow="What we need from you"
        title="Setup"
        desc="Everything in this prototype runs on sample figures. Each section below shows what's there now and what's needed to make it real. Change the rules here and the whole app follows."
        actions={
          <Button
            variant="ghost"
            icon="reset"
            onClick={() => {
              reset()
              toast('Demo data reset')
              nav('/request')
            }}
          >
            Reset demo data
          </Button>
        }
      />

      <div className="setup__layout">
        <aside className="setup__nav">
          <div className="prog card">
            <div className="prog__fig">
              <b className="mono">{done}</b>
              <span>of {ITEMS.length} confirmed</span>
            </div>
            <div className="prog__ticks">
              {ITEMS.map((it) => (
                <motion.i key={it.key} className={settings.confirmed[it.key] ? 'is-on' : ''} layout />
              ))}
            </div>
            <nav className="prog__list" aria-label="Setup sections">
              {ITEMS.map((it, i) => (
                <a key={it.key} href={`#s-${it.key}`} className={settings.confirmed[it.key] ? 'is-on' : ''}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                  {it.title}
                  {settings.confirmed[it.key] && <Icon name="check" size={13} />}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="setup__main">
          <Sec i={0} desc="Who raises requests, and which ERP each business unit uses." need="Confirm the requester names for each BU.">
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Business unit</th>
                    <th>Products</th>
                    <th>ERP</th>
                    <th>Today</th>
                    <th>Requesters</th>
                  </tr>
                </thead>
                <tbody>
                  {BUS.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <span className="bulabel">
                          <Avatar text={b.short} tone={BU_TONE[b.id]} /> <b>{b.name}</b>
                        </span>
                      </td>
                      <td>{b.what}</td>
                      <td className="mono">{b.erp}</td>
                      <td>
                        <Chip tone={b.segment === 'snacking' ? 'urgent' : 'ok'} dot={false}>
                          {b.segment === 'snacking' ? 'Informal requests' : 'Structured'}
                        </Chip>
                      </td>
                      <td>{b.requesters.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Sec>

          <Sec
            i={1}
            desc={`${specs.length} standard specs across ${PACK_TYPES.length} pack types. These are the packs anyone can order without a quote.`}
            need="The real list of standard packs agreed with suppliers. An item master export is a good start."
          >
            <div className="pt-grid">
              {PACK_TYPES.map((p) => (
                <div key={p.id} className="pt">
                  <b className="mono">{specs.filter((s) => s.packType === p.id).length}</b>
                  <span>{p.name}</span>
                </div>
              ))}
            </div>
            <Button size="sm" iconRight="arrow" onClick={() => nav('/specs')}>
              Open the spec menu
            </Button>
          </Sec>

          <Sec
            i={2}
            desc={`${sampleSpecs} of ${specs.length} specs still carry sample prices. Each has three volume bands and a validity date.`}
            need="Supplier rate cards: price per unit (or per kg for film) at each volume band, plus tooling costs."
          >
            <p className="ss__p">
              Price bands live on each spec in the spec menu. Edit them there as Category Lead, or send the rate cards as Excel and we'll load them in.
            </p>
          </Sec>

          <Sec i={3} desc="Freight is added to production time to give each lead time." need="Real suppliers, where they ship from and how long freight takes.">
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Makes</th>
                    <th>Ships from</th>
                    <th>Route</th>
                    <th className="r">Freight (wks)</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <b>{s.name}</b>
                      </td>
                      <td>{s.kind}</td>
                      <td>
                        {s.origin === 'EU' ? <Icon name="ship" size={13} /> : <Icon name="truck" size={13} />} {s.city}
                      </td>
                      <td className="ss__route">{s.route}</td>
                      <td className="r">
                        <input
                          className="input ss__num mono"
                          type="number"
                          step="0.5"
                          min="0"
                          value={s.freightWeeks}
                          onChange={(e) => updateSupplier(s.id, { freightWeeks: Number(e.target.value) })}
                          aria-label={`Freight weeks for ${s.name}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Sec>

          <Sec i={4} desc="How close a request must be to count as a standard spec, and when to offer a switch." need="Agree the tolerances with suppliers. What size difference still runs on the same tooling?">
            <div className="rules">
              <Slider label="Counts as an exact match within" value={settings.tolMm} min={0} max={10} step={1} unit="mm" onChange={(v) => update({ tolMm: v })} />
              <Slider label="Offer a switch to standard within" value={settings.nearPct} min={4} max={25} step={1} unit="%" onChange={(v) => update({ nearPct: v })} />
            </div>
            <div className={`try try--${verdict}`}>
              <div className="try__ctl">
                <span>Try it: a pouch that's</span>
                <input type="range" min={0} max={40} value={delta} onChange={(e) => setDelta(Number(e.target.value))} aria-label="Difference in millimetres" />
                <b className="mono">{delta} mm</b>
                <span>off a 150 mm standard</span>
              </div>
              <div className="try__out">
                {verdict === 'standard' && 'Priced instantly as the standard spec.'}
                {verdict === 'near' && 'Close to standard. The requester is offered a switch to the standard size.'}
                {verdict === 'custom' && 'Not on the menu. Goes to the quote queue.'}
              </div>
            </div>
          </Sec>

          <Sec i={5} desc="Requesters don't mark urgency. Keyline compares the date needed with the earliest delivery." need="Agree how much buffer counts as safely planned.">
            <div className="rules">
              <Slider label="Tight if buffer is under" value={settings.tightBufferDays} min={0} max={21} step={1} unit="days" onChange={(v) => update({ tightBufferDays: v })} />
              <Slider label="New artwork adds" value={settings.newArtworkWeeks} min={0} max={3} step={0.5} unit="wks" onChange={(v) => update({ newArtworkWeeks: v })} />
            </div>
            <p className="ss__p">
              <b className="tone-urgent">Urgent</b> = needed before the earliest delivery. <b className="tone-near">Tight</b> = less than {settings.tightBufferDays} days of buffer.{' '}
              <b className="tone-ok">Planned</b> = everything else.
            </p>
          </Sec>

          <Sec i={6} desc="How fast procurement answers off-menu requests, and what a manual quote costs in time." need="The response time you want to commit to the BUs.">
            <div className="rules">
              <div className="field">
                <span className="field__label">Reply to off-menu requests within (working days)</span>
                <Segmented
                  value={String(settings.slaDays)}
                  onChange={(v) => update({ slaDays: Number(v) })}
                  options={[1, 2, 3, 5].map((n) => ({ value: String(n), label: `${n} day${n > 1 ? 's' : ''}` }))}
                  label="Response time"
                />
              </div>
              <Slider label="Time per manual quote" value={settings.minutesPerQuote} min={15} max={120} step={5} unit="min" onChange={(v) => update({ minutesPerQuote: v })} />
              <Slider label="Quoting time before Keyline" value={settings.baselineHours} min={5} max={30} step={1} unit="h/wk" onChange={(v) => update({ baselineHours: v })} />
            </div>
          </Sec>

          <Sec i={7} desc="The brief leaves two blanks. Set them here; the dashboard tracks against them." need="Agree the reduction target and the date with your manager.">
            <div className="brief">
              <span className="brief__q">“</span>
              Procurement time per request should drop by{' '}
              <span className="brief__blank">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={settings.targetReductionPct}
                  onChange={(e) => update({ targetReductionPct: Math.max(0, Math.min(95, Number(e.target.value.replace(/\D/g, '')) || 0)) })}
                  aria-label="Target reduction percent"
                />
                %
              </span>{' '}
              by{' '}
              <span className="brief__blank">
                <input type="date" value={settings.targetDate} onChange={(e) => update({ targetDate: e.target.value })} aria-label="Target date" />
              </span>
              .”
            </div>
            <p className="ss__p">
              That means getting from {settings.baselineHours} h to {(settings.baselineHours * (1 - settings.targetReductionPct / 100)).toFixed(1)} h of quoting a week by {fmtDate(settings.targetDate)}.
            </p>
          </Sec>

          <Sec i={8} desc="Approved requests export as a ready PO line in each BU's own ERP format. No ERP changes needed." need="Check the column layout with each ERP owner. A direct integration can come in phase 2.">
            <Segmented<ERP> value={erp} onChange={setErp} options={(['Epicor', 'Infor', 'SAP'] as ERP[]).map((e) => ({ value: e, label: e }))} label="ERP" />
            <div className="csv">
              <div className="csv__head mono">
                {BUS.filter((b) => b.erp === erp)
                  .map((b) => b.name)
                  .join(' · ')}{' '}
                · PO line (CSV)
              </div>
              <div className="csv__cols">
                {ERP_COLUMNS[erp].map((c) => (
                  <span key={c} className="mono">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </Sec>
        </div>
      </div>
    </div>
  )
}

function Sec({ i, children, desc, need }: { i: number; children: ReactNode; desc: ReactNode; need: ReactNode }) {
  const it = ITEMS[i]
  const ok = useStore((s) => !!s.settings.confirmed[it.key])
  const confirm = useStore((s) => s.confirm)
  const toast = useStore((s) => s.toast)
  return (
    <section className={`ss card ${ok ? 'is-ok' : ''}`} id={`s-${it.key}`}>
      <div className="ss__head">
        <span className="ss__n mono">{String(i + 1).padStart(2, '0')}</span>
        <div className="ss__titles">
          <h2>{it.title}</h2>
          <p>{desc}</p>
        </div>
        <Chip tone={ok ? 'ok' : 'magenta'}>{ok ? 'Confirmed' : 'Sample'}</Chip>
      </div>
      <div className="ss__body">{children}</div>
      <div className="ss__foot">
        <span className="ss__need">
          <Icon name="flag" size={13} /> {need}
        </span>
        <Button
          size="sm"
          variant={ok ? 'ghost' : 'secondary'}
          icon={ok ? 'reset' : 'check'}
          onClick={() => {
            confirm(it.key, !ok)
            if (!ok) toast(`${it.title} confirmed`)
          }}
        >
          {ok ? 'Mark as sample again' : 'Mark as confirmed'}
        </Button>
      </div>
    </section>
  )
}

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span className="slider__top">
        <span className="field__label">{label}</span>
        <b className="mono">
          {value} {unit}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} />
    </label>
  )
}
