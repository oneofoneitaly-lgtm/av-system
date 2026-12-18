import { useSyncExternalStore } from 'react'
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type {
  Boiler, Client, Contract, Deadline, Intervention, Part, Profile, Role, Settings, TableName,
} from './types'
import { TABLES } from './types'
import { blobToDataURL, dataURLToBlob, today, uid, addDays, daysBetween } from './util'

export interface TableMap {
  clients: Client
  boilers: Boiler
  interventions: Intervention
  deadlines: Deadline
  parts: Part
  contracts: Contract
  settings: Settings
}

interface OutItem { table: TableName; id: string; doc: unknown; deleted: boolean }
interface Persisted {
  data: Record<TableName, Record<string, unknown>>
  cursors: Record<TableName, string>
  outbox: Record<string, OutItem>
}

export interface Status {
  mode: 'loading' | 'unconfigured' | 'local' | 'remote'
  auth: 'loading' | 'out' | 'in'
  online: boolean
  syncing: boolean
  pending: number
  lastSync: string
  error: string
  profile: Profile | null
}

const emptyData = () => Object.fromEntries(TABLES.map((t) => [t, {}])) as Persisted['data']
const emptyCursors = () => Object.fromEntries(TABLES.map((t) => [t, ''])) as Persisted['cursors']

let state: Persisted = { data: emptyData(), cursors: emptyCursors(), outbox: {} }
let photoQ: Record<string, string> = {}
let sb: SupabaseClient | null = null
let session: Session | null = null
let status: Status = {
  mode: 'loading', auth: 'loading', online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false, pending: 0, lastSync: '', error: '', profile: null,
}
let profiles: Profile[] = []

const versions: Record<string, number> = Object.fromEntries(TABLES.map((t) => [t, 0]))
const arrCache: Record<string, { v: number; arr: unknown[] }> = {}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

function setStatus(p: Partial<Status>) {
  status = { ...status, ...p }
  emit()
}

// ---------- configurazione ----------
export function getConfig(): { url: string; key: string } | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string) || localStorage.getItem('avs_url') || ''
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || localStorage.getItem('avs_key') || ''
  return url && key ? { url, key } : null
}
export function saveConfig(url: string, key: string) {
  localStorage.setItem('avs_url', url.trim())
  localStorage.setItem('avs_key', key.trim())
  localStorage.removeItem('avs_local')
  location.reload()
}
export function useLocalMode() {
  localStorage.setItem('avs_local', '1')
  location.reload()
}
export function resetConfig() {
  localStorage.removeItem('avs_url')
  localStorage.removeItem('avs_key')
  localStorage.removeItem('avs_local')
  location.reload()
}

// ---------- persistenza ----------
let saveTimer: number | undefined
function persist() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    idbSet('avs_state', state).catch(() => {})
    idbSet('avs_photoq', photoQ).catch(() => {})
  }, 250)
}
const bump = (t: TableName) => { versions[t]++; }
const pendingCount = () => Object.keys(state.outbox).length + Object.keys(photoQ).filter((k) => photoPending.has(k)).length
const photoPending = new Set<string>()

