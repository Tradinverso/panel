# Tradinverso · Trading Journal

SPA local de trading journal y dashboard para David Rosell y la academia Tradinverso.

Reemplaza el dashboard estático `v17.html` con una app completa de:
- Dashboard con franja Pulso (hoy, semana, mes, últimas 4 semanas), KPIs, equity, mensual, por estrategia, timing, heatmap, rachas y duración
- Formulario de entrada de trades por secciones, con atajos TP/SL/BE y resumen lateral en vivo con avisos del plan
- Plan de trading en dos recuadros: documento de Drive embebido + plan escrito (Leer / Editar)
- Vistas dedicadas para Zonas, Liquidez y Nasdaq
- Calendario interactivo
- Diagnóstico técnico y emocional con alertas automáticas
- Importación masiva tipo spreadsheet con paste-from-Excel
- Apariencia: 7 temas (Tradinverso, negro y oro, por defecto), acento, colores TP/SL, letra y densidad
- Persistencia local en `localStorage`

Sin build step, sin npm, sin servidor. Solo HTML/JS/CSS modular.

---

## Cómo arrancar

La app usa ES modules, así que necesita servirse vía HTTP (no funciona abriendo `index.html` directamente).

**Opción 1 — Python (siempre disponible en Windows con Python instalado):**
```
cd tradinverso
python -m http.server 8000
```
Abre `http://localhost:8000`.

**Opción 2 — VSCode Live Server:**
- Instala la extensión "Live Server" de Ritwick Dey
- Click derecho sobre `index.html` → "Open with Live Server"

**Opción 3 — Cualquier hosting estático:**
- Sube la carpeta `tradinverso/` a Netlify, Vercel, GitHub Pages, etc.
- No requiere configuración: solo arrastrar la carpeta.

---

## Cómo importar tus datos del Google Sheet

1. Abre la app y ve a **Importar** en la barra lateral.
2. Tres opciones:

### A) Tabla / Pegar desde Excel (recomendado)
1. Selecciona la estrategia (ZONAS / LIQUIDEZ / NASDAQ).
2. En Google Sheets, copia un rango de filas de la pestaña correspondiente.
3. En la app, click en cualquier celda de la primera columna y pulsa **Ctrl+V**.
4. Las celdas se distribuyen automáticamente. Las columnas calculadas (BALANCE, DD, etc.) aparecen en gris y se ignoran al importar.
5. Revisa el estado por fila (✓ válida · ✗ con errores).
6. Click en **Importar trades**. Los duplicados se ignoran automáticamente.

### B) Desde Apps Script (URL)
1. Pega la URL pública de tu Apps Script (la misma que usaba el `v17.html`).
2. Click en **Importar**.
3. La app trabaja siempre en porcentaje. La conversión interna desde el importe que devuelve el Apps Script es automática y no requiere configuración.

### C) Subir archivo
- Acepta `.json` (formato Apps Script o export propio) y `.csv` (formato export propio).

---

## Configuración

En **Ajustes** puedes:
- Guardar la URL del Apps Script para reimportar más tarde.
- Abrir el panel **Apariencia** (también desde la paleta de la barra lateral): tema, color de acento, colores de TP/SL, estilo de tarjeta, tipo de letra y densidad. Se guarda en la cuenta del usuario (`config.appearance`) y en el navegador.
- Exportar todos tus trades a JSON (backup).
- Borrar trades de una estrategia concreta o borrar todos los datos.

> La gestión de cuentas y la conversión a importes monetarios reales se hará en una sección dedicada más adelante. Aquí toda la operativa va en porcentaje.

---

## Estructura de archivos

