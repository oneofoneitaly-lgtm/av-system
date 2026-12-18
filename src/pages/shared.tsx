import { useMemo } from 'react'
import { Icon, Link, go, toast } from '../ui'
import { getOne, put, useSettings, useTable } from '../lib/store'
import type { Boiler, Client, Deadline, Intervention } from '../lib/types'
import { KIND_LABEL } from '../lib/types'
import { addressOf, boilerName, dueLabel, dueStatus, fmtDate, reminderText, today, uid, DEADLINE_LABEL } from '../lib/util'
import { mailtoLink, whatsappLink } from '../lib/pdf'

export function DueTag({ due }: { due: string }) {
  const s = dueStatus(due)
  const cls = s === 'scaduta' ? 'bad' : s === 'oggi' || s === 'prossima' ? 'warn' : 'ok'
  return <span className={'tag ' + cls}>{fmtDate(due)} · {dueLabel(due)}</span>
}

export function StatusTag({ i }: { i: Intervention }) {
  if (i.isQuote) return <span className="tag blue">Preventivo</span>
  if (i.status === 'programmato') return <span className="tag flame">Programmato</span>
  if (i.status === 'annullato') return <span className="tag">Annullato</span>
  return <span className="tag ok">Eseguito</span>
}

export function InterventionRow({ i, showClient }: { i: Intervention; showClient?: boolean }) {
  const client = getOne('clients', i.clientId)
  const boiler = getOne('boilers', i.boilerId)
  return (
    <Link to={'/interventi/' + i.id} className="item">
      <Icon n="wrench" />
      <div className="grow">
        <div className="t">{showClient ? client?.name : KIND_LABEL[i.kind]}{showClient ? ' · ' + KIND_LABEL[i.kind] : ''}</div>
        <div className="s">{fmtDate(i.date)}{i.timeStart ? ' ore ' + i.timeStart : ''} · {boilerName(boiler)}{i.technician ? ' · ' + i.technician : ''}</div>
      </div>
      <StatusTag i={i} />
    </Link>
  )
}

export function ContactButtons({ client, text, subject }: { client: Client | undefined; text: string; subject: string }) {
  if (!client) return null
  return (
    <div className="row" style={{ gap: 6 }}>
      {client.phone && <a className="btn sm" href={'tel:' + client.phone} onClick={(e) => e.stopPropagation()} title="Chiama"><Icon n="phone" s={15} /></a>}
      {client.phone && <a className="btn sm" target="_blank" rel="noreferrer" href={whatsappLink(client.phone, text)} onClick={(e) => e.stopPropagation()} title="WhatsApp"><Icon n="chat" s={15} /></a>}
      {client.email && <a className="btn sm" href={mailtoLink(client.email, subject, text)} onClick={(e) => e.stopPropagation()} title="Email"><Icon n="mail" s={15} /></a>}
    </div>
  )
}

export function DeadlineRow({ d, showClient = true }: { d: Deadline; showClient?: boolean }) {
  const s = useSettings()
  const client = getOne('clients', d.clientId)
  const boiler = getOne('boilers', d.boilerId)
  const what = d.kind === 'controllo' ? 'il controllo/manutenzione della caldaia' : d.title.toLowerCase()
  const text = client ? reminderText(s, client, d.due, what) : ''
  return (
    <div className="item" onClick={() => d.boilerId ? go('/interventi/nuovo?cliente=' + d.clientId + '&impianto=' + d.boilerId + '&data=' + (d.due < today() ? today() : d.due)) : client && go('/clienti/' + client.id)}>
      <Icon n="bell" />
      <div className="grow">
        <div className="t">{showClient ? client?.name || 'Cliente' : d.title}</div>
        <div className="s">{showClient ? d.title : ''}{boiler ? (showClient ? ' · ' : '') + boilerName(boiler) : ''}{client && showClient ? ' · ' + addressOf(client, boiler) : ''}</div>
        {d.contactedAt && <div className="s">Avvisato il {fmtDate(d.contactedAt)}</div>}
      </div>
      <DueTag due={d.due} />
      <div className="row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
        <span onClick={() => put('deadlines', { ...d, contactedAt: today() })}>
          <ContactButtons client={client} text={text} subject={`Scadenza ${DEADLINE_LABEL[d.kind]}`} />
        </span>
        <button className="btn sm" title="Segna come fatta" onClick={() => { put('deadlines', { ...d, done: true, doneDate: today() }); toast('Scadenza chiusa') }}><Icon n="check" s={15} /></button>
      </div>
    </div>
  )
}

export function newDeadline(p: Partial<Deadline> & { clientId: string }): Deadline {
  return {
    id: uid(), boilerId: '', contractId: '', kind: 'altro', title: '', due: today(), done: false, doneDate: '', contactedAt: '', ...p,
  }
}

export function useNextDue(boilerId: string): Deadline | undefined {
  const all = useTable('deadlines')
  return useMemo(() => all.filter((d) => d.boilerId === boilerId && d.kind === 'controllo' && !d.done).sort((a, b) => a.due.localeCompare(b.due))[0], [all, boilerId])
}

export function BoilerLine({ b }: { b: Boiler }) {
  const nd = useNextDue(b.id)
  return (
    <Link to={'/impianti/' + b.id} className="item">
      <Icon n="flame" />
      <div className="grow">
        <div className="t">{boilerName(b)}</div>
        <div className="s">{[b.serial && 'Matr. ' + b.serial, b.fuel, b.powerKw ? b.powerKw + ' kW' : '', b.address].filter(Boolean).join(' · ')}</div>
      </div>
      {nd ? <DueTag due={nd.due} /> : <span className="tag">Nessuna scadenza</span>}
    </Link>
  )
}