// ---------- API dati ----------
export function useTable<K extends TableName>(t: K): TableMap[K][] {
  return useSyncExternalStore(subscribe, () => getAll(t)) as TableMap[K][]
}
export function getAll<K extends TableName>(t: K): TableMap[K][] {
  const c = arrCache[t]
  if (c && c.v === versions[t]) return c.arr as TableMap[K][]
  const arr = Object.values(state.data[t])
  arrCache[t] = { v: versions[t], arr }
  return arr as TableMap[K][]
}
export function getOne<K extends TableName>(t: K, id: string | undefined): TableMap[K] | undefined {
  if (!id) return undefined
  return state.data[t][id] as TableMap[K] | undefined
}
export function put<K extends TableName>(t: K, doc: TableMap[K]) {
  const d = doc as unknown as { id: string }
  ;(state.data[t] as Record<string, unknown>)[d.id] = doc
  if (status.mode === 'remote') state.outbox[`${t}:${d.id}`] = { table: t, id: d.id, doc, deleted: false }
  bump(t)
  persist()
  setStatus({ pending: pendingCount() })
  scheduleSync()
}
export function remove(t: TableName, id: string) {
  delete state.data[t][id]
  if (status.mode === 'remote') state.outbox[`${t}:${id}`] = { table: t, id, doc: {}, deleted: true }
  bump(t)
  persist()
  setStatus({ pending: pendingCount() })
  scheduleSync()
}
export function useStatus(): Status {
  return useSyncExternalStore(subscribe, () => status)
}
export function useProfiles(): Profile[] {
  return useSyncExternalStore(subscribe, () => profiles)
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main', name: 'A.V. SYSTEM s.r.l.', address: '', city: '', cap: '', piva: '', cf: '',
  phone: '', email: '', pec: '', rea: '', notifyDays: [60, 30, 7, 0], vat: 22, hourlyRate: 40, travel: 0, lastBackup: '',
}
export function useSettings(): Settings {
  const all = useTable('settings')
  const s = all.find((x) => x.id === 'main')
  return { ...DEFAULT_SETTINGS, ...(s || {}) }
}
export function getSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...((state.data.settings['main'] as Settings) || {}) }
}

export function canDo(role: Role | undefined, what: 'delete' | 'money' | 'settings' | 'contracts' | 'users' | 'stock'): boolean {
  if (!role) return false
  if (role === 'admin') return true
  if (role === 'segreteria') return what !== 'users'
  return false
}

// ---------- sincronizzazione ----------
let syncTimer: number | undefined
function scheduleSync() {
  clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => { void sync() }, 600)
}

type Row = { id: string; data: unknown; deleted: boolean; updated_at: string }

function applyRow(t: TableName, r: Row) {
  if (state.outbox[`${t}:${r.id}`]) return
  if (r.deleted) delete state.data[t][r.id]
  else state.data[t][r.id] = { ...(r.data as object), id: r.id }
  bump(t)
}

export async function sync() {
  if (!sb || !session || status.syncing || !navigator.onLine) return
  setStatus({ syncing: true, error: '' })
  try {
    for (const [key, o] of Object.entries(state.outbox)) {
      const { error } = await sb.from(o.table).upsert({ id: o.id, data: o.doc, deleted: o.deleted })
      if (error) {
        if (error.code === '42501') {
          // permesso negato dal database: scarta la modifica locale
          delete state.outbox[key]
          setStatus({ error: 'Una modifica non è consentita dal tuo ruolo ed è stata annullata.' })
          state.cursors[o.table] = ''
          continue
        }
        throw error
      }
      if (state.outbox[key] === o) delete state.outbox[key]
    }
    for (const path of Object.keys(photoQ)) {
      if (!photoPending.has(path)) continue
      const blob = await dataURLToBlob(photoQ[path])
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
      photoPending.delete(path)
      delete photoQ[path]
    }
    for (const t of TABLES) {
      for (;;) {
        let q = sb.from(t).select('id,data,deleted,updated_at').order('updated_at', { ascending: true }).limit(1000)
        if (state.cursors[t]) q = q.gt('updated_at', state.cursors[t])
        const { data, error } = await q
        if (error) throw error
        if (!data || data.length === 0) break
        for (const r of data as Row[]) applyRow(t, r)
        state.cursors[t] = (data[data.length - 1] as Row).updated_at
        if (data.length < 1000) break
      }
    }
    persist()
    setStatus({ syncing: false, lastSync: new Date().toISOString(), pending: pendingCount() })
    void afterSync()
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message || 'Errore di sincronizzazione'
    setStatus({ syncing: false, error: navigator.onLine ? msg : '', pending: pendingCount() })
  }
}

const afterSyncHooks: Array<() => void> = []
export function onAfterSync(fn: () => void) { afterSyncHooks.push(fn) }
async function afterSync() { afterSyncHooks.forEach((f) => { try { f() } catch { /* */ } }) }

