// Live browser demo: ErgoPets Crew & Weekly Treat Budget beside the real
// UI-only ErgoPets side pane (addin/pane/sheets.html).

const CREW = [
  { id: 'swifty', name: 'Swifty Rick', species: 'Red Swift', treats: 8, color: '#C42620', vibe: 'Ergoswift mascot. Loves flying laps around the yard.' },
  { id: 'miso', name: 'Miso', species: 'Cat', treats: 10, color: '#E89B4C', vibe: 'Climbs walls and naps on top of your buttons.' },
  { id: 'biscuit', name: 'Biscuit', species: 'Dog', treats: 14, color: '#D4943A', vibe: 'Will drop absolutely everything for a red ball.' },
  { id: 'capy', name: 'Capy', species: 'Capybara', treats: 7, color: '#8D6E63', vibe: 'Completely unbothered. Professional lounger.' },
  { id: 'frog', name: 'Pickle', species: 'Frog', treats: 5, color: '#62B84A', vibe: 'Tiny ribbits. Surprisingly big opinions.' },
];

const $ = (id) => document.getElementById(id);
const tbody = $('roster-body');
const nameBox = $('name-box');
const formulaInput = $('formula-input');
const frame = $('pane');
const PANE_ORIGIN = location.origin;

let selectedIdx = 0;

window.addEventListener('message', (event) => {
  if (event.origin !== PANE_ORIGIN || event.source !== frame.contentWindow) return;
  if (event.data?.source === 'ergopets-pane' && event.data.type === 'ready') {
    frame.contentWindow.postMessage({ source: 'ergopets-sheets', type: 'hello' }, PANE_ORIGIN);
  }
});

const fmtMoney = (n) => `$${n.toFixed(2)}`;

function render() {
  const maxTreats = Math.max(1, ...CREW.map((p) => p.treats));
  const totalTreats = CREW.reduce((s, p) => s + p.treats, 0);
  const totalCost = totalTreats * 0.5;

  $('kpi-crew').textContent = `${CREW.length} pets`;
  $('kpi-treats').textContent = String(totalTreats);
  $('kpi-cost').textContent = fmtMoney(totalCost);
  $('total-treats').textContent = String(totalTreats);
  $('total-cost').textContent = fmtMoney(totalCost);

  tbody.replaceChildren(...CREW.map((pet, idx) => {
    const rowNum = idx + 2;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="center"><img class="pet-avatar" src="media/pets/${pet.id}.png" alt="${pet.name}" width="48" height="48"></td>
      <td class="pet-name">${pet.name}</td>
      <td class="center"><span class="species-pill">${pet.species}</span></td>
      <td class="center editable ${idx === selectedIdx ? 'selected' : ''}" data-cell="D${rowNum}" data-idx="${idx}" tabindex="${idx === selectedIdx ? '0' : '-1'}">${pet.treats}</td>
      <td><div class="bar-track"><div class="bar-fill" style="width:${Math.round((pet.treats / maxTreats) * 100)}%;background:${pet.color}"></div></div></td>
      <td class="center" data-cost="${idx}">${fmtMoney(pet.treats * 0.5)}</td>
      <td>${pet.vibe}</td>
    `;
    const td = tr.querySelector('.editable');
    td.addEventListener('click', () => {
      selectRow(idx);
      startEdit(td, idx);
    });
    return tr;
  }));

  syncFormulaBar();
}

function selectRow(idx) {
  selectedIdx = Math.max(0, Math.min(CREW.length - 1, idx));
  tbody.querySelectorAll('.editable').forEach((td, i) => {
    td.classList.toggle('selected', i === selectedIdx);
    td.tabIndex = i === selectedIdx ? 0 : -1;
  });
  syncFormulaBar();
}

function syncFormulaBar() {
  nameBox.textContent = `D${selectedIdx + 2}`;
  if (document.activeElement !== formulaInput) {
    formulaInput.value = String(CREW[selectedIdx].treats);
  }
}

function updateTreats(idx, raw) {
  const n = Math.max(0, Math.min(999, Math.round(Number(raw))));
  if (!Number.isFinite(n)) { render(); return; }
  CREW[idx].treats = n;
  render();
}

function startEdit(td, idx) {
  if (td.querySelector('input')) return;
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = '999';
  input.value = String(CREW[idx].treats);
  td.textContent = '';
  td.append(input);
  input.focus();
  input.select();
  const commit = () => updateTreats(idx, input.value);
  input.addEventListener('input', () => { formulaInput.value = input.value; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); selectRow(idx + 1); }
    if (e.key === 'Escape') { e.preventDefault(); render(); }
  });
  input.addEventListener('blur', commit);
}

formulaInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    updateTreats(selectedIdx, formulaInput.value);
    selectRow(selectedIdx + 1);
  } else if (e.key === 'Escape') {
    syncFormulaBar();
  }
});
formulaInput.addEventListener('change', () => updateTreats(selectedIdx, formulaInput.value));

render();
document.body.dataset.ready = 'true';
