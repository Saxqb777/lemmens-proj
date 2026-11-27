import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../../store/store'
import { Icon } from '../ui/Icon'
import { FLOW, HELP, pageKeyFor, type PageKey } from './content'
import { STEPS, type TourCtx } from './steps'
import './guide.css'

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
async function waitFor(selector: string, ms: number) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    const el = document.querySelector(selector)
    if (el) return el as HTMLElement
    await wait(60)
  }
  return null
}
const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
}

export const firstStepFor = (key: PageKey) => {
  const i = STEPS.findIndex((s) => s.page === key)
  return i < 0 ? 0 : i
}

/* ── the "?" circle that sits next to every page title ─ */
export function HelpButton({ className }: { className?: string }) {
  const openHelp = useStore((s) => s.openHelp)
  const seen = useStore((s) => s.helpSeen)
  return (
    <button type="button" className={`helpq ${seen ? '' : 'is-new'} ${className ?? ''}`} onClick={openHelp} aria-label="What is this page? (press ?)" title="What is this page?  ·  press ?">
      <span aria-hidden>?</span>
    </button>
  )
}

/* ── help modal ─────────────────────────────────────── */
export function HelpModal() {
  const open = useStore((s) => s.help)
  const close = useStore((s) => s.closeHelp)
  const startTour = useStore((s) => s.startTour)
  const loc = useLocation()
  const key = pageKeyFor(loc.pathname)
  const h = HELP[key]
  const role = useStore((s) => s.role)

  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, close])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="hm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="hm__scrim" onClick={close} />
          <motion.div
            className="hm__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hm-title"
            initial={{ y: 14, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
          >
            <button className="hm__close" onClick={close} aria-label="Close">
              <Icon name="x" />
            </button>
            <div className="hm__badge" aria-hidden>
              ?
            </div>
            <div className="eyebrow">About this page</div>
            <h2 id="hm-title" className="hm__title">
              {h.title}
            </h2>
            <p className="hm__purpose">{h.purpose}</p>

            <div className="hm__flow" aria-label="Where this page sits in the process">
              {FLOW.map((f, i) => (
                <span key={f.key} className={`hm__node ${f.key === h.flow ? 'is-on' : ''}`}>
                  {i > 0 && <i className="hm__arrow" aria-hidden />}
                  <span>{f.label}</span>
                </span>
              ))}
            </div>

            <div className="hm__who">
              <span className={`hm__whotag hm__whotag--${h.whoTone}`}>{h.whoTone === 'bu' ? 'For requesters' : h.whoTone === 'proc' ? 'For procurement' : 'For everyone'}</span>
              <span>{h.who}</span>
            </div>

            <h3 className="hm__h">What you can do here</h3>
            <ul className="hm__list">
              {h.can.map((c) => (
                <li key={c}>
                  <Icon name="check" size={14} />
                  <span>{c}</span>
                </li>
              ))}
            </ul>

            <div className="hm__tip">
              <Icon name="bolt" size={14} />
              <span>{h.tip}</span>
            </div>

            {key === 'queue' && role.kind === 'requester' && (
              <p className="hm__note">You're viewing as a requester. Switch to Category Lead (bottom of the sidebar) to quote.</p>
            )}

            <div className="hm__foot">
              <span className="hm__kbd">
                Press <span className="kbd">?</span> on any page
              </span>
              <div className="hm__btns">
                <button className="btn btn--ghost btn--md" onClick={close}>
                  Got it
                </button>
                <button className="btn btn--primary btn--md" onClick={() => startTour(firstStepFor(key))}>
                  <Icon name="play" fill="currentColor" size={15} />
                  <span>Tour from here</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ── floating guided tour ───────────────────────────── */
type R = { x: number; y: number; w: number; h: number }

export function Tour() {
  const tour = useStore((s) => s.tour)
  const setStep = useStore((s) => s.setTourStep)
  const end = useStore((s) => s.endTour)
  const nav = useNavigate()
  const step = STEPS[Math.min(tour.step, STEPS.length - 1)]
  const [ready, setReady] = useState(false)
  const [rect, setRect] = useState<R | null>(null)
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const [card, setCard] = useState({ w: 360, h: 230 })
  const last = tour.step >= STEPS.length - 1

  // run the step: navigate / click, then bring the target into view
  useEffect(() => {
    if (!tour.on) return
    let cancelled = false
    setReady(false)
    const ctx: TourCtx = {
      path: () => window.location.pathname,
      wait,
      goto: async (p) => {
        if (window.location.pathname !== p) {
          nav(p)
          await wait(380)
        }
      },
      click: async (sel) => {
        const el = await waitFor(sel, 2500)
        if (!el) return false
        el.click()
        await wait(280)
        return true
      },
    }
    ;(async () => {
      try {
        await step.go(ctx)
      } catch {
        /* a step that can't act still shows its card */
      }
      if (cancelled) return
      if (step.target) {
        const el = await waitFor(step.target, 2500)
        if (cancelled) return
        if (el) {
          const r = el.getBoundingClientRect()
          if (window.innerWidth < 640) {
            // phone: the card sits at the bottom, so put the target near the top
            window.scrollTo({ top: Math.max(0, r.top + window.scrollY - 66), behavior: 'smooth' })
            await wait(420)
          } else {
            const fits = r.top >= 70 && r.bottom <= window.innerHeight - 20
            if (!fits) el.scrollIntoView({ block: r.height > window.innerHeight * 0.7 ? 'start' : 'center', behavior: 'smooth' })
            await wait(fits ? 60 : 420)
          }
        }
      }
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [tour.on, tour.step]) // eslint-disable-line react-hooks/exhaustive-deps

  // follow the target while it moves (scroll, resize, layout shifts)
  useEffect(() => {
    if (!tour.on || !ready || !step.target) {
      setRect(null)
      return
    }
    let raf = 0
    let prev = ''
    const tick = () => {
      const el = document.querySelector(step.target!)
      if (el) {
        const r = el.getBoundingClientRect()
        const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`
        if (key !== prev) {
          prev = key
          setRect({ x: r.x, y: r.y, w: r.width, h: r.height })
        }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [tour.on, ready, tour.step]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const r = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', r)
    return () => window.removeEventListener('resize', r)
  }, [])

  useLayoutEffect(() => {
    if (cardRef.current) setCard({ w: cardRef.current.offsetWidth, h: cardRef.current.offsetHeight })
  }, [tour.step, ready, vp.w])

  useEffect(() => {
    if (tour.on && ready) nextRef.current?.focus({ preventScroll: true })
  }, [tour.on, ready, tour.step])

  const next = () => (last ? end() : setStep(tour.step + 1))
  const back = () => tour.step > 0 && setStep(tour.step - 1)

  useEffect(() => {
    if (!tour.on) return
    const k = (e: KeyboardEvent) => {
      if (typing(e)) return
      if (e.key === 'Escape') end()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') back()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  if (!tour.on) return null

  const mobile = vp.w < 640
  const pad = 8
  const hole = rect ? { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 } : null
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  let pos: { left: number; top: number }
  if (mobile) pos = { left: 8, top: vp.h - card.h - 8 }
  else if (!hole) pos = { left: (vp.w - card.w) / 2, top: (vp.h - card.h) / 2 }
  else {
    const m = 16
    const cy = clamp(hole.y + hole.h / 2 - card.h / 2, 12, vp.h - card.h - 12)
    const cx = clamp(hole.x + hole.w / 2 - card.w / 2, 12, vp.w - card.w - 12)
    if (hole.x + hole.w + m + card.w < vp.w - 12) pos = { left: hole.x + hole.w + m, top: cy }
    else if (hole.x - m - card.w > 12) pos = { left: hole.x - m - card.w, top: cy }
    else if (hole.y + hole.h + m + card.h < vp.h - 12) pos = { left: cx, top: hole.y + hole.h + m }
    else if (hole.y - m - card.h > 12) pos = { left: cx, top: hole.y - m - card.h }
    else pos = { left: vp.w - card.w - 20, top: vp.h - card.h - 20 }
  }

  return createPortal(
    <div className="tour" aria-live="polite">
      <svg className="tour__veil" width={vp.w} height={vp.h} aria-hidden>
        <defs>
          <mask id="tour-hole">
            <rect x="0" y="0" width={vp.w} height={vp.h} fill="white" />
            {hole && ready && (
              <motion.rect
                initial={false}
                animate={{ x: hole.x, y: hole.y, width: hole.w, height: hole.h }}
                transition={{ type: 'spring', stiffness: 520, damping: 44 }}
                rx={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect x="0" y="0" width={vp.w} height={vp.h} className="tour__dim" mask="url(#tour-hole)" />
        {hole && ready && (
          <motion.rect
            className="tour__ring"
            initial={false}
            animate={{ x: hole.x, y: hole.y, width: hole.w, height: hole.h }}
            transition={{ type: 'spring', stiffness: 520, damping: 44 }}
            rx={14}
          />
        )}
      </svg>

      <motion.div
        ref={cardRef}
        className={`tour__card ${mobile ? 'is-sheet' : ''}`}
        role="dialog"
        aria-label={`Guided tour, step ${tour.step + 1} of ${STEPS.length}`}
        initial={false}
        animate={mobile ? { opacity: ready ? 1 : 0.9 } : { left: pos.left, top: pos.top, opacity: ready ? 1 : 0.9 }}
        transition={{ type: 'spring', stiffness: 420, damping: 38 }}
      >
        <div className="tour__top">
          <span className="tour__count mono">
            {String(tour.step + 1).padStart(2, '0')} / {STEPS.length}
          </span>
          <button className="tour__x" onClick={end} aria-label="Close tour">
            <Icon name="x" size={15} />
          </button>
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={step.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }}>
            <h3 className="tour__title">{step.title}</h3>
            <p className="tour__body">{step.body}</p>
            {step.hint && (
              <p className="tour__hint">
                <Icon name="target" size={14} />
                {step.hint}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="tour__bar" aria-hidden>
          <i style={{ width: `${((tour.step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <div className="tour__nav">
          <button className="tour__back" onClick={back} disabled={tour.step === 0}>
            <Icon name="back" size={14} /> Back
          </button>
          <span className="tour__keys mono">← →</span>
          <button ref={nextRef} className="tour__next" onClick={next} disabled={!ready && !last}>
            {tour.step === 0 ? 'Start' : last ? 'Finish' : step.id === 'submit' ? 'Submit & next' : 'Next'}
            {!last && <Icon name="arrow" size={14} />}
          </button>
        </div>
      </motion.div>
    </div>,
    document.body,
  )
}

/* ── one-time invitation ────────────────────────────── */
export function TourInvite() {
  const seen = useStore((s) => s.tourSeen)
  const on = useStore((s) => s.tour.on)
  const start = useStore((s) => s.startTour)
  const dismiss = useStore((s) => s.markTourSeen)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (seen) return
    const t = setTimeout(() => setShow(true), 1400)
    return () => clearTimeout(t)
  }, [seen])
  return (
    <AnimatePresence>
      {show && !seen && !on && (
        <motion.div
          className="invite"
          role="dialog"
          aria-label="Guided tour"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          <div className="invite__mark" aria-hidden>
            <Icon name="play" fill="currentColor" size={18} />
          </div>
          <div className="invite__text">
            <b>New to Keyline?</b>
            <span>Take the 3-minute guided tour. It clicks through everything for you.</span>
            <div className="invite__btns">
              <button className="btn btn--primary btn--sm" onClick={() => start(0)}>
                Start the tour
              </button>
              <button className="btn btn--ghost btn--sm" onClick={dismiss}>
                Not now
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ── sidebar launcher ───────────────────────────────── */
export function TourLauncher() {
  const tour = useStore((s) => s.tour)
  const start = useStore((s) => s.startTour)
  const resumable = !tour.on && tour.step > 0 && tour.step < STEPS.length - 1
  return (
    <div className="launch">
      <button className="launch__btn" onClick={() => start(resumable ? tour.step : 0)}>
        <span className="launch__icon">
          <Icon name="play" fill="currentColor" size={14} />
        </span>
        <span className="launch__text">
          <b>{resumable ? 'Resume the tour' : 'Take the guided tour'}</b>
          <span>{resumable ? `Step ${tour.step + 1} of ${STEPS.length}` : `${STEPS.length} steps · about 3 min`}</span>
        </span>
      </button>
      {resumable && (
        <button className="launch__restart" onClick={() => start(0)} aria-label="Restart tour from the beginning" title="Restart from the beginning">
          <Icon name="reset" size={14} />
        </button>
      )}
    </div>
  )
}

/** global "?" key opens help for the current page */
export function useHelpKey() {
  const openHelp = useStore((s) => s.openHelp)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey) return
      if (e.key === '?') {
        e.preventDefault()
        openHelp()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [openHelp])
}
