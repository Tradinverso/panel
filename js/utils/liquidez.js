// Estrategia Liquidez: ya no forma parte de la formación, así que es un módulo
// opcional. No se borra nada: trades, backtests y resultados se quedan; lo que
// cambia es si se enseña y si cuenta en los resultados.
//
// Cualquier alumno puede encenderla o apagarla en Ajustes → Módulos. De serie
// (David, 5-dic-2026) viene DESACTIVADA, salvo que el alumno tenga algún trade
// de Liquidez, en el journal o en backtesting: entonces viene activada, para
// que no deje de ver lo que ya apuntó. Lo decide el contenido, no la fecha de
// alta, y vale igual para alumnos antiguos y nuevos.
//   · `profile.liquidez` (true / false) manda sobre lo de serie: lo cambia el
//     propio alumno (Ajustes → Módulos) o el admin (Mis Alumnos).

// 'AAAA-MM-DD'. Se rellena el día que el cambio pase a producción. Ya NO decide
// nada de Liquidez: solo qué aviso sale al entrar (components/ayuda.js: «Qué ha
// cambiado» para el antiguo, «Primeros pasos» para el nuevo).
export const LIQUIDEZ_CORTE = '2026-12-07';

// createdAt llega como Timestamp de Firestore, Date, número o texto.
function aMs(c) {
  if (c == null) return null;
  if (typeof c === 'number') return c;
  if (typeof c.seconds === 'number') return c.seconds * 1000;
  if (typeof c.toMillis === 'function') return c.toMillis();
  if (c instanceof Date) return c.getTime();
  const t = Date.parse(c);
  return isNaN(t) ? null : t;
}

// ¿Se dio de alta antes del corte? Un perfil sin fecha de alta es antiguo
// (los primeros alumnos no la tienen guardada).
export function esAntiguo(profile, corte = LIQUIDEZ_CORTE) {
  if (!corte) return true;
  const t = aMs(profile && profile.createdAt);
  if (t == null) return true;
  return t < Date.parse(corte + 'T00:00:00');
}

// ¿Hay algún trade de Liquidez en alguna de estas listas (journal, backtests)?
export function tieneTradesLiquidez(...listas) {
  return listas.some(l => Array.isArray(l) && l.some(t => t && t.sheet === 'LIQUIDEZ'));
}

// ¿La tiene activa ahora mismo? Lo elegido manda; si no ha elegido nada, solo
// si tiene trades de Liquidez (journal o backtesting).
export function liquidezActivaDe(profile, trades = [], backtests = []) {
  if (profile && profile.liquidez === true) return true;
  if (profile && profile.liquidez === false) return false;
  return tieneTradesLiquidez(trades, backtests);
}

// Trades de un alumno tal como él los ve en sus resultados: sin Liquidez si la
// tiene desactivada. Para Mis Alumnos y Stats grupales, que solo tienen los
// trades del journal (no los backtests): no cambia nada, porque sin trades de
// Liquidez en el journal no hay nada que quitar.
export function tradesSegunLiquidez(trades, profile) {
  const lista = trades || [];
  return liquidezActivaDe(profile, lista) ? lista : lista.filter(t => t.sheet !== 'LIQUIDEZ');
}
