// Firmas de fondeo y herramientas que usamos en Tradinverso, con el enlace de
// afiliado de la academia. Se ven en Cuentas (js/components/firmas.js).
//
// Para añadir, quitar o cambiar una: editar esta lista. El orden es el de aquí,
// también para las herramientas: la rejilla tiene cuatro columnas y cada
// destacada ocupa dos, así que el orden decide qué va en cada fila.
// Orden de David (5-dic-2026), para que quepa en tres filas: arriba Earn2Trade
// (la única destacada), The Trading Pit y My Funded Futures; luego Orion,
// WSFunded, NYS y FundedNext; luego FTMO, Alpha Futures, Apex y, la última,
// Tradecopia (el copiador). 19-dic-2026: vuelve Alpha y sale Topstep, en su
// mismo hueco, para que las filas sigan cuadrando.
//   mercados   'Futuros' y/o 'CFD' (los mismos valores que el tipo de cuenta)
//   codigos    [{ codigo, nota }] — sin descuentos: cambian a menudo
//   destacada  la que recomendamos primero (tarjeta grande, dos celdas). Va
//              la primera. `insignia` y `lema` son sus textos
//   tipo       'firma' (por defecto) o 'herramienta'
//   urlFuturos enlace de afiliado aparte para Futuros, si la firma da uno para
//              cada mercado (FTMO). `url` queda para CFDs y la tarjeta enseña
//              los dos botones; con el filtro Futuros manda este.
//   logo       icono cuadrado en assets/firmas; `fondo` es el color de su baldosa
//              y `lleno` marca los que ya traen fondo propio (sin margen).
//              Sin logo todavía: `siglas` (se pintan sobre la baldosa)

