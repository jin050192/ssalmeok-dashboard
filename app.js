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
  try {
    const res = await fetch('data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data || !Array.isArray(data.cashItems) || !Array.isArray(data.pointItems)
        || !Array.isArray(data.cacheItems) || !Array.isArray(data.daily)) {
      throw new Error('data.json 형식이 올바르지 않습니다');
    }
    DATA = data;
    render();
  } catch (err) {
    // Never leave a silently blank dashboard: tell the viewer data failed
    // to load and that the numbers below are not current.
    const banner = $('#load-error');
    if (banner) {
      banner.hidden = false;
      banner.textContent = '⚠️ 데이터를 불러오지 못했습니다. 아래 숫자는 최신이 아닐 수 있으니 잠시 후 새로고침해 주세요. (data.json 로드 실패)';
    }
    $('#asof').textContent = '기준일 확인 불가 (데이터 로드 실패)';
  }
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
  // Single source for the 기준일: header and source line both read DATA.asOf,
  // so they can never drift apart. Update asOf in data.json when editing data.
  $('#asof').textContent = '기준: ' + DATA.asOf;
  $('#source').textContent = '출처: ' + DATA.source + ' (기준: ' + DATA.asOf + ')';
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
  renderEvents();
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
    `<article class="card"><h2>${m.label}</h2><p class="big">${m.amount == null ? '미집계' : fmt(m.amount) + (m.unit || '')}</p>` +
    // A metric with a value but no date is 집계됨, just undated: say so
    // instead of implying the number itself was never collected.
    `<p class="muted">${m.date || (m.amount == null ? '미집계' : '집계일 미확인')}${m.note ? ' · ' + m.note : ''}</p></article>`).join('');
  const rows = [...(ch.incomeItems || []), ...(ch.expenseItems || [])].map((i) => {
    // amount:null + infoAmount = known price (e.g. subscription fee) but
    // payment itself unconfirmed: show as info only, never summed.
    const amt = i.amount != null ? fmt(i.amount) + '원'
      : i.infoAmount != null ? `${i.infoPeriod || ''} ${fmt(i.infoAmount)}원 · 결제 미확인`
      : '금액 미확인';
    return `<li><span>${i.name}<div class="item-sub">${i.date || '일자 미확인 · 미집계'}${i.note ? ' · ' + i.note : ''}</div></span>` +
      `<span class="item-amt${i.amount < 0 ? ' neg' : ''}">${amt}</span></li>`;
  }).join('');
  el.innerHTML =
    `<section class="card"><div class="row"><h2>${ch.name}</h2>` +
    `<span class="item-amt${net < 0 ? ' neg' : ''}">순액 ${fmt(net)}원</span></div>` +
    `<p class="muted">${ch.status || ''}</p>` +
    `<p class="muted">수입 ${fmt(income)}원 · 지출 ${fmt(expense)}원</p></section>` +
    (metrics ? `<section class="kpi-grid" aria-label="${ch.name} 지표">${metrics}</section>` : '') +
    `<section class="card"><h2>수입·지출 내역</h2><ul class="items">${rows}</ul></section>`;
}

