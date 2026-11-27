import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_OPTIONS, PACK_BY_ID, PACK_TYPES } from '../../data/catalog'
import type { BUId, PackTypeId, Spec } from '../../data/types'
import { fmtAED, fmtInt, fmtWeeks, leadFor, priceFor } from '../../lib/engine'
import { fmtDate } from '../../lib/labels'
import { LIMITS } from '../../lib/rules'
import { bandsProblem, codeProblem, nextCode, uniqueSpecId } from '../../lib/specs'
import { usePackType, useStore } from '../../store/store'
import { Mat } from '../dieline/Mat'
import { fmtUnitPrice, InkSwatches } from '../request/Rulers'
import { Button, Eyebrow, NumberField, OptionPills, SampleTag } from '../ui/ui'
import './spec.css'

export function SpecEditor({ spec, isNew, onDone, admin }: { spec: Spec; isNew?: boolean; onDone: () => void; admin?: boolean }) {
  const role = useStore((s) => s.role)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const tickets = useStore((s) => s.tickets)
  const specs = useStore((s) => s.specs)
  const BUS = useStore((s) => s.bus)
  const packOptions = useStore((s) => s.packOptions)
  const applyConfig = useStore((s) => s.applyConfig)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const canEdit = role.kind === 'lead' || !!admin
  const [s, setS] = useState<Spec>(() => ({ ...spec, dims: { ...spec.dims }, opts: { ...spec.opts }, bands: spec.bands.map((b) => ({ ...b })), bus: [...spec.bus] }))
  const [editing, setEditing] = useState(!!isNew)
  // a new spec's code follows its pack type until someone types their own
  const [autoCode, setAutoCode] = useState(!!isNew && spec.code === nextCode(specs, spec.packType))
  const pt = usePackType(s.packType)
  const sup = suppliers.find((x) => x.id === s.supplierId)
  const lead = leadFor(s, sup, 'repeat', settings)
  const used = tickets.filter((t) => t.specId === spec.id)
  const ed = !!isNew || (editing && canEdit)

  const setType = (t: PackTypeId) => {
    const p = PACK_BY_ID[t]
    const lists = packOptions[t] ?? DEFAULT_OPTIONS[t]
    setS((x) => ({
      ...x,
      packType: t,
      dims: Object.fromEntries(p.dims.map((d) => [d.key, Math.round((d.min + d.max) / 3)])),
      opts: Object.fromEntries(p.options.map((o) => [o.key, (lists[o.key] ?? o.options)[0]])),
      colours: Math.min(4, p.maxColours),
      gsm: t === 'flowwrap' ? 38 : undefined,
      code: autoCode ? nextCode(specs, t) : x.code,
    }))
  }

  const code = s.code.trim().toUpperCase()
  const P = LIMITS.productionWeeks
  const G = LIMITS.gsm
  const problems = {
    code: codeProblem(code, specs, { selfId: isNew ? undefined : spec.id, type: s.packType }),
    name: s.name.trim() ? null : 'Give the spec a name.',
    bands: bandsProblem(s.bands),
    prod: s.productionWeeks >= P.min && s.productionWeeks <= P.max ? null : `Production time must be ${P.min} to ${P.max} weeks.`,
    gsm: s.packType !== 'flowwrap' || (s.gsm !== undefined && s.gsm >= G.min && s.gsm <= G.max) ? null : `Film weight must be ${G.min} to ${G.max} g/m².`,
    bus: s.bus.length ? null : 'Pick at least one business unit.',
    supplier: suppliers.some((x) => x.id === s.supplierId) ? null : 'Pick a supplier.',
  }
  const errors = Object.values(problems).filter((x): x is string => !!x)

  const save = () => {
    if (errors.length) return
    // sizes are whole mm everywhere (the Excel template too), so a dragged or typed 150.5 is saved as 151
    const dims = Object.fromEntries(Object.entries(s.dims).map(([k, v]) => [k, Math.round(v)]))
    const clean = { ...s, code, name: s.name.trim(), dims, id: isNew ? uniqueSpecId(specs, code) : s.id, sample: false }
    const next = isNew ? [...specs, clean] : specs.map((x) => (x.id === spec.id ? clean : x))
    const why = applyConfig({ specs: next }, ['specs', 'rates'], 'app', isNew ? `Added ${clean.code} · ${clean.name}` : `Edited ${clean.code} · ${clean.name}`)
    if (why) {
      toast(why, 'info')
      return
    }
    toast(isNew ? `${clean.code} added to the spec menu` : `${clean.code} updated`)
    onDone()
  }

  return (
    <div className="se">
      <div className="se__mat">
        <Mat
          type={s.packType}
          dims={s.dims}
          opts={s.opts}
          status="standard"
          editable={ed}
          onDim={(k, v) => setS((x) => ({ ...x, dims: { ...x.dims, [k]: v } }))}
          padding={{ l: 70, r: 50, t: 46, b: 66 }}
          header={
            <div className="mathead">
              <div className="mathead__l">
                <span className="mathead__type">{pt.name}</span>
                <span className="mathead__legend">{s.code}</span>
              </div>
            </div>
          }
        />
      </div>

      <div className="se__body">
        <div className="se__head">
          <div>
            <Eyebrow>
              <span style={{ color: 'var(--magenta)' }}>{s.code || 'New spec'}</span> · {pt.name}
            </Eyebrow>
            {ed ? (
              <div className="se__namerow">
                <input
                  className={`input se__code mono ${problems.code ? 'is-err' : ''}`}
                  value={s.code}
                  onChange={(e) => {
                    setAutoCode(false)
                    setS({ ...s, code: e.target.value.toUpperCase() })
                  }}
                  aria-label="Spec code"
                  aria-invalid={!!problems.code}
                />
                <input className={`input se__name ${problems.name ? 'is-err' : ''}`} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} aria-label="Spec name" placeholder="Name, e.g. Pouch · 250 g nuts" />
              </div>
            ) : (
              <h2 className="se__title">{s.name}</h2>
            )}
            {ed && (problems.code || problems.name) && <p className="se__err">{problems.code ?? problems.name}</p>}
          </div>
          {spec.sample && !ed && <SampleTag />}
        </div>

        {!ed && (
          <div className="se__actions">
            <Button variant="primary" iconRight="arrow" onClick={() => nav(`/request?spec=${spec.id}`)}>
              Request this spec
            </Button>
            {canEdit && (
              <Button icon="pencil" onClick={() => setEditing(true)}>
                Edit rate card
              </Button>
            )}
          </div>
        )}

        {ed && isNew && (
          <div className="field">
            <span className="field__label">Pack type</span>
            <div className="op__row">
              {PACK_TYPES.map((p) => (
                <button key={p.id} type="button" className={`op__pill ${p.id === s.packType ? 'is-on' : ''}`} onClick={() => setType(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <section className="se__sec">
          <h3>Price bands</h3>
          <table className="tbl se__bands">
            <thead>
              <tr>
                <th>From</th>
                <th className="r">{s.packType === 'flowwrap' ? 'AED per kg' : `AED per ${pt.noun}`}</th>
                {s.packType === 'flowwrap' && <th className="r">≈ per 1,000 packs</th>}
                <th className="r">vs first band</th>
              </tr>
            </thead>
            <tbody>
              {s.bands.map((b, i) => {
                const asUnits = priceFor(s, 0, 'repeat', s.colours).bandsAsUnits[i]
                return (
                  <tr key={i}>
                    <td className="mono">
                      {ed ? (
                        <input
                          className="input se__cell mono"
                          type="number"
                          value={b.min}
                          onChange={(e) => setS({ ...s, bands: s.bands.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)) })}
                        />
                      ) : (
                        `${fmtInt(b.min)} ${s.packType === 'flowwrap' ? 'kg' : pt.nounPlural}`
                      )}
                    </td>
                    <td className="r mono">
                      {ed ? (
                        <input
                          className="input se__cell mono"
                          type="number"
                          step="0.001"
                          value={b.price}
                          onChange={(e) => setS({ ...s, bands: s.bands.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)) })}
                        />
                      ) : (
                        b.price.toFixed(b.price < 0.1 ? 3 : 2)
                      )}
                    </td>
                    {s.packType === 'flowwrap' && <td className="r mono">{fmtAED(asUnits.unit * 1000)}</td>}
                    <td className="r mono se__pct">{i === 0 ? '—' : `−${Math.round((1 - b.price / s.bands[0].price) * 100)}%`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {ed && problems.bands && <p className="se__err">{problems.bands}</p>}
          <p className="se__fine">
            Rate card valid to {fmtDate(s.validUntil)}. New artwork adds tooling:{' '}
            {[s.tooling.flat && `AED ${fmtAED(s.tooling.flat)} one-off`, s.tooling.perColour && `AED ${fmtAED(s.tooling.perColour)} per colour`].filter(Boolean).join(' + ') || 'none'}.
          </p>
        </section>

        <section className="se__sec">
          <h3>Supplier and lead time</h3>
          {ed ? (
            <div className="se__grid">
              <label className="field">
                <span className="field__label">Supplier</span>
                <select className="input field__input" value={s.supplierId} onChange={(e) => setS({ ...s, supplierId: e.target.value })}>
                  {suppliers.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {x.kind}
                    </option>
                  ))}
                </select>
              </label>
              <NumberField
                label="Production (weeks)"
                value={s.productionWeeks}
                onChange={(v) => setS({ ...s, productionWeeks: v })}
                min={P.min}
                max={P.max}
                step={P.step}
                hint={problems.prod ? <span className="tone-urgent">{problems.prod}</span> : `${P.min}–${P.max} weeks`}
              />
              {s.packType === 'flowwrap' && (
                <NumberField
                  label="Film weight (g/m²)"
                  value={s.gsm ?? 38}
                  onChange={(v) => setS({ ...s, gsm: v })}
                  min={G.min}
                  max={G.max}
                  hint={problems.gsm ? <span className="tone-urgent">{problems.gsm}</span> : 'Turns the price per kg into a price per pack.'}
                />
              )}
            </div>
          ) : (
            <dl className="se__kv">
              <div>
                <dt>Supplier</dt>
                <dd>
                  {sup?.name} <span className="tk__muted">· {sup?.kind}</span>
                </dd>
              </div>
              <div>
                <dt>From</dt>
                <dd>
                  {sup?.city} <span className="tk__muted">· {sup?.route}</span>
                </dd>
              </div>
              <div>
                <dt>Lead time</dt>
                <dd className="mono">
                  {fmtWeeks(lead.weeks)} <span className="tk__muted">= {lead.parts.map((p) => `${p.weeks} ${p.label.toLowerCase()}`).join(' + ')}</span>
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section className="se__sec">
          <h3>Specification</h3>
          {ed ? (
            <div className="se__edit">
              <div className="dims">
                {pt.dims.map((d) => (
                  <NumberField key={d.key} label={`${d.label} (${d.short})`} value={s.dims[d.key]} onChange={(v) => setS({ ...s, dims: { ...s.dims, [d.key]: v } })} min={d.min} max={d.max} suffix="mm" whole />
                ))}
              </div>
              {pt.options.map((o) => (
                <OptionPills key={o.key} label={o.label} value={s.opts[o.key]} options={o.options} onChange={(v) => setS({ ...s, opts: { ...s.opts, [o.key]: v } })} />
              ))}
              {pt.maxColours > 0 && <InkSwatches value={s.colours} max={pt.maxColours} onChange={(n) => setS({ ...s, colours: n })} />}
            </div>
          ) : (
            <dl className="se__kv">
              {pt.dims.map((d) => (
                <div key={d.key}>
                  <dt>{d.label}</dt>
                  <dd className="mono">{s.dims[d.key]} mm</dd>
                </div>
              ))}
              {pt.options.map((o) => (
                <div key={o.key}>
                  <dt>{o.label}</dt>
                  <dd>{s.opts[o.key]}</dd>
                </div>
              ))}
              {pt.maxColours > 0 && (
                <div>
                  <dt>Print colours</dt>
                  <dd>up to {s.colours}</dd>
                </div>
              )}
            </dl>
          )}
        </section>

        <section className="se__sec">
          <h3>Used by</h3>
          {ed ? (
            <div className="op__row">
              {BUS.map((b) => {
                const on = s.bus.includes(b.id)
                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`op__pill ${on ? 'is-on' : ''}`}
                    onClick={() => setS({ ...s, bus: on ? s.bus.filter((x) => x !== b.id) : [...s.bus, b.id as BUId] })}
                  >
                    {b.name}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="se__used">
              {s.bus.map((b) => BUS.find((x) => x.id === b)?.name).join(', ')} · <b className="mono">{used.length}</b> {used.length === 1 ? 'request' : 'requests'} priced from this spec
              {used.length > 0 && (
                <>
                  , last one {fmtDate(used[used.length - 1].createdAt)}. Latest price{' '}
                  <b className="mono">AED {fmtUnitPrice(used[used.length - 1].quote?.unit ?? 0).value}</b>.
                </>
              )}
            </p>
          )}
        </section>

        {ed && (
          <div className="se__foot">
            {!isNew && (
              <Button
                variant="ghost"
                icon="trash"
                onClick={() => {
                    const why = applyConfig({ specs: specs.filter((x) => x.id !== spec.id) }, ['specs', 'rates'], 'app', `Removed ${spec.code} · ${spec.name}`)
                  toast(why ?? `${spec.code} removed from the menu`, 'info')
                  if (!why) onDone()
                }}
              >
                Remove from menu
              </Button>
            )}
            <span className="se__footmsg">{errors.length > 0 && `${errors[0]}${errors.length > 1 ? ` (+${errors.length - 1} more)` : ''}`}</span>
            <Button variant="ghost" onClick={() => (isNew ? onDone() : setEditing(false))}>
              Cancel
            </Button>
            <Button variant="primary" icon="check" onClick={save} disabled={errors.length > 0} title={errors[0]}>
              {isNew ? 'Add to menu' : 'Save changes'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