```
tradinverso/
  index.html              shell + sidebar
  css/
    themes.css            variables dark/light
    styles.css            layout base
    forms.css             formulario + tabla import
    calendar.css          calendario + heatmap + trade-table
  js/
    app.js                bootstrap + router init
    storage.js            wrapper localStorage
    state.js              estado en memoria + suscripciones
    theme.js              dark/light toggle
    router.js             hash-based router
    views/
      dashboard.js        replica del v17 completo
      new-trade.js        formulario dinámico
      strategy.js         vista parametrizada por sheet
      calendar.js         calendario mensual + lista trades
      diagnostic.js       alertas técnico + emocional
      import-table.js     tabla editable + paste-from-Excel
      settings.js         ajustes + export/wipe
    components/
      topbar.js           barra superior: navegación en píldora, reloj, Apariencia, avatar
      mesa.js             columna "Hoy": checklist, diario, noticias de alto impacto, próximos directos, cuentas, Formación y Prop firms; recogible a barrita
      regla-aviso.js      regla del día (o una lección propia) como aviso al abrir, una vez al día
      footer.js           pie: versión, Formación, Ajustes
      checklist-modal.js  pop-up del checklist pre-sesión y editor de la lista de cada alumno
      ayuda.js            ayuda: botón «?» de cada página y aviso al entrar (textos en utils/ayuda.js)
      account-modal.js    pop-up de la cuenta (sustituye a la página Ajustes): Perfil, Trofeos, Módulos,
                          Apps Script, Preferencias, Datos y privacidad, Mantenimiento, Ayuda y Sobre
      trophies.js         Trofeos: certificados de prop firms (imagen o PDF), galería y visor
      diario-modal.js     diario del día: Diario inverso (antes) → Trades → Diario del trader (al cerrar)
      appearance-panel.js panel Apariencia (tema, acento, TP/SL, letra, densidad)
      toast.js            toast de confirmación
      pills.js            selector de pills
      modal.js            modal genérico
      kpi-card.js         tarjetas KPI
      charts.js           wrappers de Chart.js
      heatmap.js          heatmap día×hora
      trade-table.js      tabla de trades reutilizable
    utils/
      uuid.js             UUID v4
      date-helpers.js     fechas, horas, slots horarios, días
      pair-normalize.js   EURUSD → EUR/USD, etc.
      number-format-es.js parser de "1.000,50 €" / "2,00%"
      calculations.js     WR, P&L, PF, DD, rachas
      sensaciones.js      grupos y stats por sensación
      diagnostics.js      alertas y puntos fuertes (buildAlerts) y semáforo del día (todayStatus).
                          Umbrales revisados en nov 2026 con datos reales: ver la cabecera del fichero
      paste-parser.js     distribuye contenido pegado
      sheet-parsers.js    columnas exactas por pestaña + validación
      apps-script-import.js mapeo del JSON del endpoint
      csv.js              CSV reader/writer + descarga
      hoy-data.js         lee hoy.json (noticias y directos) de la rama data
      noticias-es.js      titulares de Forex Factory en español
      export-trades.js    exportar una selección de trades (estrategia y periodo) en Excel, CSV o PDF
      breaker.js          cortacircuitos: límite de SL por cuenta y día (aviso de parar, «Parada hoy»)
      diario.js           datos del diario del día, racha de días con diario y lecciones propias
      pnl-mask.js         "Ocultar P&L": tapa importes y porcentajes con •••
```

---

## Modelo de datos (canónico interno)

Cada trade se almacena así en `localStorage.tradinverso_trades`:

```js
{
  id: string,           // UUID
  sheet: 'ZONAS' | 'LIQUIDEZ' | 'NASDAQ',
  date: 'YYYY-MM-DD',
  result: 'TP' | 'SL' | 'BE',
  pnl_pct: number,      // % directo (+2.0 = +2%)
  open_str: 'HH:MM',
  close_str: 'HH:MM',
  open_hour: number,    // decimal
  dur: number,          // minutos
  setup: 'LONG' | 'SHORT',
  pair: 'EUR/USD' | 'GBP/USD' | 'XAU/USD' | 'NQ',
  zone: string,
  entry: string,
  rr: number | null,
  pips: number | null,
  sensacion: string,
  url1: string,
  url2: string,
  reflexion: string,
  createdAt: number
}
```

Resultado derivado: `pnl_pct > 0.2` → `TP`, `pnl_pct < -0.2` → `SL`, resto → `BE`.

---

## Personalización para alumnos

Cada alumno tiene su propio `localStorage`, así que la app es self-contained. Para distribuir:

1. Comparte la carpeta `tradinverso/` (zip, GitHub, hosting estático).
2. Cada alumno empieza a registrar sus trades.
3. Si tienen histórico en Google Sheets, lo pueden importar pegándolo o vía URL del Apps Script.

