import type { Autorizacion, Item, ValorRespuesta } from './tipos';

export interface RespuestaBorrador {
  valor: ValorRespuesta | null;
  comentario: string;
  accion_inmediata: string;
  dato: string;
  fotos: number;
  /** El formulario especial (charla, IPERC, reporte) está completo */
  formularioCompleto?: boolean;
}

/** Errores que impiden guardar la respuesta de un ítem. Vacío = válida. */
export function validarRespuesta(item: Item, r: RespuestaBorrador): string[] {
  const e: string[] = [];
  if (!r.valor) return ['Marca Cumple, No cumple o No aplica'];
  if (r.valor === 'na' && !item.permite_na) e.push('Este ítem no permite "No aplica"');
  if (r.valor === 'no_cumple') {
    if (!r.comentario.trim()) e.push('Escribe un comentario');
    if (r.fotos < 1) e.push('Toma una foto');
    if (!r.accion_inmediata) e.push('Elige una acción inmediata');
  }
  if (r.valor === 'cumple') {
    if (item.evidencia_tipo === 'Foto' && r.fotos < 1) e.push('Este ítem exige una foto');
    if (item.evidencia_tipo === 'Dato' && !r.dato.trim()) e.push(`Ingresa el dato: ${item.evidencia_detalle ?? 'valor'}`);
    if (item.evidencia_tipo === 'Selección' && !r.dato.trim()) e.push('Elige una opción');
    if (item.evidencia_tipo === 'Formulario' && r.formularioCompleto === false) e.push('Completa el formulario');
  }
  return e;
}

export type ResultadoAutorizacion =
  | { ok: true; autorizacion: Autorizacion }
  | { ok: false; motivo: 'no_existe' | 'otra_persona' | 'vencida'; autorizacion?: Autorizacion };

/** Valida un N.º de autorización contra la tabla de autorizaciones vigentes (offline). */
export function validarAutorizacion(
  numero: string,
  trabajadorId: string,
  autorizaciones: Autorizacion[],
  hoy: string,
): ResultadoAutorizacion {
  const n = numero.trim().toUpperCase();
  const a = autorizaciones.find((x) => x.numero.trim().toUpperCase() === n);
  if (!a) return { ok: false, motivo: 'no_existe' };
  if (a.trabajador_id !== trabajadorId) return { ok: false, motivo: 'otra_persona', autorizacion: a };
  if (a.vence < hoy) return { ok: false, motivo: 'vencida', autorizacion: a };
  return { ok: true, autorizacion: a };
}

export const MOTIVO_AUTORIZACION: Record<'no_existe' | 'otra_persona' | 'vencida', string> = {
  no_existe: 'El número de autorización no existe en el padrón',
  otra_persona: 'La autorización pertenece a otra persona',
  vencida: 'La autorización está vencida',
};
