import { useState } from 'react'
import { Area, Empty, Head, Icon, Link, NumIn, Select, TextIn, go, toast } from '../ui'
import { canDo, ensureDeadline, getAll, getOne, put, remove, useSettings, useStatus, useTable } from '../lib/store'
import type { Boiler } from '../lib/types'
import { DeadlineRow, InterventionRow } from './shared'
import { addMonths, today, uid } from '../lib/util'
import { buildLibrettoPdf, savePdf, sharePdf } from '../lib/pdf'

export function BoilerPage({ id, clientId }: { id?: string; clientId: string }) {
  const st = useStatus()
  const s = useSettings()
  const interventions = useTable('interventions')
  const deadlines = useTable('deadlines')
  const existing = id ? getOne('boilers', id) : undefined
  const [b, setB] = useState<Boiler>(() => existing || {
    id: uid(), clientId, label: '', address: '', city: '', cap: '', brand: '', model: '', serial: '', fuel: 'metano', type: 'Caldaia murale a condensazione',
    powerKw: 24, installDate: '', curit: '', location: '', cadenceMonths: 12, notes: '', active: true,
  })
  const open = deadlines.find((d) => d.boilerId === b.id && d.kind === 'controllo' && !d.done)
  const [due, setDue] = useState(open?.due || addMonths(today(), 12))
  const set = <K extends keyof Boiler>(k: K, v: Boiler[K]) => setB((p) => ({ ...p, [k]: v }))
  const client = getOne('clients', b.clientId)

  if (id && !existing) return <Empty>Impianto non trovato.</Empty>
  if (!client) return <Empty>Cliente non valido.</Empty>

  const save = () => {
    put('boilers', b)
    if (b.active) ensureDeadline(b, due)
    toast('Impianto salvato')
    go('/clienti/' + b.clientId)
  }
  const del = () => {
    if (!confirm('Eliminare questo impianto e i suoi interventi?')) return
    for (const i of getAll('interventions').filter((x) => x.boilerId === b.id)) remove('interventions', i.id)
    for (const d of getAll('deadlines').filter((x) => x.boilerId === b.id)) remove('deadlines', d.id)
    remove('boilers', b.id)
    go('/clienti/' + b.clientId)
  }
  const libretto = async (share: boolean) => {
    const { doc, filename } = buildLibrettoPdf(b, client, getAll('interventions'), s)
    if (share) await sharePdf(doc, filename, `Libretto di impianto - ${client.name}`, client.email)
    else await savePdf(doc, filename)
  }
  const mine = interventions.filter((i) => i.boilerId === b.id).sort((a, c) => c.date.localeCompare(a.date))

  return (
    <>
      <Head title={id ? 'Impianto' : 'Nuovo impianto'} sub={client.name} onBack>
        {id && <button className="btn" onClick={() => void libretto(false)}><Icon n="pdf" s={16} /> Libretto PDF</button>}
        {id && <button className="btn" onClick={() => void libretto(true)}><Icon n="send" s={16} /> Invia</button>}
        {id && <Link to={'/interventi/nuovo?cliente=' + b.clientId + '&impianto=' + b.id} className="btn pri"><Icon n="plus" s={16} /> Intervento</Link>}
      </Head>
      <div className="card">
        <div className="form">
          <TextIn label="Nome impianto (facoltativo)" value={b.label} onChange={(v) => set('label', v)} cls="c3" placeholder="es. Caldaia appartamento" />
          <TextIn label="Ubicazione apparecchio" value={b.location} onChange={(v) => set('location', v)} cls="c3" placeholder="es. cucina, garage" />
          <TextIn label="Marca" value={b.brand} onChange={(v) => set('brand', v)} />
          <TextIn label="Modello" value={b.model} onChange={(v) => set('model', v)} />
          <TextIn label="Matricola" value={b.serial} onChange={(v) => set('serial', v)} />
          <Select label="Combustibile" value={b.fuel} onChange={(v) => set('fuel', v)} options={[['metano', 'Metano'], ['gpl', 'GPL'], ['gasolio', 'Gasolio'], ['pellet', 'Pellet / legna'], ['altro', 'Altro']]} />
          <TextIn label="Tipologia" value={b.type} onChange={(v) => set('type', v)} cls="c3" />
          <NumIn label="Potenza" unit="kW" value={b.powerKw} onChange={(v) => set('powerKw', v || 0)} />
          <TextIn label="Data installazione" type="date" value={b.installDate} onChange={(v) => set('installDate', v)} />
          <TextIn label="Cod. catasto impianti (targa)" value={b.curit} onChange={(v) => set('curit', v)} cls="c3" />
          <Select label="Periodicità controlli" value={String(b.cadenceMonths)} onChange={(v) => set('cadenceMonths', parseInt(v, 10))} options={[['6', 'Ogni 6 mesi'], ['12', 'Ogni anno'], ['24', 'Ogni 2 anni'], ['36', 'Ogni 3 anni']]} />
          <TextIn label="Prossimo controllo entro" type="date" value={due} onChange={setDue} />
          <TextIn label="Indirizzo impianto (se diverso dal cliente)" value={b.address} onChange={(v) => set('address', v)} cls="c4" />
          <TextIn label="Città" value={b.city} onChange={(v) => set('city', v)} />
          <TextIn label="CAP" value={b.cap} onChange={(v) => set('cap', v)} cls="c1" />
          <Area label="Note" value={b.notes} onChange={(v) => set('notes', v)} />
          <label className="chk c6"><input type="checkbox" checked={b.active} onChange={(e) => set('active', e.target.checked)} /> Impianto in uso (genera le scadenze)</label>
        </div>
      </div>
      <div className="sticky-save">
        {id && canDo(st.profile?.role, 'delete') && <button className="btn danger" onClick={del}><Icon n="trash" s={16} /> Elimina</button>}
        <button className="btn" onClick={() => history.back()}>Annulla</button>
        <button className="btn pri" onClick={save}>Salva impianto</button>
      </div>

      {id && (
        <div className="grid g2" style={{ marginTop: 14 }}>
          <div className="card flat">
            <h2 style={{ padding: '14px 16px 0' }}>Storico interventi</h2>
            {mine.length === 0 ? <Empty>Nessun intervento.</Empty> : <div className="list">{mine.map((i) => <InterventionRow key={i.id} i={i} />)}</div>}
          </div>
          <div className="card flat">
            <h2 style={{ padding: '14px 16px 0' }}>Scadenze</h2>
            {deadlines.filter((d) => d.boilerId === b.id && !d.done).length === 0 ? <Empty>Nessuna scadenza aperta.</Empty> : (
              <div className="list">{deadlines.filter((d) => d.boilerId === b.id && !d.done).map((d) => <DeadlineRow key={d.id} d={d} showClient={false} />)}</div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
