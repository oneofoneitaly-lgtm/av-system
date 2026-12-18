export type TableName = 'clients' | 'boilers' | 'interventions' | 'deadlines' | 'parts' | 'contracts' | 'settings'
export const TABLES: TableName[] = ['clients', 'boilers', 'interventions', 'deadlines', 'parts', 'contracts', 'settings']

export type Role = 'admin' | 'segreteria' | 'tecnico'

export interface Client {
  id: string
  name: string
  kind: 'privato' | 'azienda' | 'condominio'
  address: string
  city: string
  cap: string
  province: string
  phone: string
  phone2: string
  email: string
  cf: string
  piva: string
  pec: string
  sdi: string
  notes: string
  createdAt: string
}

export type Fuel = 'metano' | 'gpl' | 'gasolio' | 'pellet' | 'altro'

export interface Boiler {
  id: string
  clientId: string
  label: string
  address: string // vuoto = stesso del cliente
  city: string
  cap: string
  brand: string
  model: string
  serial: string
  fuel: Fuel
  type: string
  powerKw: number
  installDate: string
  curit: string
  location: string
  cadenceMonths: number
  notes: string
  active: boolean
}

export type InterventionKind =
  | 'manutenzione'
  | 'controllo_fumi'
  | 'manutenzione_fumi'
  | 'riparazione'
  | 'prima_accensione'
  | 'sopralluogo'
  | 'altro'

export const KIND_LABEL: Record<InterventionKind, string> = {
  manutenzione: 'Manutenzione',
  controllo_fumi: 'Controllo fumi',
  manutenzione_fumi: 'Manutenzione + controllo fumi',
  riparazione: 'Riparazione',
  prima_accensione: 'Prima accensione',
  sopralluogo: 'Sopralluogo',
  altro: 'Altro',
}

export interface Line {
  id: string
  desc: string
  qty: number
  price: number
  partId?: string
}

export interface Photo {
  id: string
  path: string
  label: string
  pending?: boolean
}

export interface Fumi {
  instrument: string
  instrumentSerial: string
  calibrationDate: string
  tAmbient: number | null
  tFumi: number | null
  o2: number | null
  co2: number | null
  co: number | null
  coAmbient: number | null
  draft: number | null
  bacharach: number | null
  nox: number | null
  efficiency: number | null
  minEfficiency: number | null
  powerNominalKw: number | null
  powerUsedKw: number | null
  outcome: 'conforme' | 'non_conforme' | ''
  notes: string
}

export interface Intervention {
  id: string
  clientId: string
  boilerId: string
  date: string
  timeStart: string
  timeEnd: string
  kind: InterventionKind
  status: 'programmato' | 'eseguito' | 'annullato'
  technician: string
  description: string
  anomalies: string
  prescriptions: string
  outcome: 'ok' | 'ok_prescrizioni' | 'fuori_servizio' | ''
  notes: string
  hours: number
  rate: number
  travel: number
  lines: Line[]
  photos: Photo[]
  fumi: Fumi | null
  isQuote: boolean
  paid: boolean
  number: string
  stockApplied: boolean
}

export interface Deadline {
  id: string
  clientId: string
  boilerId: string
  contractId: string
  kind: 'controllo' | 'bollino' | 'contratto' | 'altro'
  title: string
  due: string
  done: boolean
  doneDate: string
  contactedAt: string
}

export interface Part {
  id: string
  code: string
  name: string
  unit: string
  qty: number
  minQty: number
  cost: number
  price: number
  supplier: string
}

export interface Contract {
  id: string
  number: string
  clientId: string
  boilerIds: string[]
  start: string
  end: string
  fee: number
  autoRenew: boolean
  status: 'attivo' | 'scaduto' | 'disdetto'
  notes: string
}

export interface Settings {
  id: 'main'
  name: string
  address: string
  city: string
  cap: string
  piva: string
  cf: string
  phone: string
  email: string
  pec: string
  rea: string
  notifyDays: number[]
  vat: number
  hourlyRate: number
  travel: number
  lastBackup: string
}

export type Doc = Client | Boiler | Intervention | Deadline | Part | Contract | Settings

export interface Profile {
  id: string
  email: string
  full_name: string
  role: Role
}
