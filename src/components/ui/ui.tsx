import { motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'
import { HelpButton } from '../guide/Guide'
import './ui.css'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'ok' | 'quiet'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconName
  iconRight?: IconName
}

export function Button({ variant = 'secondary', size = 'md', icon, iconRight, className, children, ...rest }: BtnProps) {
  return (
    <button className={`btn btn--${variant} btn--${size} ${className ?? ''}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children && <span>{children}</span>}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 14 : 16} />}
    </button>
  )
}

export function Chip({ tone = 'ink', children, dot = true }: { tone?: 'ok' | 'cyan' | 'near' | 'ink' | 'muted' | 'urgent' | 'magenta'; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`chip chip--${tone}`}>
      {dot && <i />}
      {children}
    </span>
  )
}

export function SampleTag({ title = 'Sample data — replace it with your own figures in Configuration' }: { title?: string }) {
  return (
    <span className="sample" title={title}>
      Sample
    </span>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="eyebrow">{children}</div>
}

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow?: ReactNode; title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="ph">
      <div className="ph__text">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <div className="ph__titlerow">
          <h1 className="ph__title">{title}</h1>
          <HelpButton />
        </div>
        {desc && <p className="ph__desc">{desc}</p>}
      </div>
      {actions && <div className="ph__actions">{actions}</div>}
    </header>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  label?: string
}) {
  const id = useId()
  return (
    <div className={`seg seg--${size}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} className={`seg__opt ${on ? 'is-on' : ''}`} onClick={() => onChange(o.value)}>
            {on && <motion.span layoutId={`seg-${id}`} className="seg__thumb" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
            <span className="seg__label">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** number input with a draggable label ("scrub") — drag the label sideways to change the value */
export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 100000,
  step = 1,
  suffix,
  highlight,
  hint,
  id: idProp,
  wide,
  whole,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
  highlight?: 'near' | 'ok' | null
  hint?: ReactNode
  id?: string
  wide?: boolean
  /** whole numbers only, e.g. sizes in mm */
  whole?: boolean
}) {
  const auto = useId()
  const id = idProp ?? auto
  const [text, setText] = useState(String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(String(value))
  }, [value])
  const clamp = (v: number) => Math.max(min, Math.min(max, whole ? Math.round(v) : v))
  const scrub = useRef<{ x: number; v: number } | null>(null)
  return (
    <div className={`nf ${highlight ? `nf--${highlight}` : ''} ${wide ? 'nf--wide' : ''}`}>
      <label
        htmlFor={id}
        className="nf__label"
        onPointerDown={(e) => {
          scrub.current = { x: e.clientX, v: value }
          ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!scrub.current) return
          const d = Math.round((e.clientX - scrub.current.x) / 3) * step
          onChange(clamp(scrub.current.v + d))
        }}
        onPointerUp={() => (scrub.current = null)}
        title="Drag sideways to adjust"
      >
        {label}
      </label>
      <div className="nf__box">
        <input
          id={id}
          className="nf__input mono num"
          inputMode="numeric"
          value={text}
          onFocus={() => (focused.current = true)}
          onBlur={() => {
            focused.current = false
            const n = Number(text.replace(/[^\d.]/g, ''))
            const v = Number.isFinite(n) && text.trim() !== '' ? clamp(n) : value
            setText(String(v))
            onChange(v)
          }}
          onChange={(e) => {
            setText(e.target.value)
            const n = Number(e.target.value.replace(/[^\d.]/g, ''))
            if (Number.isFinite(n) && e.target.value.trim() !== '' && n >= min && n <= max) onChange(whole ? Math.round(n) : n)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)
              const v = clamp(value + d)
              setText(String(v))
              onChange(v)
            }
          }}
        />
        {suffix && <span className="nf__suffix">{suffix}</span>}
      </div>
      {hint && <div className="nf__hint">{hint}</div>}
    </div>
  )
}

export function OptionPills({
  label,
  value,
  options,
  onChange,
  highlight,
  hint,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
  highlight?: boolean
  hint?: ReactNode
}) {
  return (
    <div className={`op ${highlight ? 'op--near' : ''}`}>
      <div className="op__label">{label}</div>
      <div className="op__row" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={o === value} className={`op__pill ${o === value ? 'is-on' : ''}`} onClick={() => onChange(o)}>
            {o}
          </button>
        ))}
      </div>
      {hint && <div className="op__hint">{hint}</div>}
    </div>
  )
}

export function Drawer({ open, onClose, children, width = 560, label }: { open: boolean; onClose: () => void; children: ReactNode; width?: number; label: string }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="drawer" role="dialog" aria-modal="true" aria-label={label}>
      <motion.div className="drawer__scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        className="drawer__panel"
        style={{ width: `min(${width}px, 100vw)` }}
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
      >
        <button className="drawer__close" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
        {children}
      </motion.div>
    </div>,
    document.body,
  )
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat__label">{label}</div>
      <div className="stat__value">{value}</div>
      {sub && <div className="stat__sub">{sub}</div>}
    </div>
  )
}

export function Avatar({ text, tone }: { text: string; tone?: string }) {
  return (
    <span className="avatar" style={tone ? ({ '--av': tone } as React.CSSProperties) : undefined}>
      {text}
    </span>
  )
}
