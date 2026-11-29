export const CLAVES_HORARIO_RETIRO = ['retiro_local_dias', 'retiro_local_hora_desde', 'retiro_local_hora_hasta'];

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export const esHoraValida = (h: string) => HORA.test(h.trim());

/** Arma el texto que ve el cliente: "Av. Colón 100 · Lunes a viernes de 10:00 a 18:00 hs". */
export function armarTextoRetiro(direccion: string, dias: string, desde: string, hasta: string): string {
  const d = direccion.trim();
  const di = dias.trim();
  const horas = esHoraValida(desde) && esHoraValida(hasta) ? `de ${desde.trim()} a ${hasta.trim()} hs` : '';
  const horario = [di, horas].filter(Boolean).join(' ');
  return [d, horario].filter(Boolean).join(' · ');
}
