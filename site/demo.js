// Interactive browser demo: a lightweight editable spreadsheet beside the real
// ErgoPets side pane, using the exact same edit/select postMessage signals as
// the Google Sheets add-in (never sending cell values).

const COLS = ['A', 'B', 'C', 'D', 'E'];
const WIDTHS = ['130px', '118px', '118px', '118px', '260px'];
const ROWS = 14;
const PANE_ORIGIN = location.origin;

const INITIAL = {
  A1: { v: 'ErgoPets Playground', cls: 'banner' },
  B1: { v: '', cls: 'banner' },
  C1: { v: '', cls: 'banner' },
  D1: { v: '', cls: 'banner' },
  E1: { v: 'Try clicking or editing cells!', cls: 'sub' },

  A2: { v: 'Try this:', cls: 'hint-row' },
  B2: { v: '1. Click cells', cls: 'hint-row' },
  C2: { v: '→ pet peeks', cls: 'hint-row' },
  D2: { v: '2. Nap + type', cls: 'hint-row' },
  E2: { v: '→ pets wake up! Try leaf button for ball & lofi', cls: 'hint-row' },

  A3: { v: 'Day', cls: 'hdr' },
  B3: { v: 'Focus sessions', cls: 'hdr' },
  C3: { v: 'Cups of coffee', cls: 'hdr' },
  D3: { v: 'Stretch breaks', cls: 'hdr' },
  E3: { v: 'Notes (type anything!)', cls: 'hdr' },

  A4: { v: 'Monday' }, B4: { v: '3', num: true }, C4: { v: '2', num: true }, D4: { v: '2', num: true }, E4: { v: 'Miso took a nap while I checked formulas' },
  A5: { v: 'Tuesday' }, B5: { v: '4', num: true }, C5: { v: '2', num: true }, D5: { v: '3', num: true }, E5: { v: 'Click down this column to watch a pet peek' },
  A6: { v: 'Wednesday' }, B6: { v: '2', num: true }, C6: { v: '3', num: true }, D6: { v: '2', num: true }, E6: { v: 'Click Nap in the pane, then edit a number!' },
  A7: { v: 'Thursday' }, B7: { v: '4', num: true }, C7: { v: '1', num: true }, D7: { v: '3', num: true }, E7: { v: 'Try the leaf button → Ball or Treat' },
  A8: { v: 'Friday' }, B8: { v: '3', num: true }, C8: { v: '2', num: true }, D8: { v: '4', num: true }, E8: { v: 'Click a pet to pat it, or hold to carry it' },

  A9: { v: 'Total', cls: 'total' },
  B9: { v: '=SUM(B4:B8)', cls: 'total', num: true },
  C9: { v: '=SUM(C4:C8)', cls: 'total', num: true },
  D9: { v: '=SUM(D4:D8)', cls: 'total', num: true },
  E9: { v: 'Edit numbers above — totals update live', cls: 'total' },
};

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const nameBox = $('name-box');
const formulaInput = $('formula-input');
const signalEl = $('signal');
const frame = $('pane');

const data = {};
for (let r = 1; r <= ROWS; r++) {
  for (let c = 0; c < COLS.length; c++) {
    const id = `${COLS[c]}${r}`;
    data[id] = { v: '', cls: '', num: false, ...(INITIAL[id] || {}) };
  }
}

let paneReady = false;
let selected = 'B4';
let editing = null;
let flashTimer = 0;

function postSignal(type) {
  if (paneReady && frame.contentWindow) {
    frame.contentWindow.postMessage({ source: 'ergopets-sheets', type }, PANE_ORIGIN);
  }
  const label = type === 'edit' ? 'Signal: edit (no values sent)' : 'Signal: selection moved';
  signalEl.textContent = label;
  signalEl.classList.add('flash');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => signalEl.classList.remove('flash'), 900);
}

window.addEventListener('message', (event) => {
  if (event.origin !== PANE_ORIGIN || event.source !== frame.contentWindow) return;
  if (event.data?.source === 'ergopets-pane' && event.data.type === 'ready') {
    paneReady = true;
    frame.contentWindow.postMessage({ source: 'ergopets-sheets', type: 'hello' }, PANE_ORIGIN);
  }
});

function displayValue(id) {
  const raw = String(data[id].v ?? '');
  const m = /^=SUM\(([A-Z])(\d+):([A-Z])(\d+)\)$/i.exec(raw.trim());
  if (!m) return raw;
  const c0 = COLS.indexOf(m[1].toUpperCase()), c1 = COLS.indexOf(m[3].toUpperCase());
  const r0 = Number(m[2]), r1 = Number(m[4]);
  if (c0 < 0 || c1 < 0) return raw;
  let sum = 0;
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
    for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) {
      const n = parseFloat(data[`${COLS[c]}${r}`]?.v);
      if (Number.isFinite(n)) sum += n;
    }
  }
  return String(Math.round(sum * 100) / 100);
}

function refreshFormulas() {
  for (const [id, cell] of Object.entries(data)) {
    if (String(cell.v).startsWith('=')) {
      const td = grid.querySelector(`td[data-cell="${id}"]`);
      if (td && editing !== id) td.textContent = displayValue(id);
    }
  }
}