---

## Stack

- HTML5 + ES6 modules
- CSS variables (sin frameworks CSS)
- Chart.js 4.4.1 vía CDN
- Google Fonts (Inter + DM Mono)
- Sin dependencias de build, sin npm, sin servidor

---

## Diferencias respecto al v17.html

- **Nuevas vistas:** Nuevo trade, vistas dedicadas por estrategia, calendario interactivo, diagnóstico estructurado, importación masiva, ajustes.
- **Persistencia local:** los trades se guardan en `localStorage`, no dependen de Google Sheets para visualizarse.
- **Apariencia:** 7 temas (Tradinverso, Midnight, Onyx, Platinum, Light, Liquid Glass y Liquid Glass claro) + acento, TP/SL, letra y densidad. El de serie es Tradinverso (negro, oro `#FFC83A` y blanco, la identidad de dic 2026): quien ya tenía apariencia guardada la conserva. Cada tema puede traer su acento y su tarjeta (`preset` en `THEMES`; `themePatch` los cambia al elegir tema solo si el usuario no había puesto otros). Tokens en `css/themes.css`, temas y componentes en `css/skins.css`, lógica en `js/appearance.js`.
- **Solo porcentaje:** toda la operativa se mide en %; la gestión de cuentas y conversión a importes monetarios se hará en su propia sección.
- **Diagnóstico granular:** alertas técnicas y emocionales separadas en bloques con umbrales explícitos.

---

## Datos de la columna "Hoy" (noticias y directos)

La app es estática, así que no puede leer Forex Factory ni Google Calendar desde el navegador (CORS).
Lo hace una tarea de GitHub Actions del repo de pruebas:

- `.github/workflows/datos-hoy.yml` se ejecuta cada 6 horas (y a mano desde la pestaña Actions).
- `.github/scripts/datos-hoy.mjs` descarga el export semanal de Forex Factory (solo alto impacto, USD/EUR/GBP)
  y, si existe el secreto `CLASES_ICS_URL`, las próximas clases del calendario "Tradinverso Clases"
  (título, hora y el enlace de Zoom del evento: `CLASES_PUBLICAR_ENLACES: 'si'` en el workflow;
  la app solo enseña el enlace desde 30 min antes de empezar).
- El resultado (`hoy.json`) se publica en la rama `data` (un único commit que se sobrescribe).
- La app lo lee en `js/utils/hoy-data.js` desde `raw.githubusercontent.com`, con caché de 10 min
  y una recarga en cada carga de página. Los titulares llegan en inglés y se traducen en
  `js/utils/noticias-es.js` (lo no reconocido se deja en inglés; el original va en el tooltip).
  Producción lee el mismo archivo: `.github/` no se promociona.

---

## Cuenta y ajustes (pop-up)

La página `#/ajustes` ya no existe: es un pop-up (`js/components/account-modal.js`, estilos en
`css/account.css`) que se abre desde el botón con el nombre del usuario, desde "Ajustes" del pie y
desde cualquier elemento con `data-account="<sección>"`. Entrar por la URL `#/ajustes` también lo abre.
Importar (`#/importar`) y Tabla (`#/tabla`) siguen siendo pantallas, enlazadas desde Datos y privacidad.

- Todo se guarda en la cuenta: el perfil en `users/{uid}/profile/data`; la URL de Apps Script
  (`config.appsScriptUrl`), el cortacircuitos (`config.cortacircuitos` y su límite `config.cortacircuitosSL`, 1–5, por defecto 1) y la apariencia, incluido el
  formato de hora (`config.appearance.hour12`), en `users/{uid}/config/data`.
- **Trofeos sin Firebase Storage**: los dos proyectos están en el plan gratuito y no tienen Storage.
  El archivo se guarda troceado en Firestore: metadatos y miniatura en `users/{uid}/trophies/{id}` y
  el contenido en base64 en `users/{uid}/trophyFiles/{id}_{n}` (las reglas solo cubren un nivel bajo
  `users/{uid}`, por eso no van anidados). Imágenes a JPEG de 1800 px como mucho; PDF hasta 4 MB.
