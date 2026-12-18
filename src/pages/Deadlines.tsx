import { useMemo, useState } from 'react'
import { Empty, Head, Icon, Tabs } from '../ui'
import { getOne, useTable } from '../lib/store'
import { DeadlineRow } from './shared'
import { addressOf, boilerName, daysBetween, fmtDate, today, DEADLINE_LABEL } from '../lib/util'
import { exportCsv } from '../lib/csv'

export function DeadlinesPage() {
  const deadlines = useTable('deadlines')
  const interventions = useTable('interventions')
  const [tab, setTab] = useState<'richiamare' | 'tutte' | 'chiuse'>('richiamare')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')

  const rows = useMemo(() => {
    const t = today()
    const scheduled = new Set(interventions.filter((i) => i.status === 'programmato' && i.date >= t && i.boilerId).map((i) => i.boilerId))
    let r = deadlines.filter((d) => (tab === 'chiuse' ? d.done : !d.done))
    if (kind) r = r.filter((d) => d.kind === kind)
    if (q) {
      const n = q.toLowerCase()
      r = r.filter((d) => (getOne('clients', d.clientId)?.name || '').toLowerCase().includes(n) || d.title.toLowerCase().includes(n))
    }
    if (tab === 'richiamare') {
      r = r.filter((d) => daysBetween(t, d.due) <= 60 && !(d.boilerId && scheduled.has(d.boilerId)) && !(d.contactedAt && daysBetween(d.contactedAt, t) < 14))
    }
    return r.sort((a, b) => (tab === 'chiuse' ? b.doneDate.localeCompare(a.doneDate) : a.due.localeCompare(b.due)))
  }, [deadlines, interventions, tab, kind, q])

  const groups = useMemo(() => {
    const m = new Map<string, typeof rows>()
    for (const d of rows) {
      const key = tab === 'chiuse' ? 'Chiuse' : d.due < today() ? 'Scadute' : d.due.slice(0, 7)
      m.set(key, [...(m.get(key) || []), d])
    }
    return [...m.entries()]
  }, [rows, tab])

  const exportRows = () =>
    exportCsv('scadenze.csv', rows.map((d) => {
      const c = getOne('clients', d.clientId)
      const b = getOne('boilers', d.boilerId)
      return { Cliente: c?.name, Telefono: c?.phone, Email: c?.email, Indirizzo: addressOf(c, b), Impianto: boilerName(b), Tipo: DEADLINE_LABEL[d.kind], Descrizione: d.title, Scadenza: fmtDate(d.due), Avvisato: d.contactedAt ? fmtDate(d.contactedAt) : '' }
    }))

  return (
    <>
      <Head title="Scadenze" sub="Controlli, bollini e contratti in arrivo">
        <button className="btn" onClick={exportRows}><Icon n="download" s={16} /> Esporta CSV</button>
      </Head>
      <Tabs value={tab} onChange={setTab} items={[['richiamare', 'Da richiamare'], ['tutte', 'Tutte le aperte'], ['chiuse', 'Chiuse']]} />
      {tab === 'richiamare' && <p className="muted small" style={{ marginTop: -6 }}>Scadute o in arrivo entro 60 giorni, senza intervento già fissato e non avvisate nelle ultime 2 settimane. Tocca telefono, WhatsApp o email per avvisare il cliente: la scadenza viene segnata come “avvisata”.</p>}
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="field grow"><input placeholder="Cerca cliente o descrizione…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Tutti i tipi</option>{Object.entries(DEADLINE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></div>
      </div>
      {rows.length === 0 ? <div className="card"><Empty>{tab === 'richiamare' ? 'Nessun cliente da richiamare in questo momento.' : 'Nessuna scadenza.'}</Empty></div> : groups.map(([g, list]) => (
        <div key={g} style={{ marginBottom: 14 }}>
          <h3 className="muted" style={{ margin: '0 0 6px 4px', textTransform: 'capitalize', color: g === 'Scadute' ? 'var(--bad)' : undefined }}>
            {/^\d{4}-\d{2}$/.test(g) ? new Date(g + '-01').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) : g} · {list.length}
          </h3>
          <div className="card flat"><div className="list">
            {tab === 'chiuse'
              ? list.map((d) => <div key={d.id} className="item"><Icon n="check" /><div className="grow"><div className="t">{getOne('clients', d.clientId)?.name}</div><div className="s">{d.title} · scadenza {fmtDate(d.due)} · chiusa il {fmtDate(d.doneDate)}</div></div></div>)
              : list.map((d) => <DeadlineRow key={d.id} d={d} />)}
          </div></div>
        </div>
      ))}
    </>
  )
}
