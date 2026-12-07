// Selectable pill group component
// renderPills(container, { name, options, value, variant, onChange, multi, rowStarts }) → { get, set, focus }
//
// - Single (default): value es string. Click reemplaza el valor.
// - Multi (multi: true): value es array de strings. Click hace toggle (añade/quita).
//   onChange recibe el array actualizado. get() devuelve el array.
// - rowStarts: valores que abren fila nueva dentro de una cuadrícula (variant
//   'cols-N'). Permite filas de distinto largo, p. ej. 2 arriba y 3 abajo.
// - principal (con multi): la primera marcada lleva la etiqueta «Principal».
//   El orden del array es el de los clics; al quitarla, sube la siguiente.

export function renderPills(container, { name, options, value, variant = '', onChange = () => {}, multi = false, rowStarts = [], principal = false }) {
  const cls = `pill-group${variant ? ' ' + variant : ''}`;
  container.className = cls;
  container.dataset.name = name;

  // Estado interno: array (multi) o string (single)
  let cur = multi
    ? (Array.isArray(value) ? [...value] : (value ? [value] : []))
    : (Array.isArray(value) ? (value[0] || '') : (value || ''));

  function isActive(v) {
    return multi ? cur.includes(v) : cur === v;
  }

  function paintActive() {
    const prin = multi && principal && cur.length > 1 ? cur[0] : null;
    [...container.querySelectorAll('.pill')].forEach(p => {
      p.classList.toggle('active', isActive(p.dataset.val));
      const esPrin = prin !== null && p.dataset.val === prin;
      p.classList.toggle('pill-principal', esPrin);
      if (esPrin) p.title = 'Principal: es la que cuenta en las estadísticas';
      else if (p.title.startsWith('Principal')) p.title = '';
    });
  }

  container.innerHTML = options.map(opt => {
    const v = typeof opt === 'string' ? opt : opt.value;
    const label = typeof opt === 'string' ? opt : opt.label;
    const active = isActive(v) ? 'active' : '';
    const newRow = rowStarts.includes(v) ? ' pill-newrow' : '';
    return `<button type="button" class="pill ${active}${newRow}" data-val="${escapeAttr(v)}">${escapeHtml(label)}</button>`;
  }).join('');
  paintActive();

  container.addEventListener('click', e => {
    const pill = e.target.closest('.pill');
    if (!pill || pill.classList.contains('pill-off')) return;
    const v = pill.dataset.val;
    if (multi) {
      if (cur.includes(v)) {
        cur = cur.filter(x => x !== v);
      } else {
        cur = [...cur, v];
      }
      paintActive();
      onChange(cur);
    } else {
      cur = v;
      paintActive();
      onChange(cur);
    }
  });

  return {
    // Desactiva (atenúa e ignora el clic) los valores de la lista; el resto,
    // activos. Lo usan las reglas modelo → entrada.
    disable: vals => {
      [...container.querySelectorAll('.pill')].forEach(p => {
        const off = (vals || []).includes(p.dataset.val);
        p.classList.toggle('pill-off', off);
        p.title = off ? 'No disponible con este modelo' : '';
      });
    },
    get: () => (multi ? [...cur] : cur),
    set: v => {
      cur = multi
        ? (Array.isArray(v) ? [...v] : (v ? [v] : []))
        : (Array.isArray(v) ? (v[0] || '') : (v || ''));
      paintActive();
    },
  };
}

function escapeAttr(s) { return String(s).replace(/"/g, '&quot;'); }
function escapeHtml(s) { return String(s).replace(/[&<>]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;' }[c])); }
