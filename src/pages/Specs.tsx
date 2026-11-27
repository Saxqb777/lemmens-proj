import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Mat } from '../components/dieline/Mat'
import { fmtUnitPrice } from '../components/request/Rulers'
import { SpecEditor } from '../components/spec/SpecEditor'
import { Icon } from '../components/ui/Icon'
import { Avatar, Button, Drawer, PageHeader, SampleTag } from '../components/ui/ui'
import { PACK_TYPES, isImport } from '../data/catalog'
import type { BUId, PackTypeId, Spec } from '../data/types'
import { fmtWeeks, leadFor, priceFor } from '../lib/engine'
import { fmtDate } from '../lib/labels'
import { nextCode } from '../lib/specs'
import { useBUMap, useBUs, useStore } from '../store/store'
import '../components/spec/spec.css'
import './lists.css'

export default function Specs() {
  const BU_BY_ID = useBUMap()
  const BUS = useBUs()
  const specs = useStore((s) => s.specs)
  const suppliers = useStore((s) => s.suppliers)
  const settings = useStore((s) => s.settings)
  const role = useStore((s) => s.role)
  const [params, setParams] = useSearchParams()
  const [type, setType] = useState<PackTypeId | 'all'>('all')
  const [bu, setBu] = useState<BUId | 'all'>(role.kind === 'requester' ? role.bu : 'all')
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState<Spec | null>(null)

  const openId = params.get('spec')
  const open = specs.find((s) => s.id === openId)

  const list = useMemo(
    () =>
      specs
        .filter((s) => type === 'all' || s.packType === type)
        .filter((s) => bu === 'all' || s.bus.includes(bu))
        .filter((s) => !q || `${s.code} ${s.name} ${Object.values(s.opts).join(' ')}`.toLowerCase().includes(q.toLowerCase())),
    [specs, type, bu, q],
  )

  const startNew = () => {
    const base = specs.find((s) => s.packType === 'pouch') ?? specs[0]
    if (!base) return
    setCreating({
      ...base,
      id: '',
      code: nextCode(specs, base.packType),
      name: `New ${PACK_TYPES.find((p) => p.id === base.packType)?.noun ?? 'spec'}`,
      bus: role.kind === 'requester' ? [role.bu] : BUS[0] ? [BUS[0].id] : [],
      dims: { ...base.dims },
      opts: { ...base.opts },
      bands: base.bands.map((b) => ({ ...b })),
      tooling: { ...base.tooling },
      sample: false,
      addedFrom: undefined,
    })
  }

  // the header states what the rate cards actually say, not a fixed date
  const valid = specs.map((s) => s.validUntil).filter(Boolean).sort()
  const validText = !valid.length ? 'no rate cards yet' : valid[0] === valid[valid.length - 1] ? `rate cards valid to ${fmtDate(valid[0])}` : `rate cards valid to ${fmtDate(valid[0])} – ${fmtDate(valid[valid.length - 1])}`

  return (
    <div>
      <PageHeader
        eyebrow={
          <>
            Agreed with suppliers · {validText} {specs.some((s) => s.sample) && <SampleTag />}
          </>
        }
        title="Spec menu"
        desc="The standard packs any business unit can order at an agreed price. A request that matches one of these is priced instantly."
        actions={
          role.kind === 'lead' ? (
            <Button variant="primary" icon="plus" onClick={startNew}>
              Add spec
            </Button>
          ) : undefined
        }
      />

      <div className="filters">
        <div className="typechips" role="radiogroup" aria-label="Pack type">
          <button type="button" role="radio" aria-checked={type === 'all'} className={`typechip ${type === 'all' ? 'is-on' : ''}`} onClick={() => setType('all')}>
            All <span className="mono">{specs.length}</span>
          </button>
          {PACK_TYPES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={type === p.id} className={`typechip ${type === p.id ? 'is-on' : ''}`} onClick={() => setType(p.id)}>
              {p.name} <span className="mono">{specs.filter((s) => s.packType === p.id).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="filters">
        <select className="input" value={bu} onChange={(e) => setBu(e.target.value as BUId | 'all')} aria-label="Business unit">
          <option value="all">All business units</option>
          {BUS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {b.what}
            </option>
          ))}
        </select>
        <label className="search">
          <Icon name="search" size={15} />
          <input placeholder="Search code, name or material" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {list.length === 0 ? (
        <div className="card rows__empty">
          <p>No standard specs match. Clear the filters, or ask procurement to add one.</p>
        </div>
      ) : (
        <div className="specgrid">
          {list.map((s) => {
            const p = priceFor(s, 0, 'repeat', s.colours)
            // "from" is the lowest price on the card, whichever band it is in
            const best = Math.min(...p.bandsAsUnits.map((b) => b.unit))
            const up = fmtUnitPrice(best)
            const sup = suppliers.find((x) => x.id === s.supplierId)
            const lead = leadFor(s, sup, 'repeat', settings)
            return (
              <button key={s.id} className={`sc ${!s.sample ? 'sc--new' : ''}`} onClick={() => setParams({ spec: s.id })}>
                <div className="sc__mat">
                  <Mat type={s.packType} dims={s.dims} opts={s.opts} compact status="idle" padding={{ l: 18, r: 18, t: 18, b: 18 }} />
                </div>
                <div className="sc__body">
                  <div className="sc__top">
                    <span className="sc__code mono">{s.code}</span>
                    {s.sample ? <SampleTag /> : <span className="chip chip--magenta">New</span>}
                  </div>
                  <span className="sc__name">{s.name}</span>
                  <span className="sc__meta">
                    {Object.values(s.dims).join(' × ')} mm · {Object.values(s.opts)[0]}
                  </span>
                  <div className="sc__foot">
                    <div className="sc__price">
                      <span>from</span>
                      <b>
                        AED {up.value}
                        {up.per === 'each' ? '' : '/k'}
                      </b>
                    </div>
                    <span className="sc__lead">
                      <Icon name={isImport(sup) ? 'ship' : 'truck'} size={13} />
                      {fmtWeeks(lead.weeks)}
                    </span>
                    <span className="sc__bus">
                      {s.bus.map((b) => (
                        <Avatar key={b} text={BU_BY_ID[b].short} tone={BU_BY_ID[b].color} />
                      ))}
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <Drawer open={!!open} onClose={() => setParams({})} width={620} label="Spec details">
        {open && <SpecEditor key={open.id} spec={open} onDone={() => setParams({})} />}
      </Drawer>
      <Drawer open={!!creating} onClose={() => setCreating(null)} width={620} label="New spec">
        {creating && <SpecEditor spec={creating} isNew onDone={() => setCreating(null)} />}
      </Drawer>
    </div>
  )
}
