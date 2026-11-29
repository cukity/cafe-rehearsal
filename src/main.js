import { MENU } from '../shared/menu.js';

const won = new Intl.NumberFormat('ko-KR');
const formatWon = (n) => `${won.format(n)}원`;
const timeFmt = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' });

// single source of truth: quantity per menu id, plus saved orders
const state = {
  cart: Object.fromEntries(MENU.map((m) => [m.id, 0])),
  submitting: false,
  orders: [],
  ordersStatus: 'loading', // loading | ready | error
  freshId: null,
};

const menuEl = document.getElementById('menu');
const countEl = document.getElementById('cart-count');
const totalEl = document.getElementById('cart-total');
const statusEl = document.getElementById('cart-status');
const orderBtn = document.getElementById('order-btn');
const clearBtn = document.getElementById('clear-btn');
const receiptsEl = document.getElementById('receipts');
const historyNoteEl = document.getElementById('history-note');
const refreshBtn = document.getElementById('history-refresh');

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function setStatus(text, tone = '') {
  statusEl.textContent = text;
  statusEl.dataset.tone = tone;
}

function renderMenu() {
  menuEl.innerHTML = MENU.map(
    (item) => `
    <li class="card" data-id="${item.id}">
      <div class="cup" aria-hidden="true">
        <div class="cup-body">
          ${item.layers
            .map((l) => `<span class="layer layer-${l.kind}" style="--size:${l.size}%"></span>`)
            .join('')}
        </div>
        <span class="cup-handle"></span>
      </div>
      <div class="card-text">
        <h2>${item.name}</h2>
        <p>${item.note}</p>
      </div>
      <div class="card-action">
        <span class="price">${formatWon(item.price)}</span>
        <span class="badge" data-badge></span>
        <button type="button" class="btn-add" data-add="${item.id}" aria-label="${item.name} 담기">담기</button>
      </div>
    </li>`
  ).join('');
}

function totals() {
  let count = 0;
  let sum = 0;
  for (const item of MENU) {
    const q = state.cart[item.id];
    count += q;
    sum += q * item.price;
  }
  return { count, sum };
}

function renderCart() {
  const { count, sum } = totals();
  countEl.textContent = won.format(count);
  totalEl.textContent = formatWon(sum);
  clearBtn.disabled = count === 0 || state.submitting;
  orderBtn.disabled = state.submitting;
  orderBtn.textContent = state.submitting ? '주문 중…' : '주문하기';

  for (const item of MENU) {
    const badge = menuEl.querySelector(`[data-id="${item.id}"] [data-badge]`);
    const q = state.cart[item.id];
    badge.textContent = q > 0 ? `${q}잔 담김` : '';
  }
}

function bump(el) {
  el.classList.remove('bump');
  void el.offsetWidth; // restart animation
  el.classList.add('bump');
}

menuEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn || state.submitting) return;
  const item = MENU.find((m) => m.id === btn.dataset.add);
  if (state.cart[item.id] >= 99) {
    setStatus(`${item.name}는 한 번에 99잔까지 담을 수 있어요.`, 'warn');
    return;
  }
  state.cart[item.id] += 1;
  setStatus(`${item.name} 1잔을 담았어요.`);
  renderCart();
  bump(countEl.parentElement);
});

clearBtn.addEventListener('click', () => {
  for (const id in state.cart) state.cart[id] = 0;
  setStatus('장바구니를 비웠어요.');
  renderCart();
});

/* ---------- Orders (server) ---------- */

async function api(path, options) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) throw new Error(body?.error || `서버 응답 오류 (${res.status})`);
  return body;
}

orderBtn.addEventListener('click', async () => {
  if (state.submitting) return;
  const { count } = totals();
  if (count === 0) {
    setStatus('담은 메뉴가 없어요. 먼저 담기를 눌러 주세요.', 'warn');
    return;
  }

  const items = MENU.filter((m) => state.cart[m.id] > 0).map((m) => ({ id: m.id, qty: state.cart[m.id] }));
  state.submitting = true;
  setStatus('주문을 보내고 있어요…');
  renderCart();

  try {
    const { order } = await api('/api/orders', { method: 'POST', body: JSON.stringify({ items }) });
    for (const id in state.cart) state.cart[id] = 0;
    setStatus(`주문했어요. 주문 ${order.id}번, ${order.itemCount}잔, ${formatWon(order.total)}`, 'done');
    state.freshId = order.id;
    state.orders = [order, ...state.orders.filter((o) => o.id !== order.id)];
    state.ordersStatus = 'ready';
    renderOrders();
    loadOrders(); // sync with the database in the background
  } catch (err) {
    setStatus(`주문하지 못했어요. ${err.message} 담은 메뉴는 그대로 있으니 다시 눌러 주세요.`, 'warn');
  } finally {
    state.submitting = false;
    renderCart();
  }
});

function formatOrderTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = sameDay ? '오늘' : d.toDateString() === yesterday.toDateString() ? '어제' : dayFmt.format(d);
  return `${day} ${timeFmt.format(d)}`;
}

function receiptHtml(order) {
  const lines = order.items
    .map(
      (i) => `
        <li>
          <span class="r-name">${escapeHtml(i.name)}</span>
          <span class="r-qty">${won.format(i.qty)}잔</span>
          <span class="r-sum">${formatWon(i.subtotal)}</span>
        </li>`
    )
    .join('');
  return `
    <li class="receipt${order.id === state.freshId ? ' is-fresh' : ''}">
      <div class="receipt-head">
        <span class="receipt-no">주문 ${won.format(order.id)}번</span>
        <time datetime="${escapeHtml(order.createdAt)}">${formatOrderTime(order.createdAt)}</time>
      </div>
      <ul class="receipt-lines" aria-label="주문한 메뉴">${lines}</ul>
      <div class="receipt-total">
        <span>합계 ${won.format(order.itemCount)}잔</span>
        <strong>${formatWon(order.total)}</strong>
      </div>
    </li>`;
}

function renderOrders() {
  const { orders, ordersStatus } = state;
  receiptsEl.innerHTML = orders.map(receiptHtml).join('');
  state.freshId = null; // highlight a new order only on the render that first shows it
  refreshBtn.disabled = ordersStatus === 'loading';

  if (ordersStatus === 'error') {
    historyNoteEl.textContent = '주문 내역을 불러오지 못했어요. 서버가 켜져 있는지 확인하고 다시 불러오기를 눌러 주세요.';
    historyNoteEl.dataset.tone = 'warn';
  } else if (ordersStatus === 'loading' && orders.length === 0) {
    historyNoteEl.textContent = '주문 내역을 불러오는 중이에요…';
    historyNoteEl.dataset.tone = '';
  } else if (orders.length === 0) {
    historyNoteEl.textContent = '아직 주문이 없어요. 메뉴를 담고 주문하기를 누르면 여기에 쌓여요.';
    historyNoteEl.dataset.tone = '';
  } else {
    historyNoteEl.textContent = '';
    historyNoteEl.dataset.tone = '';
  }
}

let loadSeq = 0;
async function loadOrders() {
  const seq = ++loadSeq;
  state.ordersStatus = 'loading';
  renderOrders();
  try {
    const { orders } = await api('/api/orders?limit=20');
    if (seq !== loadSeq) return;
    state.orders = orders;
    state.ordersStatus = 'ready';
  } catch {
    if (seq !== loadSeq) return;
    state.ordersStatus = 'error';
  }
  renderOrders();
}

refreshBtn.addEventListener('click', loadOrders);

renderMenu();
renderCart();
loadOrders();
