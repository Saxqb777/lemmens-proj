import { addWeeks, format } from 'date-fns'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Mat, PackGlyph } from '../components/dieline/Mat'
import { blankFor, defaultTypeFor, examplesFor, fromSpec } from '../components/request/drafts'
import { Readout } from '../components/request/Readout'
import { BandRuler, InkSwatches, LeadRuler, fmtUnitPrice } from '../components/request/Rulers'
import { Icon } from '../components/ui/Icon'
import { Button, NumberField, OptionPills, PageHeader, Segmented } from '../components/ui/ui'
import { PACK_TYPES } from '../data/catalog'
import type { BUId, Diff, PackTypeId, RequestDraft } from '../data/types'
import { applyFix, applyFixes, fmtAED, leadFor, matchRequest, priceFor, urgencyFor } from '../lib/engine'
import { count } from '../lib/labels'
import { useBUMap, useBUs, usePackType, useStore } from '../store/store'
import './request.css'

export default function NewRequest() {
  const BU_BY_ID = useBUMap()
  const BUS = useBUs()
  const role = useStore((s) => s.role)
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const submit = useStore((s) => s.submit)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()

  const roleBu: BUId = role.kind === 'requester' ? role.bu : (BUS.find((b) => b.id === 'bmb') ?? BUS[0])?.id ?? 'bmb'
  const ctx = { suppliers, settings }
  const [draft, setDraft] = useState<RequestDraft>(() => {
    const fromParam = specs.find((s) => s.id === params.get('spec'))
    if (fromParam) return fromSpec(fromParam, roleBu, '', ctx)
    return blankFor(defaultTypeFor(roleBu, specs), roleBu, specs, undefined, ctx)
  })
  const [switched, setSwitched] = useState(false)
  const [touched, setTouched] = useState(false)

  // a role change resets the form to that BU
  useEffect(() => {
    if (role.kind === 'requester' && draft.bu !== role.bu) {
      setDraft(blankFor(defaultTypeFor(role.bu, specs), role.bu, specs, undefined, ctx))
      setSwitched(false)
    }
  }, [role]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = params.get('spec')
    const s = specs.find((x) => x.id === id)
    if (s) {
      setDraft(fromSpec(s, roleBu, '', ctx))
      setParams({}, { replace: true })
    }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const pt = usePackType(draft.packType)
  const m = useMemo(() => matchRequest(draft, specs, settings), [draft, specs, settings])
  const ref = m.spec
  const supplier = suppliers.find((s) => s.id === ref?.supplierId)
  const price = ref ? priceFor(ref, draft.qty, draft.artwork, draft.colours, m.status === 'standard' ? draft.dims : ref.dims) : undefined
  const lead = ref ? leadFor(ref, supplier, draft.artwork, settings) : undefined
  const urgency = lead ? urgencyFor(draft.needBy, lead.earliest, settings) : 'planned'
  const diffKeys = useMemo(() => new Set(m.diffs.map((d) => d.key)), [m.diffs])
  const diffOf = (key: string) => m.diffs.find((d) => d.key === key)

  const set = (patch: Partial<RequestDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setSwitched(false)
  }
  const setDim = (key: string, v: number) => {
    setDraft((d) => ({ ...d, dims: { ...d.dims, [key]: v } }))
    setSwitched(false)
  }
  const setOpt = (key: string, v: string) => {
    setDraft((d) => ({ ...d, opts: { ...d.opts, [key]: v } }))
    setSwitched(false)
  }
  const setType = (t: PackTypeId) => {
    if (t === draft.packType) return
    setDraft((d) => blankFor(t, d.bu, specs, { product: d.product, needBy: d.needBy, notes: d.notes, artwork: d.artwork }, ctx))
    setSwitched(false)
  }
  const fix = (d: Diff) => {
    setDraft((cur) => {
      const n = { ...cur, dims: { ...cur.dims }, opts: { ...cur.opts } }
      applyFix(n, d)
      return n
    })
  }
  const switchToStandard = () => {
    setDraft((cur) => applyFixes(cur, m.diffs))
    setSwitched(true)
    toast(`Switched to standard ${m.spec?.code} — priced instantly`)
  }
  const startFrom = () => {
    if (!m.spec) return
    setDraft((cur) => ({ ...fromSpec(m.spec!, cur.bu, cur.product, ctx), qty: cur.qty, needBy: cur.needBy, notes: cur.notes }))
    setSwitched(true)
  }

  const missing: string[] = []
  if (draft.product.trim().length < 3) missing.push('what the packaging is for')
  if (!draft.qty) missing.push('quantity')
  if (!draft.needBy) missing.push('date needed')
  const valid = missing.length === 0

  const onSubmit = () => {
    setTouched(true)
    if (!valid) return
    const t = submit(draft, m, switched)
    nav(`/tickets/${t.id}?new=1`)
  }

  const bu = BU_BY_ID[draft.bu]
  const up = price ? fmtUnitPrice(price.unit) : null
  const examples = examplesFor(draft.bu, specs, ctx)

  return (
    <div className="nr-page">
      <div className="nr">
        <div className="nr__head">
          <PageHeader
            eyebrow={
              <>
                {bu.name} · {bu.erp} · {role.kind === 'requester' ? bu.requesters[0] : 'on behalf of a BU'}
              </>
            }
            title="New packaging request"
            desc="Describe the pack. If it matches the spec menu agreed with suppliers, you'll get a price and lead time straight away, with no email to procurement."
            actions={
              <div className="ex" role="group" aria-label="Try an example">
                <span className="ex__label mono">Try</span>
                {examples.map((e) => (
                  <button
                    key={e.key}
                    type="button"
                    className={`ex__btn ex__btn--${e.key}`}
                data-tour={`ex-${e.key}`}
                    title={e.hint}
                    onClick={() => {
                      setDraft(e.make(specs))
                      setSwitched(false)
                      setTouched(false)
                    }}
                  >
                    <i />
                    {e.label}
                  </button>
                ))}
              </div>
            }
          />
        </div>
        <div className="nr__form">
          <Section n={1} title="What's it for?" tour="sec-1">
            <div className="nr__row2">
              {role.kind === 'lead' ? (
                <div className="field">
                  <span className="field__label">Business unit</span>
                  <Segmented<BUId>
                    value={draft.bu}
                    options={BUS.map((b) => ({ value: b.id, label: b.name }))}
                    onChange={(v) => set({ bu: v })}
                    label="Business unit"
                  />
                </div>
              ) : null}
              <label className={`field ${touched && draft.product.trim().length < 3 ? 'field--err' : ''}`}>
                <span className="field__label">
                  Product <span className="field__req">required</span>
                </span>
                <input
                  className="input field__input"
                  placeholder={draft.bu === 'alfoah' ? 'e.g. Medjool dates 500 g' : draft.bu === 'bmb' ? 'e.g. Roasted cashews 250 g' : 'e.g. Product and pack size'}
                  value={draft.product}
                  onChange={(e) => set({ product: e.target.value })}
                />
                {touched && draft.product.trim().length < 3 && <span className="field__err">Add the product so suppliers know what's going in the pack.</span>}
              </label>
            </div>
          </Section>

          <Section n={2} title="Pack type">
            <div className="tiles" role="radiogroup" aria-label="Pack type" data-tour="tiles">
              {PACK_TYPES.map((p) => {
                const sample = specs.find((s) => s.packType === p.id)
                const on = p.id === draft.packType
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={on} className={`tile ${on ? 'is-on' : ''}`} onClick={() => setType(p.id)}>
                    {sample && <PackGlyph type={p.id} dims={sample.dims} opts={sample.opts} size={44} />}
                    <span className="tile__name">{p.name}</span>
                    <span className="tile__count mono">{specs.filter((s) => s.packType === p.id).length} std</span>
                  </button>
                )
              })}
            </div>
          </Section>

          <Section
            n={3}
            title="Specification"
            aside={
              <span className="nr__hint">
                <Icon name="target" size={14} /> Tip: drag the handles on the drawing
              </span>
            }
          >
            <div className="dims">
              {pt.dims.map((d) => {
                const df = diffOf(d.key)
                return (
                  <NumberField
                    key={d.key}
                    label={`${d.label} (${d.short})`}
                    value={draft.dims[d.key]}
                    onChange={(v) => setDim(d.key, v)}
                    min={d.min}
                    max={d.max}
                    suffix="mm"
                    whole
                    highlight={df && m.status === 'near' ? 'near' : null}
                    hint={
                      df && m.status === 'near' ? (
                        <button type="button" className="linkish tone-near" onClick={() => fix(df)}>
                          Use standard {df.standard}
                        </button>
                      ) : ref && m.status === 'standard' ? (
                        <span className="tone-ok">Standard</span>
                      ) : null
                    }
                  />
                )
              })}
            </div>
            <div className="opts">
              {pt.options.map((o) => {
                const df = diffOf(o.key)
                return (
                  <OptionPills
                    key={o.key}
                    label={o.label}
                    value={draft.opts[o.key]}
                    options={o.options}
                    onChange={(v) => setOpt(o.key, v)}
                    highlight={!!df && m.status === 'near'}
                    hint={
                      df && m.status === 'near' ? (
                        <button type="button" className="linkish tone-near" onClick={() => fix(df)}>
                          Standard is {df.standard}
                        </button>
                      ) : undefined
                    }
                  />
                )
              })}
            </div>
            {pt.maxColours > 0 && (
              <InkSwatches
                value={draft.colours}
                max={pt.maxColours}
                onChange={(n) => set({ colours: n })}
                highlight={!!diffOf('colours')}
                standard={ref?.colours}
              />
            )}
            <div className="field">
              <span className="field__label">Artwork</span>
              <Segmented
                value={draft.artwork}
                options={[
                  { value: 'repeat', label: 'Repeat existing artwork' },
                  { value: 'new', label: 'New artwork' },
                ]}
                onChange={(v) => set({ artwork: v })}
                label="Artwork"
              />
              {draft.artwork === 'new' && ref && (
                <span className="field__hint">
                  New artwork adds one-off tooling (plates, cylinders or dies
                  {price && price.tooling ? `, about AED ${fmtAED(price.tooling)}` : ''}) and {settings.newArtworkWeeks} week{settings.newArtworkWeeks === 1 ? '' : 's'} for proofs.
                </span>
              )}
            </div>
          </Section>

          <Section n={4} title="Quantity and date needed" tour="timing">
            <div className="nr__row2">
              <NumberField
                label={`Quantity (${pt.nounPlural})`}
                value={draft.qty}
                onChange={(v) => set({ qty: v })}
                min={0}
                max={50000000}
                step={pt.pricedBy === 'kg' ? 10000 : 1000}
                highlight={diffOf('qty') && m.status === 'near' ? 'near' : null}
                wide
              />
              <label className="field">
                <span className="field__label">
                  Date needed <span className="field__req">required</span>
                </span>
                <input className="input field__input mono" type="date" value={draft.needBy} min={format(new Date(), 'yyyy-MM-dd')} onChange={(e) => set({ needBy: e.target.value })} />
                <span className="quick">
                  {[4, 6, 8, 12].map((w) => (
                    <button type="button" key={w} onClick={() => set({ needBy: format(addWeeks(new Date(), w), 'yyyy-MM-dd') })}>
                      +{w} wks
                    </button>
                  ))}
                </span>
              </label>
            </div>
            {price && <BandRuler price={price} qty={draft.qty} noun={pt.nounPlural} onPick={(q) => set({ qty: q })} />}
            {lead && <LeadRuler lead={lead} needBy={draft.needBy} urgency={urgency} onPick={(d) => set({ needBy: d })} />}
            <p className="nr__urgnote">
              <Icon name="info" size={14} /> You don't mark requests as urgent. Keyline works it out from the date you need it and the supplier's lead time.
            </p>
          </Section>

          <Section n={5} title="Anything else?" optional>
            <textarea className="input field__input" rows={3} placeholder="Shelf requirements, launch date, existing artwork reference…" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Section>

          <div className={`submitbar submitbar--${m.status}`} data-tour="submitbar">
            <div className="submitbar__text">
              {m.status === 'standard' && price && up ? (
                <>
                  <b>Priced instantly</b>
                  <span>
                    AED {fmtAED(price.total)} · {m.spec?.code}
                  </span>
                </>
              ) : (
                <>
                  <b>{m.status === 'near' ? 'Goes to procurement unless you switch' : 'Goes to procurement for a quote'}</b>
                  <span>Reply in about {count(settings.slaDays, 'working day')}</span>
                </>
              )}
              {touched && !valid && <span className="submitbar__err">Still needed: {missing.join(', ')}.</span>}
            </div>
            <Button variant="primary" size="lg" iconRight="arrow" onClick={onSubmit} data-tour="submit">
              {m.status === 'standard' ? 'Submit and get price' : 'Submit to procurement'}
            </Button>
          </div>
        </div>

        <div className="nr__side" data-tour="mat">
          <Mat
            className="nr__mat"
            type={draft.packType}
            dims={draft.dims}
            opts={draft.opts}
            ghost={ref ? { dims: ref.dims, opts: ref.opts } : null}
            status={m.status}
            diffKeys={diffKeys}
            snap={ref?.dims}
            editable
            onDim={setDim}
            header={
              <div className="mathead">
                <div className="mathead__l">
                  <span className="mathead__type">{pt.name}</span>
                  <span className="mathead__legend">
                    <i className="lg lg--req" /> yours
                    {ref && m.status !== 'standard' && (
                      <>
                        <i className="lg lg--std" /> {ref.code}
                      </>
                    )}
                  </span>
                </div>
                <div className="mathead__bar" aria-hidden>
                  <i style={{ background: 'var(--process-c)' }} />
                  <i style={{ background: 'var(--process-m)' }} />
                  <i style={{ background: 'var(--process-y)' }} />
                  <i style={{ background: 'var(--process-k)' }} />
                  <span className="mono">10 mm grid</span>
                </div>
              </div>
            }
            footer={
              <Readout
                m={m}
                draft={draft}
                price={price}
                lead={lead}
                urgency={urgency}
                supplier={supplier}
                noun={pt.noun}
                nounPlural={pt.nounPlural}
                onFix={fix}
                onSwitch={switchToStandard}
                onStartFrom={startFrom}
                slaDays={settings.slaDays}
              />
            }
          />
        </div>
      </div>
    </div>
  )
}

function Section({
  n,
  title,
  children,
  aside,
  optional,
  tour,
}: {
  n: number
  title: string
  children: React.ReactNode
  aside?: React.ReactNode
  optional?: boolean
  tour?: string
}) {
  return (
    <motion.section className="sec" data-tour={tour} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.04, duration: 0.3 }}>
      <div className="sec__head">
        <span className="sec__n mono">{String(n).padStart(2, '0')}</span>
        <h2 className="sec__title">{title}</h2>
        {optional && <span className="sec__opt">optional</span>}
        {aside && <span className="sec__aside">{aside}</span>}
      </div>
      <div className="sec__body">{children}</div>
    </motion.section>
  )
}
