// Fechas como texto 'YYYY-MM-DD'. Se calculan en UTC para que la zona horaria del
// navegador nunca mueva el día (el "hoy" del equipo lo decide la base de datos).
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)

export function addDays(iso: string, n: number): string {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return fmt(d)
}

export function mondayOf(iso: string): string {
  const dow = parse(iso).getUTCDay() // 0 = domingo
  return addDays(iso, dow === 0 ? -6 : 1 - dow)
}

export function weekDates(monday: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i))
}

const dm = (iso: string) => { const d = parse(iso); return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] } }

export function weekLabel(monday: string): string {
  const a = dm(monday)
  const b = dm(addDays(monday, 4))
  return a.month === b.month
    ? `Semana del ${a.day} al ${b.day} de ${b.month}`
    : `Semana del ${a.day} de ${a.month} al ${b.day} de ${b.month}`
}

export function dayLabel(iso: string): string {
  const { day, month } = dm(iso)
  return `${DAYS[parse(iso).getUTCDay()]} ${day} de ${month}`
}

export const weekdayName = (iso: string) => DAYS[parse(iso).getUTCDay()]
export const shortDate = (iso: string) => { const { day, month } = dm(iso); return `${day} ${month.slice(0, 3)}` }

/** "Hoy" del navegador como texto local (solo para elegir qué semana mostrar al abrir). */
export function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