async function loadProfile() {
  if (!sb || !session) return
  const { data } = await sb.from('profiles').select('*')
  if (data) {
    profiles = data as Profile[]
    const me = profiles.find((p) => p.id === session!.user.id)
    setStatus({ profile: me || { id: session.user.id, email: session.user.email || '', full_name: session.user.email || '', role: 'tecnico' } })
    try { localStorage.setItem('avs_profile', JSON.stringify(me)) } catch { /* */ }
  }
}

export async function setUserRole(id: string, role: Role) {
  if (!sb) return
  await sb.from('profiles').update({ role }).eq('id', id)
  await loadProfile()
}

// ---------- autenticazione ----------
export async function signIn(email: string, password: string): Promise<string> {
  if (!sb) return 'Backend non configurato'
  const { error } = await sb.auth.signInWithPassword({ email, password })
  return error ? (error.message.includes('Invalid login') ? 'Email o password errate' : error.message) : ''
}
export async function signOut() {
  if (sb) await sb.auth.signOut()
  state = { data: emptyData(), cursors: emptyCursors(), outbox: {} }
  photoQ = {}
  TABLES.forEach(bump)
  await idbSet('avs_state', state)
  await idbSet('avs_photoq', photoQ)
  setStatus({ auth: 'out', profile: null })
}

// ---------- foto ----------
const urlCache = new Map<string, Promise<string>>()
export async function addPhoto(blob: Blob): Promise<string> {
  const path = `${today().slice(0, 4)}/${uid()}.jpg`
  photoQ[path] = await blobToDataURL(blob)
  if (status.mode === 'remote') photoPending.add(path)
  persist()
  setStatus({ pending: pendingCount() })
  scheduleSync()
  return path
}
export async function photoUrl(path: string): Promise<string> {
  if (photoQ[path]) return photoQ[path]
  if (!sb) return ''
  let p = urlCache.get(path)
  if (!p) {
    p = sb.storage.from('photos').createSignedUrl(path, 3600).then(({ data }) => data?.signedUrl || '')
    urlCache.set(path, p)
    p.then((u) => { if (!u) urlCache.delete(path) }).catch(() => urlCache.delete(path))
  }
  return p.catch(() => '')
}

// ---------- backup ----------
export function makeBackup() {
  return { app: 'av-system', version: 1, createdAt: new Date().toISOString(), data: JSON.parse(JSON.stringify(state.data)) }
}
export function restoreBackup(obj: { data?: Record<string, Record<string, unknown>> }): number {
  let n = 0
  if (!obj || !obj.data) throw new Error('File di backup non valido')
  for (const t of TABLES) {
    const rows = obj.data[t]
    if (!rows) continue
    for (const doc of Object.values(rows)) {
      put(t, doc as never)
      n++
    }
  }
  return n
}
async function autoBackup() {
  if (!sb || status.profile?.role === 'tecnico' || !navigator.onLine) return
  const s = getSettings()
  if (s.lastBackup && daysBetween(s.lastBackup.slice(0, 10), today()) < 7) return
  const name = `backup-${today()}.json`
  const blob = new Blob([JSON.stringify(makeBackup())], { type: 'application/json' })
  const { error } = await sb.storage.from('backups').upload(name, blob, { upsert: true, contentType: 'application/json' })
  if (error) return
  put('settings', { ...s, lastBackup: new Date().toISOString() })
  const { data } = await sb.storage.from('backups').list('', { limit: 100, sortBy: { column: 'name', order: 'asc' } })
  if (data && data.length > 12) {
    const old = data.slice(0, data.length - 12).map((f) => f.name)
    await sb.storage.from('backups').remove(old)
  }
}

