/**
 * 데이터베이스(D1) 구조
 * 별도로 실행할 필요가 없습니다. 데이터베이스가 연결된 뒤 첫 요청에서 자동으로 만들어집니다.
 * 구조를 바꿀 때는 VERSION 을 올리고, 이미 있는 표에 칸을 더할 때는 COLUMNS 에 추가합니다.
 */
export const VERSION = '2';

export const TABLES = [
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,

  /* 회원·관리자 --------------------------------------------- */
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    pw TEXT NOT NULL,
    name TEXT NOT NULL,
    tel TEXT,
    role TEXT NOT NULL DEFAULT 'member',        -- member|seller|viewer|manager|owner
    status TEXT NOT NULL DEFAULT 'active',      -- active|suspended
    company TEXT,
    bizno TEXT,
    seller_status TEXT,                         -- pending|approved|rejected (셀러만)
    approved_at TEXT,
    categories TEXT,
    marketing INTEGER NOT NULL DEFAULT 0,
    marketing_at TEXT,
    agreed_at TEXT,
    memo TEXT,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, created_at)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS reset_tokens (
    hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS throttle (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL)`,

  /* 방송 ---------------------------------------------------- */
  `CREATE TABLE IF NOT EXISTS broadcasts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    host TEXT, host_role TEXT, seller TEXT, studio TEXT, thumb TEXT,
    lineup TEXT, note TEXT,
    status TEXT NOT NULL DEFAULT 'scheduled',   -- scheduled|canceled (진행·종료는 시각으로 계산)
    is_plan INTEGER NOT NULL DEFAULT 1,
    seller_user_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bc_date ON broadcasts(date, start_time)`,
  `CREATE TABLE IF NOT EXISTS broadcast_channels (
    broadcast_id TEXT NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,
    channel TEXT NOT NULL,
    watch_url TEXT, external_id TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    verified_at TEXT,
    PRIMARY KEY (broadcast_id, channel)
  )`,
  `CREATE TABLE IF NOT EXISTS broadcast_results (
    broadcast_id TEXT NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,
    channel TEXT NOT NULL,
    viewers INTEGER NOT NULL DEFAULT 0,
    orders INTEGER NOT NULL DEFAULT 0,
    gmv INTEGER NOT NULL DEFAULT 0,
    refund INTEGER NOT NULL DEFAULT 0,
    cost INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (broadcast_id, channel)
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    broadcast_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, broadcast_id)
  )`,

  /* 스튜디오 예약 ------------------------------------------- */
  `CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT NOT NULL, date TEXT NOT NULL,
    start_time TEXT NOT NULL, end_time TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',   -- hold|confirmed|canceled
    lead_id INTEGER, memo TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bk_date ON bookings(date)`,

  /* 접수·구독 ----------------------------------------------- */
  `CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref_no TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,                         -- seller|brand|studio|inquiry|notify|proposal
    name TEXT, company TEXT, email TEXT NOT NULL, tel TEXT,
    payload TEXT NOT NULL,
    consent INTEGER NOT NULL DEFAULT 0,
    marketing INTEGER NOT NULL DEFAULT 0,
    assigned_to TEXT,
    state TEXT NOT NULL DEFAULT 'received',     -- received|reviewing|done|rejected
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    ip_hash TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_leads_kind ON leads(kind, created_at)`,
  `CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE, tel TEXT, categories TEXT,
    marketing INTEGER NOT NULL DEFAULT 0,
    unsub_token TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    unsubscribed_at TEXT
  )`,

  /* KPI·운영 ------------------------------------------------ */
  `CREATE TABLE IF NOT EXISTS visitors (date TEXT NOT NULL, vhash TEXT NOT NULL, PRIMARY KEY (date, vhash))`,
  `CREATE TABLE IF NOT EXISTS stats_daily (
    date TEXT NOT NULL, metric TEXT NOT NULL, label TEXT NOT NULL DEFAULT '',
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, metric, label)
  )`,
  `CREATE TABLE IF NOT EXISTS kpi_targets (
    month TEXT NOT NULL, metric TEXT NOT NULL, value INTEGER NOT NULL,
    PRIMARY KEY (month, metric)
  )`,
  `CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT,
    at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL, result TEXT NOT NULL,
    matched INTEGER DEFAULT 0, message TEXT,
    ran_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`
];

/* 예전 구조로 만들어 둔 표가 있을 때 빠진 칸을 채웁니다. */
export const COLUMNS = {
  leads: { user_id: 'INTEGER', memo: 'TEXT', handled_at: 'TEXT' },
  broadcasts: { seller_user_id: 'INTEGER' }
};
