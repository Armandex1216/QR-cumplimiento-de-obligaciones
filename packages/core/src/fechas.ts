// Fechas en hora de Lima (UTC-5, sin horario de verano).
const DESFASE_LIMA_MIN = -5 * 60;

/** Fecha local de Lima en formato YYYY-MM-DD */
export function fechaLima(d: Date = new Date()): string {
  const t = new Date(d.getTime() + DESFASE_LIMA_MIN * 60_000);
  return t.toISOString().slice(0, 10);
}

/** Semana ISO: YYYY-Www */
export function semanaISO(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((t.getTime() - inicio.getTime()) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

export function mes(fecha: string): string {
  return fecha.slice(0, 7);
}

/** Periodo que cubre un ítem periódico en una fecha dada */
export function periodoDe(frecuencia: 'Semanal' | 'Mensual', fecha: string): string {
  return frecuencia === 'Semanal' ? semanaISO(fecha) : mes(fecha);
}