// ---------- scadenze automatiche ----------
export function ensureDeadline(boiler: Boiler, due: string) {
  const open = getAll('deadlines').filter((d) => d.boilerId === boiler.id && d.kind === 'controllo' && !d.done)
  if (open.length) {
    put('deadlines', { ...open[0], due })
    return
  }
  put('deadlines', {
    id: uid(), clientId: boiler.clientId, boilerId: boiler.id, contractId: '', kind: 'controllo',
    title: 'Controllo / manutenzione annuale', due, done: false, doneDate: '', contactedAt: '',
  })
}
export function closeBoilerDeadline(boiler: Boiler, doneDate: string) {
  for (const d of getAll('deadlines').filter((x) => x.boilerId === boiler.id && x.kind === 'controllo' && !x.done)) {
    put('deadlines', { ...d, done: true, doneDate })
  }
}
export function applyStock(i: Intervention): Intervention {
  if (i.stockApplied) return i
  for (const l of i.lines || []) {
    if (!l.partId) continue
    const p = getOne('parts', l.partId)
    if (p) put('parts', { ...p, qty: Math.round((p.qty - l.qty) * 100) / 100 })
  }
  return { ...i, stockApplied: true }
}
export function nextReportNumber(date: string): string {
  const y = date.slice(0, 4)
  const used = getAll('interventions')
    .map((i) => i.number)
    .filter((n) => n && n.startsWith(y + '/'))
    .map((n) => parseInt(n.split('/')[1], 10) || 0)
  return `${y}/${String((used.length ? Math.max(...used) : 0) + 1).padStart(3, '0')}`
}
export function addDaysFromToday(n: number) { return addDays(today(), n) }

// ---------- avvio ----------
let started = false
export async function init() {
  if (started) return
  started = true
  window.addEventListener('online', () => { setStatus({ online: true }); void sync() })
  window.addEventListener('offline', () => setStatus({ online: false }))

  const saved = (await idbGet('avs_state')) as Persisted | undefined
  if (saved) {
    state = {
      data: { ...emptyData(), ...saved.data },
      cursors: { ...emptyCursors(), ...saved.cursors },
      outbox: saved.outbox || {},
    }
  }
  photoQ = ((await idbGet('avs_photoq')) as Record<string, string>) || {}
  for (const k of Object.keys(photoQ)) if (status.mode !== 'local') photoPending.add(k)
  TABLES.forEach(bump)

  const cfg = getConfig()
  if (localStorage.getItem('avs_local') === '1' && !cfg) {
    photoPending.clear()
    setStatus({
      mode: 'local', auth: 'in', pending: 0,
      profile: { id: 'local', email: 'locale', full_name: 'Prova locale', role: 'admin' },
    })
    return
  }
  if (!cfg) {
    photoPending.clear()
    setStatus({ mode: 'unconfigured', auth: 'out' })
    return
  }
  sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } })
  setStatus({ mode: 'remote', pending: pendingCount() })

  const { data } = await sb.auth.getSession()
  session = data.session
  if (session) {
    try {
      const cached = JSON.parse(localStorage.getItem('avs_profile') || 'null')
      if (cached) setStatus({ profile: cached })
    } catch { /* */ }
    setStatus({ auth: 'in' })
    await afterLogin()
  } else {
    setStatus({ auth: 'out' })
  }
  sb.auth.onAuthStateChange((_ev, s) => {
    const was = !!session
    session = s
    if (s && !was) { setStatus({ auth: 'in' }); void afterLogin() }
    if (!s && was) setStatus({ auth: 'out', profile: null })
  })
}

let realtimeOn = false
async function afterLogin() {
  if (!sb) return
  if (!realtimeOn) {
    realtimeOn = true
    sb.channel('avs-all')
      .on('postgres_changes', { event: '*', schema: 'public' }, (p) => {
        const t = p.table as TableName
        if (!TABLES.includes(t)) { if (p.table === 'profiles') void loadProfile(); return }
        const row = (p.new && Object.keys(p.new).length ? p.new : null) as Row | null
        if (row) {
          applyRow(t, row)
          persist()
        }
      })
      .subscribe()
    setInterval(() => { void sync() }, 60000)
  }
  await loadProfile().catch(() => {})
  await sync()
  void autoBackup()
}
