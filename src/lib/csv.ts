import Papa from 'papaparse'
import type { Boiler, Client } from './types'
import { getAll, put } from './store'
import { downloadBlob, num, uid } from './util'

export function exportCsv(filename: string, rows: Record<string, unknown>[]) {
  const csv = Papa.unparse(rows, { delimiter: ';' })
  downloadBlob(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), filename)
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')

const ALIASES: Record<string, string[]> = {
  name: ['nome', 'cliente', 'ragionesociale', 'nominativo', 'denominazione', 'name'],
  address: ['indirizzo', 'via', 'address'],
  city: ['citta', 'comune', 'city', 'localita'],
  cap: ['cap', 'cap', 'codicepostale'],
  province: ['provincia', 'prov', 'pr'],
  phone: ['telefono', 'tel', 'cellulare', 'phone', 'cell'],
  email: ['email', 'mail', 'postaelettronica'],
  cf: ['codicefiscale', 'cf'],
  piva: ['piva', 'partitaiva'],
  notes: ['note', 'notes'],
  brand: ['marca', 'caldaia', 'costruttore', 'brand'],
  model: ['modello', 'model'],
  serial: ['matricola', 'seriale', 'serial'],
  fuel: ['combustibile', 'alimentazione'],
  powerKw: ['potenza', 'kw', 'potenzakw'],
  installDate: ['datainstallazione', 'installazione'],
  due: ['scadenza', 'prossimocontrollo', 'prossimascadenza'],
}

function pick(row: Record<string, string>, key: string): string {
  const al = ALIASES[key] || [key]
  for (const k of Object.keys(row)) if (al.includes(norm(k))) return (row[k] || '').trim()
  return ''
}

export function importTemplate() {
  exportCsv('modello-import-clienti.csv', [
    { Nome: 'Mario Rossi', Indirizzo: 'Via Roma 1', Città: 'Treviso', CAP: '31100', Provincia: 'TV', Telefono: '3331234567', Email: 'mario@esempio.it', Marca: 'Vaillant', Modello: 'ecoTEC plus', Matricola: '12345', Combustibile: 'metano', 'Potenza kW': 24, Scadenza: '2027-03-15' },
  ])
}

export function parseFumiFuel(v: string): Boiler['fuel'] {
  const x = norm(v)
  if (x.includes('gpl')) return 'gpl'
  if (x.includes('gasolio')) return 'gasolio'
  if (x.includes('pellet')) return 'pellet'
  if (x.includes('metano') || x === '') return 'metano'
  return 'altro'
}

export async function importClientsCsv(file: File): Promise<{ clients: number; boilers: number; skipped: number }> {
  const text = await file.text()
  const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, delimiter: '' })
  let clients = 0, boilers = 0, skipped = 0
  const existing = getAll('clients')
  for (const row of res.data) {
    const name = pick(row, 'name')
    if (!name) { skipped++; continue }
    let c = existing.find((e) => e.name.toLowerCase() === name.toLowerCase() && (e.address || '').toLowerCase() === pick(row, 'address').toLowerCase())
    if (!c) {
      c = {
        id: uid(), name, kind: 'privato', address: pick(row, 'address'), city: pick(row, 'city'), cap: pick(row, 'cap'),
        province: pick(row, 'province'), phone: pick(row, 'phone'), phone2: '', email: pick(row, 'email'),
        cf: pick(row, 'cf'), piva: pick(row, 'piva'), pec: '', sdi: '', notes: pick(row, 'notes'), createdAt: new Date().toISOString(),
      } as Client
      put('clients', c)
      existing.push(c)
      clients++
    }
    const brand = pick(row, 'brand'), serial = pick(row, 'serial')
    if (brand || serial) {
      const b: Boiler = {
        id: uid(), clientId: c.id, label: '', address: '', city: '', cap: '', brand, model: pick(row, 'model'), serial,
        fuel: parseFumiFuel(pick(row, 'fuel')), type: '', powerKw: num(pick(row, 'powerKw')), installDate: pick(row, 'installDate'),
        curit: '', location: '', cadenceMonths: 12, notes: '', active: true,
      }
      put('boilers', b)
      boilers++
      const due = pick(row, 'due')
      if (/^\d{4}-\d{2}-\d{2}$/.test(due)) {
        put('deadlines', { id: uid(), clientId: c.id, boilerId: b.id, contractId: '', kind: 'controllo', title: 'Controllo / manutenzione annuale', due, done: false, doneDate: '', contactedAt: '' })
      } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(due)) {
        const [d, m, y] = due.split('/')
        put('deadlines', { id: uid(), clientId: c.id, boilerId: b.id, contractId: '', kind: 'controllo', title: 'Controllo / manutenzione annuale', due: `${y}-${m}-${d}`, done: false, doneDate: '', contactedAt: '' })
      }
    }
  }
  return { clients, boilers, skipped }
}
