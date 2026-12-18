import { useMemo, useRef, useState } from 'react'
import { Area, Empty, Field, Head, Icon, NumIn, PhotoThumb, Select, Tabs, TextIn, go, toast } from '../ui'
import {
  addPhoto, applyStock, canDo, closeBoilerDeadline, ensureDeadline, getAll, getOne, nextReportNumber, put, remove,
  useProfiles, useSettings, useStatus, useTable,
} from '../lib/store'
import type { Fumi, Intervention, InterventionKind, Line } from '../lib/types'
import { KIND_LABEL } from '../lib/types'
import {
  addMonths, addressOf, boilerName, coCorrected, compressImage, eur, fmtDate, interventionTotals, lineTotal, mapsLink, num, siegert, today, uid,
} from '../lib/util'
import { buildInterventionPdf, mailtoLink, savePdf, sharePdf, whatsappLink } from '../lib/pdf'

const emptyFumi = (): Fumi => ({
  instrument: '', instrumentSerial: '', calibrationDate: '', tAmbient: 20, tFumi: null, o2: null, co2: null, co: null, coAmbient: null,
  draft: null, bacharach: null, nox: null, efficiency: null, minEfficiency: null, powerNominalKw: null, powerUsedKw: null, outcome: '', notes: '',
})

const PERIODIC: InterventionKind[] = ['manutenzione', 'controllo_fumi', 'manutenzione_fumi', 'prima_accensione']

