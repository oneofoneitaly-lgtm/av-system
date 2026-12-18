import { useMemo, useState } from 'react'
import { Area, Empty, Head, Icon, Link, Select, Tabs, TextIn, go, toast } from '../ui'
import { canDo, getAll, getOne, put, remove, useSettings, useStatus, useTable } from '../lib/store'
import type { Client } from '../lib/types'
import { BoilerLine, ContactButtons, DeadlineRow, InterventionRow, newDeadline } from './shared'
import { addressOf, boilerName, daysBetween, dueLabel, fmtDate, reminderText, today, uid, DEADLINE_LABEL } from '../lib/util'

const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function ClientsPage() {
  const clients = useTable('clients')
  const boilers = useTable('boilers')
  const deadlines = useTable('deadlines')
  const [q, setQ] = useState('')
  const [f, setF] = useState<'tutti' | 'scaduti' | 'prossimi'>('tutti')
  const [city, setCity] = useState('')

  const cities = useMemo(() => [...new Set(clients.map((c) => c.city).filter(Boolean))].sort(), [clients])
  const rows = useMemo(() => {
    const t = today()
    const nq = norm(q)
    return clients
      .filter((c) => {
        if (city && c.city !== city) return false
        if (nq && !norm([c.name, c.address, c.city, c.phone, c.email].join(' ')).includes(nq)) return false
        if (f !== 'tutti') {
          const open = deadlines.filter((d) => d.clientId === c.id && !d.done)
          if (f === 'scaduti') return open.some((d) => d.due < t)
          return open.some((d) => d.due >= t && daysBetween(t, d.due) <= 30)
        }
        return true
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  }, [clients, deadlines, q, f, city])

  return (
    <>
      <Head title="Clienti" sub={`${clients.length} in archivio`}>
        <Link to="/clienti/nuovo" className="btn pri"><Icon n="plus" s={16} /> Nuovo cliente</Link>
      </Head>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="field grow" style={{ minWidth: 200 }}><input placeholder="Filtra per nome, via, telefono…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><select value={f} onChange={(e) => setF(e.target.value as typeof f)}>
          <option value="tutti">Tutti</option><option value="scaduti">Con scadenze superate</option><option value="prossimi">In scadenza entro 30 g</option>
        </select></div>
        <div className="field"><select value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">Tutte le città</option>{cities.map((c) => <option key={c}>{c}</option>)}
        </select></div>
      </div>
      <div className="card flat">
        {rows.length === 0 ? <Empty>{clients.length ? 'Nessun cliente corrisponde ai filtri.' : 'Nessun cliente. Aggiungine uno o importa un file Excel/CSV da Impostazioni.'}</Empty> : (
          <div className="list">
            {rows.map((c) => {
              const mine = boilers.filter((b) => b.clientId === c.id)
              const next = deadlines.filter((d) => d.clientId === c.id && !d.done).sort((a, b) => a.due.localeCompare(b.due))[0]
              return (
                <Link key={c.id} to={'/clienti/' + c.id} className="item">
                  <Icon n="users" />
                  <div className="grow">
                    <div className="t">{c.name}</div>
                    <div className="s">{addressOf(c) || 'Indirizzo non indicato'} · {mine.length} {mine.length === 1 ? 'impianto' : 'impianti'}</div>
                  </div>
                  {next && <span className={'tag ' + (next.due < today() ? 'bad' : daysBetween(today(), next.due) <= 30 ? 'warn' : 'ok')}>{fmtDate(next.due)} · {dueLabel(next.due)}</span>}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}

const blank = (): Client => ({
  id: uid(), name: '', kind: 'privato', address: '', city: '', cap: '', province: '', phone: '', phone2: '', email: '',
  cf: '', piva: '', pec: '', sdi: '', notes: '', createdAt: new Date().toISOString(),
})

export function ClientForm({ id }: { id?: string }) {
  const [c, setC] = useState<Client>(() => (id && getOne('clients', id)) || blank())
  const set = <K extends keyof Client>(k: K, v: Client[K]) => setC((p) => ({ ...p, [k]: v }))
  const save = () => {
    if (!c.name.trim()) { toast('Inserisci il nome del cliente'); return }
    put('clients', { ...c, name: c.name.trim() })
    go('/clienti/' + c.id)
  }
  return (
    <>
      <Head title={id ? 'Modifica cliente' : 'Nuovo cliente'} onBack />
      <div className="card">
        <div className="form">
          <TextIn label="Nome / ragione sociale *" value={c.name} onChange={(v) => set('name', v)} cls="c4" />
          <Select label="Tipo" value={c.kind} onChange={(v) => set('kind', v)} options={[['privato', 'Privato'], ['azienda', 'Azienda'], ['condominio', 'Condominio']]} />
          <TextIn label="Indirizzo" value={c.address} onChange={(v) => set('address', v)} cls="c3" />
          <TextIn label="Città" value={c.city} onChange={(v) => set('city', v)} />
          <TextIn label="CAP" value={c.cap} onChange={(v) => set('cap', v)} cls="c1" inputMode="numeric" />
          <TextIn label="Prov." value={c.province} onChange={(v) => set('province', v)} cls="c1" />
          <TextIn label="Telefono" value={c.phone} onChange={(v) => set('phone', v)} type="tel" inputMode="tel" />
          <TextIn label="Telefono 2" value={c.phone2} onChange={(v) => set('phone2', v)} type="tel" inputMode="tel" />
          <TextIn label="Email" value={c.email} onChange={(v) => set('email', v)} type="email" inputMode="email" cls="c2" />
          <TextIn label="Codice fiscale" value={c.cf} onChange={(v) => set('cf', v.toUpperCase())} />
          <TextIn label="Partita IVA" value={c.piva} onChange={(v) => set('piva', v)} />
          <TextIn label="PEC" value={c.pec} onChange={(v) => set('pec', v)} />
          <TextIn label="Codice SDI" value={c.sdi} onChange={(v) => set('sdi', v)} cls="c1" />
          <Area label="Note" value={c.notes} onChange={(v) => set('notes', v)} />
        </div>
      </div>
      <div className="sticky-save">
        <button className="btn" onClick={() => history.back()}>Annulla</button>
        <button className="btn pri" onClick={save}>Salva cliente</button>
      </div>
    </>
  )
}

export function ClientDetail({ id }: { id: string }) {
  const st = useStatus()
  const s = useSettings()
  const clients = useTable('clients')
  const boilers = useTable('boilers')
  const interventions = useTable('interventions')
  const deadlines = useTable('deadlines')
  const contracts = useTable('contracts')
  const [tab, setTab] = useState<'impianti' | 'interventi' | 'scadenze' | 'contratti' | 'dati'>('impianti')
  const [nd, setNd] = useState({ title: '', due: today(), kind: 'altro' as 'altro' | 'bollino' })
  const c = clients.find((x) => x.id === id)
  if (!c) return <Empty>Cliente non trovato.</Empty>
  const myB = boilers.filter((b) => b.clientId === id)
  const myI = interventions.filter((i) => i.clientId === id).sort((a, b) => b.date.localeCompare(a.date))
  const myD = deadlines.filter((d) => d.clientId === id).sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due))
  const myC = contracts.filter((x) => x.clientId === id)
  const staff = st.profile?.role !== 'tecnico'

  const del = () => {
    if (!confirm(`Eliminare ${c.name} con tutti i suoi impianti, interventi e scadenze?`)) return
    for (const b of getAll('boilers').filter((x) => x.clientId === id)) remove('boilers', b.id)
    for (const i of getAll('interventions').filter((x) => x.clientId === id)) remove('interventions', i.id)
    for (const d of getAll('deadlines').filter((x) => x.clientId === id)) remove('deadlines', d.id)
    for (const k of getAll('contracts').filter((x) => x.clientId === id)) remove('contracts', k.id)
    remove('clients', id)
    go('/clienti')
  }
  const msg = reminderText(s, c, myD.find((d) => !d.done)?.due || today(), 'il controllo/manutenzione della caldaia')

  return (
    <>
      <Head title={c.name} sub={[addressOf(c), c.phone].filter(Boolean).join(' · ')} onBack>
        <ContactButtons client={c} text={msg} subject="Manutenzione caldaia" />
        <Link to={'/clienti/' + id + '/modifica'} className="btn">Modifica</Link>
        <Link to={'/interventi/nuovo?cliente=' + id} className="btn pri"><Icon n="plus" s={16} /> Intervento</Link>
      </Head>
      <Tabs value={tab} onChange={setTab} items={[['impianti', `Impianti (${myB.length})`], ['interventi', `Interventi (${myI.length})`], ['scadenze', `Scadenze (${myD.filter((d) => !d.done).length})`], ...(staff ? [['contratti', `Contratti (${myC.length})`] as [typeof tab, string]] : []), ['dati', 'Dati']]} />

      {tab === 'impianti' && (
        <div className="card flat">
          <div className="list">
            {myB.map((b) => <BoilerLine key={b.id} b={b} />)}
            {myB.length === 0 && <Empty>Nessun impianto registrato.</Empty>}
          </div>
          <div style={{ padding: 12, borderTop: '1px solid var(--line)' }}><Link to={'/impianti/nuovo?cliente=' + id} className="btn"><Icon n="plus" s={16} /> Aggiungi caldaia / impianto</Link></div>
        </div>
      )}
      {tab === 'interventi' && (
        <div className="card flat"><div className="list">
          {myI.map((i) => <InterventionRow key={i.id} i={i} />)}
          {myI.length === 0 && <Empty>Nessun intervento registrato.</Empty>}
        </div></div>
      )}
      {tab === 'scadenze' && (
        <>
          <div className="card flat"><div className="list">
            {myD.filter((d) => !d.done).map((d) => <DeadlineRow key={d.id} d={d} showClient={false} />)}
            {myD.filter((d) => !d.done).length === 0 && <Empty>Nessuna scadenza aperta.</Empty>}
          </div></div>
          <div className="card" style={{ marginTop: 14 }}>
            <h2>Nuova scadenza</h2>
            <div className="form">
              <TextIn label="Descrizione" value={nd.title} onChange={(v) => setNd({ ...nd, title: v })} cls="c3" placeholder="es. Rinnovo bollino" />
              <Select label="Tipo" value={nd.kind} onChange={(v) => setNd({ ...nd, kind: v })} options={[['altro', DEADLINE_LABEL.altro], ['bollino', DEADLINE_LABEL.bollino]]} />
              <TextIn label="Scade il" type="date" value={nd.due} onChange={(v) => setNd({ ...nd, due: v })} />
              <div className="c6"><button className="btn pri" onClick={() => { if (!nd.title.trim()) { toast('Scrivi una descrizione'); return } put('deadlines', newDeadline({ clientId: id, kind: nd.kind, title: nd.title.trim(), due: nd.due })); setNd({ ...nd, title: '' }); toast('Scadenza aggiunta') }}>Aggiungi scadenza</button></div>
            </div>
          </div>
          {myD.some((d) => d.done) && (
            <div className="card flat" style={{ marginTop: 14 }}>
              <h2 style={{ padding: '14px 16px 0' }}>Chiuse</h2>
              <div className="list">{myD.filter((d) => d.done).slice(0, 10).map((d) => (
                <div key={d.id} className="item"><Icon n="check" /><div className="grow"><div className="t">{d.title}</div><div className="s">scadenza {fmtDate(d.due)} · chiusa il {fmtDate(d.doneDate)}</div></div></div>
              ))}</div>
            </div>
          )}
        </>
      )}
      {tab === 'contratti' && (
        <div className="card flat"><div className="list">
          {myC.map((k) => (
            <Link key={k.id} to="/contratti" className="item"><Icon n="doc" /><div className="grow"><div className="t">Contratto {k.number}</div><div className="s">{fmtDate(k.start)} → {fmtDate(k.end)} · {k.boilerIds.map((b) => boilerName(getOne('boilers', b))).join(', ')}</div></div><span className={'tag ' + (k.status === 'attivo' ? 'ok' : '')}>{k.status}</span></Link>
          ))}
          {myC.length === 0 && <Empty>Nessun contratto di manutenzione.</Empty>}
        </div></div>
      )}
      {tab === 'dati' && (
        <div className="card">
          <div className="grid g2 small">
            <div><span className="muted">Tipo</span><br />{c.kind}</div>
            <div><span className="muted">Telefono</span><br />{[c.phone, c.phone2].filter(Boolean).join(' / ') || '—'}</div>
            <div><span className="muted">Email</span><br />{c.email || '—'}</div>
            <div><span className="muted">PEC / SDI</span><br />{[c.pec, c.sdi].filter(Boolean).join(' / ') || '—'}</div>
            <div><span className="muted">Codice fiscale</span><br />{c.cf || '—'}</div>
            <div><span className="muted">Partita IVA</span><br />{c.piva || '—'}</div>
            <div style={{ gridColumn: '1/-1' }}><span className="muted">Note</span><br />{c.notes || '—'}</div>
          </div>
          {canDo(st.profile?.role, 'delete') && <div style={{ marginTop: 16 }}><button className="btn danger" onClick={del}><Icon n="trash" s={16} /> Elimina cliente</button></div>}
        </div>
      )}
    </>
  )
}

export function SearchPage({ q }: { q: string }) {
  const clients = useTable('clients')
  const boilers = useTable('boilers')
  const nq = norm(q)
  const cs = clients.filter((c) => norm([c.name, c.address, c.city, c.phone, c.phone2, c.email, c.cf, c.piva].join(' ')).includes(nq))
  const bs = boilers.filter((b) => norm([b.serial, b.brand, b.model, b.label, b.address, b.curit].join(' ')).includes(nq))
  return (
    <>
      <Head title={`Risultati per “${q}”`} onBack />
      <div className="card flat" style={{ marginBottom: 14 }}>
        <h2 style={{ padding: '14px 16px 0' }}>Clienti ({cs.length})</h2>
        {cs.length === 0 ? <Empty>Nessun cliente trovato.</Empty> : <div className="list">{cs.slice(0, 30).map((c) => (
          <Link key={c.id} to={'/clienti/' + c.id} className="item"><Icon n="users" /><div className="grow"><div className="t">{c.name}</div><div className="s">{addressOf(c)} · {c.phone}</div></div></Link>
        ))}</div>}
      </div>
      <div className="card flat">
        <h2 style={{ padding: '14px 16px 0' }}>Impianti ({bs.length})</h2>
        {bs.length === 0 ? <Empty>Nessun impianto trovato.</Empty> : <div className="list">{bs.slice(0, 30).map((b) => <BoilerLine key={b.id} b={b} />)}</div>}
      </div>
    </>
  )
}
