import { useRef, useState } from 'react'
import { Empty, Head, Icon, NumIn, Select, Tabs, TextIn, toast } from '../ui'
import {
  canDo, getAll, makeBackup, put, resetConfig, restoreBackup, setUserRole, signOut, sync, useProfiles, useSettings, useStatus,
} from '../lib/store'
import type { Role, Settings } from '../lib/types'
import { downloadBlob, fmtDate, today } from '../lib/util'
import { exportCsv, importClientsCsv, importTemplate } from '../lib/csv'
import { askNotificationPermission, buildAlerts, isNative, rescheduleNotifications } from '../lib/notify'
import { addressOf, boilerName } from '../lib/util'
import { getOne } from '../lib/store'
import { KIND_LABEL } from '../lib/types'

export function SettingsPage() {
  const st = useStatus()
  const saved = useSettings()
  const profiles = useProfiles()
  const role = st.profile?.role
  const staff = canDo(role, 'settings')
  const [tab, setTab] = useState<'azienda' | 'avvisi' | 'utenti' | 'dati' | 'account'>(staff ? 'azienda' : 'account')
  const [s, setS] = useState<Settings>(saved)
  const [days, setDays] = useState(saved.notifyDays.join(', '))
  const fileRef = useRef<HTMLInputElement>(null)
  const restoreRef = useRef<HTMLInputElement>(null)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }))

  const save = () => {
    const nd = days.split(/[ ,;]+/).map((x) => parseInt(x, 10)).filter((x) => !isNaN(x) && x >= 0)
    put('settings', { ...s, id: 'main', notifyDays: nd.length ? nd : [30, 7, 0] })
    toast('Impostazioni salvate')
    setTimeout(() => void rescheduleNotifications(), 500)
  }

  const exportAll = (what: 'clienti' | 'impianti' | 'interventi') => {
    if (what === 'clienti') exportCsv('clienti.csv', getAll('clients').map((c) => ({ Nome: c.name, Tipo: c.kind, Indirizzo: c.address, Città: c.city, CAP: c.cap, Provincia: c.province, Telefono: c.phone, Email: c.email, 'Codice fiscale': c.cf, 'P.IVA': c.piva, Note: c.notes })))
    if (what === 'impianti') exportCsv('impianti.csv', getAll('boilers').map((b) => ({ Cliente: getOne('clients', b.clientId)?.name, Impianto: boilerName(b), Marca: b.brand, Modello: b.model, Matricola: b.serial, Combustibile: b.fuel, 'Potenza kW': b.powerKw, Installazione: b.installDate, Indirizzo: addressOf(getOne('clients', b.clientId), b) })))
    if (what === 'interventi') exportCsv('interventi.csv', getAll('interventions').map((i) => ({ Numero: i.number, Data: fmtDate(i.date), Cliente: getOne('clients', i.clientId)?.name, Impianto: boilerName(getOne('boilers', i.boilerId)), Tipo: KIND_LABEL[i.kind], Stato: i.status, Tecnico: i.technician, Descrizione: i.description, Esito: i.outcome, 'Pagato': i.paid ? 'sì' : 'no' })))
  }

  const doImport = async (f?: File) => {
    if (!f) return
    try {
      const r = await importClientsCsv(f)
      toast(`Importati ${r.clients} clienti e ${r.boilers} impianti${r.skipped ? ` (${r.skipped} righe saltate)` : ''}`)
    } catch { toast('File non leggibile') }
  }
  const doRestore = async (f?: File) => {
    if (!f) return
    if (!confirm('Ripristinare i dati dal backup? Le schede con lo stesso codice verranno sovrascritte.')) return
    try { toast(`Ripristinati ${restoreBackup(JSON.parse(await f.text()))} elementi`) } catch { toast('Backup non valido') }
  }

  return (
    <>
      <Head title="Impostazioni" sub={st.profile?.full_name} />
      <Tabs value={tab} onChange={setTab} items={[
        ...(staff ? [['azienda', 'Azienda'], ['avvisi', 'Avvisi e tariffe']] as Array<[typeof tab, string]> : []),
        ...(canDo(role, 'users') ? [['utenti', 'Utenti']] as Array<[typeof tab, string]> : []),
        ['dati', 'Dati e backup'],
        ['account', 'Account'],
      ]} />

      {tab === 'azienda' && (
        <div className="card">
          <p className="muted small" style={{ marginTop: 0 }}>Questi dati compaiono nell'intestazione di rapporti, preventivi e libretti PDF.</p>
          <div className="form">
            <TextIn label="Ragione sociale" value={s.name} onChange={(v) => set('name', v)} cls="c4" />
            <TextIn label="Partita IVA" value={s.piva} onChange={(v) => set('piva', v)} />
            <TextIn label="Indirizzo" value={s.address} onChange={(v) => set('address', v)} cls="c3" />
            <TextIn label="Città" value={s.city} onChange={(v) => set('city', v)} />
            <TextIn label="CAP" value={s.cap} onChange={(v) => set('cap', v)} cls="c1" />
            <TextIn label="Codice fiscale" value={s.cf} onChange={(v) => set('cf', v)} />
            <TextIn label="N. REA" value={s.rea} onChange={(v) => set('rea', v)} />
            <TextIn label="Telefono" value={s.phone} onChange={(v) => set('phone', v)} />
            <TextIn label="Email" value={s.email} onChange={(v) => set('email', v)} cls="c3" />
            <TextIn label="PEC" value={s.pec} onChange={(v) => set('pec', v)} cls="c3" />
          </div>
          <div style={{ marginTop: 14 }}><button className="btn pri" onClick={save}>Salva</button></div>
        </div>
      )}

      {tab === 'avvisi' && (
        <div className="card">
          <div className="form">
            <TextIn label="Avvisi di scadenza (giorni prima, separati da virgola)" value={days} onChange={setDays} cls="c4" placeholder="60, 30, 7, 0" />
            <NumIn label="IVA" unit="%" value={s.vat} onChange={(v) => set('vat', v || 0)} />
            <NumIn label="Tariffa oraria predefinita" unit="€" value={s.hourlyRate} onChange={(v) => set('hourlyRate', v || 0)} cls="c3" />
            <NumIn label="Diritto di chiamata predefinito" unit="€" value={s.travel} onChange={(v) => set('travel', v || 0)} cls="c3" />
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn pri" onClick={save}>Salva</button>
            <button className="btn" onClick={async () => { const ok = await askNotificationPermission(); toast(ok ? 'Notifiche attivate' : 'Permesso notifiche negato'); void rescheduleNotifications() }}><Icon n="bell" s={16} /> Attiva notifiche su questo dispositivo</button>
          </div>
          <p className="muted small">{isNative() ? `Sull'app Android gli avvisi sono programmati sul telefono e arrivano anche senza connessione (${buildAlerts().length} in programma).` : 'Sul web gli avvisi compaiono in Home quando apri il gestionale. Per avvisi a telefono chiuso usa l\'app Android.'}</p>
        </div>
      )}

      {tab === 'utenti' && (
        <div className="card flat">
          <div className="list">
            {profiles.map((p) => (
              <div key={p.id} className="item" style={{ cursor: 'default' }}>
                <Icon n="users" /><div className="grow"><div className="t">{p.full_name}</div><div className="s">{p.email}</div></div>
                <Select label="" value={p.role} cls="" onChange={(v) => void setUserRole(p.id, v as Role)} options={[['admin', 'Amministratore'], ['segreteria', 'Segreteria'], ['tecnico', 'Tecnico']]} />
              </div>
            ))}
            {profiles.length === 0 && <Empty>Nessun utente.</Empty>}
          </div>
          <div style={{ padding: 16, borderTop: '1px solid var(--line)' }} className="muted small">
            Per aggiungere una persona: Supabase → Authentication → Users → Add user (email e password). Al primo accesso compare qui come “Tecnico”: scegli il ruolo.
            <br /><b>Amministratore</b>: tutto. <b>Segreteria</b>: tutto tranne gli utenti. <b>Tecnico</b>: clienti, impianti, interventi e foto; non vede costi, contratti né impostazioni e non può eliminare.
          </div>
        </div>
      )}

      {tab === 'dati' && (
        <div className="grid g2">
          <div className="card">
            <h2>Importa da Excel / CSV</h2>
            <p className="muted small">File con colonne tipo: Nome, Indirizzo, Città, CAP, Telefono, Email, Marca, Modello, Matricola, Combustibile, Potenza kW, Scadenza. In Excel usa “Salva come CSV”.</p>
            <div className="row">
              <button className="btn" onClick={importTemplate}><Icon n="download" s={16} /> Scarica modello</button>
              <button className="btn pri" onClick={() => fileRef.current?.click()}><Icon n="upload" s={16} /> Importa file</button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>
          <div className="card">
            <h2>Esporta (apribile in Excel)</h2>
            <div className="row">
              <button className="btn" onClick={() => exportAll('clienti')}>Clienti</button>
              <button className="btn" onClick={() => exportAll('impianti')}>Impianti</button>
              <button className="btn" onClick={() => exportAll('interventi')}>Interventi</button>
            </div>
          </div>
          <div className="card" style={{ gridColumn: '1/-1' }}>
            <h2>Backup completo</h2>
            <p className="muted small">{st.mode === 'remote' ? `Backup automatico settimanale nel cloud (attivato all'apertura da amministratore o segreteria). Ultimo: ${saved.lastBackup ? fmtDate(saved.lastBackup.slice(0, 10)) : 'non ancora eseguito'}.` : 'Modalità locale: scarica un backup per non perdere i dati.'}</p>
            <div className="row">
              <button className="btn dark" onClick={() => downloadBlob(new Blob([JSON.stringify(makeBackup())], { type: 'application/json' }), `backup-av-system-${today()}.json`)}><Icon n="download" s={16} /> Scarica backup</button>
              {canDo(role, 'settings') && <button className="btn" onClick={() => restoreRef.current?.click()}>Ripristina da file…</button>}
              <input ref={restoreRef} type="file" accept=".json,application/json" hidden onChange={(e) => { void doRestore(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>
        </div>
      )}

      {tab === 'account' && (
        <div className="card">
          <div className="grid g2 small">
            <div><span className="muted">Utente</span><br /><b>{st.profile?.full_name}</b> · {st.profile?.email}</div>
            <div><span className="muted">Ruolo</span><br /><b>{role === 'admin' ? 'Amministratore' : role === 'segreteria' ? 'Segreteria' : 'Tecnico'}</b></div>
            <div><span className="muted">Sincronizzazione</span><br />{st.mode === 'remote' ? (st.online ? 'Attiva' : 'Offline: le modifiche partiranno appena torna la rete') : 'Solo questo dispositivo (modalità prova)'}</div>
            <div><span className="muted">Ultimo aggiornamento</span><br />{st.lastSync ? new Date(st.lastSync).toLocaleString('it-IT') : '—'} {st.pending ? `· ${st.pending} modifiche da inviare` : ''}</div>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" onClick={() => void sync()}>Sincronizza ora</button>
            <button className="btn" onClick={() => void signOut()}>Esci</button>
            {canDo(role, 'users') && <button className="btn danger" onClick={() => { if (confirm('Scollegare questo dispositivo dal database?')) resetConfig() }}>Cambia database</button>}
          </div>
        </div>
      )}
    </>
  )
}
