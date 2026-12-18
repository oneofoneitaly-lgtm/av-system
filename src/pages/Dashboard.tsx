import { useMemo, useState } from 'react'
import { Empty, Head, Icon, Link } from '../ui'
import { canDo, getOne, useSettings, useStatus, useTable } from '../lib/store'
import { askNotificationPermission, isNative, webDueToday } from '../lib/notify'
import { DeadlineRow, InterventionRow } from './shared'
import { addMonths, daysBetween, eur, interventionTotals, today } from '../lib/util'

const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']

export function Dashboard() {
  const st = useStatus()
  const s = useSettings()
  const clients = useTable('clients')
  const interventions = useTable('interventions')
  const deadlines = useTable('deadlines')
  const parts = useTable('parts')
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'default'))
  const money = canDo(st.profile?.role, 'money')

  const d = useMemo(() => {
    const t = today()
    const open = deadlines.filter((x) => !x.done)
    const overdue = open.filter((x) => x.due < t).sort((a, b) => a.due.localeCompare(b.due))
    const soon = open.filter((x) => x.due >= t && daysBetween(t, x.due) <= 30).sort((a, b) => a.due.localeCompare(b.due))
    const todays = interventions.filter((i) => i.date === t && i.status === 'programmato').sort((a, b) => a.timeStart.localeCompare(b.timeStart))
    const low = parts.filter((p) => p.qty <= p.minQty)
    const months: { label: string; n: number; tot: number; key: string }[] = []
    for (let k = 5; k >= 0; k--) {
      const key = addMonths(t.slice(0, 8) + '01', -k).slice(0, 7)
      months.push({ key, label: MESI[parseInt(key.slice(5), 10) - 1], n: 0, tot: 0 })
    }
    let toCollect = 0
    for (const i of interventions) {
      if (i.status !== 'eseguito' || i.isQuote) continue
      const m = months.find((x) => x.key === i.date.slice(0, 7))
      const tot = interventionTotals(i, s.vat).total
      if (m) { m.n++; m.tot += tot }
      if (!i.paid) toCollect += tot
    }
    const count = new Map<string, number>()
    for (const i of interventions) if (i.status === 'eseguito' && !i.isQuote) count.set(i.clientId, (count.get(i.clientId) || 0) + 1)
    const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    return { overdue, soon, todays, low, months, toCollect, top }
  }, [deadlines, interventions, parts, s.vat])

  const maxN = Math.max(1, ...d.months.map((m) => m.n))
  const maxT = Math.max(1, ...d.months.map((m) => m.tot))
  const dueNow = webDueToday()

  return (
    <>
      <Head title="Panoramica" sub={new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        <Link to="/clienti/nuovo" className="btn"><Icon n="plus" s={16} /> Cliente</Link>
        <Link to="/interventi/nuovo" className="btn pri"><Icon n="plus" s={16} /> Intervento</Link>
      </Head>

      {!isNative() && perm === 'default' && typeof Notification !== 'undefined' && (
        <div className="alert info" style={{ marginBottom: 14 }}>
          Vuoi ricevere gli avvisi di scadenza anche da questo browser?{' '}
          <button className="btn sm" onClick={async () => { await askNotificationPermission(); setPerm(Notification.permission) }}>Attiva avvisi</button>
        </div>
      )}
      {dueNow.length > 0 && (
        <div className="alert warn" style={{ marginBottom: 14 }}>
          <b>Avvisi attivi:</b> {dueNow.slice(0, 3).map((a) => a.body).join(' — ')}{dueNow.length > 3 ? ` e altri ${dueNow.length - 3}` : ''}
        </div>
      )}

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <Link to="/scadenze" className="card stat bad"><small>Scadenze superate</small><b>{d.overdue.length}</b></Link>
        <Link to="/scadenze" className="card stat warn"><small>In scadenza (30 giorni)</small><b>{d.soon.length}</b></Link>
        <Link to="/interventi" className="card stat"><small>Interventi di oggi</small><b>{d.todays.length}</b></Link>
        {money
          ? <div className="card stat ok"><small>Da incassare</small><b>{eur(d.toCollect)}</b></div>
          : <Link to="/magazzino" className="card stat warn"><small>Ricambi sotto scorta</small><b>{d.low.length}</b></Link>}
      </div>

      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card flat">
          <h2 style={{ padding: '14px 16px 0' }}>Oggi in agenda <Link to="/giro" className="btn sm"><Icon n="route" s={15} /> Giro</Link></h2>
          {d.todays.length === 0 ? <Empty>Nessun intervento programmato per oggi.</Empty> : <div className="list">{d.todays.map((i) => <InterventionRow key={i.id} i={i} showClient />)}</div>}
        </div>
        <div className="card flat">
          <h2 style={{ padding: '14px 16px 0' }}>Scadenze da gestire <Link to="/scadenze" className="btn sm">Tutte</Link></h2>
          {d.overdue.length + d.soon.length === 0 ? <Empty>Nessuna scadenza nei prossimi 30 giorni.</Empty> : (
            <div className="list">{[...d.overdue, ...d.soon].slice(0, 6).map((x) => <DeadlineRow key={x.id} d={x} />)}</div>
          )}
        </div>
      </div>

      <div className="grid g3">
        <div className="card">
          <h2>Interventi per mese</h2>
          <div className="bars">{d.months.map((m) => (
            <div key={m.key}><span>{m.n}</span><i style={{ height: `${(m.n / maxN) * 80}%` }} />{m.label}</div>
          ))}</div>
        </div>
        {money && (
          <div className="card">
            <h2>Fatturato per mese</h2>
            <div className="bars">{d.months.map((m) => (
              <div key={m.key}><span>{m.tot ? Math.round(m.tot) : 0}</span><i className="f" style={{ height: `${(m.tot / maxT) * 80}%` }} />{m.label}</div>
            ))}</div>
          </div>
        )}
        <div className="card">
          <h2>Clienti più attivi</h2>
          {d.top.length === 0 ? <div className="muted small">Ancora nessun intervento eseguito.</div> : d.top.map(([id, n]) => (
            <Link key={id} to={'/clienti/' + id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <span>{getOne('clients', id)?.name}</span><span className="tag">{n} interventi</span>
            </Link>
          ))}
          <div className="muted small" style={{ marginTop: 10 }}>{clients.length} clienti in archivio</div>
        </div>
      </div>
    </>
  )
}
