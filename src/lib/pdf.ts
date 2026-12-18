import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { Boiler, Client, Intervention, Settings } from './types'
import { KIND_LABEL } from './types'
import { addressOf, boilerName, coCorrected, downloadBlob, eur, fmtDate, interventionTotals, lineTotal, num, phoneDigits, safeName } from './util'

const INK: [number, number, number] = [27, 31, 39]
const FLAME: [number, number, number] = [232, 89, 12]
const GREY: [number, number, number] = [110, 116, 128]

function header(doc: jsPDF, s: Settings, title: string, subtitle: string) {
  const w = doc.internal.pageSize.getWidth()
  doc.setFillColor(...INK)
  doc.rect(0, 0, w, 26, 'F')
  doc.setFillColor(...FLAME)
  doc.rect(0, 26, w, 1.4, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(s.name || 'A.V. SYSTEM s.r.l.', 14, 12)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const l1 = [s.address, [s.cap, s.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const l2 = [s.piva ? 'P.IVA ' + s.piva : '', s.phone ? 'Tel. ' + s.phone : '', s.email].filter(Boolean).join('  ·  ')
  doc.text(l1 || ' ', 14, 18)
  doc.text(l2 || ' ', 14, 22.5)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(title, w - 14, 12, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(subtitle, w - 14, 18, { align: 'right' })
  doc.setTextColor(...INK)
}

function footer(doc: jsPDF, s: Settings) {
  const n = doc.getNumberOfPages()
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  for (let p = 1; p <= n; p++) {
    doc.setPage(p)
    doc.setFontSize(7.5)
    doc.setTextColor(...GREY)
    doc.text(`${s.name || ''}${s.piva ? ' · P.IVA ' + s.piva : ''}`, 14, h - 8)
    doc.text(`Pagina ${p} di ${n}`, w - 14, h - 8, { align: 'right' })
  }
  doc.setTextColor(...INK)
}

function section(doc: jsPDF, y: number, title: string): number {
  const h = doc.internal.pageSize.getHeight()
  if (y > h - 40) { doc.addPage(); y = 18 }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...FLAME)
  doc.text(title.toUpperCase(), 14, y)
  doc.setDrawColor(220, 220, 224)
  doc.line(14, y + 1.6, doc.internal.pageSize.getWidth() - 14, y + 1.6)
  doc.setTextColor(...INK)
  doc.setFont('helvetica', 'normal')
  return y + 6
}

function kv(doc: jsPDF, y: number, rows: Array<[string, string]>, cols = 2): number {
  const w = doc.internal.pageSize.getWidth() - 28
  const colW = w / cols
  doc.setFontSize(8.5)
  let yy = y
  rows.forEach((r, i) => {
    const col = i % cols
    if (col === 0 && i > 0) yy += 8
    const x = 14 + col * colW
    doc.setTextColor(...GREY)
    doc.text(r[0], x, yy)
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    const v = doc.splitTextToSize(r[1] || '—', colW - 4)[0]
    doc.text(v, x, yy + 4)
    doc.setFont('helvetica', 'normal')
  })
  return yy + 9
}

function textBlock(doc: jsPDF, y: number, label: string, text: string): number {
  if (!text) return y
  const w = doc.internal.pageSize.getWidth() - 28
  doc.setFontSize(8.5)
  doc.setTextColor(...GREY)
  doc.text(label, 14, y)
  doc.setTextColor(...INK)
  const lines = doc.splitTextToSize(text, w) as string[]
  doc.text(lines, 14, y + 4.5)
  return y + 4.5 + lines.length * 4.2 + 3
}

const f = (v: number | null | undefined, unit = ''): string => (v === null || v === undefined || v === ('' as unknown) ? '—' : String(v) + (unit ? ' ' + unit : ''))

export function buildInterventionPdf(i: Intervention, client: Client | undefined, boiler: Boiler | undefined, s: Settings, withCosts = true): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const isQuote = i.isQuote
  const title = isQuote ? 'PREVENTIVO' : i.kind === 'controllo_fumi' ? 'RAPPORTO CONTROLLO FUMI' : 'RAPPORTO DI INTERVENTO'
  header(doc, s, title, `${i.number ? 'N. ' + i.number + '  ·  ' : ''}del ${fmtDate(i.date)}`)
  let y = 38

  y = section(doc, y, 'Cliente')
  y = kv(doc, y, [
    ['Cliente', client?.name || '—'],
    ['Indirizzo', addressOf(client)],
    ['Telefono', [client?.phone, client?.phone2].filter(Boolean).join(' / ')],
    ['Email', client?.email || ''],
    ['Cod. fiscale / P.IVA', [client?.cf, client?.piva].filter(Boolean).join(' / ')],
  ])

  y = section(doc, y, 'Impianto')
  y = kv(doc, y, [
    ['Apparecchio', boilerName(boiler)],
    ['Matricola', boiler?.serial || ''],
    ['Combustibile', boiler?.fuel || ''],
    ['Potenza nominale', boiler?.powerKw ? boiler.powerKw + ' kW' : ''],
    ['Ubicazione impianto', addressOf(client, boiler)],
    ['Cod. catasto impianti', boiler?.curit || ''],
  ])

  y = section(doc, y, isQuote ? 'Lavori proposti' : 'Intervento')
  y = kv(doc, y, [
    ['Tipo', KIND_LABEL[i.kind]],
    ['Data', fmtDate(i.date) + (i.timeStart ? `  ore ${i.timeStart}${i.timeEnd ? '–' + i.timeEnd : ''}` : '')],
    ['Tecnico', i.technician || ''],
    ['Esito', i.outcome === 'ok' ? 'Regolare' : i.outcome === 'ok_prescrizioni' ? 'Regolare con prescrizioni' : i.outcome === 'fuori_servizio' ? 'Apparecchio fuori servizio' : ''],
  ])
  y = textBlock(doc, y, isQuote ? 'Descrizione lavori' : 'Lavori eseguiti', i.description)
  y = textBlock(doc, y, 'Anomalie riscontrate', i.anomalies)
  y = textBlock(doc, y, 'Prescrizioni / raccomandazioni', i.prescriptions)

  if (i.fumi && !isQuote) {
    const m = i.fumi
    y = section(doc, y, 'Controllo fumi - analisi di combustione')
    autoTable(doc, {
      startY: y,
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 1.6, lineColor: [210, 212, 218], lineWidth: 0.1 },
      headStyles: { fillColor: INK, textColor: 255 },
      head: [['Parametro', 'Valore', 'Parametro', 'Valore']],
      body: [
        ['Temperatura fumi', f(m.tFumi, '°C'), 'Temperatura comburente', f(m.tAmbient, '°C')],
        ['O2 nei fumi', f(m.o2, '%'), 'CO2 nei fumi', f(m.co2, '%')],
        ['CO misurato', f(m.co, 'ppm'), 'CO corretto (a 0% di O2)', m.co !== null && m.o2 !== null ? coCorrected(m.co, m.o2) + ' ppm' : '—'],
        ['CO ambiente', f(m.coAmbient, 'ppm'), 'Tiraggio', f(m.draft, 'Pa')],
        ['Indice di fumosità (Bacharach)', f(m.bacharach), 'NOx', f(m.nox, 'ppm')],
        ['Rendimento di combustione', f(m.efficiency, '%'), 'Rendimento minimo di legge', f(m.minEfficiency, '%')],
        ['Potenza nominale', f(m.powerNominalKw, 'kW'), 'Potenza utilizzata', f(m.powerUsedKw, 'kW')],
      ],
      columnStyles: { 0: { fontStyle: 'bold' }, 2: { fontStyle: 'bold' } },
      margin: { left: 14, right: 14 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
    y = kv(doc, y, [
      ['Analizzatore', m.instrument],
      ['Matricola analizzatore', m.instrumentSerial],
      ['Ultima taratura', m.calibrationDate ? fmtDate(m.calibrationDate) : ''],
      ['Esito prova', m.outcome === 'conforme' ? 'CONFORME' : m.outcome === 'non_conforme' ? 'NON CONFORME' : ''],
    ])
    y = textBlock(doc, y, 'Note sulla prova', m.notes)
  }

  const hasCosts = withCosts && (i.hours > 0 || i.lines.length > 0 || i.travel > 0)
  if (hasCosts) {
    y = section(doc, y, isQuote ? 'Preventivo di spesa' : 'Materiali e manodopera')
    const t = interventionTotals(i, s.vat)
    const body: string[][] = []
    if (i.hours > 0) body.push(['Manodopera', String(i.hours) + ' h', eur(i.rate), eur(t.labor)])
    if (i.travel > 0) body.push(['Diritto di chiamata / trasferta', '1', eur(i.travel), eur(i.travel)])
    for (const l of i.lines) body.push([l.desc, String(l.qty), eur(l.price), eur(lineTotal(l))])
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 1.8 },
      headStyles: { fillColor: INK, textColor: 255 },
      head: [['Descrizione', 'Q.tà', 'Prezzo', 'Importo']],
      body,
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      foot: [
        ['', '', 'Imponibile', eur(t.net)],
        ['', '', `IVA ${s.vat}%`, eur(t.iva)],
        ['', '', 'TOTALE', eur(t.total)],
      ],
      footStyles: { fillColor: [244, 241, 236], textColor: INK, fontStyle: 'bold', halign: 'right' },
      margin: { left: 14, right: 14 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
  }

  y = textBlock(doc, y, 'Note', i.notes)

  const h = doc.internal.pageSize.getHeight()
  if (y > h - 20) { doc.addPage(); y = 20 }
  y = Math.max(y + 4, h - 24)
  doc.setDrawColor(150, 154, 162)
  doc.line(14, y, 84, y)
  doc.line(120, y, 196, y)
  doc.setFontSize(8)
  doc.setTextColor(...GREY)
  doc.text('Il tecnico', 14, y + 4)
  doc.text(isQuote ? 'Per accettazione - il cliente' : 'Il cliente', 120, y + 4)

  footer(doc, s)
  const base = isQuote ? 'Preventivo' : i.kind === 'controllo_fumi' ? 'Controllo fumi' : 'Rapporto'
  return { doc, filename: safeName(`${base} ${i.number ? i.number.replace('/', '-') + ' ' : ''}${client?.name || ''} ${i.date}`) + '.pdf' }
}

export function buildLibrettoPdf(boiler: Boiler, client: Client | undefined, interventions: Intervention[], s: Settings): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  header(doc, s, 'LIBRETTO DI IMPIANTO', `Riepilogo al ${fmtDate(new Date().toISOString().slice(0, 10))}`)
  let y = 38
  y = section(doc, y, '1. Scheda identificativa')
  y = kv(doc, y, [
    ['Responsabile / cliente', client?.name || ''],
    ['Cod. fiscale / P.IVA', [client?.cf, client?.piva].filter(Boolean).join(' / ')],
    ['Ubicazione impianto', addressOf(client, boiler)],
    ['Telefono', client?.phone || ''],
    ['Cod. catasto regionale impianti', boiler.curit],
    ['Ubicazione apparecchio', boiler.location],
  ])
  y = section(doc, y, '2. Generatore di calore')
  y = kv(doc, y, [
    ['Costruttore', boiler.brand],
    ['Modello', boiler.model],
    ['Matricola', boiler.serial],
    ['Tipologia', boiler.type],
    ['Combustibile', boiler.fuel],
    ['Potenza termica nominale', boiler.powerKw ? boiler.powerKw + ' kW' : ''],
    ['Data installazione', boiler.installDate ? fmtDate(boiler.installDate) : ''],
    ['Periodicità controlli', boiler.cadenceMonths + ' mesi'],
  ])
  const done = interventions.filter((x) => x.boilerId === boiler.id && x.status === 'eseguito' && !x.isQuote).sort((a, b) => a.date.localeCompare(b.date))
  y = section(doc, y, '3. Interventi di controllo e manutenzione')
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.6, lineColor: [210, 212, 218], lineWidth: 0.1, valign: 'top' },
    headStyles: { fillColor: INK, textColor: 255 },
    head: [['Data', 'N.', 'Tipo', 'Tecnico', 'Esito', 'Descrizione']],
    body: done.length
      ? done.map((x) => [fmtDate(x.date), x.number, KIND_LABEL[x.kind], x.technician, x.outcome === 'ok' ? 'Regolare' : x.outcome === 'ok_prescrizioni' ? 'Con prescrizioni' : x.outcome === 'fuori_servizio' ? 'Fuori servizio' : '', x.description])
      : [['—', '', 'Nessun intervento registrato', '', '', '']],
    columnStyles: { 5: { cellWidth: 60 } },
    margin: { left: 14, right: 14 },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  const withFumi = done.filter((x) => x.fumi)
  if (withFumi.length) {
    y = section(doc, y, '4. Controlli di efficienza energetica (analisi fumi)')
    autoTable(doc, {
      startY: y,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.6, lineColor: [210, 212, 218], lineWidth: 0.1 },
      headStyles: { fillColor: INK, textColor: 255 },
      head: [['Data', 'T fumi °C', 'O2 %', 'CO2 %', 'CO ppm', 'Rend. %', 'Rend. min %', 'Esito']],
      body: withFumi.map((x) => {
        const m = x.fumi!
        return [fmtDate(x.date), f(m.tFumi), f(m.o2), f(m.co2), f(m.co), f(m.efficiency), f(m.minEfficiency), m.outcome === 'conforme' ? 'Conforme' : m.outcome === 'non_conforme' ? 'Non conforme' : '—']
      }),
      margin: { left: 14, right: 14 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  }
  doc.setFontSize(7.5)
  doc.setTextColor(...GREY)
  doc.text(doc.splitTextToSize('Riepilogo generato dal gestionale. Non sostituisce il libretto di impianto in formato ufficiale previsto dalla normativa vigente e dal catasto regionale.', 182), 14, Math.min(y + 4, 270))
  footer(doc, s)
  return { doc, filename: safeName(`Libretto ${client?.name || ''} ${boilerName(boiler)}`) + '.pdf' }
}

// ---------- condivisione ----------
export async function savePdf(doc: jsPDF, filename: string) {
  if (Capacitor.isNativePlatform()) {
    await sharePdf(doc, filename, '', '')
    return
  }
  downloadBlob(doc.output('blob'), filename)
}

export async function sharePdf(doc: jsPDF, filename: string, text: string, email: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const b64 = doc.output('datauristring').split(',')[1]
    const r = await Filesystem.writeFile({ path: filename, data: b64, directory: Directory.Cache })
    await Share.share({ title: filename, text, url: r.uri, dialogTitle: 'Invia PDF' })
    return
  }
  const blob = doc.output('blob')
  const file = new File([blob], filename, { type: 'application/pdf' })
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try { await nav.share({ files: [file], text, title: filename }); return } catch { return }
  }
  downloadBlob(blob, filename)
  if (email) window.open(`mailto:${email}?subject=${encodeURIComponent(filename.replace('.pdf', ''))}&body=${encodeURIComponent(text + '\n\n(Allega il PDF appena scaricato)')}`, '_blank')
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(text)}`
}
export function mailtoLink(email: string, subject: string, text: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
}
export const _unused = num