- **Eliminar cuenta**: pide la contraseña (Firebase exige sesión reciente), borra todas las
  colecciones del usuario y después el usuario de acceso. El `profile` no lo puede borrar el propio
  alumno (reglas): queda vacío y marcado como eliminado. El admin no puede eliminarse desde aquí.
- En "Ver como" (admin mirando a un alumno) solo salen Trofeos (lectura), Datos y Mantenimiento, y
  actúan sobre la cuenta del alumno.

---

## Ayuda dentro de la app

- **Textos**: todos en `js/utils/ayuda.js` — `AYUDA_PAGINAS` (una entrada por página principal),
  `PRIMEROS_PASOS`, `QUE_HA_CAMBIADO` y `NOVEDADES` (con fecha, la más reciente arriba). Solo
  admiten `<b>`; así se podrían volcar a un PDF si algún día hace falta.
- **Botón «?»** junto al título de cada página (`js/components/ayuda.js`): se añade solo vigilando
  `#view`, según la ruta (`ayudaDeRuta`). Importar y Tabla de datos no lo llevan (son de Ajustes).
- **Ajustes → Ayuda**: Primeros pasos y Novedades.
- **Aviso al entrar** (`maybeShowAviso`, sustituye al antiguo aviso de novedades): sale en cada
  carga de la app hasta «No volver a mostrar», que se guarda en el perfil (`profile.avisoOculto =
  AVISO_ID`, campo que el alumno puede escribir; vale en todos sus dispositivos). Alumno de antes
  del corte (`esAntiguo`, con `LIQUIDEZ_CORTE` de `js/utils/liquidez.js`, que ya solo sirve para esto) → «Qué ha
  cambiado»; alumno nuevo → «Primeros pasos». No sale al admin ni en «Ver como». Para un aviso
  nuevo, cambiar `AVISO_ID`.
- **Norma**: cada cambio de la app actualiza su ayuda y añade una línea a `NOVEDADES` en el mismo
  commit.

## Diario del día

Psicotrading → Reflexiones → Diaria ya no es un texto libre por día: es un diario en tres pasos
(`js/components/diario-modal.js`, datos en `js/utils/diario.js`). Se abre también desde la columna
Hoy, desde el chip del Dashboard y desde el Calendario.

- Son los dos protocolos de Tradinverso (enlazados a su PDF de Psicotrading → Protocolos):
  **Diario inverso** antes de empezar (hoy no haré · hoy mejoraré · si pasa X haré Y · mi regla de
  hoy · cómo llego) y **Diario del trader** al cerrar (¿he respetado mi plan? · qué he hecho bien ·
  dónde me he saboteado · qué quiero mejorar mañana · lección opcional). En medio, los **trades**
  del día, que salen solos.
- Lo que se escribe en "qué quiero mejorar mañana" se recuerda al día siguiente en "hoy mejoraré".
- Se guarda en el mismo documento de la reflexión diaria (`users/{uid}/reflections/daily-AAAA-MM-DD`)
  con dos bloques opcionales: `plan` {noHare, mejorare, siPasa, hare, regla, estado, at, antes} y
  `review` {plan, bien, sabotaje, mejorar, leccion, at}. `content` sigue siendo el texto libre
  (ahora "Notas libres"), así que las reflexiones antiguas se conservan sin migrar.
- `plan.antes` marca si el plan se escribió antes del primer trade del día: es lo que permitirá
  comparar días con plan y sin plan sin el sesgo de apuntarlo a posteriori.
- **Día sin operar**: en el paso Trades, si no hay trades, se puede apuntar que ese día no se opera
  y por qué (`sinOperar` {motivo, at} en el mismo documento).
- **Campos del trade añadidos** (opcionales; los trades antiguos no cambian): `exit_reason`, el
  motivo de salida (`tp`/`sl`/`be` se deducen del resultado; `miedo`/`noticia`/`tiempo` son cierres
  manuales que marca el trader), y `post_loss`, si fue una entrada tras una pérdida.
- **Diagnósticos que salen de aquí** (`js/utils/diagnostics.js`, como frases en sus cajas): días con
  diario inverso frente a días sin él, días en que el trader dice no haber respetado su plan, hábito
  de hacer el diario, días sin operar, cierres a mano por motivo y entradas tras una pérdida. Además:
  "con y sin" por zona y tipo de entrada, y duración de ganadores frente a perdedores.
