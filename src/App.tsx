import { useMemo, useState } from 'react'
import { Icon, Link, Toaster, go, parseRoute, useHash } from './ui'
import { getConfig, saveConfig, signIn, signOut, sync, useLocalMode, useStatus, useTable } from './lib/store'
import { daysBetween, today } from './lib/util'
import { Dashboard } from './pages/Dashboard'
import { ClientsPage, ClientForm, ClientDetail, SearchPage } from './pages/Clients'
import { BoilerPage } from './pages/Boilers'
import { CalendarPage } from './pages/Calendar'
import { InterventionPage } from './pages/Intervention'
import { DeadlinesPage } from './pages/Deadlines'
import { RoutePage } from './pages/RoutePage'
import { StockPage } from './pages/Stock'
import { ContractsPage } from './pages/Contracts'
import { SettingsPage } from './pages/SettingsPage'

function Setup() {
  const [url, setUrl] = useState(getConfig()?.url || '')
  const [key, setKey] = useState('')
  return (
    <div className="login">
      <div className="box">
        <img src="./icon-192.png" alt="" />
        <div>
          <h1>A.V. SYSTEM</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>Collega l'app al tuo database per sincronizzare web e Android.</p>
        </div>
        <label className="field"><span>URL del progetto Supabase</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" />
        </label>
        <label className="field"><span>Chiave pubblica (anon key)</span>
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJ..." />
        </label>
        <button className="btn pri" disabled={!url || !key} onClick={() => saveConfig(url, key)}>Collega e continua</button>
        <button className="btn" onClick={useLocalMode}>Prova senza database (solo questo dispositivo)</button>
        <p className="muted small" style={{ margin: 0 }}>Nella modalità prova i dati restano solo su questo dispositivo e non si sincronizzano.</p>
      </div>
    </div>
  )
}

function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true); setErr('')
    setErr(await signIn(email.trim(), pw))
    setBusy(false)
  }
  return (
    <div className="login">
      <form className="box" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <img src="./icon-192.png" alt="" />
        <div>
          <h1>A.V. SYSTEM s.r.l.</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>Manutenzioni e controlli caldaie</p>
        </div>
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        {err && <div className="alert bad">{err}</div>}
        <button className="btn pri" disabled={busy || !email || !pw}>{busy ? 'Accesso…' : 'Accedi'}</button>
      </form>
    </div>
  )
}

function Altro() {
  const st = useStatus()
  const staff = st.profile?.role !== 'tecnico'
  const items: Array<[string, string, string]> = [
    ['/giro', 'route', 'Giro del giorno'],
    ['/magazzino', 'box', 'Magazzino ricambi'],
    ...(staff ? [['/contratti', 'doc', 'Contratti'] as [string, string, string]] : []),
    ['/impostazioni', 'gear', 'Impostazioni e dati'],
  ]
  return (
    <div className="card flat">
      <div className="list">
        {items.map(([to, ic, l]) => (
          <Link key={to} to={to} className="item"><Icon n={ic} /><div className="grow t">{l}</div></Link>
        ))}
        <div className="item" onClick={() => void signOut()}><Icon n="back" /><div className="grow t">Esci</div></div>
      </div>
    </div>
  )
}

