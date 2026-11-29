import mysql from 'mysql2/promise';

const CREATE_ORDERS = `
  CREATE TABLE IF NOT EXISTS orders (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    items        JSON         NOT NULL,
    item_count   INT UNSIGNED NOT NULL,
    total_amount INT UNSIGNED NOT NULL,
    created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    KEY idx_orders_created_at (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

function readConfig() {
  const env = process.env;
  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    return {
      host: url.hostname,
      port: Number(url.port) || 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, '') || 'todays_coffee',
    };
  }
  return {
    host: env.DB_HOST || env.MYSQL_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || env.MYSQL_PORT) || 3306,
    user: env.DB_USER || env.MYSQL_USER || 'root',
    password: env.DB_PASSWORD ?? env.MYSQL_PASSWORD ?? '',
    database: env.DB_NAME || env.MYSQL_DATABASE || 'todays_coffee',
  };
}

function toOrder(row) {
  const items = typeof row.items === 'string' ? JSON.parse(row.items) : row.items;
  const created = row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
  return {
    id: Number(row.id),
    items,
    itemCount: Number(row.item_count),
    total: Number(row.total_amount),
    createdAt: created.toISOString(),
  };
}

async function mysqlStore() {
  const { database, ...conn } = readConfig();
  if (!/^[A-Za-z0-9_$]+$/.test(database)) {
    throw new Error(`데이터베이스 이름이 올바르지 않습니다: ${database}`);
  }
  const base = { ...conn, connectTimeout: 5000, timezone: 'Z', charset: 'utf8mb4' };

  // Create the database when the account is allowed to; otherwise assume it exists.
  try {
    const admin = await mysql.createConnection(base);
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await admin.end();
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') throw err;
  }

  const pool = mysql.createPool({ ...base, database, connectionLimit: 10 });
  await pool.query(CREATE_ORDERS);

  return {
    kind: 'mysql',
    async create({ items, itemCount, total }) {
      const [result] = await pool.query(
        'INSERT INTO orders (items, item_count, total_amount) VALUES (?, ?, ?)',
        [JSON.stringify(items), itemCount, total]
      );
      const [rows] = await pool.query(
        'SELECT id, items, item_count, total_amount, created_at FROM orders WHERE id = ?',
        [result.insertId]
      );
      return toOrder(rows[0]);
    },
    async list(limit) {
      const [rows] = await pool.query(
        'SELECT id, items, item_count, total_amount, created_at FROM orders ORDER BY created_at DESC, id DESC LIMIT ?',
        [limit]
      );
      return rows.map(toOrder);
    },
  };
}

// Used only when MySQL cannot be reached, so the page still works in a preview.
function memoryStore() {
  const rows = [];
  let nextId = 1;
  return {
    kind: 'memory',
    async create({ items, itemCount, total }) {
      const order = { id: nextId++, items, itemCount, total, createdAt: new Date().toISOString() };
      rows.unshift(order);
      return order;
    },
    async list(limit) {
      return rows.slice(0, limit);
    },
  };
}

export async function createStore() {
  try {
    const store = await mysqlStore();
    console.log('[db] MySQL에 연결했습니다. 주문은 orders 테이블에 저장됩니다.');
    return store;
  } catch (err) {
    if (process.env.DB_REQUIRED === 'true') throw err;
    console.warn(
      `[db] MySQL에 연결하지 못했습니다 (${err.code || err.message}). ` +
        '임시 메모리 저장소로 실행합니다 — 서버를 다시 시작하면 주문이 사라집니다. ' +
        'DB_HOST, DB_USER, DB_PASSWORD, DB_NAME(또는 DATABASE_URL)을 확인하세요.'
    );
    return memoryStore();
  }
}
