// Public dashboard (owner decision 2026-12-29): anyone can view.
// Data lives in data.json next to this file. No secrets in either file.
// Tabs are kept separate by owner decision: 쌀먹 KPI never includes
// 유튜브/스마트스토어 channel income or expense.
const $ = (s) => document.querySelector(s);
const fmt = (n) => (Math.abs(n) > 0 && Math.abs(n) < 1
  ? n.toLocaleString('ko-KR', { maximumFractionDigits: 6 })
  : n.toLocaleString('ko-KR'));
let DATA = null;
let chartUnit = 'cash';
let tab = 'cash';
let mainTab = 'ssalmeok';

async function load() {
  const res = await fetch('data.json', { cache: 'no-store' });
  DATA = await res.json();
  render();
}

function sum(items) { return items.reduce((a, i) => a + i.amount, 0); }
// Channel expense items carry signed amounts (negative); amount:null means
// "cost confirmed, amount unknown" and is excluded from that channel total.
function channelExpense(ch) {
  return (ch.expenseItems || []).reduce((a, i) => a + (i.amount || 0), 0);
}
function channelIncome(ch) {
  return (ch.incomeItems || []).reduce((a, i) => a + (i.amount || 0), 0);
}

function render() {
  $('#asof').textContent = '기준: ' + DATA.asOf;
  $('#source').textContent = '출처: ' + DATA.source;
  // 쌀먹 KPI: channel (유튜브/스마트스토어) amounts are NOT merged in.
  $('#kpi-bank').textContent = fmt(DATA.bankDeposit) + '원';
  $('#kpi-expense').textContent = fmt(DATA.expense || 0) + '원';
  $('#kpi-cash').textContent = fmt(sum(DATA.cashItems)) + '원';
  const pts = sum(DATA.pointItems);
  const approx = DATA.pointItems.some((i) => i.approx);
  $('#kpi-points').textContent = fmt(pts) + 'P' + (approx ? '+' : '');
  renderChart();
  renderItems();
  renderChannel('youtube', '#channel-youtube');
  renderChannel('smartstore', '#channel-smartstore');
  const muse = [...DATA.cashItems, ...DATA.pointItems, ...DATA.cacheItems].filter((i) => i.museCore);
  $('#muse-items').innerHTML = muse.map((i) =>
    `<li><span>${i.name}<div class="item-sub">${i.date} · ${i.owner}</div></span>` +
    `<span class="item-amt">${i.approx ? '약 ' : ''}${fmt(i.amount)}${i.unit || (DATA.pointItems.includes(i) ? 'P' : '원')}</span></li>`).join('');
  showMainTab(mainTab);
}

function renderChannel(id, selector) {
  const el = $(selector);
  if (!el) return;
  const ch = (DATA.channels || []).find((c) => c.id === id);
  if (!ch) { el.innerHTML = '<section class="card"><p class="muted">데이터 없음</p></section>'; return; }
  const income = channelIncome(ch);
  const expense = channelExpense(ch);
  const net = income + expense;
  const metrics = (ch.metrics || []).map((m) =>
    `<article class="card"><h2>${m.label}</h2><p class="big">${fmt(m.amount)}${m.unit || ''}</p>` +
    `<p class="muted">${m.date}</p></article>`).join('');
  const rows = [...(ch.incomeItems || []), ...(ch.expenseItems || [])].map((i) =>
    `<li><span>${i.name}<div class="item-sub">${i.date}${i.note ? ' · ' + i.note : ''}</div></span>` +
    `<span class="item-amt${i.amount < 0 ? ' neg' : ''}">${i.amount == null ? '금액 미확인' : fmt(i.amount) + '원'}</span></li>`).join('');
  el.innerHTML =
    `<section class="card"><div class="row"><h2>${ch.name}</h2>` +
    `<span class="item-amt${net < 0 ? ' neg' : ''}">순액 ${fmt(net)}원</span></div>` +
    `<p class="muted">${ch.status || ''}</p>` +
    `<p class="muted">수입 ${fmt(income)}원 · 지출 ${fmt(expense)}원</p></section>` +
    (metrics ? `<section class="kpi-grid" aria-label="${ch.name} 지표">${metrics}</section>` : '') +
    `<section class="card"><h2>수입·지출 내역</h2><ul class="items">${rows}</ul></section>`;
}

function renderChart() {
  const vals = DATA.daily.map((d) => d[chartUnit]);
  const max = Math.max(...vals, 1);
  $('#chart').innerHTML = DATA.daily.map((d) => {
    const v = d[chartUnit];
    const h = Math.max(2, Math.round((v / max) * 120));
    return `<div class="bar-wrap"><div class="bar-val">${fmt(v)}</div>` +
      `<div class="bar" style="height:${h}px"></div><div class="bar-label">${d.date}</div></div>`;
  }).join('');
}

function renderItems() {
  const conf = {
    cash: [DATA.cashItems, '원'],
    points: [DATA.pointItems, 'P'],
    cache: [DATA.cacheItems, ''],
  }[tab];
  const [items, unit] = conf;
  $('#items').innerHTML = items.map((i) =>
    `<li><span>${i.name}<div class="item-sub">${i.date} · ${i.owner}${i.note ? ' · ' + i.note : ''}</div></span>` +
    `<span class="item-amt">${i.approx ? '약 ' : ''}${fmt(i.amount)}${i.unit || unit}</span></li>`).join('');
  // Cache tab mixes 캐시 and g: never sum across units.
  $('#items-total').textContent = tab === 'cache'
    ? '캐시와 금(g)은 단위가 달라 합산하지 않습니다.'
    : `합계 ${fmt(sum(items))}${unit}${tab === 'points' && items.some((i) => i.approx) ? ' (약 포함)' : ''}`;
}

function showMainTab(name) {
  mainTab = name;
  document.querySelectorAll('[data-main-tab]').forEach((b) => {
    const active = b.dataset.mainTab === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  ['ssalmeok', 'youtube', 'smartstore'].forEach((id) => {
    const panel = $('#panel-' + id);
    if (panel) panel.hidden = id !== name;
  });
}

document.querySelectorAll('[data-main-tab]').forEach((b) => b.addEventListener('click', () => {
  showMainTab(b.dataset.mainTab);
}));
document.querySelectorAll('[data-chart]').forEach((b) => b.addEventListener('click', () => {
  chartUnit = b.dataset.chart;
  document.querySelectorAll('[data-chart]').forEach((x) => x.classList.toggle('active', x === b));
  renderChart();
}));
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
  renderItems();
}));

load();
