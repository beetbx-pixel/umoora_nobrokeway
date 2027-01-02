// Run on a trusted host only. No secrets or Admin SDK in browser assets.
const { createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const local = (ms) => new Date(ms + 10800000).toISOString().slice(0, 10);
const dateOf = (x) => (/^\d{4}-\d\d-\d\d$/.test(x) ? x : local(Date.parse(x)));
const sum = (a, key) => a.reduce((n, x) => n + Number(x[key] || 0), 0);
function brief(data, mode, now = Date.now()) {
  const date = local(now),
    start = local(now - (mode === 'week' ? 6 : 0) * 86400000);
  const inRange = (x) => x.date && dateOf(x.date) >= start && dateOf(x.date) <= date;
  const tasks = data.records
    .filter((r) => !r.deleted && r.kind === 'task')
    .map((r) => r.data)
    .filter((t) => !t.demo);
  const doc = (id) => data.records.find((r) => r.id === id && !r.deleted)?.data || {};
  const f = doc('finance'),
    s = doc('standup');
  const active = tasks.filter((t) => t.status !== 'done');
  const lines = [
    'UMOORA · ' + start + (date === start ? '' : ' — ' + date),
    'Срок сегодня: ' +
      active.filter((t) => t.due === date).length +
      ' · просрочено: ' +
      active.filter((t) => t.due && t.due < date).length,
    'В ожидании: ' + active.filter((t) => t.status === 'waiting').length,
    'Выступлений по плану: ' + (s.events || []).filter((x) => !x.tentative && inRange(x)).length,
  ];
  if (mode !== 'morning') {
    const changed = tasks.filter((t) => t.updatedAt && inRange({ date: t.updatedAt }));
    lines.push(
      'Закрыто: ' +
        changed.filter((t) => t.status === 'done').length +
        ' · обновлено по работе: ' +
        changed.filter((t) => t.group === 'work').length,
      'Доход по журналу: ' +
        sum(data.incomeJournal.records.filter(inRange), 'amountMinor') / 100 +
        ' ₽ · смены отдельно: ' +
        sum((f.shifts || []).filter(inRange), 'total') +
        ' ₽',
      'Траты: ' +
        sum((f.spends || []).filter(inRange), 'amount') +
        ' ₽ · текущий долг: ' +
        sum(f.debts || [], 'current') +
        ' ₽',
      'Новых шуток: ' +
        (s.jokes || []).filter(inRange).length +
        ' · задач без движения 14+ дней: ' +
        active.filter(
          (t) => (t.updatedAt || t.createdAt || '9999').slice(0, 10) <= local(now - 14 * 86400000),
        ).length,
    );
  }
  return lines.join('\n');
}
function calendar(data, owner, now = Date.now()) {
  const events = [];
  function add(id, start, end, summary) {
    if (
      !id ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= now ||
      end <= start ||
      start > now + 90 * 86400000
    )
      return;
    const key = createHash('sha256')
      .update(JSON.stringify([owner, id]))
      .digest('hex');
    events.push({
      id: key,
      summary,
      start: { dateTime: new Date(start).toISOString() },
      end: { dateTime: new Date(end).toISOString() },
      visibility: 'private',
      extendedProperties: { private: { umoora: key } },
    });
  }
  for (const r of data.records.filter((r) => !r.deleted)) {
    if (r.kind === 'standup')
      for (const e of r.data.events || []) {
        if (!e.tentative) add(e.id, Date.parse(e.date), Date.parse(e.date) + 3600000, 'UMOORA · выступление');
      }
    const t = r.data;
    if (r.kind === 'task' && t.slot && t.due && t.status === 'open' && !t.demo) {
      const [a, b] = t.slot.split('-').map((v) => Date.parse(t.due + 'T' + v + ':00+03:00'));
      add(r.id, a, b + (b < a ? 86400000 : 0), 'UMOORA · занято');
    }
  }
  return events;
}
async function sync(events, token, calendarId, request = fetch) {
  const base =
    'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(calendarId) + '/events';
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  for (const e of events) {
    const url = base + '/' + e.id;
    const prior = await request(url, { headers, redirect: 'error' });
    let res;
    if (prior.status === 404)
      res = await request(base, { method: 'POST', headers, body: JSON.stringify(e), redirect: 'error' });
    else {
      if (!prior.ok) throw Error('calendar read');
      const old = await prior.json();
      if (!old.etag || old.extendedProperties?.private?.umoora !== e.id) throw Error('ownership');
      if (
        Date.parse(old.start?.dateTime) === Date.parse(e.start.dateTime) &&
        Date.parse(old.end?.dateTime) === Date.parse(e.end.dateTime)
      )
        continue;
      res = await request(url, {
        method: 'PATCH',
        headers: { ...headers, 'If-Match': old.etag },
        body: JSON.stringify({ start: e.start, end: e.end }),
        redirect: 'error',
      });
    }
    if (!res.ok) throw Error('calendar write');
  }
}
async function main() {
  const {
    UMOORA_UID: uid,
    UMOORA_SLACK_URL: slack,
    UMOORA_CALENDAR_ID: cal,
    UMOORA_CALENDAR_TOKEN: token,
    UMOORA_BACKUP_DIR: dir,
  } = process.env;
  const [mode, ...opts] = process.argv.slice(2);
  if (
    !uid ||
    uid.includes('/') ||
    !['morning', 'evening', 'week'].includes(mode) ||
    opts.some((k) => !['--calendar', '--slack', '--backup'].includes(k))
  )
    throw Error('config');
  const admin = require('firebase-admin');
  admin.initializeApp();
  const user = admin.firestore().collection('users').doc(uid);
  const data = await admin.firestore().runTransaction(
    async (tx) => {
      const records = await tx.get(user.collection('umoora_v2_docs').limit(2001));
      const journal = await tx.get(user.collection('umoora_v2_income').limit(2001));
      if (!records.size || records.size > 2000 || journal.size > 2000) throw Error('scope');
      return {
        format: 'umoora-v2-backup-v1',
        scope: 'main-and-income',
        draft: false,
        exportedAt: new Date().toISOString(),
        records: records.docs
          .map((d) => {
            const { kind, data, deleted } = d.data();
            return { id: d.id, kind, data, deleted };
          })
          .filter((r) => !r.deleted),
        incomeJournal: {
          format: 'umoora-income-journal-v1',
          records: journal.docs.map((d) => {
            const { kind, title, date, amountMinor } = d.data();
            return { id: d.id, kind, title, date, amountMinor };
          }),
        },
      };
    },
    { readOnly: true },
  );
  const text = brief(data, mode);
  if (opts.includes('--backup')) {
    const path = require('node:path');
    if (!dir || !path.isAbsolute(dir)) throw Error('directory');
    writeFileSync(path.join(dir, 'umoora-' + Date.now() + '.json'), JSON.stringify(data), {
      flag: 'wx',
      mode: 0o600,
    });
  }
  if (opts.includes('--calendar')) {
    if (!token || !cal) throw Error('calendar');
    await sync(calendar(data, uid), token, cal);
  }
  if (opts.includes('--slack')) {
    if (!/^https:\/\/hooks\.slack\.com\/services\/[a-zA-Z0-9_/-]+$/.test(slack || '')) throw Error('slack');
    const res = await fetch(slack, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      redirect: 'error',
    });
    if (!res.ok) throw Error('send');
  } else console.log(text);
}
if (require.main === module)
  main().catch(() => {
    console.error('Сводка не завершена. Проверь параметры и доступ.');
    process.exitCode = 1;
  });
module.exports = { brief, calendar, sync };
