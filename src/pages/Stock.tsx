import { useState } from 'react'
import { Empty, Head, Icon, NumIn, TextIn, toast } from '../ui'
import { canDo, put, remove, useStatus, useTable } from '../lib/store'
import type { Part } from '../lib/types'
import { eur, uid } from '../lib/util'

const blank = (): Part => ({ id: uid(), code: '', name: '', unit: 'pz', qty: 0, minQty: 1, cost: 0, price: 0, supplier: '' })

export function StockPage() {
  const st = useStatus()
  const parts = useTable('parts')
  const edit = canDo(st.profile?.role, 'stock')
  const [q, setQ] = useState('')
  const [f, setF] = useState<Part | null>(null)
  const [onlyLow, setOnlyLow] = useState(false)
  const rows = parts
    .filter((p) => (!onlyLow || p.qty <= p.minQty) && (p.name + p.code + p.supplier).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  const low = parts.filter((p) => p.qty <= p.minQty).length

  return (
    <>
      <Head title="Magazzino ricambi" sub={`${parts.length} articoli${low ? ` · ${low} sotto scorta` : ''}`}>
        {edit && <button className="btn pri" onClick={() => setF(blank())}><Icon n="plus" s={16} /> Nuovo articolo</button>}
      </Head>

      {f && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="form">
            <TextIn label="Codice" value={f.code} onChange={(v) => setF({ ...f, code: v })} />
            <TextIn label="Descrizione *" value={f.name} onChange={(v) => setF({ ...f, name: v })} cls="c3" />
            <TextIn label="Unità" value={f.unit} onChange={(v) => setF({ ...f, unit: v })} cls="c1" />
            <NumIn label="Giacenza" value={f.qty} onChange={(v) => setF({ ...f, qty: v || 0 })} cls="c1" />
            <NumIn label="Scorta minima" value={f.minQty} onChange={(v) => setF({ ...f, minQty: v || 0 })} cls="c1" />
            <NumIn label="Costo acquisto" unit="€" value={f.cost} onChange={(v) => setF({ ...f, cost: v || 0 })} cls="c1" />
            <NumIn label="Prezzo vendita" unit="€" value={f.price} onChange={(v) => setF({ ...f, price: v || 0 })} cls="c1" />
            <TextIn label="Fornitore" value={f.supplier} onChange={(v) => setF({ ...f, supplier: v })} cls="c3" />
            <div className="c6 row">
              <button className="btn pri" onClick={() => { if (!f.name.trim()) { toast('Inserisci la descrizione'); return } put('parts', f); setF(null); toast('Articolo salvato') }}>Salva</button>
              <button className="btn" onClick={() => setF(null)}>Annulla</button>
              {parts.some((p) => p.id === f.id) && canDo(st.profile?.role, 'delete') && <button className="btn danger" onClick={() => { if (confirm('Eliminare articolo?')) { remove('parts', f.id); setF(null) } }}><Icon n="trash" s={16} /></button>}
            </div>
          </div>
        </div>
      )}

      <div className="row" style={{ marginBottom: 12 }}>
        <div className="field grow"><input placeholder="Cerca articolo, codice, fornitore…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <label className="chk"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Solo sotto scorta</label>
      </div>
      <div className="card flat" style={{ overflowX: 'auto' }}>
        {rows.length === 0 ? <Empty>{parts.length ? 'Nessun articolo trovato.' : 'Magazzino vuoto. Aggiungi i ricambi che usi più spesso: verranno scalati in automatico a fine intervento.'}</Empty> : (
          <table className="table">
            <thead><tr><th>Articolo</th><th>Giacenza</th>{edit && <th className="right">Costo</th>}{edit && <th className="right">Prezzo</th>}<th /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b><div className="muted small">{[p.code, p.supplier].filter(Boolean).join(' · ')}</div></td>
                  <td><span className={'tag ' + (p.qty <= 0 ? 'bad' : p.qty <= p.minQty ? 'warn' : 'ok')}>{p.qty} {p.unit}</span>{p.qty <= p.minQty && <div className="small" style={{ color: 'var(--warn)' }}>min. {p.minQty}</div>}</td>
                  {edit && <td className="right">{eur(p.cost)}</td>}
                  {edit && <td className="right">{eur(p.price)}</td>}
                  <td className="right">{edit && <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                    <button className="btn sm" onClick={() => put('parts', { ...p, qty: p.qty - 1 })}>−</button>
                    <button className="btn sm" onClick={() => put('parts', { ...p, qty: p.qty + 1 })}>+</button>
                    <button className="btn sm" onClick={() => setF(p)}>Modifica</button>
                  </div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}
