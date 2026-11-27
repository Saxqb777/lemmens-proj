import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import { PACK_BY_ID } from '../../data/catalog'
import { useBUMap, useBUs, useStore } from '../../store/store'
import { STATUS_LABEL } from '../../lib/labels'
import { Icon } from '../ui/Icon'

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const tickets = useStore((s) => s.tickets)
  const specs = useStore((s) => s.specs)
  const setRole = useStore((s) => s.setRole)
  const reset = useStore((s) => s.reset)
  const toast = useStore((s) => s.toast)
  const bus = useBUs()
  const BU_BY_ID = useBUMap()
  const go = (to: string) => {
    nav(to)
    onClose()
  }
  const recent = [...tickets].reverse().slice(0, 60)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="cmd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
          <div className="cmd__scrim" onClick={onClose} />
          <motion.div initial={{ y: -8, scale: 0.985 }} animate={{ y: 0, scale: 1 }} exit={{ y: -6, scale: 0.99 }} transition={{ duration: 0.16 }} className="cmd__panel">
            <Command label="Command menu" loop onKeyDown={(e) => e.key === 'Escape' && onClose()}>
              <div className="cmd__input">
                <Icon name="search" size={16} />
                <Command.Input autoFocus placeholder="Search requests, specs, or jump to a page…" />
                <span className="kbd">esc</span>
              </div>
              <Command.List className="cmd__list">
                <Command.Empty className="cmd__empty">No match. Try a ticket number like KL-1290 or a spec code like SUP-02.</Command.Empty>
                <Command.Group heading="Go to">
                  <Command.Item onSelect={() => go('/request')}>
                    <Icon name="plus" /> New request
                  </Command.Item>
                  <Command.Item onSelect={() => go('/tickets')}>
                    <Icon name="tickets" /> Requests
                  </Command.Item>
                  <Command.Item onSelect={() => go('/queue')}>
                    <Icon name="queue" /> Quote queue
                  </Command.Item>
                  <Command.Item onSelect={() => go('/specs')}>
                    <Icon name="menu" /> Spec menu
                  </Command.Item>
                  <Command.Item onSelect={() => go('/dashboard')}>
                    <Icon name="chart" /> Dashboard
                  </Command.Item>
                  <Command.Item value="configuration setup settings excel template upload" onSelect={() => go('/config')}>
                    <Icon name="setup" /> Configuration
                  </Command.Item>
                </Command.Group>
                <Command.Group heading="View as">
                  {bus.map((b) => (
                    <Command.Item
                      key={b.id}
                      value={`view as ${b.name} ${b.what}`}
                      onSelect={() => {
                        setRole({ kind: 'requester', bu: b.id })
                        toast(`Viewing as ${b.requesters[0] ?? b.name + ' requester'} — ${b.name}`, 'info')
                        go('/request')
                      }}
                    >
                      <Icon name="user" /> {b.name} requester <span className="cmd__meta">{b.what}</span>
                    </Command.Item>
                  ))}
                  <Command.Item
                    value="view as category lead procurement"
                    onSelect={() => {
                      setRole({ kind: 'lead' })
                      toast('Viewing as Category Lead', 'info')
                      go('/queue')
                    }}
                  >
                    <Icon name="user" /> Category Lead <span className="cmd__meta">Procurement</span>
                  </Command.Item>
                </Command.Group>
                <Command.Group heading="Spec menu">
                  {specs.map((s) => (
                    <Command.Item key={s.id} value={`${s.code} ${s.name} ${PACK_BY_ID[s.packType].name}`} onSelect={() => go(`/specs?spec=${s.id}`)}>
                      <span className="cmd__code mono">{s.code}</span> {s.name}
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Requests">
                  {recent.map((t) => (
                    <Command.Item key={t.id} value={`${t.id} ${t.draft.product} ${BU_BY_ID[t.draft.bu].name}`} onSelect={() => go(`/tickets/${t.id}`)}>
                      <span className="cmd__code mono">{t.id}</span> {t.draft.product}
                      <span className="cmd__meta">
                        {BU_BY_ID[t.draft.bu].name} · {STATUS_LABEL[t.status]}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Help">
                  <Command.Item
                    value="guided tour start walkthrough"
                    onSelect={() => {
                      onClose()
                      useStore.getState().startTour(0)
                    }}
                  >
                    <Icon name="play" /> Start the guided tour
                  </Command.Item>
                  <Command.Item
                    value="help what is this page"
                    onSelect={() => {
                      onClose()
                      useStore.getState().openHelp()
                    }}
                  >
                    <Icon name="info" /> What is this page?
                  </Command.Item>
                </Command.Group>
                <Command.Group heading="Demo">
                  <Command.Item
                    onSelect={() => {
                      reset()
                      toast('Demo data reset')
                      go('/request')
                    }}
                  >
                    <Icon name="reset" /> Reset demo data
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