- La racha cuenta días laborables seguidos con plan o revisión. La lección escrita al revisar un día
  vuelve en la columna Hoy en días alternos, en lugar de la regla del día.
- **Puntuación de disciplina, de 0 a 100** (`js/utils/disciplina.js`): mide cómo se ejecuta, no
  cuánto se gana. Plan 40, sensación 20, riesgo constante 15, diario del día 15 y resultado 10,
  sobre los últimos 90 días (o los últimos 30 trades si hay pocos; con menos de 10 no se calcula).
  Una parte sin datos no cuenta como cero: se deja fuera y el resto se ajusta a 100. El diario sí
  cuenta como cero si no se hace. Se ve en la franja del Dashboard y como columna ordenable en
  Mis Alumnos; en los dos sitios abre el desglose (`js/components/disciplina-modal.js`). No guarda
  nada: se calcula al vuelo. Para la columna, `sync.listStudents` trae también las reflexiones.
- **Mis Alumnos** (`js/views/admin.js`, solo admin y equipo): tabla ordenable pulsando la
  cabecera (Alumno, Nivel, Trades, WR, P&L, Mes, Disciplina, Backtesting, Última actividad,
  Alertas). Las métricas de cada alumno se calculan una vez (`metricasDe`, guardadas en `s._m`).
  `sync.listStudents` trae también los **backtests** de cada alumno (una lectura más de Firestore
  por alumno) para la columna Backtesting: número, WR y fecha del último. «Última actividad» es lo
  más reciente entre el último trade y el último backtest; en naranja a partir de 14 días. Los
  permisos (Equipo, Crea alumnos, Liquidez) están en el botón ⚙ de cada fila
  (`openPermisosModal`, solo admin) y solo se guarda lo que cambia. El backup reutiliza esos
  backtests si ya están cargados. Novedades con `equipo: true` solo las ven admin y equipo.
- **Varias zonas con principal** (`zonePrincipal` en `js/utils/strategy-config.js`, en Zonas, NQ
  Londres y NQ Nueva York): `zone` ya era un array; ahora se pueden marcar varias y **la primera
  es la principal** (el orden es el de los clics; las pastillas la marcan con `principal: true`
  en `js/components/pills.js`). Las estadísticas por zona y el «con/sin zona» del Diagnóstico
  cuentan solo la principal (`zonasEstadistica`); los filtros encuentran el trade por cualquiera.
  Liquidez sigue contando en cada zona, como antes. Al importar, un texto «ORB · ASIA» o
  «ORB + ASIA» (como lo exportan el Excel y el CSV) se parte en varias (`toStrArr` en state.js).
- **Calendario del backtesting** (`js/components/backtest-calendar.js`, en cada estrategia de
  Backtesting): días por la fecha del gráfico, con nº de trades, TP/SL/BE y % del día. Un día sin
  backtests se puede marcar «día sin trade»: se guarda en la config del usuario,
  `config.btSinTrade = { SHEET: ['AAAA-MM-DD', …] }`, sin colección nueva ni cambio de reglas.
  Va en el backup del admin (que la restaura) y en la copia personal (cuyo importador no
  restaura la config). No se mezcla con `sinOperar` del diario del journal.
- **Firmas que usamos** (al final de Cuentas): las prop firms y herramientas de la academia con su
  enlace de afiliado y su código, con filtro Futuros / CFDs. La lista está en `js/utils/firmas.js`
  (añadir, quitar o cambiar una es editar una entrada; el orden de la lista es el de la rejilla,
  con las destacadas, que ocupan dos celdas, primero) y los logos en `assets/firmas/`. No guarda
  nada en la cuenta del alumno y no se muestra cuando el admin está viendo a un alumno. No lleva
  descuentos a propósito: cambian a menudo. Si una firma da un enlace por mercado (FTMO), el de
  Futuros va en `urlFuturos` y la tarjeta enseña los dos botones. La columna Hoy tiene un botón "Prop firms" debajo de
  Formación que lleva a Cuentas y baja hasta el bloque.
