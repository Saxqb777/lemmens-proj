import { addDays, format } from 'date-fns'
import { useMemo, useState, type ReactNode } from 'react'
import { BU_COLORS, ERPS, ORIGINS, PACK_BY_ID, PACK_TYPES } from '../../data/catalog'
import type { BU, PackOptions, PackTypeId, Settings, Spec, Supplier } from '../../data/types'
import { count, fmtDate } from '../../lib/labels'
import { LIMITS, RULE, rangeText, ruleError, settingsDiff } from '../../lib/rules'
import { nextCode } from '../../lib/specs'
import { useStore } from '../../store/store'
import { Mat } from '../dieline/Mat'
import { fmtUnitPrice } from '../request/Rulers'
import { SpecEditor } from '../spec/SpecEditor'
import { Icon } from '../ui/Icon'
import { Button, Drawer, NumberField, Segmented } from '../ui/ui'

/* ── shared save bar ─────────────────────────────────── */
function SaveBar({
  dirty,
  errors,
  warnings = [],
  onSave,
  onDiscard,
  note,
}: {
  dirty: boolean
  errors: string[]
  /** worth a look, but they don't stop a save */
  warnings?: string[]
  onSave: () => void
  onDiscard: () => void
  note?: ReactNode
}) {
  return (
    <div className={`savebar ${dirty ? 'is-dirty' : ''}`}>
      <div className="savebar__msg">
        {errors.length ? (
          <span className="savebar__err">
            <Icon name="info" size={14} /> {errors[0]}
            {errors.length > 1 ? ` (+${errors.length - 1} more)` : ''}
          </span>
        ) : warnings.length ? (
          <span className="savebar__warn" title={warnings.join('\n')}>
            <Icon name="info" size={14} /> {dirty ? 'Unsaved changes · ' : ''}
            {warnings[0]}
            {warnings.length > 1 ? ` (+${warnings.length - 1} more)` : ''}
          </span>
        ) : dirty ? (
          <span className="savebar__dirty">Unsaved changes</span>
        ) : (
          <span className="savebar__clean">{note ?? 'No changes yet'}</span>
        )}
      </div>
      <Button variant="ghost" size="sm" onClick={onDiscard} disabled={!dirty}>
        Discard
      </Button>
      <Button variant="primary" size="sm" icon="check" onClick={onSave} disabled={!dirty || errors.length > 0}>
        Save changes
      </Button>
    </div>
  )
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** save through the store: it refuses a change that would leave something pointing at nothing */
function commit(...args: Parameters<ReturnType<typeof useStore.getState>['applyConfig']>) {
  const st = useStore.getState()
  const why = st.applyConfig(...args)
  if (why) st.toast(why, 'info')
  return !why
}

const listOf = (xs: string[]) => (xs.length <= 2 ? xs.join(' and ') : `${xs[0]} and ${xs.length - 1} more`)

/* ── 1 · business units & requesters ─────────────────── */
export function BusEditor() {
  const bus = useStore((s) => s.bus)
  const specs = useStore((s) => s.specs)
  const tickets = useStore((s) => s.tickets)
  const toast = useStore((s) => s.toast)
  type Row = BU & { reqText: string; isNew?: boolean }
  const init = (): Row[] => bus.map((b) => ({ ...b, reqText: b.requesters.join(', ') }))
  const [rows, setRows] = useState<Row[]>(init)
  const used = useMemo(() => {
    const m: Record<string, number> = {}
    for (const t of tickets) m[t.draft.bu] = (m[t.draft.bu] ?? 0) + 1
    return m
  }, [tickets])
  const toBU = (r: Row): BU => {
    const { reqText, isNew, ...b } = r
    void isNew
    return { ...b, short: b.short.toUpperCase().trim(), name: b.name.trim(), requesters: reqText.split(/[,;]/).map((x) => x.trim()).filter(Boolean) }
  }
  const next = rows.map(toBU)
  const dirty = !same(next, bus)
  const removed = bus.filter((b) => !next.some((n) => n.id === b.id))
  const nextSpecs = removed.length ? specs.map((s) => ({ ...s, bus: s.bus.filter((x) => !removed.some((r) => r.id === x)) })) : specs
  const errors: string[] = []
  const codes = new Set<string>()
  next.forEach((b, i) => {
    if (!b.name) errors.push(`Row ${i + 1}: name is required.`)
    if (!/^[A-Z0-9]{2,4}$/.test(b.short)) errors.push(`${b.name || `Row ${i + 1}`}: code must be 2–4 letters or numbers.`)
    if (codes.has(b.short)) errors.push(`Code ${b.short} is used twice.`)
    codes.add(b.short)
  })
  const orphans = nextSpecs.filter((s) => !s.bus.length).map((s) => s.code)
  if (orphans.length) errors.push(`Removing ${listOf(removed.map((b) => b.name))} would leave ${listOf(orphans)} with no business unit. Give ${orphans.length > 1 ? 'those specs' : 'that spec'} another BU first.`)
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const save = () => {
    const added = next.filter((n) => !bus.some((b) => b.id === n.id))
    const changed = next.filter((n) => bus.some((b) => b.id === n.id && !same(b, n)))
    const what = (n: BU) => {
      const b = bus.find((x) => x.id === n.id)!
      const f = [b.short !== n.short && `code ${b.short} → ${n.short}`, b.name !== n.name && 'name', b.what !== n.what && 'products', b.erp !== n.erp && `ERP ${b.erp} → ${n.erp}`, b.plant !== n.plant && 'plant', b.segment !== n.segment && 'requests today', !same(b.requesters, n.requesters) && 'requesters'].filter(Boolean)
      return `${n.short} (${f.join(', ')})`
    }
    const parts = [
      added.length && `added ${added.map((b) => `${b.short} · ${b.name}`).join(', ')}`,
      changed.length && `updated ${changed.map(what).join(', ')}`,
      removed.length && `removed ${removed.map((b) => `${b.short} · ${b.name}`).join(', ')}`,
    ].filter(Boolean)
    if (!commit({ bus: next, specs: nextSpecs }, ['bus'], 'app', `Business units: ${parts.join('; ')}`)) return
    setRows(next.map((b) => ({ ...b, reqText: b.requesters.join(', ') })))
    toast('Business units saved')
  }
  return (
    <div className="ed">
      <div className="tblwrap">
        <table className="tbl ed__tbl">
          <thead>
            <tr>
              <th>Code</th>
              <th>Business unit</th>
              <th>Products</th>
              <th>ERP</th>
              <th>Plant / site</th>
              <th>Requests today</th>
              <th>Requesters (comma separated)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const n = used[r.id] ?? 0
              const mine = specs.filter((s) => s.bus.includes(r.id))
              // specs that only this BU uses would be left with nobody
              const only = mine.filter((s) => s.bus.length === 1).map((s) => s.code)
              const title = n > 0 ? `Has ${count(n, 'request')}, so it can't be removed. Rename it instead.` : only.length ? `The only business unit for ${listOf(only)}. Give ${only.length > 1 ? 'those specs' : 'that spec'} another BU first.` : mine.length ? `Remove (also unlinks ${count(mine.length, 'spec')})` : 'Remove'
              return (
                <tr key={r.id}>
                  <td>
                    <span className="ed__code">
                      <i style={{ background: r.color }} />
                      <input className="input ed__in ed__in--code mono" value={r.short} maxLength={4} onChange={(e) => set(i, { short: e.target.value.toUpperCase() })} aria-label="BU code" />
                    </span>
                  </td>
                  <td>
                    <input className="input ed__in" value={r.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Business unit name" />
                  </td>
                  <td>
                    <input className="input ed__in" value={r.what} onChange={(e) => set(i, { what: e.target.value })} aria-label="Products" />
                  </td>
                  <td>
                    <select className="input ed__in" value={r.erp} onChange={(e) => set(i, { erp: e.target.value })} aria-label="ERP">
                      {ERPS.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input className="input ed__in ed__in--sm mono" value={r.plant} onChange={(e) => set(i, { plant: e.target.value })} aria-label="Plant code" />
                  </td>
                  <td>
                    <select className="input ed__in" value={r.segment} onChange={(e) => set(i, { segment: e.target.value as BU['segment'] })} aria-label="Requests today">
                      <option value="snacking">Informal</option>
                      <option value="organised">Structured</option>
                    </select>
                  </td>
                  <td>
                    <input className="input ed__in ed__in--wide" value={r.reqText} onChange={(e) => set(i, { reqText: e.target.value })} placeholder="e.g. Mariam K., Yousef A." aria-label="Requesters" />
                  </td>
                  <td>
                    <button className="ed__rm" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} disabled={n > 0 || only.length > 0} title={title} aria-label={`Remove ${r.name}`}>
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Button
        size="sm"
        icon="plus"
        onClick={() => {
          let id = `bu-${Date.now().toString(36)}`
          while (rows.some((r) => r.id === id)) id += 'x'
          setRows((r) => [...r, { id, short: '', name: '', what: '', erp: 'SAP', plant: '', segment: 'organised', requesters: [], color: BU_COLORS[r.length % BU_COLORS.length], reqText: '', isNew: true }])
        }}
      >
        Add business unit
      </Button>
      <SaveBar dirty={dirty} errors={errors} onSave={save} onDiscard={() => setRows(init())} />
    </div>
  )
}

/* ── 2 · suppliers ───────────────────────────────────── */
export function SuppliersEditor() {
  const suppliers = useStore((s) => s.suppliers)
  const specs = useStore((s) => s.specs)
  const tickets = useStore((s) => s.tickets)
  const toast = useStore((s) => s.toast)
  type Row = Supplier & { _orig?: string; freightText: string }
  const toRow = (s: Supplier): Row => ({ ...s, _orig: s.id, freightText: String(s.freightWeeks) })
  const init = (): Row[] => suppliers.map(toRow)
  const [rows, setRows] = useState<Row[]>(init)
  const clean: Supplier[] = rows.map(({ _orig, freightText, ...r }) => (void _orig, { ...r, id: r.id.trim(), name: r.name.trim(), freightWeeks: freightText.trim() === '' ? NaN : Number(freightText) }))
  const dirty = !same(clean, suppliers)
  const errors: string[] = []
  const codes = new Set<string>()
  const F = LIMITS.freightWeeks
  clean.forEach((s, i) => {
    if (!s.id) errors.push(`Row ${i + 1}: supplier code is required.`)
    if (!s.name) errors.push(`Row ${i + 1}: name is required.`)
    if (codes.has(s.id.toLowerCase())) errors.push(`Supplier code ${s.id} is used twice.`)
    codes.add(s.id.toLowerCase())
    if (rows[i].freightText.trim() === '') errors.push(`${s.name || s.id || `Row ${i + 1}`}: freight time is required (use 0.5 for local delivery).`)
    else if (!(s.freightWeeks >= F.min && s.freightWeeks <= F.max)) errors.push(`${s.name || s.id}: freight must be ${F.min}–${F.max} weeks.`)
  })
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch, sample: false } : x)))
  const save = () => {
    // a renamed supplier code carries its specs and the requests quoted with it
    const renames = new Map<string, string>()
    rows.forEach((r) => r._orig && r._orig !== r.id.trim() && renames.set(r._orig, r.id.trim()))
    const nextSpecs = renames.size ? specs.map((s) => (renames.has(s.supplierId) ? { ...s, supplierId: renames.get(s.supplierId)! } : s)) : specs
    const touched = tickets.some((t) => t.quote && renames.has(t.quote.supplierId))
    const nextTickets = touched ? tickets.map((t) => (t.quote && renames.has(t.quote.supplierId) ? { ...t, quote: { ...t.quote, supplierId: renames.get(t.quote.supplierId)! } } : t)) : undefined
    const added = rows.filter((r) => !r._orig).map((r) => r.id.trim())
    const removed = suppliers.filter((s) => !rows.some((r) => r._orig === s.id)).map((s) => s.id)
    const edits = rows.flatMap((r, i) => {
      const was = suppliers.find((s) => s.id === r._orig)
      const now = clean[i]
      if (!was) return []
      const f = [
        was.id !== now.id && `code → ${now.id}`,
        was.name !== now.name && `name → "${now.name}"`,
        was.kind !== now.kind && 'makes',
        was.origin !== now.origin && `ships from ${was.origin} → ${now.origin}`,
        was.city !== now.city && 'city',
        was.freightWeeks !== now.freightWeeks && `freight ${was.freightWeeks} → ${now.freightWeeks} wks`,
        was.route !== now.route && 'route',
      ].filter(Boolean)
      return f.length ? [`${was.id}: ${f.join(', ')}`] : []
    })
    const parts = [added.length && `added ${added.join(', ')}`, edits.length && edits.join('; '), removed.length && `removed ${removed.join(', ')}`].filter(Boolean)
    const n = nextTickets ? tickets.filter((t) => t.quote && renames.has(t.quote.supplierId)).length : 0
    if (!commit({ suppliers: clean, specs: nextSpecs, ...(nextTickets ? { tickets: nextTickets } : {}) }, ['suppliers'], 'app', `Suppliers: ${parts.join('; ') || 'details updated'}${n ? ` (${count(n, 'request')} ${n === 1 ? 'follows' : 'follow'} the new code)` : ''}`)) return
    setRows(clean.map(toRow))
    toast('Suppliers saved')
  }
  return (
    <div className="ed">
      <div className="tblwrap">
        <table className="tbl ed__tbl">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Makes</th>
              <th>Ships from</th>
              <th>City</th>
              <th>Freight (wks)</th>
              <th>Route</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const usedBy = r._orig ? specs.filter((s) => s.supplierId === r._orig).length : 0
              const quoted = r._orig ? tickets.filter((t) => t.quote?.supplierId === r._orig).length : 0
              return (
                <tr key={r._orig ?? `new-${i}`}>
                  <td>
                    <input className="input ed__in ed__in--code mono" value={r.id} onChange={(e) => set(i, { id: e.target.value })} aria-label="Supplier code" />
                  </td>
                  <td>
                    <input className="input ed__in" value={r.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Supplier name" />
                  </td>
                  <td>
                    <input className="input ed__in" value={r.kind} onChange={(e) => set(i, { kind: e.target.value })} aria-label="Makes" />
                  </td>
                  <td>
                    <select className="input ed__in" value={r.origin} onChange={(e) => set(i, { origin: e.target.value })} aria-label="Ships from">
                      {[...new Set([...ORIGINS, r.origin])].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input className="input ed__in" value={r.city} onChange={(e) => set(i, { city: e.target.value })} aria-label="City" />
                  </td>
                  <td>
                    <input
                      className={`input ed__in ed__in--num mono ${r.freightText.trim() === '' ? 'is-err' : ''}`}
                      type="number"
                      step="0.5"
                      min={F.min}
                      max={F.max}
                      value={r.freightText}
                      onChange={(e) => set(i, { freightText: e.target.value })}
                      aria-label="Freight weeks"
                    />
                  </td>
                  <td>
                    <input className="input ed__in ed__in--wide" value={r.route} onChange={(e) => set(i, { route: e.target.value })} aria-label="Route" />
                  </td>
                  <td>
                    <button
                      className="ed__rm"
                      onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
                      disabled={usedBy > 0 || quoted > 0}
                      title={usedBy ? `Supplies ${count(usedBy, 'spec')}. Move ${usedBy === 1 ? 'it' : 'them'} to another supplier first.` : quoted ? `${count(quoted, 'request')} ${quoted === 1 ? 'was' : 'were'} quoted with this supplier, so it can't be removed. Rename it instead.` : 'Remove'}
                      aria-label={`Remove ${r.name}`}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Button size="sm" icon="plus" onClick={() => setRows((r) => [...r, { id: '', name: '', kind: '', origin: 'UAE', city: '', freightWeeks: 0.5, freightText: '0.5', route: 'Road delivery', sample: false }])}>
        Add supplier
      </Button>
      <SaveBar dirty={dirty} errors={errors} onSave={save} onDiscard={() => setRows(init())} />
    </div>
  )
}

/* ── 3 · materials & options ─────────────────────────── */
export function OptionsEditor() {
  const packOptions = useStore((s) => s.packOptions)
  const specs = useStore((s) => s.specs)
  const toast = useStore((s) => s.toast)
  const [draft, setDraft] = useState<PackOptions>(() => JSON.parse(JSON.stringify(packOptions)))
  const [type, setType] = useState<PackTypeId>('pouch')
  const [adding, setAdding] = useState<Record<string, string>>({})
  const dirty = !same(draft, packOptions)
  const pt = PACK_BY_ID[type]
  const errors: string[] = []
  for (const p of PACK_TYPES) for (const o of p.options) if (!(draft[p.id]?.[o.key] ?? []).length) errors.push(`${p.name} · ${o.label} needs at least one value.`)
  const usedBy = (t: PackTypeId, key: string, v: string) => specs.filter((s) => s.packType === t && s.opts[key] === v).map((s) => s.code)
  const add = (key: string) => {
    const v = (adding[key] ?? '').trim()
    if (!v) return
    const list = draft[type]?.[key] ?? []
    if (list.some((x) => x.toLowerCase() === v.toLowerCase())) {
      toast(`"${v}" is already in the list`, 'info')
      return
    }
    setDraft((d) => ({ ...d, [type]: { ...d[type], [key]: [...list, v] } }))
    setAdding((a) => ({ ...a, [key]: '' }))
  }
  const save = () => {
    const changed = PACK_TYPES.flatMap((p) =>
      p.options
        .filter((o) => !same(draft[p.id]?.[o.key], packOptions[p.id]?.[o.key]))
        .map((o) => {
          const was = packOptions[p.id]?.[o.key] ?? []
          const now = draft[p.id]?.[o.key] ?? []
          const d = [...now.filter((x) => !was.includes(x)).map((x) => `+${x}`), ...was.filter((x) => !now.includes(x)).map((x) => `−${x}`)]
          return `${p.name} · ${o.label} ${d.join(', ') || 'reordered'}`
        }),
    )
    if (!commit({ packOptions: draft }, ['options'], 'app', `Materials & options: ${changed.join('; ')}`)) return
    toast('Materials and options saved')
  }
  return (
    <div className="ed">
      <div className="ed__types">
        {PACK_TYPES.map((p) => (
          <button key={p.id} className={`typechip ${p.id === type ? 'is-on' : ''}`} onClick={() => setType(p.id)}>
            {p.name}
            {!same(draft[p.id], packOptions[p.id]) && <i className="ed__dot" />}
          </button>
        ))}
      </div>
      <div className="ed__fields">
        {pt.options.map((o) => (
          <div key={o.key} className="ed__field">
            <div className="ed__fieldh">{o.label}</div>
            <div className="ed__chips">
              {(draft[type]?.[o.key] ?? []).map((v) => {
                const u = usedBy(type, o.key, v)
                return (
                  <span key={v} className="ed__chip">
                    {v}
                    {u.length > 0 && <em className="mono">{u.length} spec{u.length > 1 ? 's' : ''}</em>}
                    <button
                      onClick={() => setDraft((d) => ({ ...d, [type]: { ...d[type], [o.key]: d[type][o.key].filter((x) => x !== v) } }))}
                      disabled={u.length > 0}
                      title={u.length ? `Used by ${u.join(', ')}. Change those specs first.` : `Remove ${v}`}
                      aria-label={`Remove ${v}`}
                    >
                      <Icon name="x" size={11} />
                    </button>
                  </span>
                )
              })}
              <span className="ed__add">
                <input
                  className="input ed__in"
                  placeholder={`Add ${o.label.toLowerCase()}…`}
                  value={adding[o.key] ?? ''}
                  onChange={(e) => setAdding((a) => ({ ...a, [o.key]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && add(o.key)}
                  aria-label={`Add ${o.label}`}
                />
                <button className="ed__addbtn" onClick={() => add(o.key)} aria-label={`Add ${o.label}`}>
                  <Icon name="plus" size={14} />
                </button>
              </span>
            </div>
          </div>
        ))}
      </div>
      <SaveBar dirty={dirty} errors={errors} onSave={save} onDiscard={() => setDraft(JSON.parse(JSON.stringify(packOptions)))} note="Values used by a spec can't be removed until that spec changes." />
    </div>
  )
}

/* ── 4 · spec menu ───────────────────────────────────── */
export function SpecsEditor() {
  const specs = useStore((s) => s.specs)
  const bus = useStore((s) => s.bus)
  const suppliers = useStore((s) => s.suppliers)
  const packOptions = useStore((s) => s.packOptions)
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Spec | null>(null)
  const [isNew, setIsNew] = useState(false)
  const list = specs.filter((s) => !q || `${s.code} ${s.name} ${PACK_BY_ID[s.packType].name}`.toLowerCase().includes(q.toLowerCase()))
  const startNew = () => {
    const p = PACK_TYPES[0]
    setIsNew(true)
    setEdit({
      id: '',
      code: nextCode(specs, p.id),
      name: '',
      packType: p.id,
      bus: bus[0] ? [bus[0].id] : [],
      dims: Object.fromEntries(p.dims.map((d) => [d.key, Math.round((d.min + d.max) / 3)])),
      opts: Object.fromEntries(p.options.map((o) => [o.key, (packOptions[p.id]?.[o.key] ?? o.options)[0]])),
      colours: 4,
      supplierId: suppliers[0]?.id ?? '',
      productionWeeks: 4,
      bands: [
        { min: 10000, price: 1 },
        { min: 25000, price: 0.9 },
      ],
      tooling: {},
      validUntil: format(addDays(new Date(), 180), 'yyyy-MM-dd'),
      sample: false,
    })
  }
  return (
    <div className="ed">
      <div className="ed__toolbar">
        <label className="search">
          <Icon name="search" size={15} />
          <input placeholder="Search specs" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Button size="sm" variant="primary" icon="plus" onClick={startNew}>
          Add spec
        </Button>
      </div>
      <div className="tblwrap ed__scroll">
        <table className="tbl ed__tbl">
          <thead>
            <tr>
              <th />
              <th>Code</th>
              <th>Name</th>
              <th>Pack type</th>
              <th>Size (mm)</th>
              <th>Supplier</th>
              <th>Used by</th>
              <th>Data</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td className="ed__thumb">
                  <Mat type={s.packType} dims={s.dims} opts={s.opts} compact status="idle" padding={{ l: 4, r: 4, t: 4, b: 4 }} />
                </td>
                <td className="mono ed__codecell">{s.code}</td>
                <td>{s.name}</td>
                <td>{PACK_BY_ID[s.packType].name}</td>
                <td className="mono">{Object.values(s.dims).join(' × ')}</td>
                <td>{suppliers.find((x) => x.id === s.supplierId)?.name ?? <span className="tone-urgent">{s.supplierId} missing</span>}</td>
                <td>{s.bus.map((b) => bus.find((x) => x.id === b)?.short ?? b).join(', ')}</td>
                <td>{s.sample ? <span className="sample">Sample</span> : <span className="chip chip--ok">Yours</span>}</td>
                <td>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="pencil"
                    onClick={() => {
                      setIsNew(false)
                      setEdit(s)
                    }}
                  >
                    Edit
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Drawer open={!!edit} onClose={() => setEdit(null)} width={620} label="Spec">
        {edit && <SpecEditor key={(edit.id || 'new') + String(isNew)} spec={edit} isNew={isNew} admin onDone={() => setEdit(null)} />}
      </Drawer>
    </div>
  )
}

/* ── 5 · rate cards ──────────────────────────────────── */
type RateRow = { id: string; bands: { min: string; price: string }[]; flat: string; perColour: string; valid: string }
export function RatesEditor() {
  const specs = useStore((s) => s.specs)
  const toast = useStore((s) => s.toast)
  const [q, setQ] = useState('')
  const toRow = (s: Spec): RateRow => ({
    id: s.id,
    bands: [0, 1, 2, 3].map((i) => ({ min: s.bands[i] ? String(s.bands[i].min) : '', price: s.bands[i] ? String(s.bands[i].price) : '' })),
    flat: s.tooling.flat ? String(s.tooling.flat) : '',
    perColour: s.tooling.perColour ? String(s.tooling.perColour) : '',
    valid: s.validUntil,
  })
  const [rows, setRows] = useState<RateRow[]>(() => specs.map(toRow))
  const byId = Object.fromEntries(specs.map((s) => [s.id, s]))
  const errors: string[] = []
  const warnings: string[] = []
  const rowErr: Record<string, string> = {}
  const today = format(new Date(), 'yyyy-MM-dd')
  const parsed = rows.map((r) => {
    const s = byId[r.id]
    const bands: { min: number; price: number }[] = []
    let e = ''
    r.bands.forEach((b, i) => {
      if (!b.min && !b.price) return
      const min = Number(b.min), price = Number(b.price)
      if (!b.min || !b.price) e ||= `band ${i + 1} needs a quantity and a price`
      else if (!(min > 0) || !(price > 0)) e ||= `band ${i + 1} needs numbers above 0`
      else if (bands.length && min <= bands[bands.length - 1].min) e ||= `band ${i + 1} must start above band ${i}`
      else {
        const prev = bands[bands.length - 1]
        if (prev && price >= prev.price) warnings.push(`${s?.code}: band ${i + 1} price doesn't drop with volume (${prev.price} → ${price}). Is that right?`)
        bands.push({ min, price })
      }
    })
    if (!bands.length) e ||= 'needs at least one band'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.valid)) e ||= 'needs a valid-until date'
    else if (r.valid < today) warnings.push(`${s?.code}: rate card expired on ${fmtDate(r.valid)}. Prices still show, but it's worth renewing.`)
    if (e) {
      rowErr[r.id] = e
      errors.push(`${s?.code}: ${e}`)
    }
    const flat = Number(r.flat) || 0, perColour = Number(r.perColour) || 0
    return { ...s, bands, tooling: { ...(flat ? { flat } : {}), ...(perColour ? { perColour } : {}) }, validUntil: r.valid }
  })
  const sameTooling = (a: Spec['tooling'], b: Spec['tooling']) => (a.flat ?? 0) === (b.flat ?? 0) && (a.perColour ?? 0) === (b.perColour ?? 0)
  const changed = parsed.filter((p) => {
    const s = byId[p.id]
    return !same(s.bands, p.bands) || !sameTooling(s.tooling, p.tooling) || s.validUntil !== p.validUntil
  })
  const dirty = changed.length > 0
  const set = (i: number, fn: (r: RateRow) => RateRow) => setRows((rs) => rs.map((r, j) => (j === i ? fn(r) : r)))
  const save = () => {
    const ids = new Set(changed.map((c) => c.id))
    const next = specs.map((s) => (ids.has(s.id) ? { ...(parsed.find((p) => p.id === s.id) as Spec), sample: false } : s))
    if (!commit({ specs: next }, ['rates'], 'app', `Rate cards: ${changed.map((c) => c.code).join(', ')} updated`)) return
    toast(`${changed.length} rate card${changed.length > 1 ? 's' : ''} saved`)
  }
  return (
    <div className="ed">
      <div className="ed__toolbar">
        <label className="search">
          <Icon name="search" size={15} />
          <input placeholder="Search specs" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <span className="ed__hint">Prices in AED per unit. Flow-wrap film is per kg.</span>
      </div>
      <div className="tblwrap ed__scroll">
        <table className="tbl ed__tbl ed__rates">
          <thead>
            <tr>
              <th>Spec</th>
              {[1, 2, 3, 4].map((i) => (
                <th key={i} colSpan={2}>
                  Band {i} · from qty / price
                </th>
              ))}
              <th>Tooling one-off</th>
              <th>Per colour</th>
              <th>Valid until</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const s = byId[r.id]
              if (!s) return null
              if (q && !`${s.code} ${s.name}`.toLowerCase().includes(q.toLowerCase())) return null
              return (
                <tr key={r.id} className={rowErr[r.id] ? 'is-err' : ''} title={rowErr[r.id]}>
                  <td>
                    <b className="mono">{s.code}</b>
                    <div className="ed__sub">
                      {s.name}
                      {s.packType === 'flowwrap' ? ' · per kg' : ''}
                    </div>
                  </td>
                  {r.bands.map((b, k) => (
                    <FragmentCells key={k}>
                      <td>
                        <input
                          className="input ed__in ed__in--qty mono"
                          inputMode="numeric"
                          value={b.min}
                          placeholder="—"
                          onChange={(e) => set(i, (x) => ({ ...x, bands: x.bands.map((y, j) => (j === k ? { ...y, min: e.target.value.replace(/[^\d.]/g, '') } : y)) }))}
                          aria-label={`${s.code} band ${k + 1} quantity`}
                        />
                      </td>
                      <td>
                        <input
                          className="input ed__in ed__in--price mono"
                          inputMode="decimal"
                          value={b.price}
                          placeholder="—"
                          onChange={(e) => set(i, (x) => ({ ...x, bands: x.bands.map((y, j) => (j === k ? { ...y, price: e.target.value.replace(/[^\d.]/g, '') } : y)) }))}
                          aria-label={`${s.code} band ${k + 1} price`}
                        />
                      </td>
                    </FragmentCells>
                  ))}
                  <td>
                    <input className="input ed__in ed__in--price mono" inputMode="numeric" value={r.flat} placeholder="0" onChange={(e) => set(i, (x) => ({ ...x, flat: e.target.value.replace(/[^\d.]/g, '') }))} aria-label={`${s.code} tooling`} />
                  </td>
                  <td>
                    <input className="input ed__in ed__in--price mono" inputMode="numeric" value={r.perColour} placeholder="0" onChange={(e) => set(i, (x) => ({ ...x, perColour: e.target.value.replace(/[^\d.]/g, '') }))} aria-label={`${s.code} tooling per colour`} />
                  </td>
                  <td>
                    <input className="input ed__in mono" type="date" value={r.valid} onChange={(e) => set(i, (x) => ({ ...x, valid: e.target.value }))} aria-label={`${s.code} valid until`} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <SaveBar dirty={dirty} errors={errors} warnings={warnings} onSave={save} onDiscard={() => setRows(specs.map(toRow))} note={count(specs.length, 'rate card')} />
    </div>
  )
}
function FragmentCells({ children }: { children: ReactNode }) {
  return <>{children}</>
}

/* ── 6–9 · settings editors ──────────────────────────── */
type SKey = keyof Settings
function useSettingsDraft(keys: SKey[]) {
  const settings = useStore((s) => s.settings)
  const [d, setD] = useState<Partial<Settings>>(() => Object.fromEntries(keys.map((k) => [k, settings[k]])))
  const dirty = keys.some((k) => d[k] !== settings[k])
  return { settings, d, setD, dirty, reset: () => setD(Object.fromEntries(keys.map((k) => [k, settings[k]]))) }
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

/** a slider whose range and step come from the shared rules (the same ones the Excel upload checks) */
function RuleSlider({ k, label, unit, d, setD }: { k: SKey; label: string; unit: string; d: Partial<Settings>; setD: (d: Partial<Settings>) => void }) {
  const r = RULE[k]
  return <Slider label={label} value={Number(d[k] ?? r.min)} min={r.min!} max={r.max!} step={r.step ?? 1} unit={unit} onChange={(v) => setD({ ...d, [k]: v })} />
}

const settingErrors = (d: Partial<Settings>) => (Object.keys(d) as SKey[]).map((k) => ruleError(RULE[k], d[k])).filter((x): x is string => !!x)

function saveSettings(area: 'rules' | 'urgency' | 'service' | 'targets', label: string, d: Partial<Settings>, settings: Settings) {
  if (!commit({ settings: { ...settings, ...d } }, [area], 'app', `${label}: ${settingsDiff(settings, d).join(', ')}`)) return
  useStore.getState().toast(`${label} saved`)
}

export function RulesEditor() {
  const { settings, d, setD, dirty, reset } = useSettingsDraft(['tolMm', 'nearPct', 'maxOptionDiffs'])
  const [delta, setDelta] = useState(5)
  const tol = d.tolMm ?? 2, near = d.nearPct ?? 12
  const verdict = delta <= tol ? 'standard' : (delta / 150) * 100 <= near ? 'near' : 'custom'
  const od = RULE.maxOptionDiffs
  return (
    <div className="ed">
      <div className="rules">
        <RuleSlider k="tolMm" label="Counts as an exact match within" unit="mm" d={d} setD={setD} />
        <RuleSlider k="nearPct" label="Offer a switch to standard within" unit="%" d={d} setD={setD} />
        <div className="field">
          <span className="field__label">Materials or options that may differ and still offer a switch</span>
          <Segmented
            value={String(d.maxOptionDiffs ?? 2)}
            onChange={(v) => setD({ ...d, maxOptionDiffs: Number(v) })}
            options={Array.from({ length: od.max! - od.min! + 1 }, (_, i) => String(od.min! + i)).map((x) => ({ value: x, label: x }))}
            label="Option differences"
          />
        </div>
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
          {verdict === 'near' && 'Close to standard: the requester is offered a switch.'}
          {verdict === 'custom' && 'Not on the menu: goes to the quote queue.'}
        </div>
      </div>
      <SaveBar dirty={dirty} errors={settingErrors(d)} onSave={() => saveSettings('rules', 'Matching rules', d, settings)} onDiscard={reset} />
    </div>
  )
}

export function UrgencyEditor() {
  const { settings, d, setD, dirty, reset } = useSettingsDraft(['newArtworkWeeks', 'tightBufferDays'])
  return (
    <div className="ed">
      <div className="rules">
        <RuleSlider k="newArtworkWeeks" label="New artwork adds (proofs and tooling)" unit="wks" d={d} setD={setD} />
        <RuleSlider k="tightBufferDays" label="Tight if spare time after delivery is under" unit="days" d={d} setD={setD} />
      </div>
      <p className="ss__p">
        <b className="tone-urgent">Urgent</b> = needed before the earliest delivery. <b className="tone-near">Tight</b> = less than {count(Number(d.tightBufferDays), 'day')} spare. <b className="tone-ok">Planned</b> = everything else.
        Supplier freight times are set under Suppliers.
      </p>
      <SaveBar dirty={dirty} errors={settingErrors(d)} onSave={() => saveSettings('urgency', 'Lead time and urgency', d, settings)} onDiscard={reset} />
    </div>
  )
}

export function ServiceEditor() {
  const { settings, d, setD, dirty, reset } = useSettingsDraft(['slaDays', 'minutesPerQuote', 'baselineHours'])
  const sla = RULE.slaDays
  return (
    <div className="ed">
      <div className="rules">
        <div className="field">
          <NumberField
            label="Reply to off-menu requests within (working days)"
            value={Number(d.slaDays ?? sla.min)}
            onChange={(v) => setD({ ...d, slaDays: v })}
            min={sla.min}
            max={sla.max}
            step={1}
            suffix={Number(d.slaDays) === 1 ? 'day' : 'days'}
            hint={`${rangeText(sla)}. Use the arrow keys or drag the label.`}
          />
        </div>
        <RuleSlider k="minutesPerQuote" label="Time per manual quote" unit="min" d={d} setD={setD} />
        <RuleSlider k="baselineHours" label="Quoting time before Keyline" unit="h/wk" d={d} setD={setD} />
      </div>
      <SaveBar dirty={dirty} errors={settingErrors(d)} onSave={() => saveSettings('service', 'Procurement service', d, settings)} onDiscard={reset} />
    </div>
  )
}

export function TargetsEditor() {
  const { settings, d, setD, dirty, reset } = useSettingsDraft(['targetReductionPct', 'targetDate'])
  const pct = d.targetReductionPct ?? 50
  const errors = settingErrors(d)
  return (
    <div className="ed">
      <div className="brief">
        <span className="brief__q">“</span>
        Procurement time per request should drop by{' '}
        <span className="brief__blank">
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={pct}
            onChange={(e) => setD({ ...d, targetReductionPct: Number(e.target.value.replace(/\D/g, '')) || 0 })}
            aria-label="Target reduction percent"
          />
          %
        </span>{' '}
        by{' '}
        <span className="brief__blank">
          <input type="date" value={d.targetDate} onChange={(e) => setD({ ...d, targetDate: e.target.value })} aria-label="Target date" />
        </span>
        .”
      </div>
      <p className="ss__p">
        From {settings.baselineHours} h to {(settings.baselineHours * (1 - pct / 100)).toFixed(1)} h of quoting a week{d.targetDate ? ` by ${fmtDate(d.targetDate)}` : ''}. The dashboard tracks against this.
      </p>
      <SaveBar dirty={dirty} errors={errors} onSave={() => saveSettings('targets', 'Targets', d, settings)} onDiscard={reset} />
    </div>
  )
}

export { fmtUnitPrice }
