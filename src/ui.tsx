import { useEffect, useState, type ReactNode } from 'react'
import { photoUrl } from './lib/store'

// ---------- router ----------
export function useHash(): string {
  const [h, setH] = useState(() => location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}
export const go = (p: string) => { location.hash = p }
export const back = () => { if (history.length > 1) history.back(); else go('/') }

export function Link({ to, children, className, onClick, style }: { to: string; children: ReactNode; className?: string; onClick?: () => void; style?: React.CSSProperties }) {
  return <a href={'#' + to} className={className} onClick={onClick} style={style}>{children}</a>
}

export function parseRoute(h: string): { parts: string[]; query: URLSearchParams } {
  const [path, q] = h.split('?')
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(q || '') }
}

// ---------- icone ----------
const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  users: 'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 20v-2a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M8 17h6a4 4 0 0 0 0-8h-4a3 3 0 0 1 0-6h5',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  chat: 'M4 5h16v11H9l-5 4z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  check: 'M5 12l5 5 9-10',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  menu: 'M4 7h16M4 12h16M4 17h16',
  nav: 'M12 2l7 19-7-4-7 4z',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 1 2 2 3 2-.5-3-.5-4 0-6',
  back: 'M15 5l-7 7 7 7',
  pdf: 'M6 3h9l4 4v14H6zM14 3v5h5M8 16h2a1.5 1.5 0 0 0 0-3H8zM13 13v4M16 13h-2v4',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z',
  euro: 'M18 6a7 7 0 1 0 0 12M4 10h9M4 14h9',
  close: 'M6 6l12 12M18 6L6 18',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
}
export function Icon({ n, s = 18 }: { n: string; s?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[n] || ''} />
    </svg>
  )
}

// ---------- componenti ----------
export function Field({ label, children, cls = 'c2' }: { label: string; children: ReactNode; cls?: string }) {
  return (
    <label className={'field ' + cls}>
      <span>{label}</span>
      {children}
    </label>
  )
}

export function TextIn({ label, value, onChange, cls = 'c2', type = 'text', placeholder, inputMode, step }: {
  label: string; value: string | number | null | undefined; onChange: (v: string) => void; cls?: string; type?: string; placeholder?: string
  inputMode?: 'numeric' | 'decimal' | 'tel' | 'email' | 'text'; step?: string
}) {
  return (
    <Field label={label} cls={cls}>
      <input type={type} value={value ?? ''} placeholder={placeholder} inputMode={inputMode} step={step} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

export function NumIn({ label, value, onChange, cls = 'c2', step = 'any', unit }: {
  label: string; value: number | null; onChange: (v: number | null) => void; cls?: string; step?: string; unit?: string
}) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} cls={cls}>
      <input type="number" inputMode="decimal" step={step} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : parseFloat(e.target.value))} />
    </Field>
  )
}

export function Select<T extends string>({ label, value, onChange, options, cls = 'c2' }: {
  label: string; value: T; onChange: (v: T) => void; options: Array<[T, string]>; cls?: string
}) {
  return (
    <Field label={label} cls={cls}>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  )
}

export function Area({ label, value, onChange, cls = 'c6' }: { label: string; value: string; onChange: (v: string) => void; cls?: string }) {
  return (
    <Field label={label} cls={cls}>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<[T, string]> }) {
  return (
    <div className="tabs">
      {items.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  )
}

export function Head({ title, sub, children, onBack }: { title: string; sub?: ReactNode; children?: ReactNode; onBack?: boolean }) {
  return (
    <div className="head">
      <div>
        {onBack && <button className="btn ghost sm" style={{ marginLeft: -10, marginBottom: 4 }} onClick={back}><Icon n="back" s={16} /> Indietro</button>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="row">{children}</div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

let toastSet: ((m: string) => void) | null = null
export function toast(m: string) { toastSet?.(m) }
export function Toaster() {
  const [m, setM] = useState('')
  useEffect(() => { toastSet = (x) => { setM(x); setTimeout(() => setM(''), 3200) }; return () => { toastSet = null } }, [])
  return m ? <div className="toast">{m}</div> : null
}

export function PhotoThumb({ path }: { path: string }) {
  const [u, setU] = useState('')
  useEffect(() => { let ok = true; photoUrl(path).then((x) => ok && setU(x)); return () => { ok = false } }, [path])
  return u ? <img src={u} alt="" /> : <img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" />
}