function buildGrid() {
  const cg = document.createElement('colgroup');
  const rowCol = document.createElement('col');
  rowCol.style.width = '40px';
  cg.append(rowCol);
  for (const w of WIDTHS) {
    const col = document.createElement('col');
    col.style.width = w;
    cg.append(col);
  }
  grid.append(cg);

  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  hr.append(document.createElement('th'));
  COLS.forEach((col) => {
    const th = document.createElement('th');
    th.textContent = col;
    th.dataset.col = col;
    hr.append(th);
  });
  thead.append(hr);
  grid.append(thead);

  const tbody = document.createElement('tbody');
  for (let r = 1; r <= ROWS; r++) {
    const tr = document.createElement('tr');
    const rh = document.createElement('th');
    rh.textContent = String(r);
    rh.dataset.row = String(r);
    tr.append(rh);
    for (let c = 0; c < COLS.length; c++) {
      const id = `${COLS[c]}${r}`;
      const td = document.createElement('td');
      td.className = `cell ${data[id].cls || ''} ${data[id].num ? 'num' : ''}`.trim();
      td.dataset.cell = id;
      td.tabIndex = -1;
      td.textContent = displayValue(id);
      td.addEventListener('mousedown', (e) => {
        if (editing === id) return;
        e.preventDefault();
        commitEdit();
        selectCell(id, true);
        td.focus();
      });
      td.addEventListener('dblclick', () => startEdit(id));
      tr.append(td);
    }
    tbody.append(tr);
  }
  grid.append(tbody);
}

function parseId(id) {
  return [COLS.indexOf(id[0]), Number(id.slice(1))];
}

function selectCell(id, notify = true) {
  const prev = grid.querySelector('td.selected');
  if (prev) { prev.classList.remove('selected'); prev.tabIndex = -1; }
  grid.querySelectorAll('th.active-hdr').forEach((th) => th.classList.remove('active-hdr'));

  const changed = selected !== id;
  selected = id;
  const td = grid.querySelector(`td[data-cell="${id}"]`);
  if (!td) return;
  td.classList.add('selected');
  td.tabIndex = 0;
  const [c, r] = parseId(id);
  grid.querySelector(`th[data-col="${COLS[c]}"]`)?.classList.add('active-hdr');
  grid.querySelector(`th[data-row="${r}"]`)?.classList.add('active-hdr');
  nameBox.textContent = id;
  formulaInput.value = data[id].v;
  if (notify && changed) postSignal('select');
}

function setCellValue(id, value) {
  if (data[id].v === value) return;
  data[id].v = value;
  const td = grid.querySelector(`td[data-cell="${id}"]`);
  if (td && editing !== id) td.textContent = displayValue(id);
  if (selected === id && document.activeElement !== formulaInput) formulaInput.value = value;
  refreshFormulas();
  postSignal('edit');
}

function startEdit(id, initialChar = null) {
  if (editing === id) return;
  commitEdit();
  editing = id;
  const td = grid.querySelector(`td[data-cell="${id}"]`);
  const input = document.createElement('input');
  input.type = 'text';
  input.value = initialChar !== null ? initialChar : data[id].v;
  td.textContent = '';
  td.append(input);
  input.focus();
  if (initialChar === null) input.select();
  input.addEventListener('input', () => { formulaInput.value = input.value; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitEdit(); move(0, 1); }
    else if (e.key === 'Tab') { e.preventDefault(); commitEdit(); move(e.shiftKey ? -1 : 1, 0); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
  });
  input.addEventListener('blur', () => commitEdit());
}

function commitEdit() {
  if (!editing) return;
  const id = editing;
  const td = grid.querySelector(`td[data-cell="${id}"]`);
  const input = td?.querySelector('input');
  editing = null;
  if (input) setCellValue(id, input.value);
  if (td) td.textContent = displayValue(id);
}

function cancelEdit() {
  if (!editing) return;
  const id = editing;
  editing = null;
  const td = grid.querySelector(`td[data-cell="${id}"]`);
  if (td) { td.textContent = displayValue(id); td.focus(); }
  formulaInput.value = data[id].v;
}

function move(dc, dr) {
  const [c, r] = parseId(selected);
  const nc = Math.max(0, Math.min(COLS.length - 1, c + dc));
  const nr = Math.max(1, Math.min(ROWS, r + dr));
  const next = `${COLS[nc]}${nr}`;
  selectCell(next, true);
  grid.querySelector(`td[data-cell="${next}"]`)?.focus();
}

grid.addEventListener('keydown', (e) => {
  if (editing) return;
  if (e.key === 'ArrowUp') { e.preventDefault(); move(0, -1); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); move(0, 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1, 0); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); move(1, 0); }
  else if (e.key === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1, 0); }
  else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(selected); }
  else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setCellValue(selected, ''); }
  else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); startEdit(selected, e.key); }
});

formulaInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    setCellValue(selected, formulaInput.value);
    move(0, 1);
  } else if (e.key === 'Escape') {
    formulaInput.value = data[selected].v;
    grid.querySelector(`td[data-cell="${selected}"]`)?.focus();
  }
});
formulaInput.addEventListener('change', () => setCellValue(selected, formulaInput.value));

buildGrid();
selectCell('B4', false);
window.__demo = { selectCell, setCellValue };
document.body.dataset.ready = 'true';
