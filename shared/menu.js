// Shared by the browser (for display) and the server (for trusted prices).
export const MENU = [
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
