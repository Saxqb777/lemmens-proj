import { format } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ImportReview } from '../components/config/ImportReview'
import { BusEditor, OptionsEditor, RatesEditor, RulesEditor, ServiceEditor, SpecsEditor, SuppliersEditor, TargetsEditor, UrgencyEditor } from '../components/config/editors'
import { Icon } from '../components/ui/Icon'
import { Button, PageHeader } from '../components/ui/ui'
import { PACK_TYPES, isImport } from '../data/catalog'
import type { AreaKey } from '../data/types'
import { AREA_LABEL, downloadWorkbook } from '../lib/configExcel'
import { ago, count, fmtDate } from '../lib/labels'
import { AREAS, useStore } from '../store/store'
import './config.css'

interface AreaDef {
  key: AreaKey
  drives: string
  needs: string[]
  file: string
  editor: () => ReactNode
}

const DEFS: AreaDef[] = [
  {
    key: 'bus',
    drives: 'Role switcher, request form, dashboard, PO lines',
    needs: ['Each business unit’s name and a short code', 'Its ERP and plant / site code', 'Whether it requests informally or through a process today', 'The people who raise packaging requests'],
    file: 'business-units',
    editor: () => <BusEditor />,
  },
  {
    key: 'suppliers',
    drives: 'Lead times, quote form, spec menu',
    needs: ['Supplier names and a code for each', 'What each one makes', 'Where they ship from', 'Freight time to your warehouse, in weeks'],
    file: 'suppliers',
    editor: () => <SuppliersEditor />,
  },
  {
    key: 'options',
    drives: 'Choices on the request form, matching, spec menu',
    needs: ['The laminates, boards and films you actually buy', 'Finishes, closures, inserts and other options per pack type', 'Only what suppliers can make, so requests stay realistic'],
    file: 'materials-options',
    editor: () => <OptionsEditor />,
  },
  {
    key: 'specs',
    drives: 'Matching and instant prices',
    needs: ['Your standard packs: one row per spec', 'Sizes in mm, material, print colours', 'Which supplier makes it and which BUs use it', 'Production time in weeks'],
    file: 'spec-menu',
    editor: () => <SpecsEditor />,
  },
  {
    key: 'rates',
    drives: 'Every price shown in Keyline',
    needs: ['Agreed price per volume band (up to 4 bands)', 'One-off tooling for new artwork', 'The date each rate card is valid until'],
    file: 'rate-cards',
    editor: () => <RatesEditor />,
  },
  {
    key: 'rules',
    drives: 'Green / amber / blue: standard, close, or quote',
    needs: ['The size tolerance suppliers accept as “the same spec”', 'How close counts as close enough to offer a switch'],
    file: 'rules',
    editor: () => <RulesEditor />,
  },
  {
    key: 'urgency',
    drives: 'Urgency flags and lead-time bars',
    needs: ['How long artwork proofs take', 'How much spare time counts as safely planned'],
    file: 'rules',
    editor: () => <UrgencyEditor />,
  },
  {
    key: 'service',
    drives: 'Quote due dates and time-saved figures',
    needs: ['The response time you promise the BUs', 'Roughly how long one manual quote takes', 'Quoting hours per week before Keyline'],
    file: 'rules',
    editor: () => <ServiceEditor />,
  },
  {
    key: 'targets',
    drives: 'Dashboard target line and tracker',
    needs: ['The % reduction in quoting time you’re aiming for', 'The date you want to reach it by'],
    file: 'rules',
    editor: () => <TargetsEditor />,
  },
]

