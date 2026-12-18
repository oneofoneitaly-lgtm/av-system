import { useState } from 'react'
import { Area, Empty, Field, Head, Icon, NumIn, Select, TextIn, toast } from '../ui'
import { canDo, getAll, getOne, put, remove, useStatus, useTable } from '../lib/store'
import type { Contract } from '../lib/types'
import { addMonths, boilerName, daysBetween, eur, fmtDate, today, uid } from '../lib/util'
import { newDeadline } from './shared'

function syncDeadline(k: Contract) {
  const existing = getAll('deadlines').find((d) => d.contractId === k.id && !d.done)
  if (k.status !== 'attivo') { if (existing) put('deadlines', { ...existing, done: true, doneDate: today() }); return }
  if (existing) put('deadlines', { ...existing, due: k.end })
  else put('deadlines', newDeadline({ clientId: k.clientId, contractId: k.id, kind: 'contratto', title: `Scadenza contratto ${k.number}`, due: k.end }))
}

export function ContractsPage() {
  const st = useStatus()
  const contracts = useTable('contracts')
  const clients = useTable('clients')
  const boilers = useTable('boilers')
  const [f, setF] = useState<Contract | null>(null)
  if (!canDo(st.profile?.role, 'contracts')) return <Empty>Sezione riservata a amministrazione e segreteria.</Empty>

  const blank = (): Contract => ({
    id: uid(), number: `${today().slice(0, 4)}/${String(contracts.length + 1).padStart(3, '0')}`, clientId: '', boilerIds: [], start: today(),
    end: addMonths(today(), 12), fee: 0, autoRenew: true, status: 'attivo', notes: '',
  })
  const rows = [...contracts].sort((a, b) => a.end.localeCompare(b.end))
  const cb = f ? boilers.filter((b) => b.clientId === f.clientId) : []
  const revenue = contracts.filter((k) => k.status === 'attivo').reduce((s, k) => s + k.fee, 0)

  const save = () => {
    if (!f) return
    if (!f.clientId) { toast('Scegli il cliente'); return }
    put('contracts', f)
    syncDeadline(f)
    setF(null)
    toast('Contratto salvato')
  }
  const renew = (k: Contract) => {
    const n = { ...k, start: k.end, end: addMonths(k.end, 12), status: 'attivo' as const }
    put('contracts', n)
    syncDeadline(n)
    toast('Contratto rinnovato di 12 mesi')
  }

  return (
    <>
      <Head title="Contratti di manutenzione" sub={`${contracts.filter((k) => k.status === 'attivo').length} attivi · canoni annui ${eur(revenue)}`}>
        <button className="btn pri" onClick={() => setF(blank())}><Icon n="plus" s={16} /> Nuovo contratto</button>
      </Head>
      {f && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="form">
            <TextIn label="Numero" value={f.number} onChange={(v) => setF({ ...f, number: v })} cls="c2" />
            <Field label="Cliente *" cls="c4">
              <select value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value, boilerIds: [] })}>
                <option value="">— scegli —</option>
                {[...clients].sort((a, b) => a.name.localeCompare(b.name, 'it')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            {cb.length > 0 && (
              <div className="c6"><span className="muted small">Impianti coperti</span>
                <div className="row" style={{ marginTop: 4 }}>{cb.map((b) => (
                  <label key={b.id} className="chk"><input type="checkbox" checked={f.boilerIds.includes(b.id)} onChange={(e) => setF({ ...f, boilerIds: e.target.checked ? [...f.boilerIds, b.id] : f.boilerIds.filter((x) => x !== b.id) })} />{boilerName(b)}</label>
                ))}</div>
              </div>
            )}
            <TextIn label="Inizio" type="date" value={f.start} onChange={(v) => setF({ ...f, start: v, end: addMonths(v, 12) })} />
            <TextIn label="Fine" type="date" value={f.end} onChange={(v) => setF({ ...f, end: v })} />
            <NumIn label="Canone annuo" unit="€" value={f.fee} onChange={(v) => setF({ ...f, fee: v || 0 })} />
            <Select label="Stato" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[['attivo', 'Attivo'], ['scaduto', 'Scaduto'], ['disdetto', 'Disdetto']]} />
            <label className="chk c2" style={{ alignSelf: 'end', paddingBottom: 9 }}><input type="checkbox" checked={f.autoRenew} onChange={(e) => setF({ ...f, autoRenew: e.target.checked })} /> Rinnovo automatico</label>
            <Area label="Note" value={f.notes} onChange={(v) => setF({ ...f, notes: v })} />
            <div className="c6 row">
              <button className="btn pri" onClick={save}>Salva contratto</button>
              <button className="btn" onClick={() => setF(null)}>Annulla</button>
              {contracts.some((k) => k.id === f.id) && canDo(st.profile?.role, 'delete') && <button className="btn danger" onClick={() => { if (confirm('Eliminare il contratto?')) { for (const d of getAll('deadlines').filter((x) => x.contractId === f.id)) remove('deadlines', d.id); remove('contracts', f.id); setF(null) } }}><Icon n="trash" s={16} /></button>}
            </div>
          </div>
        </div>
      )}
      <div className="card flat">
        {rows.length === 0 ? <Empty>Nessun contratto. Registra i contratti annuali per ricevere l'avviso prima del rinnovo.</Empty> : (
          <div className="list">{rows.map((k) => {
            const d = daysBetween(today(), k.end)
            return (
              <div key={k.id} className="item" onClick={() => setF(k)}>
                <Icon n="doc" />
                <div className="grow">
                  <div className="t">{getOne('clients', k.clientId)?.name} · n. {k.number}</div>
                  <div className="s">{fmtDate(k.start)} → {fmtDate(k.end)} · {eur(k.fee)}/anno{k.autoRenew ? ' · rinnovo automatico' : ''}</div>
                </div>
                <span className={'tag ' + (k.status !== 'attivo' ? '' : d < 0 ? 'bad' : d <= 60 ? 'warn' : 'ok')}>{k.status !== 'attivo' ? k.status : d < 0 ? 'scaduto' : `tra ${d} g`}</span>
                {k.status === 'attivo' && d <= 60 && <button className="btn sm" onClick={(e) => { e.stopPropagation(); renew(k) }}>Rinnova</button>}
              </div>
            )
          })}</div>
        )}
      </div>
    </>
  )
}
