import type { Boiler, Client, Intervention, Line, Settings } from './types'

export const uid = (): string =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto
    ? globalThis.crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10))

export const today = (): string => toISO(new Date())

export function toISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addMonths(iso: string, months: number): string {
  const d = parseISO(iso)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return toISO(d)
}

export function addDays(iso: string, days: number): string {
  const d = parseISO(iso)
  d.setDate(d.getDate() + days)
  return toISO(d)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000)
}

export function fmtDate(iso?: string): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export const eur = (n: number): string =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n || 0)

export const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'))
  return isFinite(n) ? n : 0
}

export function lineTotal(l: Line): number {
  return num(l.qty) * num(l.price)
}

export function interventionTotals(i: Intervention, vat: number) {
  const labor = num(i.hours) * num(i.rate)
  const travel = num(i.travel)
  const parts = (i.lines || []).reduce((s, l) => s + lineTotal(l), 0)
  const net = labor + travel + parts
  const iva = net * (num(vat) / 100)
  return { labor, travel, parts, net, iva, total: net + iva }
}

export function addressOf(c: Client | undefined, b?: Boiler | undefined): string {
  const address = b?.address || c?.address || ''
  const cap = b?.address ? b.cap : c?.cap
  const city = b?.address ? b.city : c?.city
  return [address, [cap, city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
}

export function boilerName(b?: Boiler): string {
  if (!b) return '—'
  return [b.label || b.brand, b.model].filter(Boolean).join(' ') || 'Caldaia'
}

export function mapsLink(address: string): string {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(address)
}

export function mapsRoute(addresses: string[]): string {
  if (addresses.length === 0) return ''
  if (addresses.length === 1) return mapsLink(addresses[0])
  const dest = addresses[addresses.length - 1]
  const way = addresses.slice(0, -1).join('|')
  return (
    'https://www.google.com/maps/dir/?api=1&destination=' +
    encodeURIComponent(dest) +
    '&waypoints=' +
    encodeURIComponent(way)
  )
}

export function phoneDigits(p: string): string {
  let d = (p || '').replace(/[^\d+]/g, '')
  if (d.startsWith('00')) d = '+' + d.slice(2)
  if (!d.startsWith('+')) d = '+39' + d
  return d.replace('+', '')
}

export function reminderText(s: Settings | undefined, client: Client, due: string, what: string): string {
  const company = s?.name || 'A.V. SYSTEM s.r.l.'
  return (
    `Buongiorno ${client.name},\n` +
    `la contattiamo da ${company}: ${what} risulta in scadenza il ${fmtDate(due)}.\n` +
    `Può rispondere a questo messaggio per fissare un appuntamento.\n` +
    `${s?.phone ? 'Tel. ' + s.phone + '\n' : ''}Grazie e cordiali saluti.`
  )
}

export const KIND_ORDER = ['controllo', 'bollino', 'contratto', 'altro'] as const
export const DEADLINE_LABEL: Record<string, string> = {
  controllo: 'Controllo / manutenzione',
  bollino: 'Bollino / rapporto',
  contratto: 'Scadenza contratto',
  altro: 'Altro',
}

export function dueStatus(due: string): 'scaduta' | 'oggi' | 'prossima' | 'futura' {
  const d = daysBetween(today(), due)
  if (d < 0) return 'scaduta'
  if (d === 0) return 'oggi'
  if (d <= 30) return 'prossima'
  return 'futura'
}

export function dueLabel(due: string): string {
  const d = daysBetween(today(), due)
  if (d < 0) return `scaduta da ${-d} g`
  if (d === 0) return 'scade oggi'
  if (d === 1) return 'scade domani'
  return `tra ${d} g`
}

// Rendimento di combustione col metodo delle perdite al camino (formula di Siegert)
export function siegert(fuel: string, tFumi: number, tAria: number, o2: number): { eff: number; co2max: number } | null {
  const k: Record<string, [number, number, number]> = {
    metano: [0.66, 0.009, 11.9],
    gpl: [0.63, 0.008, 13.7],
    gasolio: [0.68, 0.007, 15.4],
  }
  const c = k[fuel]
  if (!c || o2 >= 21) return null
  const qa = (tFumi - tAria) * (c[0] / (21 - o2) + c[1])
  return { eff: Math.round((100 - qa) * 10) / 10, co2max: c[2] }
}

export function coCorrected(co: number, o2: number): number {
  if (o2 >= 21) return co
  return Math.round((co * 21) / (21 - o2))
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function safeName(s: string): string {
  return s.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim() || 'documento'
}

export async function compressImage(file: File, max = 1280, quality = 0.72): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const ratio = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * ratio)
  const h = Math.round(bmp.height * ratio)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('img'))), 'image/jpeg', quality))
}

export const blobToDataURL = (b: Blob): Promise<string> =>
  new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

export async function dataURLToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob()
}
