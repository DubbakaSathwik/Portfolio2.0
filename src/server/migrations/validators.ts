/**
 * MongoDB $jsonSchema validators. They mirror the stored-document types in
 * repositories/collections.ts (checked by tests/integration/migrations.test.ts).
 * The `content.data` payload is validated in depth by the Zod schema before every write;
 * the database validator enforces its top-level shape as a second line of defence.
 */
const str = (maxLength?: number) => ({ bsonType: 'string', ...(maxLength ? { maxLength } : {}) });
const date = { bsonType: 'date' };
const bool = { bsonType: 'bool' };
const int = (minimum?: number) => ({
  bsonType: ['int', 'long'],
  ...(minimum !== undefined ? { minimum } : {}),
});
const obj = (required: string[], properties: Record<string, unknown>, additional = false) => ({
  bsonType: 'object',
  required,
  additionalProperties: additional,
  properties,
});

export const VALIDATORS: Record<string, object> = {
  content: obj(['_id', 'version', 'data', 'updatedAt', 'updatedBy'], {
    _id: { enum: ['draft', 'published'] },
    version: int(1),
    data: obj(['sections', 'order', 'bot', 'seo', 'settings'], {
      sections: { bsonType: 'object' },
      order: { bsonType: 'array', minItems: 12, maxItems: 12, items: str(20) },
      bot: { bsonType: 'object' },
      seo: { bsonType: 'object' },
      settings: { bsonType: 'object' },
    }),
    updatedAt: date,
    updatedBy: str(200),
    publishedAt: date,
  }),
  snapshots: obj(['_id', 'reason', 'data', 'createdAt', 'createdBy'], {
    _id: { bsonType: 'objectId' },
    reason: str(120),
    data: { bsonType: 'object' },
    createdAt: date,
    createdBy: str(200),
  }),
  messages: obj(
    ['_id', 'name', 'email', 'reason', 'body', 'source', 'status', 'delivery', 'createdAt', 'updatedAt'],
    {
      _id: { bsonType: 'objectId' },
      name: str(120),
      email: str(254),
      reason: str(60),
      phone: str(40),
      body: str(5000),
      source: { enum: ['form', 'bot'] },
      status: { enum: ['New', 'Read', 'Replied', 'Archived'] },
      delivery: obj(['email', 'telegram'], {
        email: { enum: ['sent', 'failed', 'skipped'] },
        telegram: { enum: ['sent', 'failed', 'skipped'] },
      }),
      createdAt: date,
      updatedAt: date,
    },
  ),
  notes: obj(['_id', 'type', 'title', 'body', 'tags', 'pin', 'due', 'done', 'createdAt', 'updatedAt'], {
    _id: { bsonType: 'objectId' },
    type: { enum: ['Note', 'Prompt', 'Snippet', 'Reminder'] },
    title: str(200),
    body: str(20000),
    tags: { bsonType: 'array', maxItems: 20, items: str(40) },
    pin: bool,
    due: { bsonType: ['date', 'null'] },
    done: bool,
    createdAt: date,
    updatedAt: date,
  }),
  media: obj(['_id', 'mime', 'size', 'name', 'alt', 'createdAt', 'createdBy'], {
    _id: str(200),
    mime: { enum: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'] },
    size: int(1),
    name: str(200),
    alt: str(240),
    createdAt: date,
    createdBy: str(200),
  }),
  analytics_daily: obj(['_id', 'day', 'path', 'views', 'uniques', 'downloads'], {
    _id: { bsonType: 'objectId' },
    day: { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    path: str(200),
    views: int(0),
    uniques: int(0),
    downloads: int(0),
  }),
  activity: obj(['_id', 'at', 'actor', 'action', 'detail'], {
    _id: { bsonType: 'objectId' },
    at: date,
    actor: str(200),
    action: str(60),
    detail: str(300),
  }),
  rate_limits: obj(['_id', 'n', 'expiresAt'], { _id: str(200), n: int(1), expiresAt: date }),
  _migrations: obj(['_id', 'appliedAt'], { _id: str(100), appliedAt: date }),
  visitors: obj(
    [
      '_id',
      'firstSeen',
      'lastSeen',
      'visits',
      'pageViews',
      'kind',
      'engaged',
      'ip',
      'geo',
      'device',
      'ua',
      'firstReferrer',
      'label',
      'notifiedDay',
    ],
    {
      _id: { bsonType: 'string', pattern: '^v-[a-z0-9]{12,32}$' },
      firstSeen: date,
      lastSeen: date,
      visits: int(1),
      pageViews: int(0),
      kind: { enum: ['human', 'bot', 'automated'] },
      engaged: bool,
      ip: str(64),
      geo: { bsonType: 'object' },
      device: { bsonType: 'object' },
      ua: str(400),
      firstReferrer: str(300),
      label: str(80),
      notifiedDay: str(10),
    },
  ),
  visits: obj(
    [
      '_id',
      'visitorId',
      'n',
      'startedAt',
      'lastAt',
      'pages',
      'referrer',
      'ip',
      'geo',
      'device',
      'kind',
      'reasons',
      'engaged',
    ],
    {
      _id: str(80),
      visitorId: str(40),
      n: int(1),
      startedAt: date,
      lastAt: date,
      pages: { bsonType: 'array', maxItems: 60 },
      referrer: str(300),
      ip: str(64),
      geo: { bsonType: 'object' },
      device: { bsonType: 'object' },
      kind: { enum: ['human', 'bot', 'automated'] },
      reasons: { bsonType: 'array', maxItems: 10 },
      engaged: bool,
    },
  ),
  settings: obj(['_id', 'value', 'updatedAt', 'updatedBy'], {
    _id: str(60),
    value: { bsonType: 'object' },
    updatedAt: date,
    updatedBy: str(200),
  }),
  alert_queue: obj(['_id', 'event', 'text', 'at'], {
    _id: { bsonType: 'objectId' },
    event: str(40),
    text: str(4000),
    at: date,
  }),
  push_devices: obj(['_id', 'token', 'label', 'createdAt', 'lastOkAt', 'createdBy'], {
    _id: str(64),
    token: str(4096),
    label: str(80),
    createdAt: date,
    lastOkAt: { bsonType: ['date', 'null'] },
    createdBy: str(200),
  }),
  server_errors: obj(['_id', 'route', 'kind', 'error', 'count', 'firstAt', 'lastAt', 'expiresAt'], {
    _id: str(64),
    route: str(120),
    kind: { enum: ['unhandled', 'config', 'upstream'] },
    error: str(600),
    count: int(1),
    firstAt: date,
    lastAt: date,
    expiresAt: date,
  }),
  usage: obj(['_id', 'updatedAt'], {
    _id: { bsonType: 'string', pattern: '^\\d{4}-\\d{2}$' },
    updatedAt: date,
    email: int(0),
    telegram: int(0),
    push: int(0),
    ai: int(0),
    beacon: int(0),
    siteai: int(0),
  }),
};

export type IndexSpec = {
  key: Record<string, 1 | -1>;
  name: string;
  unique?: boolean;
  expireAfterSeconds?: number;
};
export const INDEXES: Record<string, IndexSpec[]> = {
  snapshots: [{ key: { createdAt: -1 }, name: 'createdAt_desc' }],
  messages: [
    { key: { status: 1, _id: -1 }, name: 'status_id' },
    { key: { createdAt: -1 }, name: 'createdAt_desc' },
  ],
  notes: [{ key: { pin: -1, updatedAt: -1 }, name: 'pin_updated' }],
  media: [{ key: { createdAt: -1 }, name: 'createdAt_desc' }],
  analytics_daily: [{ key: { day: 1, path: 1 }, name: 'day_path_unique', unique: true }],
  activity: [{ key: { at: -1 }, name: 'at_ttl', expireAfterSeconds: 180 * 24 * 3600 }],
  rate_limits: [{ key: { expiresAt: 1 }, name: 'expires_ttl', expireAfterSeconds: 0 }],
};

/** Added by migration 0004 (visitor analytics, alerts, push). 180-day retention by TTL. */
export const INDEXES_0004: Record<string, IndexSpec[]> = {
  visitors: [
    { key: { lastSeen: 1 }, name: 'lastSeen_ttl', expireAfterSeconds: 180 * 24 * 3600 },
    { key: { lastSeen: -1 }, name: 'lastSeen_desc' },
  ],
  visits: [
    { key: { startedAt: 1 }, name: 'startedAt_ttl', expireAfterSeconds: 180 * 24 * 3600 },
    { key: { visitorId: 1, startedAt: -1 }, name: 'visitor_started' },
  ],
  alert_queue: [{ key: { at: 1 }, name: 'at_asc' }],
  push_devices: [{ key: { createdAt: -1 }, name: 'createdAt_desc' }],
};

/** Added by migration 0007 (stored server errors). 14-day retention by TTL. */
export const INDEXES_0007: Record<string, IndexSpec[]> = {
  server_errors: [
    { key: { expiresAt: 1 }, name: 'expires_ttl', expireAfterSeconds: 0 },
    { key: { lastAt: -1 }, name: 'lastAt_desc' },
  ],
};
