const board = document.querySelector('.devboard');
const cards = [...board.querySelectorAll('[data-card]')];
const filter = board.querySelector('[data-filter]');
const note = board.querySelector('.dev-note');
const key = 'devops_mastery_v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(key)) || {}; }
catch { note.textContent = '无法读取学习记录。本页仍可使用。'; }

function refresh() {
  let mastered = 0;
  for (const card of cards) {
    const select = card.querySelector('select');
    select.value = saved[card.dataset.card] || '未开始';
    if (select.selectedIndex < 0) select.selectedIndex = 0;
    const status = select.value;
    card.querySelector('summary span').textContent = status;
    if (status === '已掌握') mastered++;
    card.hidden = filter.value !== '全部' && filter.value !== status;
  }
  for (const row of board.querySelectorAll('.dev-row')) row.hidden = !row.querySelector('details:not([hidden])');
  board.querySelector('progress').value = mastered;
  board.querySelector('output').textContent = `已掌握 ${mastered} / ${cards.length}`;
  board.classList.toggle('empty', cards.every(card => card.hidden));
}

function trace(target) {
  for (const card of cards) {
    card.classList.toggle('upstream', !!target?.dataset.deps.split(' ').includes(card.dataset.card));
    card.classList.toggle('downstream', !!target && card.dataset.deps.split(' ').includes(target.dataset.card));
  }
}
for (const card of cards) {
  card.addEventListener('pointerenter', () => trace(card));
  card.addEventListener('pointerleave', () => trace(board.querySelector('details[open]:not([hidden])')));
  card.addEventListener('focusin', () => trace(card));
  card.addEventListener('toggle', () => {
    if (card.open) {
      for (const other of cards) if (other !== card) other.open = false;
    }
    trace(board.querySelector('details[open]:not([hidden])'));
  });
  card.querySelector('select').addEventListener('change', event => {
    saved[card.dataset.card] = event.target.value;
    try { localStorage.setItem(key, JSON.stringify(saved)); }
    catch { note.textContent = '浏览器未允许保存，进度仅在本页有效。'; }
    refresh();
  });
}
filter.addEventListener('change', () => { refresh(); trace(null); });
refresh();
