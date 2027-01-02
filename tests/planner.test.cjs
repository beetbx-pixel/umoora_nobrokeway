const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs');
const { brief, calendar, sync } = require('../tools/brief.cjs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
function fixture() {
  const c = vm.createContext({
    uToday: () => '2026-12-31',
    uIsRocket: () => false,
    uIsArmy: (t) => t.army,
    uArmyOrder: (t) => t.army,
    uIncomeMinor: (v) => Math.round(Number(v.replace(',', '.')) * 100),
  });
  return vm.runInContext(fs.readFileSync(__dirname + '/../planner.js', 'utf8') + ';Planner', c);
}
const task = (id, ext = {}) => ({ id, title: id, priority: 'urgent', status: 'open', due: '', ...ext });
test('first numbered army action wins regardless of ID or deadline; explicit waiting dependencies block', () => {
  const p = fixture(),
    first = task('z', { army: 1 }),
    later = task('a', { army: 3, due: '2026-01-01' }),
    wait = task('w', { status: 'waiting' });
  const rows = [later, task('b', { after: 'w' }), wait, first];
  assert.equal(p.plan(rows)[0], first);
  assert.equal(p.plan(rows).length, 1);
  first.status = 'done';
  assert.equal(p.plan(rows)[0], later);
  assert.equal(p.plan([task('a', { after: 'missing' })]).length, 0);
  assert.equal(p.plan(['a', 'b', 'c', 'd'].map((x) => task(x))).length, 3);
});
test('mixed input preserves amounts, ignores negated income and keeps untimed gigs as actions', () => {
  const rows = fixture().parse(
    'Сегодня заработал 3500, потратил 600, юристы не ответили, придумал две шутки и записался на микрофон в пятницу',
    '2026-12-31',
  );
  assert.equal(rows.length, 5);
  assert.equal(rows[0].amount, 350000);
  assert.equal(rows[1].amount, 60000);
  assert.match(rows[2].kind, /ожидание/);
  assert.match(rows[4].kind, /уточнить/);
  assert.equal(fixture().parse('не заработал 30', '2026-12-31')[0].amount, undefined);
});
test('storage preserves metadata; rejects invalid time and self reference', () => {
  const c = vm.createContext({});
  vm.runInContext(
    html.slice(html.indexOf('(function(root,factory)'), html.indexOf('return {clone,eq,task')) +
      'return {task,pack,unpack}});',
    c,
  );
  const t = task('id', {
    after: 'x',
    slot: '23:00-02:00',
    stage: 2,
    group: 'work',
    next: '',
    demo: false,
    due: '2026-12-31',
  });
  const store = c.UMOORAStore;
  const row = store.unpack([{ kind: 'task', data: store.pack({ lifeTasks: [t] }).task_id.data }], {
    settings: {},
  }).lifeTasks[0];
  assert.equal(row.stage, 2);
  assert.equal(row.slot, t.slot);
  assert.equal(row.after, t.after);
  assert.throws(() => store.task({ ...t, after: 'id' }));
  assert.throws(() => store.task({ ...t, slot: '25:00-30:00' }));
});
const data = {
  records: [
    {
      kind: 'task',
      id: 'task_test',
      data: task('test', { due: '2026-12-31', slot: '23:00-02:00', title: 'test_secret' }),
    },
    { id: 'standup', kind: 'standup', data: { events: [{ tentative: true, date: '2026-12-31T18:00:00Z' }] } },
  ],
  incomeJournal: { records: [{ date: '2026-12-31', amountMinor: 50000 }] },
};
const now = Date.parse('2026-12-31T13:00Z');
test('calendar preserves midnight across year boundary; Slack excludes details', () => {
  const rows = calendar(data, 'user', now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].end.dateTime, '2026-12-31T23:00:00.000Z');
  assert.equal(rows[0].start.dateTime, '2026-12-31T20:00:00.000Z');
  assert.doesNotMatch(JSON.stringify(rows) + brief(data, 'week', now), /task_test|test_secret/);
  assert.doesNotMatch(brief(data, 'week', now), /private/);
  assert.match(brief(data, 'week', now), /500 ₽/);
});
test('calendar write respects owner and ETag, no duplicate on retry', async () => {
  const rows = calendar(data, 'user', now);
  let prior,
    calls = [];
  const request = async (url, opts) => {
    calls.push(opts.method || 'GET');
    if (opts.method === 'POST') prior = { ...JSON.parse(opts.body), etag: 'one' };
    return { ok: !!prior, status: prior ? 200 : 404, json: async () => prior };
  };
  await sync(rows, 'test', 'cal', request);
  await sync(rows, 'test', 'cal', request);
  assert.deepEqual(calls, ['GET', 'POST', 'GET']);
  prior.extendedProperties = {};
  await assert.rejects(sync(rows, 'test', 'cal', request));
});
test('service worker caches the planner and retires only older UMOORA caches', async () => {
  const handlers = {},
    removed = [],
    assets = [];
  const ctx = vm.createContext({
    self: { addEventListener: (k, f) => (handlers[k] = f), skipWaiting() {}, clients: { claim() {} } },
    caches: {
      open: async () => ({ addAll: (rows) => assets.push(...rows) }),
      keys: async () => ['other', 'umoora-tracker-v64', 'umoora-tracker-v65'],
      delete: (k) => removed.push(k),
    },
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
    importScripts() {},
    firebase: { initializeApp() {}, messaging: () => ({ onBackgroundMessage() {} }) },
  });
  vm.runInContext(fs.readFileSync(__dirname + '/../sw.js', 'utf8'), ctx);
  for (const k of ['install', 'activate']) {
    let work;
    handlers[k]({ waitUntil: (p) => (work = p) });
    await work;
  }
  assert.deepEqual(removed, ['umoora-tracker-v64']);
  assert.ok(assets.some((r) => r.url === '/umoora_nobrokeway/planner.js'));
});
