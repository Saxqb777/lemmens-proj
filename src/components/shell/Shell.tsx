import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LEAD_NAME } from '../../data/catalog'
import type { BU, Role } from '../../data/types'
import { SEGMENT_LABEL } from '../../lib/labels'
import { AREAS, useBUs, useStore } from '../../store/store'
import { Icon, RegMark, type IconName } from '../ui/Icon'
import { Avatar } from '../ui/ui'
import { CommandPalette } from './CommandPalette'
import { PageBoundary } from './PageBoundary'
import { HelpModal, Tour, TourInvite, TourLauncher, useHelpKey } from '../guide/Guide'
import './shell.css'

function NavItem({ to, icon, label, badge, end }: { to: string; icon: IconName; label: string; badge?: number | string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `nav__item ${isActive ? 'is-active' : ''}`}>
      <Icon name={icon} size={17} />
      <span>{label}</span>
      {badge !== undefined && badge !== 0 && <span className="nav__badge mono">{badge}</span>}
    </NavLink>
  )
}


export function Shell() {
  const role = useStore((s) => s.role)
  const tickets = useStore((s) => s.tickets)
  const specs = useStore((s) => s.specs)
  const meta = useStore((s) => s.configMeta)
  const [cmd, setCmd] = useState(false)
  const [menu, setMenu] = useState(false)
  const loc = useLocation()
  useHelpKey()

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmd((v) => !v)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  useEffect(() => setMenu(false), [loc.pathname])
  const section = loc.pathname.split('/')[1] || 'request'
  // a new page starts at the top (anchor links inside a page keep their own scroll)
  useEffect(() => {
    if (!loc.hash) window.scrollTo(0, 0)
  }, [section]) // eslint-disable-line react-hooks/exhaustive-deps

  const queue = tickets.filter((t) => t.status === 'review').length
  const mine = role.kind === 'requester' ? tickets.filter((t) => t.draft.bu === role.bu && (t.status === 'review' || t.status === 'quoted' || t.status === 'priced')).length : 0
  const done = AREAS.filter((k) => meta[k]?.source !== 'sample').length

  return (
    <div className={`app ${menu ? 'menu-open' : ''}`}>
      <aside className="side">
        <div className="side__brand">
          <RegMark size={24} className="side__mark" />
          <div>
            <div className="side__word">Keyline</div>
            <div className="side__sub mono">Packaging request desk</div>
          </div>
          <button className="side__close" onClick={() => setMenu(false)} aria-label="Close menu">
            <Icon name="x" />
          </button>
        </div>

        <button className="side__search" onClick={() => setCmd(true)}>
          <Icon name="search" size={15} />
          <span>Search or jump to…</span>
          <span className="kbd">⌘K</span>
        </button>

        <nav className="nav" aria-label="Main">
          <div className="nav__group">Request</div>
          <NavItem to="/request" icon="plus" label="New request" />
          <NavItem to="/tickets" icon="tickets" label={role.kind === 'lead' ? 'All requests' : 'My requests'} badge={mine || undefined} />
          <div className="nav__group">Procurement</div>
          <NavItem to="/queue" icon="queue" label="Quote queue" badge={queue} />
          <NavItem to="/specs" icon="menu" label="Spec menu" badge={specs.length} />
          <div className="nav__group">Overview</div>
          <NavItem to="/dashboard" icon="chart" label="Dashboard" />
          <NavItem to="/config" icon="setup" label="Configuration" badge={`${done}/${AREAS.length}`} />
        </nav>

        <TourLauncher />

        <div className="side__spacer" />

        {done < AREAS.length && (
          <div className="side__note">
            <span className="sample">Sample</span>
            <p>{done === 0 ? 'Business units, suppliers, packs and prices are sample figures.' : `${AREAS.length - done} of ${AREAS.length} configuration areas still use sample figures.`} Replace them in Configuration.</p>
          </div>
        )}

        <RoleSwitcher role={role} />
      </aside>

      <header className="topbar">
        <button className="topbar__menu" onClick={() => setMenu(true)} aria-label="Open menu">
          <Icon name="queue" size={18} />
        </button>
        <div className="topbar__brand">
          <RegMark size={20} />
          <span className="side__word">Keyline</span>
        </div>
        <div className="topbar__right">
          <button className="topbar__menu" onClick={() => setCmd(true)} aria-label="Search">
            <Icon name="search" size={18} />
          </button>
        </div>
      </header>
      <div className="scrim" onClick={() => setMenu(false)} />

      <main className="main">
        <PageBoundary key={section}>
          <div key={section} className="page-in">
            <Outlet />
          </div>
        </PageBoundary>
      </main>

      <CommandPalette open={cmd} onClose={() => setCmd(false)} />
      <HelpModal />
      <Tour />
      <TourInvite />
      <Toaster />
    </div>
  )
}

