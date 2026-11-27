import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AreaKey } from '../../data/types'
import { AREA_LABEL, planImport, readWorkbook, type ImportPlan, type RawBook } from '../../lib/configExcel'
import { useStore } from '../../store/store'
import { Icon } from '../ui/Icon'
import { Segmented } from '../ui/ui'

export function ImportReview({ file, only, onClose }: { file: File; only?: AreaKey[]; onClose: () => void }) {
  const bus = useStore((s) => s.bus)
  const suppliers = useStore((s) => s.suppliers)
  const packOptions = useStore((s) => s.packOptions)
  const specs = useStore((s) => s.specs)
  const settings = useStore((s) => s.settings)
  const cfg = useMemo(() => ({ bus, suppliers, packOptions, specs, settings }), [bus, suppliers, packOptions, specs, settings])
  const tickets = useStore((s) => s.tickets)
  const applyConfig = useStore((s) => s.applyConfig)
  const toast = useStore((s) => s.toast)
  const [raw, setRaw] = useState<RawBook | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [openArea, setOpenArea] = useState<AreaKey | null>(null)

  useEffect(() => {
    let alive = true
    if (!/\.xlsx$/i.test(file.name)) {
      setFailed(`"${file.name}" isn't an Excel workbook. Upload the .xlsx template.`)
      return
    }
    readWorkbook(file)
      .then((r) => alive && setRaw(r))
      .catch(() => alive && setFailed(`Keyline couldn't read "${file.name}". Save it as .xlsx in Excel and try again.`))
    return () => {
      alive = false
    }
  }, [file])

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const counts = useMemo(() => {
    const byBU: Record<string, number> = {}
    const bySpec: Record<string, number> = {}
    for (const t of tickets) {
      byBU[t.draft.bu] = (byBU[t.draft.bu] ?? 0) + 1
      if (t.specId) bySpec[t.specId] = (bySpec[t.specId] ?? 0) + 1
    }
    return { byBU, bySpec }
  }, [tickets])

  const plan: ImportPlan | null = useMemo(
    () => (raw ? planImport(raw, cfg, { mode, only, ticketsByBU: counts.byBU, ticketsBySpec: counts.bySpec, tickets }) : null),
    [raw, mode, only, counts, cfg, tickets],
  )
  const errors = plan?.issues.filter((i) => i.level === 'error') ?? []
  const warnings = plan?.issues.filter((i) => i.level === 'warning') ?? []
  // Merge vs Replace matters wherever a sheet is a list: rows, or allowed values
  const listSheets = plan?.sheets.some((s) => ['Business units', 'Suppliers', 'Spec menu', 'Materials & options'].includes(s))
  const hasOptions = plan?.sheets.includes('Materials & options')
  const nChanges = plan?.changes.reduce((a, c) => a + c.added.length + c.updated.length + c.removed.length, 0) ?? 0
  const nRemoved = plan?.changes.reduce((a, c) => a + c.removed.length, 0) ?? 0

  const apply = () => {
    if (!plan || errors.length || !nChanges) return
    const why = applyConfig(plan.next, plan.areas, 'excel', plan.summary)
    if (why) {
      toast(why, 'info')
      return
    }
    toast(`Configuration updated from ${file.name}`)
    onClose()
  }

  return createPortal(
    <div className="ir" role="dialog" aria-modal="true" aria-label="Review your upload">
      <div className="ir__scrim" onClick={onClose} />
      <motion.div className="ir__panel" initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}>
        <header className="ir__head">
          <div>
            <div className="eyebrow">Review your upload</div>
            <h2>
              <Icon name="doc" size={18} /> {file.name}
            </h2>
            {plan && (
              <p className="ir__sheets">
                Sheets found: {plan.sheets.length ? plan.sheets.join(' · ') : 'none Keyline recognises'}
                {plan.ignored.length > 0 && <span> · ignored: {plan.ignored.join(', ')}</span>}
                {only && <span> · only {only.map((a) => AREA_LABEL[a]).join(', ')} will be read</span>}
              </p>
            )}
          </div>
          <button className="ir__x" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </header>

        <div className="ir__body">
          {failed && (
            <div className="ir__fail">
              <Icon name="info" size={16} /> {failed}
            </div>
          )}
          {!failed && !plan && <div className="ir__loading">Reading the workbook and checking every row…</div>}

          {plan && (
            <>
              {listSheets && (
                <div className="ir__mode">
                  <div>
                    <b>Rows that aren't in your file</b>
                    <span>
                      {mode === 'merge' ? 'Keep them. Your file adds and updates only.' : 'Remove them. Your file becomes the complete list.'}
                      {hasOptions && (mode === 'merge' ? ' Allowed values are only added, never removed.' : ' For materials and options, each field in your file gets exactly the values listed.')}
                    </span>
                  </div>
                  <Segmented
                    value={mode}
                    onChange={setMode}
                    size="sm"
                    label="Upload mode"
                    options={[
                      { value: 'merge', label: 'Merge (safe)' },
                      { value: 'replace', label: 'Replace' },
                    ]}
                  />
                </div>
              )}

              <div className={`ir__verdict ${errors.length ? 'is-bad' : nChanges ? 'is-ok' : ''}`}>
                <Icon name={errors.length ? 'info' : 'check'} size={16} />
                {errors.length ? (
                  <span>
                    <b>
                      {errors.length} problem{errors.length > 1 ? 's' : ''} to fix.
                    </b>{' '}
                    Nothing has been changed. Fix them in your file and upload it again.
                  </span>
                ) : nChanges ? (
                  <span>
                    <b>Everything checks out.</b> {nChanges} change{nChanges > 1 ? 's' : ''} ready to apply
                    {nRemoved ? `, including ${nRemoved} removal${nRemoved > 1 ? 's' : ''}` : ''}
                    {warnings.length ? `, with ${warnings.length} thing${warnings.length > 1 ? 's' : ''} worth a look` : ''}.
                  </span>
                ) : (
                  <span>
                    <b>No changes.</b> The file matches the current configuration.
                  </span>
                )}
              </div>

              {plan.changes.length > 0 && (
                <div className="ir__changes">
                  {plan.changes.map((c) => {
                    const lines = [
                      ...c.added.map((x) => ({ t: 'add', x })),
                      ...c.updated.map((u) => ({ t: 'upd', x: `${u.key}: ${u.changes.join('; ')}` })),
                      ...c.removed.map((x) => ({ t: 'del', x })),
                    ]
                    const on = openArea === c.area
                    return (
                      <div key={c.area} className="ir__area">
                        <button className="ir__areahead" onClick={() => setOpenArea(on ? null : c.area)} aria-expanded={on}>
                          <b>{AREA_LABEL[c.area]}</b>
                          {c.added.length > 0 && <span className="ir__n ir__n--add">+{c.added.length} new</span>}
                          {c.updated.length > 0 && <span className="ir__n ir__n--upd">{c.updated.length} updated</span>}
                          {c.removed.length > 0 && <span className="ir__n ir__n--del">−{c.removed.length} removed</span>}
                          {c.unchanged > 0 && <span className="ir__n">{c.unchanged} unchanged</span>}
                          <Icon name="chevronDown" size={15} className={on ? 'is-rot' : ''} />
                        </button>
                        {on && (
                          <ul className="ir__lines">
                            {lines.slice(0, 40).map((l, i) => (
                              <li key={i} className={`ir__line ir__line--${l.t}`}>
                                <i>{l.t === 'add' ? '+' : l.t === 'del' ? '−' : '~'}</i>
                                {l.x}
                              </li>
                            ))}
                            {lines.length > 40 && <li className="ir__more">and {lines.length - 40} more</li>}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {plan.issues.length > 0 && (
                <div className="ir__issues">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th />
                        <th>Where</th>
                        <th>What to fix</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...errors, ...warnings].slice(0, 80).map((i, k) => (
                        <tr key={k} className={`ir__issue ir__issue--${i.level}`}>
                          <td>
                            <span className="ir__lvl">{i.level === 'error' ? 'Fix' : 'Check'}</span>
                          </td>
                          <td className="ir__where mono">
                            {i.sheet}
                            {i.row ? ` · row ${i.row}` : ''}
                            {i.column ? ` · ${i.column}` : ''}
                          </td>
                          <td>{i.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {plan.issues.length > 80 && <p className="ir__more">Showing the first 80 of {plan.issues.length}.</p>}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="ir__foot">
          <span className="ir__safe">
            <Icon name="reset" size={14} /> You can undo an upload from Change history.
          </span>
          <div>
            <button className="btn btn--ghost btn--md" onClick={onClose}>
              {errors.length ? 'Close' : 'Cancel'}
            </button>
            <button className="btn btn--primary btn--md" onClick={apply} disabled={!plan || !!errors.length || !nChanges}>
              <Icon name="check" size={15} />
              <span>{nChanges ? `Apply ${nChanges} change${nChanges > 1 ? 's' : ''}` : 'Apply'}</span>
            </button>
          </div>
        </footer>
      </motion.div>
    </div>,
    document.body,
  )
}
