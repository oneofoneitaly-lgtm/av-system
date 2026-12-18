import { useMemo, useState } from 'react'
import { Empty, Head, Icon, Link, go } from '../ui'
import { getOne, useTable } from '../lib/store'
import { InterventionRow } from './shared'
import { addDays, fmtDate, parseISO, toISO, today } from '../lib/util'
import { KIND_LABEL } from '../lib/types'

const DOW = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

export function CalendarPage() {
  const interventions = useTable('interventions')
  const deadlines = useTable('deadlines')
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [sel, setSel] = useState(today())
  const [view, setView] = useState<'mese' | 'settimana'>('mese')

  const days = useMemo(() => {
    if (view === 'settimana') {
      const d = parseISO(sel)
      const mon = addDays(sel, -((d.getDay() + 6) % 7))
      return Array.from({ length: 7 }, (_, i) => addDays(mon, i))
    }
    const first = parseISO(month + '-01')
    const start = addDays(toISO(first), -((first.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => addDays(start, i))
  }, [month, view, sel])

  const byDay = useMemo(() => {
    const m = new Map<string, typeof interventions>()
    for (const i of interventions) {
      if (i.status === 'annullato') continue
      const a = m.get(i.date) || []
      a.push(i)
      m.set(i.date, a)
    }
    return m
  }, [interventions])
  const dlByDay = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of deadlines) if (!d.done) m.set(d.due, (m.get(d.due) || 0) + 1)
    return m
  }, [deadlines])

  const shift = (n: number) => {
    if (view === 'settimana') { setSel(addDays(sel, n * 7)); setMonth(addDays(sel, n * 7).slice(0, 7)); return }
    const d = parseISO(month + '-01')
    d.setMonth(d.getMonth() + n)
    setMonth(toISO(d).slice(0, 7))
  }
  const title = view === 'mese'
    ? parseISO(month + '-01').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
    : `${fmtDate(days[0])} – ${fmtDate(days[6])}`
  const dayList = (byDay.get(sel) || []).slice().sort((a, b) => a.timeStart.localeCompare(b.timeStart))
  const dayDeadlines = deadlines.filter((d) => !d.done && d.due === sel)

  return (
    <>
      <Head title="Calendario interventi" sub={title.charAt(0).toUpperCase() + title.slice(1)}>
        <div className="row" style={{ gap: 6 }}>
          <button className={'btn sm ' + (view === 'mese' ? 'dark' : '')} onClick={() => setView('mese')}>Mese</button>
          <button className={'btn sm ' + (view === 'settimana' ? 'dark' : '')} onClick={() => setView('settimana')}>Settimana</button>
        </div>
        <button className="btn sm" onClick={() => shift(-1)}><Icon n="back" s={15} /></button>
        <button className="btn sm" onClick={() => { setSel(today()); setMonth(today().slice(0, 7)) }}>Oggi</button>
        <button className="btn sm" onClick={() => shift(1)} style={{ transform: 'scaleX(-1)' }}><Icon n="back" s={15} /></button>
        <Link to={'/interventi/nuovo?data=' + sel} className="btn pri"><Icon n="plus" s={16} /> Intervento</Link>
      </Head>

      <div className="cal">
        {DOW.map((d) => <div key={d} className="h">{d}</div>)}
        {days.map((d) => {
          const ev = byDay.get(d) || []
          const out = view === 'mese' && d.slice(0, 7) !== month
          return (
            <div key={d} className={'d' + (out ? ' out' : '') + (d === sel ? ' sel' : '') + (d === today() ? ' today' : '')} onClick={() => setSel(d)} onDoubleClick={() => go('/interventi/nuovo?data=' + d)}>
              <b>{parseInt(d.slice(8), 10)}</b>
              {ev.slice(0, view === 'settimana' ? 8 : 2).map((i) => (
                <div key={i.id} className={'ev' + (i.isQuote ? ' q' : i.status === 'eseguito' ? ' done' : '')}>{i.timeStart ? i.timeStart + ' ' : ''}{getOne('clients', i.clientId)?.name}</div>
              ))}
              {ev.length > (view === 'settimana' ? 8 : 2) && <div className="muted" style={{ fontSize: 11 }}>+{ev.length - 2}</div>}
              {dlByDay.get(d) ? <div className="ev dl">{dlByDay.get(d)} scad.</div> : null}
            </div>
          )
        })}
      </div>

      <div className="card flat" style={{ marginTop: 14 }}>
        <h2 style={{ padding: '14px 16px 0' }}>{fmtDate(sel)} <Link to={'/interventi/nuovo?data=' + sel} className="btn sm"><Icon n="plus" s={15} /> Aggiungi</Link></h2>
        {dayList.length === 0 && dayDeadlines.length === 0 ? <Empty>Niente in programma. Tocca “Aggiungi” per fissare un intervento.</Empty> : (
          <div className="list">
            {dayList.map((i) => <InterventionRow key={i.id} i={i} showClient />)}
            {dayDeadlines.map((d) => (
              <Link key={d.id} to={'/clienti/' + d.clientId} className="item"><Icon n="bell" /><div className="grow"><div className="t">Scadenza: {getOne('clients', d.clientId)?.name}</div><div className="s">{d.title}</div></div></Link>
            ))}
          </div>
        )}
      </div>
      <p className="muted small">Doppio tocco su un giorno per creare subito un intervento. Tipi: {Object.values(KIND_LABEL).join(', ')}.</p>
    </>
  )
}