- **Checklist editable**: cada alumno puede cambiar los puntos del checklist pre-sesión por los
  suyos ("Editar mi lista" en el pop-up; hasta 12, cada uno "cada sesión" o "una vez al día").
  Se guarda en su cuenta como `config.checklist` = [{id, text, daily}]; sin lista propia se usa
  la de Tradinverso (`CHECKLIST_ITEMS`). Las marcas siguen en `localStorage` con el formato de
  siempre, por posición: al guardar una lista nueva se recolocan (`guardarChecklist`).
- **Nuevo trade** va a un ancho máximo de 1060 px, centrado: a todo el ancho los botones quedaban
  demasiado alargados. El resto de vistas sigue usando todo el ancho.
- **Versión 3.0.** El número vive en `js/version.js` y lo leen el inicio de sesión, el pie y el
  pop-up de la cuenta; el `<title>` de `index.html` se cambia a mano. El inicio de sesión y la
  pantalla de carga usan `assets/marca/logo-color.svg` (isotipo encima del nombre) sobre una placa negra.
- **Foto de perfil** (Ajustes → Perfil): campo opcional `foto` en el perfil. No hay almacén de
  archivos, así que `js/utils/avatar.js` recorta la imagen en cuadrado y la reduce a 192 px en
  JPEG en el navegador (unos pocos kB) y se guarda como texto. Se ve en la barra de arriba, en el
  pop-up de la cuenta y junto al nombre en Mis Alumnos; sin foto se siguen viendo las iniciales.
- **Regla del día**: ya no ocupa una caja en la columna Hoy. Sale como aviso al abrir la app, una
  vez al día por navegador (clave `tradinverso_regla_vista` en `localStorage`), y se apaga en
  Ajustes → Módulos (`config.reglaDiaria === false`). Sin esa caja la columna Hoy cabe mejor y se
  ve a mayor escala.
- **Retiros y equity** (`js/utils/account-stats.js`): equity = saldo inicial + trades + ajustes −
  retiros, todo de la fase actual (desde `equityBaseAt`). Los retiros anteriores a la fase siguen
  contando como dinero retirado, pero ya no se restan del equity. El formulario de retiro pide el
  **saldo de la cuenta tras el retiro** (relleno con lo que calcula la app, o con el capital si no
  hay beneficio apuntado suficiente); la diferencia se guarda como un ajuste ligado al retiro
  (`adjustments[].withdrawalId`, campo opcional) y se borra con él. `retiroSinApuntar` mide el
  beneficio retirado que no estaba apuntado en trades: si queda algo, el detalle de la cuenta
  avisa y ofrece corregir el saldo. La curva de cartera usa los mismos datos que cada cuenta.
- **Módulos de cuentas** (Ajustes → Módulos): `config.seguimientoCuentas` ('ambos' por defecto,
  'CFD', 'Futuros' u 'off') decide para qué tipo de cuenta se siguen los trades
  (`state.cuentaConSeguimiento(c)`). Sin seguimiento, esas cuentas no se ofrecen al apuntar un
  trade, no salen en la columna Hoy, no enseñan equity ni estadísticas en Cuentas y su gestión de
  riesgo se apaga; se quedan para la Contabilidad. `config.contabilidad === false` quita la
  pestaña Contabilidad del menú y de las rutas. Ninguno de los dos borra datos.
- **Columna Hoy**: el checklist pre-sesión ya no tiene tarjeta (se abre desde el botón del
  Dashboard; en la columna recogida sigue el anillo). «Alto impacto» (noticias) y «Próximos
  directos» van en dos tarjetas separadas: se probó a juntarlas en una «Agenda de hoy» y David
  prefirió tenerlas aparte. El aviso «Evita operar en la noticia» sale solo a 15 minutos o menos de
  una noticia (un reloj de 30 s repinta la columna cuando entra o sale esa ventana).
  La tarjeta de directos enseña la **semana en curso entera** (`directosDeLaSemana` en
  `js/utils/hoy-data.js`): el de hoy resaltado y con enlace todo el día; los ya emitidos, atenuados,
  abren su diferido. El diferido no se puede leer de Thinkific ni de Discord (son privados): sale
  del evento del calendario, de una línea `Diferido: <enlace>` en su descripción (campo `rec` de
  `hoy.json`); sin ella, el directo emitido lleva al curso de Thinkific donde están todos
  los diferidos (`DIFERIDOS_URL` en `js/components/mesa.js`). Los directos que no se graban (`SIN_DIFERIDO`,
  hoy el Café de los Viernes) quedan como emitidos, sin enlace.
