import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { getAll, getSettings, onAfterSync } from './store'
import { addDays, daysBetween, fmtDate, parseISO, today } from './util'

export const isNative = () => Capacitor.isNativePlatform()

export async function askNotificationPermission(): Promise<boolean> {
  if (isNative()) {
    const r = await LocalNotifications.requestPermissions()
    return r.display === 'granted'
  }
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

function hashId(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h) % 2000000000
}

export interface Alert { key: string; title: string; body: string; when: Date }

export function buildAlerts(): Alert[] {
  const s = getSettings()
  const clients = new Map(getAll('clients').map((c) => [c.id, c]))
  const out: Alert[] = []
  const days = [...new Set(s.notifyDays)].sort((a, b) => b - a)
  for (const d of getAll('deadlines')) {
    if (d.done) continue
    const c = clients.get(d.clientId)
    for (const n of days) {
      const day = addDays(d.due, -n)
      if (day < today()) continue
      const when = parseISO(day)
      when.setHours(9, 0, 0, 0)
      out.push({
        key: `${d.id}:${n}`,
        title: n === 0 ? 'Scadenza oggi' : `Scadenza tra ${n} giorni`,
        body: `${c?.name || 'Cliente'} · ${d.title} · ${fmtDate(d.due)}`,
        when,
      })
    }
  }
  for (const i of getAll('interventions')) {
    if (i.status !== 'programmato' || !i.date) continue
    const c = clients.get(i.clientId)
    const when = parseISO(addDays(i.date, -1))
    when.setHours(18, 0, 0, 0)
    if (when.getTime() < Date.now()) continue
    out.push({
      key: `i:${i.id}`,
      title: 'Intervento domani',
      body: `${c?.name || 'Cliente'}${i.timeStart ? ' · ore ' + i.timeStart : ''}`,
      when,
    })
  }
  return out.sort((a, b) => a.when.getTime() - b.when.getTime())
}

let last = ''
export async function rescheduleNotifications() {
  const alerts = buildAlerts().slice(0, 200)
  const sig = alerts.map((a) => a.key + a.when.getTime()).join('|')
  if (sig === last) return
  last = sig
  if (!isNative()) return
  try {
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') return
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications })
    if (!alerts.length) return
    await LocalNotifications.schedule({
      notifications: alerts.map((a) => ({
        id: hashId(a.key), title: a.title, body: a.body, schedule: { at: a.when, allowWhileIdle: true },
      })),
    })
  } catch { /* ignore */ }
}

// Sul web: avviso all'apertura per le scadenze che cadono nei giorni impostati
export function webDueToday(): Alert[] {
  const t = today()
  return buildAlerts().filter((a) => daysBetween(t, a.when.toISOString().slice(0, 10)) <= 0)
}

export function startNotifications() {
  onAfterSync(() => { void rescheduleNotifications() })
  void rescheduleNotifications()
}
