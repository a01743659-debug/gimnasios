// Piezas de interfaz compartidas. Colores y tamaños: docs/diseno.md, "Guía visual".
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { GROUP_LABEL, type Group } from '../lib/types'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-brand/50',
  secondary: 'bg-white text-ink border border-line hover:bg-slate-50 disabled:text-muted',
  danger: 'bg-red-700 text-white hover:bg-red-800 disabled:bg-red-700/50',
  ghost: 'text-brand-dark hover:bg-brand-soft disabled:text-muted',
}

export function Button({ variant = 'primary', busy, className = '', children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`min-h-11 px-4 rounded-xl font-semibold text-[15px] [overflow-wrap:normal] transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${VARIANT[variant]} ${className}`}
    >
      {busy ? 'Un momento…' : children}
    </button>
  )
}

export function Field({ label, hint, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input
        id={id}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-help` : undefined}
        className={`min-h-11 px-3 rounded-xl border bg-white text-[16px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${error ? 'border-red-700' : 'border-line'}`}
      />
      {(error || hint) && (
        <p id={`${id}-help`} className={`text-[13px] ${error ? 'text-red-800' : 'text-muted'}`}>{error ?? hint}</p>
      )}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white border border-line rounded-2xl p-4 ${className}`}>{children}</div>
}

const PILL = {
  ok: 'text-green-800 bg-green-100',
  warn: 'text-amber-800 bg-amber-100',
  error: 'text-red-800 bg-red-100',
  neutral: 'text-muted bg-slate-100',
}
export function Pill({ tone = 'neutral', children }: { tone?: keyof typeof PILL; children: ReactNode }) {
  return <span className={`inline-flex items-center text-[13px] font-semibold px-2.5 py-1 rounded-full ${PILL[tone]}`}>{children}</span>
}

const GROUP_STYLE: Record<Group, string> = {
  A: 'text-[#1E40AF] bg-[#DBEAFE]',
  B: 'text-[#9A3412] bg-[#FFEDD5]',
  C: 'text-[#5B21B6] bg-[#EDE9FE]',
}
export function GroupPill({ group }: { group: Group }) {
  return <span className={`inline-flex text-[13px] font-semibold px-2.5 py-1 rounded-full ${GROUP_STYLE[group]}`}>Grupo {group} · {GROUP_LABEL[group]}</span>
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'ok' | 'warn' | 'info'; children: ReactNode }) {
  const style = { error: 'bg-red-50 text-red-900 border-red-200', ok: 'bg-green-50 text-green-900 border-green-200', warn: 'bg-amber-50 text-amber-900 border-amber-200', info: 'bg-slate-50 text-ink border-line' }[tone]
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`border rounded-xl px-3 py-2.5 text-[15px] ${style}`}>{children}</div>
}

export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div role="status" className="p-6 flex flex-col gap-3 animate-pulse" aria-label={label}>
      <div className="h-6 w-1/2 bg-slate-200 rounded" />
      <div className="h-20 bg-slate-200 rounded-2xl" />
      <div className="h-20 bg-slate-200 rounded-2xl" />
      <span className="text-muted text-sm">{label}</span>
    </div>
  )
}

export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="p-6 flex flex-col items-start gap-3">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="text-muted">{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Reintentar</Button>}
    </div>
  )
}

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="p-6 flex flex-col items-start gap-2 border border-dashed border-line rounded-2xl bg-white">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <p className="text-muted">{message}</p>
      {action}
    </div>
  )
}

/** Código grande con botón de copiar. */
export function CodeBox({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <code aria-label={label ?? 'Código'} className="font-mono text-lg font-bold tracking-wider bg-slate-100 rounded-lg px-3 py-2 select-all">{code}</code>
      <Button variant="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sin permiso: queda seleccionable */ }
      }}>{copied ? 'Copiado ✓' : 'Copiar'}</Button>
    </div>
  )
}

/** Confirmación para acciones que quitan o borran. Siempre con botón rojo. */
export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel, busy }:
  { open: boolean; title: string; message: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && open && !d.open && typeof d.showModal === 'function') d.showModal()
  }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} open={typeof HTMLDialogElement.prototype.showModal !== 'function' ? true : undefined}
      onCancel={(e) => { e.preventDefault(); onCancel() }}
      aria-labelledby="confirm-title" className="m-auto rounded-2xl p-5 max-w-sm w-[calc(100%-2rem)] backdrop:bg-black/40">
      <h2 id="confirm-title" className="font-display text-xl font-bold mb-2">{title}</h2>
      <p className="text-muted mb-5">{message}</p>
      <div className="flex gap-2 justify-end">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button variant="danger" busy={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </dialog>
  )
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="font-display text-3xl font-bold leading-tight">{children}</h1>
      {sub && <p className="text-muted mt-1">{sub}</p>}
    </header>
  )
}

/** Ventana encima de la página (para elegir qué copiar, etc.). */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (d && open && !d.open && typeof d.showModal === 'function') d.showModal()
  }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} open={typeof HTMLDialogElement.prototype.showModal !== 'function' ? true : undefined}
      onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby={titleId}
      className="m-auto rounded-2xl p-5 max-w-md w-[calc(100%-2rem)] backdrop:bg-black/40">
      <div className="flex justify-between items-center gap-3 mb-4">
        <h2 id={titleId} className="font-display text-xl font-bold">{title}</h2>
        <Button variant="ghost" onClick={onClose}>Cerrar</Button>
      </div>
      {children}
    </dialog>
  )
}

/** Lista desplegable con etiqueta, del mismo estilo que Field. */
export function Select({ label, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <select id={id} {...rest} className="min-h-11 w-full min-w-0 px-3 rounded-xl border border-line bg-white text-[16px]">{children}</select>
    </div>
  )
}