- **Ruedas** (`js/components/ring.js`): todas en SVG con el mismo estilo (arcos separados,
  extremos redondeados, degradado de su color y anillo fino): winrate por estrategia del
  Dashboard, Disciplina, donuts de Estrategias y Stats grupales, y el anillo del checklist en la
  columna recogida. `createDonut` pinta la rueda en el sitio del lienzo.
- **Barra de arriba**: sin el botón Apariencia (la apariencia se cambia en Ajustes → Preferencias)
  y sin la flecha del botón de perfil. Los filtros de fecha llevan el texto centrado.
  La marca (identidad de dic 2026) vive en `assets/marca/`: `isotipo-oro.svg` y `nombre-color.svg`
  («tradinverso» con «inverso» en oro, sin el lema) en la barra, `logo-color.svg` en el inicio de
  sesión, las versiones «-negro» para fondos claros, y los iconos de pestaña y de app. Salen de los
  SVG maestros del manual de marca, recortados y sin el lema. La pastilla de la barra sigue al tema: negra
  con el logo en color en los oscuros y clara con el logo en negro (`isotipo-negro.svg` y
  `nombre-negro.svg`) en los claros (`data-theme="light"`), porque el oro no se lee sobre blanco.
  En escritorio la marca ocupa el ancho de la columna Hoy y la navegación empieza donde empieza el
  cuadro de contenido (con la columna recogida, solo el símbolo). Si la barra no cabe así en una
  fila, `fitTopbar` suelta lastre por este orden (`PASOS_ENCAJE` en `js/components/topbar.js`): la
  fecha del reloj, navegación más prieta, el nombre del usuario, navegación aún más prieta, la
  alineación con la columna, la palabra TRADINVERSO y, por último, la navegación baja a una
  segunda fila.
- **Barra y columna Hoy fijas** (escritorio, más de 900 px; final de `css/shell.css`): solo se
  desplaza el contenido de la derecha. La barra de arriba es `sticky` y la columna `fixed`, desde
  debajo de la barra (`--mesa-top`, lo mide `mesa.js`) hasta el borde inferior de la pantalla; el
  contenido deja su hueco con `--mesa-w`. Si no cabe ni a escala 0,8, la columna tiene scroll
  propio sin barra a la vista y se difumina por el borde donde queda contenido. En móvil no cambia.
- **Cuentas de la columna Hoy**: como mucho 4 (`MAX_CUENTAS` en `mesa.js`). Orden: la que toca
  usar según la rotación de riesgo (etiqueta «Toca»), las operadas hoy, las que llevan 7 días o más
  sin operar (naranja; rojo desde 14, igual que en Cuentas) y el resto. Si las primeras llenan el
  hueco, el último sitio es para la más parada. El resto queda en «y N más», que avisa de cuántas
  paradas hay escondidas.
- **Calendario en % o en $** (`js/views/calendar.js`): desplegable «% Sistema · % Real · Dólares ($)» en la
  cabecera (se recuerda en el navegador, clave `tradinverso_cal_modo`). Cada día enseña solo la
  cifra elegida, en grande, y los trades. La columna de la semana enseña los tres (sis, rl y $,
  siempre en ese orden), con el elegido más grande. El resumen del mes enseña siempre los
  tres P&L (sistema, real y $); sobreoperar ya no tiene tarjeta: se ve en el día, con el círculo
  naranja de 5+ trades. El $ de un trade sale de
  `tradeUsd()` (`js/utils/account-stats.js`): la suma de sus cuentas asignadas (con un grupo, el
  total del grupo) o, si no tiene cuentas, el campo nuevo **`usd_manual`** (opcional, `null` = sin
  dato), que se rellena en Nuevo trade y al editar solo cuando no hay cuentas asignadas. Los días
  sin ningún dato en $ salen «—». Aún no se exporta ni importa en Excel.
  **Filtro por cuentas**: botón «Todas las cuentas» con casillas (varias cuentas o un grupo de
  copiado entero; salen las que tienen algún trade asignado). Con filtro, el calendario, el
  resumen y la lista de abajo usan solo los trades de esas cuentas (un trade cuenta una vez) y el
  $ suma solo lo de esas cuentas (`tradeUsd(t, cuentas, soloIds)`). Cada cuenta tiene un botón
  «Ver calendario» que abre `#/calendario?cuenta=<id>`; desde el menú el calendario sale sin
  filtro. Punto de vuelta antes de este cambio: etiqueta de git `antes-filtro-cuentas`.