export default function App() {
  const st = useStatus()
  const hash = useHash()
  const deadlines = useTable('deadlines')
  const [q, setQ] = useState('')
  const urgent = useMemo(
    () => deadlines.filter((d) => !d.done && daysBetween(today(), d.due) <= 30).length,
    [deadlines],
  )
  const { parts, query } = parseRoute(hash)

  if (st.mode === 'loading' || st.auth === 'loading') return <div className="login"><div className="box"><b>Caricamento…</b></div></div>
  if (st.mode === 'unconfigured') return <Setup />
  if (st.auth === 'out') return <Login />

  const role = st.profile?.role
  const staff = role !== 'tecnico'
  const nav: Array<[string, string, string, number?]> = [
    ['/', 'home', 'Home'],
    ['/clienti', 'users', 'Clienti'],
    ['/interventi', 'cal', 'Calendario'],
    ['/scadenze', 'bell', 'Scadenze', urgent],
    ['/giro', 'route', 'Giro del giorno'],
    ['/magazzino', 'box', 'Magazzino'],
    ...(staff ? [['/contratti', 'doc', 'Contratti'] as [string, string, string]] : []),
    ['/impostazioni', 'gear', 'Impostazioni'],
  ]
  const on = (to: string) => (to === '/' ? parts.length === 0 : '/' + parts[0] === to || (to === '/interventi' && parts[0] === 'interventi'))

  let page
  const [a, b, c] = parts
  if (!a) page = <Dashboard />
  else if (a === 'clienti') {
    if (!b) page = <ClientsPage />
    else if (b === 'nuovo') page = <ClientForm />
    else if (c === 'modifica') page = <ClientForm id={b} />
    else page = <ClientDetail id={b} />
  } else if (a === 'impianti') page = <BoilerPage id={b === 'nuovo' ? undefined : b} clientId={query.get('cliente') || ''} />
  else if (a === 'interventi') {
    if (!b) page = <CalendarPage />
    else page = <InterventionPage key={b + hash} id={b === 'nuovo' ? undefined : b} query={query} />
  } else if (a === 'scadenze') page = <DeadlinesPage />
  else if (a === 'giro') page = <RoutePage />
  else if (a === 'magazzino') page = <StockPage />
  else if (a === 'contratti') page = <ContractsPage />
  else if (a === 'impostazioni') page = <SettingsPage />
  else if (a === 'cerca') page = <SearchPage q={query.get('q') || ''} />
  else if (a === 'altro') page = <Altro />
  else page = <Dashboard />

  const label = st.syncing ? 'Sincronizzo…' : !st.online ? 'Offline' : st.error ? 'Errore' : st.mode === 'local' ? 'Solo locale' : 'Sincronizzato'
  const cls = st.syncing ? 'busy' : !st.online ? 'off' : st.error ? 'err' : st.mode === 'local' ? 'off' : ''

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <img src="./icon-192.png" alt="" />
          <div><b>A.V. SYSTEM</b><span>Manutenzioni caldaie</span></div>
        </div>
        <nav className="nav">
          {nav.map(([to, ic, l, n]) => (
            <Link key={to} to={to} className={on(to) ? 'on' : ''}>
              <Icon n={ic} /> {l}{n ? <span className="badge-n">{n}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="side-foot">
          <b>{st.profile?.full_name}</b>
          {role === 'admin' ? 'Amministratore' : role === 'segreteria' ? 'Segreteria' : 'Tecnico'}
          <div style={{ marginTop: 8 }}><a href="#/" onClick={() => void signOut()} style={{ color: '#e5e8ee', textDecoration: 'underline' }}>Esci</a></div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <form className="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go('/cerca?q=' + encodeURIComponent(q.trim())) }}>
            <Icon n="search" s={16} />
            <input placeholder="Cerca cliente, indirizzo, telefono, matricola…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <div className="sync" onClick={() => void sync()} style={{ cursor: 'pointer' }}>
            <span className={'dot ' + cls} />
            <span className="lbl">{label}{st.pending ? ` · ${st.pending} da inviare` : ''}</span>
          </div>
        </div>
        {st.error && <div className="content" style={{ paddingBottom: 0 }}><div className="alert warn">{st.error}</div></div>}
        <div className="content">{page}</div>
      </div>
      <nav className="bottom">
        {[['/', 'home', 'Home'], ['/clienti', 'users', 'Clienti'], ['/interventi', 'cal', 'Agenda'], ['/scadenze', 'bell', 'Scadenze'], ['/altro', 'menu', 'Altro']].map(([to, ic, l]) => (
          <Link key={to} to={to} className={(to === '/' ? parts.length === 0 : '/' + parts[0] === to) ? 'on' : ''}>
            <Icon n={ic} s={22} />{l}
          </Link>
        ))}
      </nav>
      <Toaster />
    </div>
  )
}
