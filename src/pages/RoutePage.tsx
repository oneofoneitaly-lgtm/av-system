import { useMemo, useState } from 'react'
import { Empty, Head, Icon, Link, TextIn } from '../ui'
import { getOne, useTable } from '../lib/store'
import { StatusTag } from './shared'
import { addressOf, addDays, boilerName, fmtDate, mapsLink, mapsRoute, today } from '../lib/util'
import { KIND_LABEL } from '../lib/types'

export function RoutePage() {
  const interventions = useTable('interventions')
  const [date, setDate] = useState(today())
  const [byZone, setByZone] = useState(false)

  const list = useMemo(() => {
    const r = interventions.filter((i) => i.date === date && i.status !== 'annullato' && !i.isQuote)
    const withAddr = r.map((i) => {
      const c = getOne('clients', i.clientId)
      const b = getOne('boilers', i.boilerId)
      return { i, c, b, addr: addressOf(c, b), zone: (b?.address ? b.cap : c?.cap) || '' }
    })
    return withAddr.sort((a, z) => (byZone ? (a.zone + a.addr).localeCompare(z.zone + z.addr) : (a.i.timeStart || '99').localeCompare(z.i.timeStart || '99') || a.zone.localeCompare(z.zone)))
  }, [interventions, date, byZone])

  const route = mapsRoute(list.filter((x) => x.i.status === 'programmato' && x.addr).map((x) => x.addr))

  return (
    <>
      <Head title="Giro del giorno" sub={new Date(date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}>
        <button className="btn sm" onClick={() => setDate(addDays(date, -1))}><Icon n="back" s={15} /></button>
        <button className="btn sm" onClick={() => setDate(today())}>Oggi</button>
        <button className="btn sm" style={{ transform: 'scaleX(-1)' }} onClick={() => setDate(addDays(date, 1))}><Icon n="back" s={15} /></button>
      </Head>
      <div className="row" style={{ marginBottom: 12 }}>
        <TextIn label="Giorno" type="date" value={date} onChange={setDate} cls="c2" />
        <label className="chk" style={{ alignSelf: 'end', paddingBottom: 9 }}><input type="checkbox" checked={byZone} onChange={(e) => setByZone(e.target.checked)} /> Ordina per zona (CAP)</label>
        {route && <a className="btn dark" style={{ alignSelf: 'end' }} href={route} target="_blank" rel="noreferrer"><Icon n="route" s={16} /> Percorso completo</a>}
      </div>
      <div className="card flat">
        {list.length === 0 ? <Empty>Nessun intervento il {fmtDate(date)}.</Empty> : (
          <div className="list">
            {list.map(({ i, c, b, addr }, n) => (
              <div key={i.id} className="item" style={{ alignItems: 'flex-start' }}>
                <span className="tag flame" style={{ marginTop: 2 }}>{n + 1}</span>
                <Link to={'/interventi/' + i.id} className="grow">
                  <div className="t">{i.timeStart ? i.timeStart + ' · ' : ''}{c?.name}</div>
                  <div className="s" style={{ whiteSpace: 'normal' }}>{addr || 'Indirizzo mancante'}</div>
                  <div className="s">{KIND_LABEL[i.kind]} · {boilerName(b)}</div>
                </Link>
                <div className="row" style={{ gap: 6, flexDirection: 'column', alignItems: 'flex-end' }}>
                  <StatusTag i={i} />
                  <div className="row" style={{ gap: 6 }}>
                    {c?.phone && <a className="btn sm" href={'tel:' + c.phone}><Icon n="phone" s={15} /></a>}
                    {addr && <a className="btn sm pri" href={mapsLink(addr)} target="_blank" rel="noreferrer"><Icon n="nav" s={15} /> Naviga</a>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