export function InterventionPage({ id, query }: { id?: string; query: URLSearchParams }) {
  const st = useStatus()
  const s = useSettings()
  const clients = useTable('clients')
  const boilers = useTable('boilers')
  const parts = useTable('parts')
  const profiles = useProfiles()
  const money = canDo(st.profile?.role, 'money')
  const existing = id ? getOne('interventions', id) : undefined

  const [i, setI] = useState<Intervention>(() => {
    if (existing) return { ...existing, lines: existing.lines || [], photos: existing.photos || [] }
    const clientId = query.get('cliente') || ''
    const boilerId = query.get('impianto') || (clientId ? getAll('boilers').find((b) => b.clientId === clientId)?.id || '' : '')
    return {
      id: uid(), clientId, boilerId, date: query.get('data') || today(), timeStart: '', timeEnd: '', kind: 'manutenzione_fumi',
      status: 'programmato', technician: st.profile?.full_name || '', description: '', anomalies: '', prescriptions: '', outcome: '', notes: '',
      hours: 0, rate: s.hourlyRate, travel: s.travel, lines: [], photos: [], fumi: null, isQuote: false, paid: false, number: '', stockApplied: false,
    }
  })
  const [tab, setTab] = useState<'gen' | 'fumi' | 'costi' | 'foto'>('gen')
  const [partSel, setPartSel] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const [photoLabel, setPhotoLabel] = useState('Targhetta')
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof Intervention>(k: K, v: Intervention[K]) => setI((p) => ({ ...p, [k]: v }))
  const client = clients.find((c) => c.id === i.clientId)
  const clientBoilers = boilers.filter((b) => b.clientId === i.clientId)
  const boiler = boilers.find((b) => b.id === i.boilerId)
  const totals = interventionTotals(i, s.vat)
  const fumiOn = i.kind === 'controllo_fumi' || i.kind === 'manutenzione_fumi' || !!i.fumi
  const sortedClients = useMemo(() => [...clients].sort((a, b) => a.name.localeCompare(b.name, 'it')), [clients])

  const setFumi = <K extends keyof Fumi>(k: K, v: Fumi[K]) => setI((p) => ({ ...p, fumi: { ...(p.fumi || emptyFumi()), [k]: v } }))
  const fumi = i.fumi || emptyFumi()

  const pickClient = (cid: string) => {
    const bs = getAll('boilers').filter((b) => b.clientId === cid)
    setI((p) => ({ ...p, clientId: cid, boilerId: bs[0]?.id || '' }))
  }

  const ensureFumi = () => {
    if (i.fumi) return
    const last = getAll('interventions').filter((x) => x.fumi && x.fumi.instrument).sort((a, b) => b.date.localeCompare(a.date))[0]
    const f = emptyFumi()
    if (last?.fumi) { f.instrument = last.fumi.instrument; f.instrumentSerial = last.fumi.instrumentSerial; f.calibrationDate = last.fumi.calibrationDate }
    if (boiler) { f.powerNominalKw = boiler.powerKw || null; f.powerUsedKw = boiler.powerKw || null }
    setI((p) => ({ ...p, fumi: f }))
  }

  const calc = () => {
    if (fumi.tFumi === null || fumi.o2 === null || fumi.tAmbient === null) { toast('Inserisci T fumi, T comburente e O₂'); return }
    const r = siegert(boiler?.fuel || 'metano', fumi.tFumi, fumi.tAmbient, fumi.o2)
    if (!r) { toast('Calcolo non disponibile per questo combustibile'); return }
    const next: Fumi = { ...fumi, efficiency: r.eff, co2: fumi.co2 ?? Math.round((r.co2max * (21 - fumi.o2)) / 21 * 10) / 10 }
    const coc = fumi.co !== null ? coCorrected(fumi.co, fumi.o2) : null
    const okCo = coc === null || coc <= 1000
    const okEff = next.minEfficiency === null || r.eff >= next.minEfficiency
    next.outcome = okCo && okEff ? 'conforme' : 'non_conforme'
    setI((p) => ({ ...p, fumi: next }))
    toast(`Rendimento ${r.eff}%${coc !== null ? ' · CO corretto ' + coc + ' ppm' : ''}`)
  }

  const addLine = (l?: Partial<Line>) => set('lines', [...i.lines, { id: uid(), desc: '', qty: 1, price: 0, ...l }])
  const upLine = (lid: string, p: Partial<Line>) => set('lines', i.lines.map((l) => (l.id === lid ? { ...l, ...p } : l)))

  const addFiles = async (files: FileList | null) => {
    if (!files) return
    setBusy(true)
    try {
      const out = [...i.photos]
      for (const f of Array.from(files)) {
        const blob = await compressImage(f)
        const path = await addPhoto(blob)
        out.push({ id: uid(), path, label: photoLabel, pending: true })
      }
      set('photos', out)
    } catch { toast('Impossibile elaborare la foto') }
    setBusy(false)
  }

  const persist = (doc: Intervention) => { put('interventions', doc); }

  const save = (done = false) => {
    if (!i.clientId) { toast('Scegli il cliente'); setTab('gen'); return }
    let doc: Intervention = { ...i }
    if (done) {
      doc.status = 'eseguito'
      if (!doc.isQuote && !doc.number) doc.number = nextReportNumber(doc.date)
      if (!doc.isQuote) doc = applyStock(doc)
      if (!doc.isQuote && boiler && PERIODIC.includes(doc.kind)) {
        closeBoilerDeadline(boiler, doc.date)
        if (boiler.active) ensureDeadline(boiler, addMonths(doc.date, boiler.cadenceMonths || 12))
      }
    }
    persist(doc)
    setI(doc)
    toast(done ? 'Intervento chiuso, prossima scadenza impostata' : 'Intervento salvato')
    if (done) go('/clienti/' + doc.clientId)
    else if (!id) go('/interventi/' + doc.id)
  }

  const pdf = () => buildInterventionPdf(i, client, boiler, s, money)
  const text = `Gentile ${client?.name || 'cliente'}, in allegato ${i.isQuote ? 'il preventivo' : 'il rapporto di intervento'} del ${fmtDate(i.date)}.\n${s.name}${s.phone ? ' · Tel. ' + s.phone : ''}`

  const del = () => {
    if (!id || !confirm('Eliminare questo intervento?')) return
    remove('interventions', id)
    go('/interventi')
  }

  return (
    <>
      <Head title={id ? (i.isQuote ? 'Preventivo' : 'Intervento') + (i.number ? ' ' + i.number : '') : 'Nuovo intervento'} sub={client?.name} onBack>
        <button className="btn" onClick={() => { const { doc, filename } = pdf(); void savePdf(doc, filename) }}><Icon n="pdf" s={16} /> PDF</button>
        <button className="btn" onClick={() => { const { doc, filename } = pdf(); void sharePdf(doc, filename, text, client?.email || '') }}><Icon n="send" s={16} /> Invia</button>
        {client?.phone && <a className="btn" target="_blank" rel="noreferrer" href={whatsappLink(client.phone, text)}><Icon n="chat" s={16} /></a>}
        {client?.email && <a className="btn" href={mailtoLink(client.email, i.isQuote ? 'Preventivo' : 'Rapporto di intervento', text)}><Icon n="mail" s={16} /></a>}
      </Head>

      <Tabs value={tab} onChange={(t) => { if (t === 'fumi') ensureFumi(); setTab(t) }} items={[
        ['gen', 'Rapporto'],
        ...(fumiOn ? [['fumi', 'Controllo fumi'] as ['fumi', string]] : []),
        ...(money ? [['costi', 'Costi'] as ['costi', string]] : []),
        ['foto', `Foto (${i.photos.length})`],
      ]} />

      {tab === 'gen' && (
        <div className="card">
          <div className="form">
            <Field label="Cliente *" cls="c4">
              <select value={i.clientId} onChange={(e) => pickClient(e.target.value)}>
                <option value="">— scegli —</option>
                {sortedClients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.city ? ' · ' + c.city : ''}</option>)}
              </select>
            </Field>
            <Field label="Impianto / caldaia" cls="c2">
              <select value={i.boilerId} onChange={(e) => set('boilerId', e.target.value)}>
                <option value="">— nessuno —</option>
                {clientBoilers.map((b) => <option key={b.id} value={b.id}>{boilerName(b)}{b.serial ? ' · ' + b.serial : ''}</option>)}
              </select>
            </Field>
            {client && clientBoilers.length === 0 && <div className="c6"><a className="btn sm" href={'#/impianti/nuovo?cliente=' + client.id}><Icon n="plus" s={15} /> Il cliente non ha impianti: aggiungine uno</a></div>}
            {client && <div className="c6 muted small">{addressOf(client, boiler)} · <a href={mapsLink(addressOf(client, boiler))} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>Apri mappa</a></div>}
            <Select label="Tipo di intervento" value={i.kind} onChange={(v) => { set('kind', v); if (v.includes('fumi')) ensureFumi() }} options={Object.entries(KIND_LABEL) as Array<[InterventionKind, string]>} cls="c3" />
            <Select label="Stato" value={i.status} onChange={(v) => set('status', v)} options={[['programmato', 'Programmato'], ['eseguito', 'Eseguito'], ['annullato', 'Annullato']]} cls="c3" />
            <TextIn label="Data" type="date" value={i.date} onChange={(v) => set('date', v)} />
            <TextIn label="Ora inizio" type="time" value={i.timeStart} onChange={(v) => set('timeStart', v)} />
            <TextIn label="Ora fine" type="time" value={i.timeEnd} onChange={(v) => set('timeEnd', v)} />
            <Field label="Tecnico" cls="c3">
              <input list="techs" value={i.technician} onChange={(e) => set('technician', e.target.value)} />
              <datalist id="techs">{profiles.map((p) => <option key={p.id} value={p.full_name} />)}</datalist>
            </Field>
            <label className="chk c3" style={{ alignSelf: 'end', paddingBottom: 9 }}><input type="checkbox" checked={i.isQuote} onChange={(e) => set('isQuote', e.target.checked)} /> È un preventivo</label>
            <Area label={i.isQuote ? 'Lavori proposti' : 'Lavori eseguiti'} value={i.description} onChange={(v) => set('description', v)} />
            <Area label="Anomalie riscontrate" value={i.anomalies} onChange={(v) => set('anomalies', v)} cls="c3" />
            <Area label="Prescrizioni / raccomandazioni" value={i.prescriptions} onChange={(v) => set('prescriptions', v)} cls="c3" />
            <Select label="Esito" value={i.outcome} onChange={(v) => set('outcome', v)} options={[['', '—'], ['ok', 'Regolare'], ['ok_prescrizioni', 'Regolare con prescrizioni'], ['fuori_servizio', 'Apparecchio fuori servizio']]} cls="c3" />
            <Area label="Note interne / per il cliente" value={i.notes} onChange={(v) => set('notes', v)} cls="c3" />
          </div>
        </div>
      )}

      {tab === 'fumi' && (
        <div className="card">
          <div className="alert info" style={{ marginBottom: 14 }}>
            Inserisci i valori letti dall'analizzatore. Il pulsante calcola rendimento (metodo perdite al camino), CO corretto ed esito. Il rendimento minimo va indicato secondo la normativa per il tuo generatore.
          </div>
          <div className="form">
            <TextIn label="Analizzatore (marca/modello)" value={fumi.instrument} onChange={(v) => setFumi('instrument', v)} cls="c3" />
            <TextIn label="Matricola analizzatore" value={fumi.instrumentSerial} onChange={(v) => setFumi('instrumentSerial', v)} />
            <TextIn label="Ultima taratura" type="date" value={fumi.calibrationDate} onChange={(v) => setFumi('calibrationDate', v)} />
            <NumIn label="T comburente" unit="°C" value={fumi.tAmbient} onChange={(v) => setFumi('tAmbient', v)} cls="c1" />
            <NumIn label="T fumi" unit="°C" value={fumi.tFumi} onChange={(v) => setFumi('tFumi', v)} cls="c1" />
            <NumIn label="O₂" unit="%" value={fumi.o2} onChange={(v) => setFumi('o2', v)} cls="c1" />
            <NumIn label="CO₂" unit="%" value={fumi.co2} onChange={(v) => setFumi('co2', v)} cls="c1" />
            <NumIn label="CO misurato" unit="ppm" value={fumi.co} onChange={(v) => setFumi('co', v)} cls="c1" />
            <NumIn label="CO ambiente" unit="ppm" value={fumi.coAmbient} onChange={(v) => setFumi('coAmbient', v)} cls="c1" />
            <NumIn label="Tiraggio" unit="Pa" value={fumi.draft} onChange={(v) => setFumi('draft', v)} cls="c1" />
            <NumIn label="Bacharach" value={fumi.bacharach} onChange={(v) => setFumi('bacharach', v)} cls="c1" />
            <NumIn label="NOx" unit="ppm" value={fumi.nox} onChange={(v) => setFumi('nox', v)} cls="c1" />
            <NumIn label="Rendimento comb." unit="%" value={fumi.efficiency} onChange={(v) => setFumi('efficiency', v)} cls="c1" />
            <NumIn label="Rend. minimo" unit="%" value={fumi.minEfficiency} onChange={(v) => setFumi('minEfficiency', v)} cls="c1" />
            <NumIn label="Potenza nominale" unit="kW" value={fumi.powerNominalKw} onChange={(v) => setFumi('powerNominalKw', v)} cls="c1" />
            <NumIn label="Potenza utilizzata" unit="kW" value={fumi.powerUsedKw} onChange={(v) => setFumi('powerUsedKw', v)} cls="c1" />
            <div className="c6 row">
              <button className="btn dark" onClick={calc}>Calcola rendimento ed esito</button>
              {fumi.co !== null && fumi.o2 !== null && <span className="tag">CO corretto: {coCorrected(fumi.co, fumi.o2)} ppm</span>}
            </div>
            <Select label="Esito prova" value={fumi.outcome} onChange={(v) => setFumi('outcome', v)} options={[['', '—'], ['conforme', 'Conforme'], ['non_conforme', 'Non conforme']]} cls="c2" />
            <Area label="Note sulla prova" value={fumi.notes} onChange={(v) => setFumi('notes', v)} cls="c4" />
          </div>
        </div>
      )}

      {tab === 'costi' && money && (
        <div className="card">
          <div className="form">
            <NumIn label="Ore di lavoro" value={i.hours} onChange={(v) => set('hours', v || 0)} cls="c2" step="0.25" />
            <NumIn label="Tariffa oraria" unit="€" value={i.rate} onChange={(v) => set('rate', v || 0)} cls="c2" />
            <NumIn label="Diritto di chiamata / trasferta" unit="€" value={i.travel} onChange={(v) => set('travel', v || 0)} cls="c2" />
          </div>
          <h2 style={{ marginTop: 18 }}>Ricambi e materiali</h2>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Descrizione</th><th style={{ width: 80 }}>Q.tà</th><th style={{ width: 110 }}>Prezzo €</th><th className="right" style={{ width: 100 }}>Importo</th><th style={{ width: 40 }} /></tr></thead>
              <tbody>
                {i.lines.map((l) => {
                  const p = l.partId ? getOne('parts', l.partId) : undefined
                  return (
                    <tr key={l.id}>
                      <td><input value={l.desc} onChange={(e) => upLine(l.id, { desc: e.target.value })} />{p && p.qty < l.qty && !i.stockApplied && <div className="small" style={{ color: 'var(--bad)' }}>Scorta insufficiente ({p.qty})</div>}</td>
                      <td><input type="number" step="any" value={l.qty} onChange={(e) => upLine(l.id, { qty: num(e.target.value) })} /></td>
                      <td><input type="number" step="any" value={l.price} onChange={(e) => upLine(l.id, { price: num(e.target.value) })} /></td>
                      <td className="right">{eur(lineTotal(l))}</td>
                      <td><button className="btn sm ghost" onClick={() => set('lines', i.lines.filter((x) => x.id !== l.id))}><Icon n="close" s={14} /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn sm" onClick={() => addLine()}><Icon n="plus" s={14} /> Voce libera</button>
            <select value={partSel} onChange={(e) => { const p = getOne('parts', e.target.value); if (p) { addLine({ desc: p.name, price: p.price, partId: p.id }); } setPartSel('') }} style={{ padding: 7, borderRadius: 8, border: '1px solid var(--line2)' }}>
              <option value="">+ dal magazzino…</option>
              {parts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.qty} disp.)</option>)}
            </select>
          </div>
          <div style={{ marginTop: 18, maxWidth: 340, marginLeft: 'auto' }}>
            {[['Manodopera', totals.labor], ['Trasferta', totals.travel], ['Ricambi', totals.parts], ['Imponibile', totals.net], [`IVA ${s.vat}%`, totals.iva]].map(([l, v]) => (
              <div key={l as string} className="row" style={{ justifyContent: 'space-between', padding: '3px 0' }}><span className="muted">{l}</span><span>{eur(v as number)}</span></div>
            ))}
            <div className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderTop: '2px solid var(--ink)', marginTop: 6, fontSize: 18, fontWeight: 700 }}><span>Totale</span><span>{eur(totals.total)}</span></div>
          </div>
          {!i.isQuote && <label className="chk" style={{ marginTop: 10 }}><input type="checkbox" checked={i.paid} onChange={(e) => set('paid', e.target.checked)} /> Pagato / incassato</label>}
        </div>
      )}

      {tab === 'foto' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 14 }}>
            <Select label="Etichetta" value={photoLabel} onChange={setPhotoLabel} options={['Targhetta', 'Anomalia', 'Prima', 'Dopo', 'Altro'].map((x) => [x, x] as [string, string])} cls="c2" />
            <button className="btn" disabled={busy} onClick={() => camRef.current?.click()}><Icon n="camera" s={16} /> Scatta foto</button>
            <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}><Icon n="upload" s={16} /> Dalla galleria</button>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
          </div>
          {i.photos.length === 0 ? <Empty>Nessuna foto. Fotografa la targhetta, le anomalie o il prima/dopo.</Empty> : (
            <div className="photos">{i.photos.map((p) => (
              <div key={p.id} className="ph"><PhotoThumb path={p.path} /><div><span>{p.label}</span><button className="btn sm ghost" onClick={() => set('photos', i.photos.filter((x) => x.id !== p.id))}><Icon n="trash" s={14} /></button></div></div>
            ))}</div>
          )}
          <p className="muted small">Le foto vengono ridotte e caricate appena c'è connessione.</p>
        </div>
      )}

      <div className="sticky-save">
        {id && canDo(st.profile?.role, 'delete') && <button className="btn danger" onClick={del}><Icon n="trash" s={16} /> Elimina</button>}
        <button className="btn" onClick={() => save(false)}>Salva</button>
        {i.status !== 'eseguito' && !i.isQuote && <button className="btn pri" onClick={() => save(true)}><Icon n="check" s={16} /> Segna eseguito e chiudi</button>}
      </div>
    </>
  )
}
