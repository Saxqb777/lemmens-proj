import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Mat, PackGlyph } from '../components/dieline/Mat'
import { fmtUnitPrice } from '../components/request/Rulers'
import { SpecSheet } from '../components/ticket/SpecSheet'
import { Icon, RegMark } from '../components/ui/Icon'
import { Avatar, Button, Chip, PageHeader } from '../components/ui/ui'
import { PACK_BY_ID } from '../data/catalog'
import type { Ticket } from '../data/types'
import { compareIntegrity } from '../lib/integrity'
import { codeProblem, nextCode, specFromQuote } from '../lib/specs'
import { dimsLabel, dueOf, fmtAED, fmtInt, leadFor, priceFor } from '../lib/engine'
import { ago, fmtDay, URGENCY_LABEL } from '../lib/labels'
import { useBUMap, useStore } from '../store/store'
import './queue.css'

export default function Queue() {
  const BU_BY_ID = useBUMap()
  const { id } = useParams()
  const nav = useNavigate()
  const tickets = useStore((s) => s.tickets)
  const settings = useStore((s) => s.settings)
  const role = useStore((s) => s.role)
  const all = useMemo(
    () =>
      tickets
        .filter((t) => t.status === 'review')
        .map((t) => ({ t, due: dueOf(t, settings.slaDays) }))
        .sort((a, b) => +a.due - +b.due),
    [tickets, settings.slaDays],
  )
  const sel = all.find((x) => x.t.id === id) ?? all[0]
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key !== 'j' && e.key !== 'k') return
      const i = all.findIndex((x) => x.t.id === sel?.t.id)
      const n = all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'j' ? 1 : -1)))]
      if (n) nav(`/queue/${n.t.id}`, { replace: true })
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [all, sel, nav])

  const weekAgo = Date.now() - 7 * 864e5
  const week = tickets.filter((t) => +parseISO(t.createdAt) > weekAgo)
  const weekSelf = week.filter((t) => t.outcome !== 'custom').length

  return (
    <div>
      <PageHeader
        eyebrow="Procurement · Category Lead"
        title="Quote queue"
        desc="Only requests that don't match the spec menu land here. Everything else is priced from the rate card without you."
        actions={
          <div className="qhead">
            <div>
              <span className="mono qhead__v">{week.length}</span>
              <span className="qhead__k">requests this week</span>
            </div>
            <div>
              <span className="mono qhead__v qhead__v--ok">{weekSelf}</span>
              <span className="qhead__k">priced without you</span>
            </div>
            <div>
              <span className="mono qhead__v">{all.length}</span>
              <span className="qhead__k">need a quote</span>
            </div>
          </div>
        }
      />
      {role.kind === 'requester' && (
        <div className="qnote">
          <Icon name="info" size={15} />
          <span>
            You're viewing procurement's screen. Switch to <b>Category Lead</b> at the bottom of the sidebar to quote as procurement.
          </span>
        </div>
      )}

      {all.length === 0 ? (
        <div className="qempty card">
          <RegMark size={40} />
          <h2>Queue clear</h2>
          <p>Every open request has a price. New off-menu requests will appear here.</p>
          <Button onClick={() => nav('/dashboard')}>See the dashboard</Button>
        </div>
      ) : (
        <div className="q">
          <div className="q__list" ref={listRef} role="listbox" aria-label="Requests waiting for a quote">
            <div className="q__listhead mono">
              <span>Sorted by due date</span>
              <span>
                <span className="kbd">j</span> <span className="kbd">k</span> to move
              </span>
            </div>
            {all.map(({ t, due }) => {
              const left = differenceInCalendarDays(due, startOfDay(new Date()))
              const on = t.id === sel?.t.id
              return (
                <button
                  key={t.id}
                  role="option"
                  aria-selected={on}
                  className={`qi ${on ? 'is-on' : ''}`}
                  onClick={() => nav(`/queue/${t.id}`, { replace: true })}
                >
                  <span className="qi__glyph">
                    <PackGlyph type={t.draft.packType} dims={t.draft.dims} opts={t.draft.opts} size={34} />
                  </span>
                  <span className="qi__main">
                    <span className="qi__top">
                      <span className="mono qi__id">{t.id}</span>
                      <Avatar text={BU_BY_ID[t.draft.bu].short} tone={BU_BY_ID[t.draft.bu].color} />
                      <span className={`qi__due ${left < 0 ? 'is-late' : left === 0 ? 'is-today' : ''}`}>
                        {left < 0 ? `${-left}d overdue` : left === 0 ? 'due today' : `due in ${left}d`}
                      </span>
                    </span>
                    <span className="qi__title">{t.draft.product}</span>
                    <span className="qi__sub">
                      {PACK_BY_ID[t.draft.packType].name} · {dimsLabel(t.draft.packType, t.draft.dims)}
                    </span>
                    <span className="qi__chips">
                      {t.urgency !== 'planned' && (
                        <Chip tone={t.urgency === 'urgent' ? 'urgent' : 'near'} dot={false}>
                          {URGENCY_LABEL[t.urgency]}
                        </Chip>
                      )}
                      {t.closestSpecId && (
                        <Chip tone="muted" dot={false}>
                          {t.diffs.length} off {t.closestSpecId}
                        </Chip>
                      )}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          <AnimatePresence mode="wait">
            {sel && (
              <motion.div key={sel.t.id} className="q__detail" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                <QuoteDetail t={sel.t} next={all[all.findIndex((x) => x.t.id === sel.t.id) + 1]?.t.id ?? all[0]?.t.id} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

function QuoteDetail({ t, next }: { t: Ticket; next?: string }) {
  const BU_BY_ID = useBUMap()
  const nav = useNavigate()
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const bus = useStore((s) => s.bus)
  const packOptions = useStore((s) => s.packOptions)
  const sendQuote = useStore((s) => s.sendQuote)
  const toast = useStore((s) => s.toast)
  const closest = specs.find((s) => s.id === t.closestSpecId)
  const pt = PACK_BY_ID[t.draft.packType]
  const base = closest ? priceFor(closest, t.draft.qty, t.draft.artwork, t.draft.colours, closest.dims) : undefined
  const sup0 = suppliers.find((s) => s.id === closest?.supplierId) ?? suppliers[0]
  const lead0 = closest ? leadFor(closest, sup0, t.draft.artwork, settings) : undefined
  const perK = (base?.unit ?? 1) < 0.05

  const [supplierId, setSupplierId] = useState(sup0.id)
  const [unit, setUnit] = useState(() => (base ? +(base.unit * 1.12).toFixed(base.unit < 0.1 ? 4 : 3) : 0))
  const [tooling, setTooling] = useState(base?.tooling ?? 0)
  const [leadWeeks, setLeadWeeks] = useState(lead0 ? lead0.weeks + 0.5 : 5)
  const [note, setNote] = useState('')
  const [addMenu, setAddMenu] = useState(false)
  const [code, setCode] = useState(() => nextCode(specs, t.draft.packType))
  const [name, setName] = useState(() => `${t.draft.product}`)

  const total = unit * t.draft.qty + tooling
  const bu = BU_BY_ID[t.draft.bu]
  const delta = base ? Math.round((unit / base.unit - 1) * 100) : 0
  const saving = base && unit > base.unit ? Math.round((1 - base.unit / unit) * 100) : 0

  const codeError = addMenu ? codeProblem(code, specs, { type: t.draft.packType }) : null
  // the spec that "Add to the spec menu" would create, checked like any other change
  const menuError = useMemo(() => {
    if (!addMenu) return null
    const bad = codeProblem(code, specs, { type: t.draft.packType }) ?? (name.trim() ? null : 'Give the new spec a name.')
    if (bad) return bad
    const spec = specFromQuote(t, { unit, leadWeeks, supplierId }, { code, name }, { specs, suppliers, settings })
    const cfg = { bus, suppliers, packOptions, specs, settings }
    const added = compareIntegrity({ cfg, tickets: [] }, { cfg: { ...cfg, specs: [...specs, spec] }, tickets: [] }).added
    return added.length ? `Can't add ${spec.code} to the menu: ${added[0].text}` : null
  }, [addMenu, code, name, t, unit, leadWeeks, supplierId, specs, suppliers, settings, bus, packOptions])

  const send = () => {
    if (menuError) return
    const why = sendQuote(t.id, { unit, tooling, leadWeeks, supplierId, note: note || undefined }, addMenu ? { code, name } : undefined)
    if (why) {
      toast(why, 'info')
      return
    }
    toast(addMenu ? `Quote sent to ${t.requester} · ${code} added to the spec menu` : `Quote sent to ${t.requester} · ${t.id}`)
    if (next && next !== t.id) nav(`/queue/${next}`, { replace: true })
    else nav('/queue', { replace: true })
  }

  return (
    <div className="qd">
      <div className="qd__head">
        <div>
          <div className="eyebrow">
            {bu.name} · {t.requester} · {ago(t.createdAt)}
          </div>
          <h2 className="qd__title">{t.draft.product}</h2>
        </div>
        <Button size="sm" variant="ghost" iconRight="arrow" onClick={() => nav(`/tickets/${t.id}`)}>
          Open ticket
        </Button>
      </div>

      <div className="qd__mat">
        <Mat
          type={t.draft.packType}
          dims={t.draft.dims}
          opts={t.draft.opts}
          ghost={closest ? { dims: closest.dims, opts: closest.opts } : null}
          status="custom"
          diffKeys={new Set(t.diffs.map((d) => d.key))}
          snap={closest?.dims}
          padding={{ l: 70, r: 50, t: 50, b: 66 }}
          header={
            <div className="mathead">
              <div className="mathead__l">
                <span className="mathead__type">{pt.name}</span>
                <span className="mathead__legend">
                  <i className="lg lg--req" /> requested
                  {closest && (
                    <>
                      <i className="lg lg--std" /> {closest.code}
                    </>
                  )}
                </span>
              </div>
            </div>
          }
        />
      </div>

      <div className="qd__facts">
        <div>
          <span>Quantity</span>
          <b className="mono">{fmtInt(t.draft.qty)}</b>
        </div>
        <div>
          <span>Need by</span>
          <b className="mono">{fmtDay(t.draft.needBy)}</b>
        </div>
        <div>
          <span>Urgency</span>
          <b className={`qd__urg qd__urg--${t.urgency}`}>{URGENCY_LABEL[t.urgency]}</b>
        </div>
        <div>
          <span>Artwork</span>
          <b>{t.draft.artwork === 'new' ? 'New' : 'Repeat'}</b>
        </div>
      </div>

      <details className="qd__spec">
        <summary>
          Full specification
          {closest && <span className="tk__muted"> · {t.diffs.length} differences from {closest.code}</span>}
        </summary>
        <SpecSheet draft={t.draft} diffs={t.diffs} compareCode={closest?.code} />
      </details>

      <section className="qform">
        <div className="qform__head">
          <h3>Quote</h3>
          {base && closest && (
            <span className="qform__ref">
              {closest.code} rate card: <b className="mono">{perK ? `AED ${fmtAED(base.unit * 1000)}/k` : `AED ${fmtUnitPrice(base.unit).value}`}</b>
            </span>
          )}
        </div>
        <div className="qform__grid">
          <label className="field">
            <span className="field__label">Supplier</span>
            <select className="input field__input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.kind} · {s.city}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">
              Unit price (AED) {base && <span className={`qform__delta ${delta > 15 ? 'is-high' : ''}`}>{delta >= 0 ? `+${delta}` : delta}% vs standard</span>}
            </span>
            <input className="input field__input mono" type="number" step="0.001" min="0" value={unit} onChange={(e) => setUnit(Number(e.target.value))} />
          </label>
          <label className="field">
            <span className="field__label">One-off tooling (AED)</span>
            <input className="input field__input mono" type="number" step="50" min="0" value={tooling} onChange={(e) => setTooling(Number(e.target.value))} />
          </label>
          <label className="field">
            <span className="field__label">Lead time (weeks)</span>
            <input className="input field__input mono" type="number" step="0.5" min="0.5" value={leadWeeks} onChange={(e) => setLeadWeeks(Number(e.target.value))} />
          </label>
        </div>
        <label className="field">
          <span className="field__label">Note to requester</span>
          <input className="input field__input" placeholder={closest && saving > 0 ? `e.g. Price held for 30 days. Standard ${closest.code} would save ${saving}%.` : 'e.g. Price held for 30 days.'} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <label className={`qform__menu ${addMenu ? 'is-on' : ''}`}>
          <input type="checkbox" checked={addMenu} onChange={(e) => setAddMenu(e.target.checked)} />
          <span>
            <b>Add to the spec menu</b>
            <span>Next time anyone asks for this, they'll get an instant price instead of a queue ticket.</span>
          </span>
        </label>
        <AnimatePresence>
          {addMenu && (
            <motion.div className="qform__grid qform__grid--2" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <label className={`field ${codeError ? 'field--err' : ''}`}>
                <span className="field__label">Spec code</span>
                <input className="input field__input mono" value={code} placeholder={`e.g. ${nextCode(specs, t.draft.packType)}`} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-invalid={!!codeError} />
              </label>
              <label className={`field ${addMenu && !name.trim() ? 'field--err' : ''}`}>
                <span className="field__label">Name</span>
                <input className="input field__input" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              {menuError && <p className="field__err qform__err">{menuError}</p>}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="qform__foot">
          <div className="qform__total">
            <span>Total to requester</span>
            <b className="mono">AED {fmtAED(total)}</b>
          </div>
          {menuError && <span className="qform__block">Fix the spec details above to send</span>}
          <Button variant="primary" size="lg" iconRight="arrow" onClick={send} disabled={!unit || unit <= 0 || !!menuError} title={menuError ?? undefined}>
            Send quote
          </Button>
        </div>
      </section>
    </div>
  )
}
