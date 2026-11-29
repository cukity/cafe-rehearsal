const MENU = [
  {
    id: 'americano',
    name: '아메리카노',
    price: 4500,
    note: '진한 에스프레소에 뜨거운 물을 더해 깔끔하게.',
    // layers from the bottom of the cup up, heights in % of the cup
    layers: [
      { kind: 'espresso', size: 38 },
      { kind: 'water', size: 50 },
    ],
  },
  {
    id: 'latte',
    name: '카페라떼',
    price: 5000,
    note: '에스프레소와 데운 우유, 고운 거품 한 겹.',
    layers: [
      { kind: 'espresso', size: 30 },
      { kind: 'milk', size: 44 },
      { kind: 'foam', size: 14 },
    ],
  },
  {
    id: 'vanilla',
    name: '바닐라라떼',
    price: 5500,
    note: '바닐라 시럽 위에 라떼를 부어 은은하게 달콤.',
    layers: [
      { kind: 'vanilla', size: 12 },
      { kind: 'espresso', size: 26 },
      { kind: 'milk', size: 38 },
      { kind: 'foam', size: 12 },
    ],
  },
];

const won = new Intl.NumberFormat('ko-KR');
const formatWon = (n) => `${won.format(n)}원`;

// single source of truth: quantity per menu id
const state = {
  cart: Object.fromEntries(MENU.map((m) => [m.id, 0])),
};

const menuEl = document.getElementById('menu');
const countEl = document.getElementById('cart-count');
const totalEl = document.getElementById('cart-total');
const statusEl = document.getElementById('cart-status');
const orderBtn = document.getElementById('order-btn');
const clearBtn = document.getElementById('clear-btn');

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
  clearBtn.disabled = count === 0;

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
  if (!btn) return;
  const item = MENU.find((m) => m.id === btn.dataset.add);
  state.cart[item.id] += 1;
  statusEl.textContent = `${item.name} 1잔을 담았어요.`;
  statusEl.dataset.tone = '';
  renderCart();
  bump(countEl.parentElement);
});

clearBtn.addEventListener('click', () => {
  for (const id in state.cart) state.cart[id] = 0;
  statusEl.textContent = '장바구니를 비웠어요.';
  statusEl.dataset.tone = '';
  renderCart();
});

orderBtn.addEventListener('click', () => {
  const { count, sum } = totals();
  if (count === 0) {
    statusEl.textContent = '담은 메뉴가 없어요. 먼저 담기를 눌러 주세요.';
    statusEl.dataset.tone = 'warn';
    return;
  }
  statusEl.textContent = `주문했어요. ${count}잔, ${formatWon(sum)}`;
  statusEl.dataset.tone = 'done';
  for (const id in state.cart) state.cart[id] = 0;
  renderCart();
});

renderMenu();
renderCart();
