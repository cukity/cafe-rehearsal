import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MENU } from '../shared/menu.js';
import { createStore } from './db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const isProd =
  process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_QTY = 99;
const LIST_LIMIT = 20;

const menuById = new Map(MENU.map((m) => [m.id, m]));
const store = await createStore();

const app = express();
const server = http.createServer(app);
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, storage: store.kind });
});

app.get('/api/orders', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || LIST_LIMIT, 1), 100);
    res.json({ orders: await store.list(limit) });
  } catch (err) {
    console.error('[api] 주문 내역 조회 실패', err);
    res.status(500).json({ error: '주문 내역을 불러오지 못했습니다.' });
  }
});

app.post('/api/orders', async (req, res) => {
  const input = req.body?.items;
  if (!Array.isArray(input) || input.length === 0) {
    return res.status(400).json({ error: '주문할 메뉴가 없습니다.' });
  }

  // Merge lines by menu id and price them from the server's menu, never the client's.
  const qtyById = new Map();
  for (const line of input) {
    const menu = menuById.get(line?.id);
    const qty = Number(line?.qty);
    if (!menu) return res.status(400).json({ error: '메뉴에 없는 항목이 있습니다.' });
    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ error: '수량은 1잔 이상이어야 합니다.' });
    }
    qtyById.set(menu.id, (qtyById.get(menu.id) || 0) + qty);
  }

  const items = [];
  for (const menu of MENU) {
    const qty = qtyById.get(menu.id);
    if (!qty) continue;
    if (qty > MAX_QTY) {
      return res.status(400).json({ error: `한 메뉴는 ${MAX_QTY}잔까지 주문할 수 있습니다.` });
    }
    items.push({ id: menu.id, name: menu.name, price: menu.price, qty, subtotal: menu.price * qty });
  }
  const itemCount = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((n, i) => n + i.subtotal, 0);

  try {
    const order = await store.create({ items, itemCount, total });
    res.status(201).json({ order });
  } catch (err) {
    console.error('[api] 주문 저장 실패', err);
    res.status(500).json({ error: '주문을 저장하지 못했습니다.' });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: '없는 주소입니다.' }));

if (isProd) {
  app.use(express.static(distDir));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    server: { middlewareMode: true, hmr: { server } },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

server.listen(PORT, HOST, () => {
  console.log(`[server] 오늘의 커피: http://localhost:${PORT} (${isProd ? 'production' : 'development'})`);
});