export const FIRMAS = [
  // ── Fila 1: la destacada y dos más ──
  {
    id: 'earn2trade', nombre: 'Earn2Trade', mercados: ['Futuros'], destacada: true,
    insignia: 'Empresa colaboradora oficial', lema: 'La que recomendamos para escalar',
    url: 'https://www.earn2trade.com/?a_pid=davidrosellfx',
    // Código de David (22-dic-2026), además del enlace de afiliado.
    codigos: [{ codigo: 'DAVIDROSELLFX' }], logo: 'assets/firmas/earn2trade.png', fondo: '#ffffff',
  },
  {
    id: 'tradingpit', nombre: 'The Trading Pit', mercados: ['Futuros', 'CFD'],
    url: 'https://affiliate.thetradingpit.com/visit/?bta=37192&brand=thetradingpit',
    codigos: [{ codigo: 'TRADINVERSO' }], logo: 'assets/firmas/tradingpit.png', lleno: true, fondo: '#000000',
  },
  {
    id: 'myfundedfutures', nombre: 'My Funded Futures', mercados: ['Futuros'],
    url: 'https://myfundedfutures.com/challenge?ref=5470',
    codigos: [{ codigo: 'TRADINVERSO' }], logo: 'assets/firmas/myfundedfutures.png', lleno: true, fondo: '#0b1220',
  },
  // ── Fila 2 ──
  {
    id: 'orion', nombre: 'Orion Funded', mercados: ['CFD'],
    url: 'https://shop.orionfunded.com/?ref=10713',
    codigos: [{ codigo: 'TRADINVERSO50', nota: 'primera compra' }, { codigo: 'TRADINVERSO', nota: 'siguientes' }],
    logo: 'assets/firmas/orion.png', lleno: true, fondo: '#000000',
  },
  {
    id: 'wsfunded', nombre: 'WSFunded', mercados: ['CFD'],
    url: 'https://purchase.wsfunded.com/?sp_rid=694ba5a115299b253517eb53',
    codigos: [{ codigo: 'TRADINVERSO' }], logo: 'assets/firmas/wsfunded.png', fondo: '#ffffff',
  },
  {
    id: 'nys', nombre: 'NYS Markets', mercados: ['Futuros', 'CFD'],
    url: 'https://nysmarkets.com/signup?cxd=JRDIWUVU+253374_67',
    codigos: [{ codigo: 'TRADINVERSO' }], logo: 'assets/firmas/nys.png', fondo: '#ffffff',
  },
  {
    id: 'fundednext', nombre: 'FundedNext', mercados: ['Futuros', 'CFD'],
    url: 'https://fundednext.com/?fpr=INVERSO',
    codigos: [{ codigo: 'INVERSO' }], logo: 'assets/firmas/fundednext.png', lleno: true, fondo: '#ffffff',
  },
  // ── Fila 3 ──
  // FTMO (David, 5-dic-2026): programa de afiliados Global, en EUR. Un enlace
  // para CFDs y otro para Futuros; el código solo se pide al pagar en Futuros.
  {
    id: 'ftmo', nombre: 'FTMO', mercados: ['Futuros', 'CFD'],
    url: 'https://join.ftmo.com/kUFLQNSqcPrBZXrDVlTa',
    urlFuturos: 'https://join.ftmo.com/futures/kUFLQNSqcPrBZXrDVlTa',
    codigos: [{ codigo: 'kUFLQNSqcPrBZXrDVlTa', nota: 'Futuros' }],
    logo: 'assets/firmas/ftmo.png', lleno: true, fondo: '#262729',
  },
  // Alpha Futures: vuelve (David, 19-dic-2026), en el hueco de Topstep.
  {
    id: 'alpha', nombre: 'Alpha Futures', mercados: ['Futuros'],
    url: 'https://app.alpha-futures.com/signup/Jose_David021098/',
    codigos: [{ codigo: 'Jose_David021098' }], logo: 'assets/firmas/alpha.png', lleno: true, fondo: '#06231a',
  },
  // Apex: vuelve para completar la tercera fila (David, 5-dic-2026).
  // PENDIENTE: va con el enlace a su web oficial, sin referido ni código, hasta
  // que David confirme los suyos.
  {
    id: 'apex', nombre: 'Apex Trader Funding', mercados: ['Futuros'],
    url: 'https://apextraderfunding.com/',
    codigos: [], logo: 'assets/firmas/apex.png', lleno: true, fondo: '#050a2a',
  },
  // El copiador, el último (David, 5-dic-2026).
  {
    id: 'tradecopia', nombre: 'Tradecopia', tipo: 'herramienta', descripcion: 'Copiador de cuentas', mercados: ['Futuros'],
    url: 'https://tradecopia.com/',
    codigos: [{ codigo: 'jRcv2Grv' }], logo: 'assets/firmas/tradecopia.png', lleno: true, fondo: '#ffffff',
  },
  // ── Retiradas. Para recuperar una, quitar el comentario; su logo sigue en
  //    assets/firmas ──
  // Topstep (David, 19-dic-2026). Iba con el código de referido de su cuenta,
  // sin enlace de afiliado.
  // {
  //   id: 'topstep', nombre: 'Topstep', mercados: ['Futuros'],
  //   url: 'https://www.topstep.com/',
  //   codigos: [{ codigo: 'DAVIDROSELLFX' }],
  //   logo: 'assets/firmas/topstep.png', lleno: true, fondo: '#000000',
  // },
  // Tradeify (David, 4-dic-2026).
  // {
  //   id: 'tradeify', nombre: 'Tradeify', mercados: ['Futuros'],
  //   url: 'https://tradeify.co/',
  //   codigos: [], logo: 'assets/firmas/tradeify.png', lleno: true, fondo: '#22e364',
  // },
  // The5ers (David, 18-nov-2026).
  // {
  //   id: 'the5ers', nombre: 'The5ers', mercados: ['Futuros', 'CFD'],
  //   url: 'https://www.the5ers.com/?afmc=8p8',
  //   codigos: [{ codigo: 'PMSME1K9' }], logo: 'assets/firmas/the5ers.png', fondo: '#ffffff',
  // },
];

// filtro: 'all' | 'Futuros' | 'CFD'
export function firmasDe(filtro = 'all') {
  return FIRMAS.filter(f => filtro === 'all' || f.mercados.includes(filtro));
}

export const mercadoLabel = m => (m === 'CFD' ? 'CFDs' : m);