// 이벤트·퀴즈 탭: 응모·당첨 내역은 events 섹션만 읽는다. 당첨 경품은
// 현금성 KPI와 합산하지 않고 목록으로만 보여준다.
function renderEvents() {
  const kpi = $('#ev-kpi');
  if (!kpi) return;
  const ev = DATA.events;
  if (!ev) {
    kpi.innerHTML = '<article class="card"><p class="muted">데이터 없음</p></article>';
    $('#ev-updated').textContent = '';
    $('#ev-wins').innerHTML = '';
    $('#ev-breakdown').innerHTML = '';
    $('#ev-recent').innerHTML = '';
    $('#ev-waiting').innerHTML = '<li><span class="muted">데이터 없음</span></li>';
    if ($('#ev-other-card')) $('#ev-other-card').hidden = true;
    return;
  }
  $('#ev-updated').textContent = ev.updatedAt ? '기준: ' + ev.updatedAt : '';
  kpi.innerHTML = (ev.metrics || []).map((m) =>
    `<article class="card"><h2>${m.label}</h2>` +
    `<p class="big">${m.value == null ? '미집계' : fmt(m.value) + (m.unit || '')}</p>` +
    `<p class="muted">${m.note || ''}</p></article>`).join('');
  $('#ev-wins').innerHTML = (ev.wins || []).map((w) =>
    `<li><span>${w.title}<div class="item-sub">${w.date || ''} · ${w.org || ''}${w.status ? ' · ' + w.status : ''}</div>` +
    `<div class="item-sub">경품: ${w.prize}</div></span>` +
    `<span class="ev-owner${w.owner === '피클이' ? '' : ' ev-owner-other'}">${w.owner}</span></li>`).join('');
  $('#ev-breakdown').innerHTML = (ev.breakdown || []).map((b) =>
    `<li><span>${b.label}</span><span class="item-amt">${fmt(b.count)}${b.unit || '건'}</span></li>`).join('');
  // 미영피클 담당분: 피클이 수치와 합산하지 않고 별도 섹션으로만 보여준다.
  const other = ev.other;
  const otherCard = $('#ev-other-card');
  if (otherCard) {
    otherCard.hidden = !other;
    if (other) {
      $('#ev-other-updated').textContent = other.updatedAt ? '기준: ' + other.updatedAt : '';
      $('#ev-other-note').textContent = other.note || '';
      $('#ev-other-summary').innerHTML = (other.summary || []).map((s) =>
        `<li><span>${s.label}${s.note ? `<div class="item-sub">${s.note}</div>` : ''}</span>` +
        `<span class="item-amt">${s.value == null ? '미집계' : fmt(s.value) + (s.unit || '건')}</span></li>`).join('');
      $('#ev-other-wins').innerHTML = (other.wins || []).map((w) =>
        `<li><span>${w.title}<div class="item-sub">${w.date || ''}${w.status ? ' · ' + w.status : ''}</div>` +
        `<div class="item-sub">경품: ${w.prize}</div></span></li>`).join('');
    }
  }
  $('#ev-recent').innerHTML = (ev.recent || []).map((r) => {
    const term = [r.deadline, r.announce].filter(Boolean).join(' · ');
    return `<li><span>${r.org}<div class="item-sub">${r.date || ''} · ${r.type || ''}</div>` +
      `<div class="item-sub">경품: ${r.prize}</div></span>` +
      `<span class="ev-term">${term}</span></li>`;
  }).join('');
  const waiting = ev.waiting || {};
  const upcoming = (waiting.upcoming || []).map((u) =>
    `<li><span>${u.label || u.date}<div class="item-sub">${(u.items || []).join(' · ')}</div></span></li>`).join('');
  const userCheck = (waiting.userCheck || []).length
    ? `<li><span>문자·알림톡 확인 대상<div class="item-sub">${waiting.userCheck.join(' · ')}</div></span></li>` : '';
  $('#ev-waiting').innerHTML = upcoming + userCheck || '<li><span class="muted">확인 예정 없음</span></li>';
}

function renderChart() {
  // daily values may be null (미집계): never pass them to fmt() or draw a
  // zero-height bar that looks like a real 0. Show '미집계' in place of a bar.
  const vals = DATA.daily.map((d) => d[chartUnit]).filter((v) => typeof v === 'number');
  const max = Math.max(...vals, 1);
  $('#chart').innerHTML = DATA.daily.map((d) => {
    const v = d[chartUnit];
    if (typeof v !== 'number') {
      return `<div class="bar-wrap"><div class="bar-val bar-missing">미집계</div>` +
        `<div class="bar-slot" aria-hidden="true"></div><div class="bar-label">${d.date}</div></div>`;
    }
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
  ['ssalmeok', 'youtube', 'smartstore', 'events'].forEach((id) => {
    const panel = $('#panel-' + id);
    if (panel) panel.hidden = id !== name;
  });
}

document.querySelectorAll('[data-main-tab]').forEach((b) => b.addEventListener('click', () => {
  showMainTab(b.dataset.mainTab);
}));
document.querySelectorAll('[data-chart]').forEach((b) => b.addEventListener('click', () => {
  if (!DATA) return;
  chartUnit = b.dataset.chart;
  document.querySelectorAll('[data-chart]').forEach((x) => x.classList.toggle('active', x === b));
  renderChart();
}));
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  if (!DATA) return;
  tab = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
  renderItems();
}));

load();