- **Equipo** (`profile.equipo`, `auth.isEquipo()`): alumno que el admin marca en la columna
  «Equipo» de los permisos (⚙) de Mis Alumnos. Ve Mis Alumnos y Stats grupales y puede abrir a cualquier alumno con
  «Ver dashboard» (dashboard, trades, backtesting, cuentas, diario, psicotrading), **en solo
  lectura**: no tiene backup, restaurar, crear, pausar ni eliminar alumnos, no cambia nivel,
  permisos ni Liquidez, y viendo a un alumno `state.soloLectura()` corta todas las escrituras
  (`ESCRITURAS` al final de `js/state.js`) con un aviso. Hace falta un cambio en las reglas de
  Firestore de cada proyecto: función `isEquipo()`, lectura de `users/{uid}/**` para el equipo y
  que el dueño no pueda tocar `equipo` en su perfil (igual que `gestor`).
  **El admin es privado** (David, 10-dic-2026): en las reglas, la función `noEsAdmin(uid)` hace
  que el equipo y los gestores no lean nada de una cuenta con `role: 'admin'`, ni el perfil ni
  ninguna subcolección. Solo el stub `users/{uid}` (uid y email), que el listado necesita. La
  app no cambia: `listStudents` ya salta los perfiles que no puede leer.
  Desde el 19-dic-2026 la misma función oculta también un perfil con `privado: true` (la
  cuenta personal de David, que es de alumno y además tiene Equipo). Solo el admin pone o quita
  esa marca: el dueño no puede crearla ni cambiarla en su perfil.
- **Estrategias** (`js/utils/strategy-config.js`): la lista y el orden salen de `SHEETS`
  (Zonas, NQ Londres, NQ Nueva York, Liquidez) y cada una lleva su etiqueta, color, rutas y texto
  corto en `STRATEGIES`; las vistas ya no las nombran a mano. **NQ Londres** (`NQ_LONDRES`) es una
  copia de la de Nasdaq con su nombre, color y rutas (`#/nq-londres`, `#/bt-nq-londres`). La de
  Nasdaq se llama ahora **NQ Nueva York**, pero conserva la clave `NASDAQ`: los trades guardados
  no se tocan. `esNQ(sheet)` agrupa a las dos para el par fijo "NQ" y los importadores. En el
  Excel exportado, NQ Nueva York sigue en la pestaña "Nasdaq" y NQ Londres va en "NQ Londres".
- **Liquidez retirada** (`js/utils/liquidez.js`): no se borra nada, pero solo se enseña y cuenta
  para quien la tiene activa. Cualquier alumno puede activarla o desactivarla en Ajustes → Módulos.
  De serie viene desactivada, salvo que tenga algún trade de Liquidez en el journal o en
  backtesting (`tieneTradesLiquidez`); no depende de la fecha de alta. El campo opcional
  `liquidez` del perfil manda sobre lo de serie. Mis Alumnos lo calcula con los trades y los
  backtests de cada alumno, igual que su app. Desactivada, desaparece de pestañas,
  rutas, Nuevo trade y filtros (`sheetsVisibles()`), y las vistas de resultados leen
  `state.tradesVista` / `state.backtestsVista` (sin Liquidez). `state.trades` sigue completo: lo
  usan guardar, importar, exportar, el backup y las cuentas, cuyo saldo es dinero real.
  En **Mis Alumnos** se activa o desactiva a cada alumno en sus permisos (⚙), y tanto
  esa tabla como **Stats grupales** cuentan los trades de cada uno según su interruptor
  (`tradesSegunLiquidez`). Al importar trades de Liquidez con ella desactivada, se avisa de que
  quedan guardados pero no se ven.