function roleLabel(r: Role, bus: BU[]) {
  if (r.kind === 'lead') return { name: LEAD_NAME.split(' · ')[0], sub: 'Packaging procurement', av: 'CL', tone: '#131719' }
  const bu = bus.find((b) => b.id === r.bu) ?? bus[0]
  if (!bu) return { name: 'Requester', sub: '', av: '··', tone: '#82898c' }
  return { name: bu.requesters[0] ?? `${bu.name} requester`, sub: `${bu.name} · ${bu.erp}`, av: bu.short, tone: bu.color }
}

function RoleSwitcher({ role }: { role: Role }) {
  const bus = useBUs()
  const setRole = useStore((s) => s.setRole)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', k)
    }
  }, [open])
  const cur = roleLabel(role, bus)
  const choose = (r: Role) => {
    setRole(r)
    setOpen(false)
    const l = roleLabel(r, bus)
    toast(`Viewing as ${l.name} — ${l.sub}`, 'info')
    nav(r.kind === 'lead' ? '/queue' : '/request')
  }
  return (
    <div className="role" ref={ref}>
      <div className="role__eyebrow mono">Viewing as</div>
      <button className="role__btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu">
        <Avatar text={cur.av} tone={cur.tone} />
        <span className="role__text">
          <span className="role__name">{cur.name}</span>
          <span className="role__sub">{cur.sub}</span>
        </span>
        <Icon name="swap" size={15} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="role__pop"
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
          >
            <div className="role__head mono">Request as a business unit</div>
            {bus.map((b) => {
              const on = role.kind === 'requester' && role.bu === b.id
              return (
                <button key={b.id} role="menuitem" className={`role__opt ${on ? 'is-on' : ''}`} onClick={() => choose({ kind: 'requester', bu: b.id })}>
                  <Avatar text={b.short} tone={b.color} />
                  <span className="role__text">
                    <span className="role__name">
                      {b.name} <span className={`role__seg role__seg--${b.segment}`}>{SEGMENT_LABEL[b.segment]}</span>
                    </span>
                    <span className="role__sub">
                      {b.what} · {b.erp}
                    </span>
                  </span>
                  {on && <Icon name="check" size={15} />}
                </button>
              )
            })}
            <div className="role__head mono">Procurement</div>
            <button role="menuitem" className={`role__opt ${role.kind === 'lead' ? 'is-on' : ''}`} onClick={() => choose({ kind: 'lead' })}>
              <Avatar text="CL" tone="#131719" />
              <span className="role__text">
                <span className="role__name">Category Lead</span>
                <span className="role__sub">Packaging · {bus.length === 1 ? 'one BU' : `all ${bus.length} BUs`}</span>
              </span>
              {role.kind === 'lead' && <Icon name="check" size={15} />}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Toaster() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  return (
    <div className="toaster" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            className={`toast toast--${t.tone}`}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6 }}
            onClick={() => dismiss(t.id)}
          >
            <Icon name={t.tone === 'info' ? 'info' : 'check'} size={15} />
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  )
}