function Drop({ onFile, compact, label }: { onFile: (f: File) => void; compact?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <div
      className={`drop ${compact ? 'drop--compact' : ''} ${over ? 'is-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files?.[0]
        if (f) onFile(f)
      }}
      onClick={() => ref.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && ref.current?.click()}
      aria-label={label ?? 'Upload an Excel workbook'}
    >
      <input
        ref={ref}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          e.target.value = ''
        }}
      />
      <Icon name="download" size={compact ? 14 : 18} style={{ transform: 'rotate(180deg)' }} />
      <span>{label ?? (compact ? 'Upload Excel' : 'Drop your workbook here, or click to choose')}</span>
    </div>
  )
}

export default function Config() {
  const nav = useNavigate()
  const meta = useStore((s) => s.configMeta)
  const log = useStore((s) => s.configLog)
  const undo = useStore((s) => s.undo)
  const undoConfig = useStore((s) => s.undoConfig)
  // undo is checked like any other change: it can't leave a spec or request pointing at nothing
  const undoReason = useStore((s) => (s.undo ? s.undoBlocked() : null))
  const restoreSample = useStore((s) => s.restoreSample)
  const reset = useStore((s) => s.reset)
  const toast = useStore((s) => s.toast)
  const role = useStore((s) => s.role)
  const bus = useStore((s) => s.bus)
  const suppliers = useStore((s) => s.suppliers)
  const specs = useStore((s) => s.specs)
  const packOptions = useStore((s) => s.packOptions)
  const settings = useStore((s) => s.settings)
  const [open, setOpen] = useState<AreaKey | null>(null)
  const [importing, setImporting] = useState<{ file: File; only?: AreaKey[] } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const cfg = { bus, suppliers, specs, packOptions, settings }
  const yours = AREAS.filter((a) => meta[a]?.source !== 'sample').length
  const version = log[0]?.id ?? 0

  const download = async (areas: AreaKey[] | 'all', name: string) => {
    setBusy(name)
    try {
      await downloadWorkbook(cfg, areas, name)
      toast(`Downloaded ${name}`)
    } catch {
      toast('The download failed. Try again.', 'info')
    } finally {
      setBusy(null)
    }
  }

  const summary: Record<AreaKey, string[]> = {
    bus: [count(bus.length, 'business unit'), count(bus.reduce((a, b) => a + b.requesters.length, 0), 'requester'), [...new Set(bus.map((b) => b.erp))].join(' · ')],
    suppliers: [count(suppliers.length, 'supplier'), `${suppliers.filter((s) => isImport(s)).length} importing`],
    options: [count(PACK_TYPES.length, 'pack type'), count(PACK_TYPES.reduce((a, p) => a + p.options.reduce((b, o) => b + (packOptions[p.id]?.[o.key]?.length ?? 0), 0), 0), 'allowed value')],
    specs: [count(specs.length, 'standard spec'), `${specs.filter((s) => s.sample).length} still sample`],
    rates: [count(specs.length, 'rate card'), `${specs.filter((s) => s.validUntil && s.validUntil < format(new Date(), 'yyyy-MM-dd')).length} expired`],
    rules: [`±${settings.tolMm} mm exact`, `within ${settings.nearPct}% = close`, count(settings.maxOptionDiffs, 'option diff')],
    urgency: [`artwork +${settings.newArtworkWeeks} wk`, `tight under ${count(settings.tightBufferDays, 'day')}`],
    service: [`reply in ${count(settings.slaDays, 'working day')}`, `${settings.minutesPerQuote} min per quote`, `baseline ${settings.baselineHours} h/wk`],
    targets: [`−${settings.targetReductionPct}%`, `by ${fmtDate(settings.targetDate)}`],
  }

  return (
    <div className="cfg">
      <PageHeader
        eyebrow="Your system settings"
        title="Configuration"
        desc="Everything Keyline runs on: business units, people, suppliers, materials, packs, prices and rules. Change it here and every page follows."
        actions={
          <Button
            variant="ghost"
            icon="reset"
            onClick={() => {
              reset()
              toast('Demo data reset to the original sample')
              nav('/request')
            }}
          >
            Reset whole demo
          </Button>
        }
      />

      {role.kind === 'requester' && (
        <div className="cfg-role">
          <Icon name="info" size={15} />
          <span>In the live system only procurement can change the configuration. In this prototype anyone can try it.</span>
        </div>
      )}

      <section className="cfg-hero card">
        <div className="cfg-hero__progress">
          <div className="ring" style={{ '--p': `${(yours / AREAS.length) * 100}%` } as React.CSSProperties}>
            <b className="mono">{yours}</b>
            <span>of {AREAS.length}</span>
          </div>
          <div>
            <h2>{yours === AREAS.length ? 'Running on your data' : yours ? 'Partly your data' : 'Running on sample data'}</h2>
            <p>
              {yours === AREAS.length
                ? 'Every area uses your figures. This configuration is ready to move to the live system.'
                : `${AREAS.length - yours} area${AREAS.length - yours > 1 ? 's' : ''} still use sample figures. Replace them by typing them in below, or with one Excel file.`}
            </p>
          </div>
        </div>
        <div className="cfg-hero__steps">
          <div className="step">
            <span className="step__n mono">1</span>
            <div>
              <b>Download your configuration</b>
              <span>One Excel file, already filled in with what's here now.</span>
              <Button size="sm" variant="primary" icon="download" onClick={() => download('all', 'Keyline-configuration.xlsx')} disabled={!!busy}>
                {busy === 'Keyline-configuration.xlsx' ? 'Preparing…' : 'Download workbook'}
              </Button>
            </div>
          </div>
          <div className="step">
            <span className="step__n mono">2</span>
            <div>
              <b>Fill it in Excel</b>
              <span>Edit rows, add new ones. Dropdowns show the allowed values.</span>
            </div>
          </div>
          <div className="step step--drop">
            <span className="step__n mono">3</span>
            <div>
              <b>Upload it back</b>
              <span>Keyline checks every row and shows the changes before applying them.</span>
              <Drop onFile={(f) => setImporting({ file: f })} />
            </div>
          </div>
        </div>
        <p className="cfg-hero__note">
          <Icon name="layers" size={14} />
          <span>
            This workbook <b>is</b> your system's configuration. The same file sets up the live (production) system.
          </span>
        </p>
      </section>

      <div className="cfg-layout">
        <aside className="cfg-nav">
          <nav aria-label="Configuration areas">
            {DEFS.map((d, i) => (
              <a key={d.key} href={`#cfg-${d.key}`} className={meta[d.key]?.source !== 'sample' ? 'is-yours' : ''}>
                <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                {AREA_LABEL[d.key]}
                <i />
              </a>
            ))}
            <a href="#cfg-history" className="cfg-nav__hist">
              <span className="mono">↺</span>Change history
            </a>
          </nav>
        </aside>

        <div className="cfg-main">
          {DEFS.map((d, i) => {
            const m = meta[d.key] ?? { source: 'sample' }
            const isOpen = open === d.key
            return (
              <section key={d.key} id={`cfg-${d.key}`} className={`area card ${m.source !== 'sample' ? 'is-yours' : ''} ${isOpen ? 'is-open' : ''}`}>
                <div className="area__head">
                  <span className="area__n mono">{String(i + 1).padStart(2, '0')}</span>
                  <div className="area__titles">
                    <h2>{AREA_LABEL[d.key]}</h2>
                    <p>
                      Drives: <span>{d.drives}</span>
                    </p>
                  </div>
                  <span className={`status status--${m.source}`}>
                    <i />
                    {m.source === 'sample' ? 'Sample data' : `Your data · ${m.source === 'excel' ? 'from Excel' : 'edited in app'}${m.at ? ` · ${fmtDate(m.at)}` : ''}`}
                  </span>
                </div>

                <div className="area__body">
                  <div className="area__needs">
                    <div className="area__h">What we need from you</div>
                    <ul>
                      {d.needs.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="area__now">
                    <div className="area__h">Now</div>
                    <div className="area__chips">
                      {summary[d.key].filter(Boolean).map((c) => (
                        <span key={c}>{c}</span>
                      ))}
                    </div>
                    <div className="area__actions">
                      <Button size="sm" variant={isOpen ? 'secondary' : 'primary'} icon={isOpen ? 'x' : 'pencil'} onClick={() => setOpen(isOpen ? null : d.key)}>
                        {isOpen ? 'Close editor' : 'Edit in app'}
                      </Button>
                      <Button size="sm" icon="download" onClick={() => download([d.key], `Keyline-${d.file}.xlsx`)} disabled={!!busy}>
                        {busy === `Keyline-${d.file}.xlsx` ? 'Preparing…' : 'Template'}
                      </Button>
                      <Drop compact onFile={(f) => setImporting({ file: f, only: [d.key] })} label="Upload Excel" />
                      {m.source !== 'sample' && (
                        <button
                          className="area__restore"
                          onClick={() => {
                            const r = restoreSample(d.key)
                            toast(r.text, 'info')
                          }}
                        >
                          Restore sample
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div className="area__editor" key={version} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                      {d.editor()}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )
          })}

          <section id="cfg-history" className="card hist">
            <div className="card__head">
              <h2 className="card__title">Change history</h2>
              {undo && (
                <Button
                  size="sm"
                  icon="reset"
                  className={undoReason ? 'is-blocked' : ''}
                  aria-disabled={!!undoReason}
                  title={undoReason ?? `Undo: ${undo.summary}`}
                  onClick={() => {
                    const why = undoConfig()
                    toast(why ?? 'Last change undone', 'info')
                  }}
                >
                  Undo last change
                </Button>
              )}
            </div>
            <div className="card__body">
              {undo && undoReason && (
                <p className="hist__blocked">
                  <Icon name="info" size={14} />
                  <span>{undoReason}</span>
                </p>
              )}
              {log.length === 0 ? (
                <p className="hist__empty">No changes yet. Everything you change here, in the app or by Excel, is listed with its date.</p>
              ) : (
                <ol className="hist__list">
                  {log.slice(0, 20).map((e) => (
                    <li key={e.id} className={`hist__ev hist__ev--${e.method}`}>
                      <span className="hist__icon">
                        <Icon name={e.method === 'excel' ? 'doc' : e.method === 'undo' || e.method === 'reset' ? 'reset' : 'pencil'} size={13} />
                      </span>
                      <div>
                        <div className="hist__sum">{e.summary}</div>
                        <div className="hist__meta">
                          {e.method === 'excel' ? 'Excel upload' : e.method === 'app' ? 'Edited in app' : e.method === 'undo' ? 'Undo' : 'Restored'} · {ago(e.at)}
                          {e.areas.length > 0 && ` · ${e.areas.map((a) => AREA_LABEL[a]).join(', ')}`}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>
      </div>

      {importing && <ImportReview file={importing.file} only={importing.only} onClose={() => setImporting(null)} />}
    </div>
  )
}
