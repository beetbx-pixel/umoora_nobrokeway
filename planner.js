// Local planner. All dates are civil dates in Moscow.
const Planner = (() => {
  const stages = ['Идея', 'Сценарий', 'Генерация', 'Монтаж', 'Публикация', 'Портфолио', 'Заработок'];
  const labels = ['План дня', 'Ближайшие события', 'Критическое', 'Без движения'];
  const key = (k) => 'umoora.planner.' + encodeURIComponent(uDBProfile) + '.' + k;
  function read(k, f) {
    try {
      return JSON.parse(localStorage.getItem(key(k))) ?? f;
    } catch {
      return f;
    }
  }
  function write(k, v) {
    try {
      localStorage.setItem(key(k), JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  }
  const day = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 86400000).toISOString().slice(0, 10);
  const now = () => uEventDateLocal(new Date().toISOString());
  const btn = (title, fn) =>
    `<button type="button" class="btn ghost sm" onclick="Planner.${fn}">${esc(title)}</button>`;
  const line = (title, sub, action = '', tone = '') =>
    `<button type="button" class="pline ${tone}" ${action ? 'onclick="' + action + '"' : 'disabled'}><strong>${esc(title)}</strong><small>${esc(sub)}</small></button>`;
  const total = (a, k) => a.reduce((n, x) => n + (Number(x[k]) || 0), 0);
  function blocked(t, rows) {
    if (t.after && !rows.some((x) => x.id === t.after && x.status === 'done')) return true;
    return (
      uIsArmy(t) &&
      uArmyOrder(t) < 1000 &&
      rows.some((x) => uIsArmy(x) && x.status !== 'done' && uArmyOrder(x) < uArmyOrder(t))
    );
  }
  function plan(rows) {
    const today = uToday(),
      soon = day(today, 3),
      rank = { urgent: 0, normal: 1, low: 2 };
    const band = (t) =>
      t.due && t.due < today
        ? 0
        : t.due === today
          ? 1
          : t.due && t.due <= soon
            ? 2
            : t.priority === 'urgent'
              ? 3
              : 4;
    return rows
      .filter((t) => t.status === 'open' && !t.demo && !uIsRocket(t) && !blocked(t, rows))
      .sort(
        (a, b) =>
          band(a) - band(b) ||
          (a.due || '9999').localeCompare(b.due || '9999') ||
          rank[a.priority] - rank[b.priority] ||
          (a.slot || '99').localeCompare(b.slot || '99') ||
          Number(rows.some((t) => t.after === b.id)) - Number(rows.some((t) => t.after === a.id)) ||
          (a.createdAt || '').localeCompare(b.createdAt || '') ||
          a.title.localeCompare(b.title, 'ru', { numeric: true }),
      )
      .slice(0, 3);
  }
  function fields(t) {
    return `<details class="pfields" ${t.after || t.slot || t.stage ? 'open' : ''}><summary>Зависимость, время и этап ролика</summary>
  <label>Начать после задачи</label><select name="after"><option value="">Без зависимости</option>${uTasks()
    .filter((x) => x.id !== t.id && !x.demo)
    .map(
      (x) => `<option value="${x.id}" ${t.after === x.id ? 'selected' : ''}>${esc(uTaskDisplay(x))}</option>`,
    )
    .join('')}</select>
  <label>На дату срока · МСК, конец раньше начала означает ночную смену</label>
  <div class="grid2"><input type="time" aria-label="Начало" name="start" value="${t.slot?.slice(0, 5) || ''}"><input type="time" aria-label="Конец" name="end" value="${t.slot?.slice(6) || ''}"></div>
  <label>Видео · для раздела «Работа»</label><select name="stage"><option value="">Без этапа</option>${stages.map((x, i) => `<option value="${i + 1}" ${i + 1 === t.stage ? 'selected' : ''}>${x}</option>`).join('')}</select></details>`;
  }
  function validate(old, d) {
    const fail = (m) => {
      toast(m, 'err');
      return false;
    };
    const rows = uTasks(),
      seen = new Set([old?.id]);
    for (let id = d.after; id; ) {
      const t = rows.find((t) => t.id === id);
      if (!t || seen.has(id) || (old && uIsArmy(old) && uIsArmy(t) && uArmyOrder(t) > uArmyOrder(old)))
        return fail('Проверь цепочку зависимостей');
      seen.add(id);
      id = t.after;
    }
    if ((d.start || d.end) && (!d.due || !d.start || !d.end || d.start === d.end))
      return fail('Нужны дата и разное время начала и конца');
    if (+d.stage && d.group !== 'work') return fail('Выбери раздел «Работа» для ролика');
    return { after: d.after || '', stage: +d.stage || 0, slot: d.start ? d.start + '-' + d.end : '' };
  }
  function events() {
    const items = [];
    for (const t of uTasks())
      if (t.slot && t.due && t.status !== 'done') {
        const [a, b] = t.slot.split('-');
        items.push({
          title: uTaskDisplay(t),
          start: t.due + 'T' + a,
          end: day(t.due, +(a > b)) + 'T' + b,
          group: viewGroup(t),
          blocked: t.status !== 'open' || blocked(t, uTasks()) || uIsRocket(t),
          action: "uEdit('" + t.id + "')",
        });
      }
    for (const e of state.oneTime.filter(
      (e) => e.type === 'standup' && Number.isFinite(Date.parse(e.date)),
    )) {
      items.push({
        title: e.name,
        start: uEventDateLocal(e.date),
        end: uEventDateLocal(new Date(Date.parse(e.date) + 3600000).toISOString()),
        group: 'standup',
        maybe: e.tentative,
        action: "uGo('standup')",
      });
    }
    return items.sort((a, b) => a.start.localeCompare(b.start));
  }
  function upcoming() {
    const stamp = now(),
      today = uToday();
    return events()
      .filter((e) => e.end > stamp)
      .concat(
        upcomingEvents(45)
          .filter((x) => x.type === 'payment')
          .map((x) => ({
            title: x.title,
            start: x.dueDate + 'T23:59',
            group: 'finance',
            action: "uGo('debts')",
          })),
      )
      .filter((x) => x.start.slice(0, 10) >= today || x.end > stamp)
      .sort((a, b) => a.start.localeCompare(b.start));
  }
  function eventLine(e, all) {
    const conflict = e.end && all.some((x) => x !== e && x.end && x.start < e.end && x.end > e.start);
    return line(
      e.title,
      (conflict ? 'Пересечение · ' : '') +
        (e.maybe ? 'Возможно · ' : '') +
        e.start.slice(5, 10).split('-').reverse().join('.') +
        (e.end
          ? ' · ' +
            e.start.slice(11) +
            '–' +
            e.end.slice(11) +
            (e.start.slice(0, 10) !== e.end.slice(0, 10) ? ' (+1 день)' : '')
          : ' · платёж'),
      e.action,
      'g-' + e.group,
    );
  }
  function hero(t, active, done) {
    const { sleep, wake } = read('options', {}),
      time = now().slice(11);
    const rest =
      sleep && wake && (sleep < wake ? time >= sleep && time < wake : time >= sleep || time < wake);
    const next = upcoming().find(
      (e) => !e.blocked && !e.maybe && e.end && +uEventInstant(e.start) <= Date.now() + 3600000,
    );
    if (!rest && !next && (t || !active.some((x) => x.status === 'open' && blocked(x, uTasks()))))
      return spotlight(t, active, done);
    return `<section class="vhero"><div class="brow">Фокус дня · МСК</div><h2 class="vfocus">${rest ? 'Отдых до ' + esc(wake) : next ? esc(next.title) : 'Проверь зависимости'}</h2><p class="vhint">${rest ? 'План на время после сна — ниже' : next ? 'В расписании с ' + esc(next.start.slice(11)) : 'Сначала заверши предыдущий шаг'}</p><button class="btn primary" onclick="uGo('calendar')">Расписание</button></section>`;
  }
  const stale = (t) =>
    t.status === 'waiting' || (t.updatedAt || t.createdAt || '9999').slice(0, 10) <= day(uToday(), -7);
  function taskLine(t) {
    return line(
      uTaskDisplay(t),
      [
        blocked(t, uTasks()) ? 'Ждёт предыдущего шага' : U_STATUS[t.status],
        t.priority === 'urgent' ? 'Срочно' : '',
        t.due || 'Без срока',
        t.next,
      ]
        .filter(Boolean)
        .join(' · '),
      "uEdit('" + t.id + "')",
      'g-' + viewGroup(t),
    );
  }
  function home(active) {
    const finished = uTasks().filter(
      (t) => t.status === 'done' && standupDay(t.updatedAt) === uToday(),
    ).length;
    const evening = now().slice(11) >= '18:00';
    const summary = evening
      ? 'Вечер · готово сегодня ' +
        finished +
        ' · в ожидании ' +
        active.filter((t) => t.status === 'waiting').length
      : 'Начало дня · на сегодня ' +
        active.filter((t) => t.due === uToday()).length +
        ' · просрочено ' +
        active.filter((t) => t.due && t.due < uToday()).length;
    const list = upcoming(),
      critical = active.filter((t) => t.due && t.due <= uPlusDay(3));
    const groups = [
      plan(uTasks()).map(taskLine),
      list.slice(0, 4).map((e) => eventLine(e, list)),
      critical
        .map(taskLine)
        .concat(
          list.filter((e) => !e.end && e.start.slice(0, 10) <= uPlusDay(3)).map((e) => eventLine(e, list)),
        ),
      active.filter((t) => stale(t) || blocked(t, uTasks())).map(taskLine),
    ];
    return `<section class="vbox pday"><p style="font-size:13px;margin:0 0 12px">${esc(summary)}</p>
  ${uDBError ? '<p role="alert">' + esc(uDBError) + '</p>' : ''}
  <div class="pbar">${btn('Настроить', 'options()')}${btn('Джарвис · ввод', 'inbox()')}${btn('За неделю', 'report()')}${btn('История и корзина', 'history()')}</div>
  <div class="pcols">${groups.map((items, i) => (read('options', {}).hidden?.includes(i) ? '' : `<div><h3>${labels[i]}</h3>${items.slice(0, 3).join('') || '<small>Пока пусто</small>'}${items.length > 3 ? '<details><summary>Ещё ' + (items.length - 3) + '</summary>' + items.slice(3).join('') + '</details>' : ''}</div>`)).join('')}</div></section>`;
  }
  function options() {
    const o = read('options', {});
    showOverlay(
      'Мой день',
      `<form onsubmit="Planner.configure(event)"><label>Сон с · МСК<input type="time" name="sleep" value="${esc(o.sleep || '')}"></label><label>Подъём<input type="time" name="wake" value="${esc(o.wake || '')}"></label>${labels.map((x, i) => `<label><input style="width:auto" type="checkbox" name="w${i}" ${o.hidden?.includes(i) ? '' : 'checked'}> ${x}</label>`).join('')}<button class="btn primary">Применить</button></form>`,
    );
  }
  function configure(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (
      !write('options', {
        sleep: d.sleep,
        wake: d.wake,
        hidden: labels.map((_, i) => i).filter((i) => !d['w' + i]),
      })
    )
      return toast('Нет места', 'err');
    closeOverlay();
    uRenderControl();
  }
  function agenda(selected) {
    const date = selected || uToday(),
      items = events().filter((x) => x.start.slice(0, 10) <= date && x.end > date + 'T00:00');
    return (
      '<div class="pfields"><b>' +
      esc(date) +
      ' · МСК</b>' +
      items.map((e) => eventLine(e, items)).join('') +
      '<small>Для выступлений отведён час. Возможные тоже учитываются при пересечениях.</small><div class="pbar">' +
      btn('Повторять задачу', 'repeat()') +
      btn('Экспорт .ics', 'ics()') +
      '</div></div>'
    );
  }
  function repeat() {
    const rows = uTasks().filter((t) => t.due && t.status === 'open' && !t.after && !uIsArmy(t));
    if (!rows.length) return toast('Создай задачу со сроком без зависимостей');
    showOverlay(
      'Добавить повторы',
      `<form onsubmit="Planner.series(event)"><select name="id">${rows.map((t) => `<option value="${t.id}">${esc(t.title)} · ${esc(t.due)}</option>`).join('')}</select><select name="every"><option value="1">Каждый день</option><option value="7">Каждую неделю</option></select><label>Новых копий<input type="number" name="count" value="3" min="1" max="30" required></label><button class="btn primary">Добавить</button></form>`,
    );
  }
  function series(e) {
    e.preventDefault();
    if (!uDBGuard()) return;
    const d = Object.fromEntries(new FormData(e.target)),
      t = uTasks().find((x) => x.id === d.id);
    if (!t || !t.due || ![1, 7].includes(+d.every) || !(+d.count > 0 && +d.count <= 30)) return;
    for (let i = 1; i <= +d.count; i++) {
      const due = day(t.due, i * d.every);
      if (!uTasks().some((x) => x.title === t.title && x.due === due && x.slot === t.slot))
        uTasks().push({ ...t, id: uMakeId(), due, createdAt: new Date().toISOString(), updatedAt: '' });
    }
    closeOverlay();
    saveState();
    renderAll();
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(
      new Blob([text], { type: name.endsWith('.ics') ? 'text/calendar' : 'application/json' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function ics() {
    const stamp = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const data = events()
      .filter((x) => !x.maybe)
      .flatMap((e) => [
        'BEGIN:VEVENT',
        'UID:' + crypto.randomUUID() + '@umoora',
        'DTSTAMP:' + stamp(new Date()),
        'DTSTART:' + stamp(uEventInstant(e.start)),
        'DTEND:' + stamp(uEventInstant(e.end)),
        'SUMMARY:' +
          String(e.title)
            .replace(/[\r\n]/g, ' ')
            .replace(/[\\;,]/g, (m) => '\\' + m),
        'END:VEVENT',
      ]);
    download(
      'umoora.ics',
      ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UMOORA//Planner//RU', ...data, 'END:VCALENDAR', ''].join(
        '\r\n',
      ),
    );
  }
  // History is tab scoped. Persistent storage contains only preferences and explicit input drafts.
  let versions = [],
    preview = null;
  function reset() {
    versions = [];
    preview = null;
    for (const el of document.querySelectorAll(
      '.psection,#panel-work,#panel-army,#panel-backlog,#panel-rocket,#panel-life,#panel-legal,#finance-tasks,#standup-tasks,#u-cal-tasks,#legacy-income,#legacy-calendar,#legacy-notes,#legacy-debts,#legacy-standup,#panel-overview,#panel-storage,#panel-docs,#legacy-screens',
    ))
      el.replaceChildren();
  }
  function snapshot(draft, records) {
    if (!uDBOwn()) return;
    try {
      const data = draft ? UMOORAStore.pack(state) : UMOORAStore.activeMap(records);
      const value = JSON.stringify(data),
        k = key('history');
      versions = JSON.parse(sessionStorage.getItem(k) || '[]');
      if (versions[0]?.value === value) {
        if (!draft) versions[0].draft = false;
      } else versions.unshift({ at: new Date().toISOString(), value, draft });
      versions = versions.slice(0, 20);
      while (versions.length) {
        try {
          sessionStorage.setItem(k, JSON.stringify(versions));
          return;
        } catch {
          if (versions.length === 1) break;
          versions.pop();
        }
      }
    } catch {}
    toast('Не удалось сохранить локальную копию', 'err');
  }
  function history() {
    const old = new Map();
    for (const v of versions)
      for (const row of Object.values(JSON.parse(v.value)))
        if (row.kind === 'task' && !uTasks().some((t) => t.id === row.data.id) && !old.has(row.data.id))
          old.set(row.data.id, row.data);
    showOverlay(
      'История и корзина',
      '<p>До 20 снимков в этой вкладке до её закрытия. Без журнала доходов и вложений. Для полной копии используй архив в хранилище.</p><h3>Удалённые задачи</h3>' +
        ([...old.values()]
          .map((t) => line(t.title, 'Восстановить', "Planner.restore('" + UMOORAStore.task(t).id + "')"))
          .join('') || 'Пусто') +
        '<h3>Версии</h3>' +
        versions
          .map((v, i) => {
            const a = JSON.parse(v.value),
              b = JSON.parse(versions[i + 1]?.value || '{}');
            const changes = [];
            for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
              if (UMOORAStore.eq(a[k], b[k])) continue;
              const current = a[k]?.data || {},
                previous = b[k]?.data || {};
              if (k.startsWith('task_')) changes.push(current.title || previous.title);
              else
                for (const field of new Set([...Object.keys(current), ...Object.keys(previous)])) {
                  if (UMOORAStore.eq(current[field], previous[field])) continue;
                  const before = previous[field] || [],
                    after = current[field] || [];
                  if (
                    !Array.isArray(before) ||
                    !Array.isArray(after) ||
                    ![...before, ...after].every((row) => row?.id)
                  ) {
                    changes.push(field);
                    continue;
                  }
                  const byId = (rows) => new Map(rows.map((row) => [row.id, row])),
                    x = byId(before),
                    y = byId(after);
                  for (const id of new Set([...x.keys(), ...y.keys()]))
                    if (!UMOORAStore.eq(x.get(id), y.get(id))) {
                      const item = y.get(id) || x.get(id);
                      changes.push(
                        (!x.has(id) ? '+ ' : !y.has(id) ? '− ' : '~ ') +
                          (item.title || item.name || item.merchant || id),
                      );
                    }
                }
            }
            return line(
              new Date(v.at).toLocaleString('ru') + (v.draft ? ' · черновик' : ''),
              'Скачать JSON · ' + changes.join(', ').slice(0, 1000),
              'Planner.backup(' + i + ')',
            );
          })
          .join(''),
    );
  }
  function backup(i) {
    download(
      'umoora-snapshot.json',
      JSON.stringify({
        format: 'umoora-v2-backup-v1',
        records: Object.entries(JSON.parse(versions[i].value)).map(([id, r]) => ({
          id,
          ...r,
          deleted: false,
          rev: 1,
        })),
      }),
    );
  }
  function restore(id) {
    if (!uDBGuard() || uTasks().some((t) => t.id === id)) return;
    const row = versions.map((v) => JSON.parse(v.value)['task_' + id]).find(Boolean);
    if (!row || !confirm('Вернуть задачу в список?')) return;
    uTasks().push(UMOORAStore.task(row.data));
    closeOverlay();
    saveState();
    renderAll();
  }
  function safe() {
    return (
      !uDBSignBusy &&
      !overlay.open &&
      $('#modal').classList.contains('hidden') &&
      !uDBArchiveToken &&
      !uDBRestoreToken &&
      !uDBHasFormDraft() &&
      !uDBPending &&
      !uDBError &&
      !uIncomeJournal.pending
    );
  }
  function section(tab) {
    const p = document.getElementById('panel-' + tab);
    if (!p || !uDBOwn()) return;
    p.querySelector('.psection')?.remove();
    let html = '';
    if (tab === 'work')
      html =
        '<h3>Производство роликов</h3>' +
        stages
          .map(
            (s, i) =>
              '<details open><summary>' +
              esc(s) +
              '</summary>' +
              uTasks()
                .filter((t) => t.group === 'work' && t.stage === i + 1)
                .map(taskLine)
                .join('') +
              '</details>',
          )
          .join('') +
        btn('Новый ролик', 'video()');
    if (tab === 'finance') {
      const expenses = total(state.budget.expenses, 'amount'),
        minimum = total(
          state.debts.filter((d) => d.current > 0),
          'minPayment',
        );
      html =
        '<h3>Прогноз за месяц</h3>Плановый доход ' +
        state.budget.monthlyIncome +
        ' ₽ − расходы ' +
        expenses +
        ' ₽ − минимальные платежи ' +
        minimum +
        ' ₽ = <b>' +
        Math.round(state.budget.monthlyIncome - expenses - minimum) +
        ' ₽</b>';
    }
    if (tab === 'life')
      html = '<h3>Цели и привычки</h3>' + btn('Режим сна', 'options()') + btn('Повторить задачу', 'repeat()');
    if (tab === 'army' || tab === 'legal')
      html =
        '<h3>Контрольные даты и ожидания</h3>' +
        uSort(
          uTasks().filter(
            (t) => viewGroup(t) === tab && t.status !== 'done' && (t.due || t.status === 'waiting'),
          ),
        )
          .map(taskLine)
          .join('') +
        '<button class="btn ghost sm" onclick="uGo(\'docs\')">Документы</button>';
    if (tab === 'standup')
      html =
        '<h3>Сеты и реакция зала</h3>' +
        btn('Собрать сет', 'setlist()') +
        state.notes
          .filter((n) => n.tags?.includes('сет'))
          .map((n) => line(n.title, n.text, "uGo('notes')"))
          .join('');
    if (html) p.insertAdjacentHTML('afterbegin', '<section class="vbox psection">' + html + '</section>');
  }
  function video() {
    uEdit(null, 'work');
    $('#modalBody [name=stage]').value = '1';
    $('#modalBody details.pfields').open = true;
  }
  function setlist() {
    openModal({
      title: 'Сет',
      body:
        '<label>Площадка и дата<input name="title" required maxlength="120"></label>' +
        state.jokes
          .map(
            (j, i) =>
              '<label><input type="checkbox" name="j' +
              i +
              '" style="width:auto"> ' +
              esc(j.title) +
              '</label>',
          )
          .join('') +
        '<label>Реакция зала<textarea name="reaction"></textarea></label>',
      onSubmit: (d) => {
        state.notes.push({
          id: 'n_' + crypto.randomUUID(),
          title: d.title,
          text:
            state.jokes
              .filter((j, i) => d['j' + i])
              .map((j) => j.title)
              .join(' → ') +
            ' · ' +
            d.reaction,
          tags: ['сет'],
          date: uToday(),
        });
        saveState();
        renderAll();
      },
    });
  }
  function inbox() {
    preview = null;
    showOverlay(
      'Джарвис · входящие',
      `<p>Сегодня · МСК. Разделяй записи запятыми или новой строкой. Нераспознанный текст станет заметкой.</p><textarea id="pinput" maxlength="2000" rows="5" placeholder="Заработал 3500, потратил 600, юристы не ответили" oninput="Planner.draft(this)">${esc(read('draft', ''))}</textarea><small>Черновик хранится на устройстве до очистки или записи.</small><div class="pbar">${btn('Предпросмотр', 'prepare()')}${btn('Очистить', 'clearDraft()')}</div><div id="ppreview" role="status"></div>`,
    );
  }
  function clearDraft() {
    write('draft', '');
    inbox();
  }
  function draft(el) {
    preview = null;
    $('#ppreview').replaceChildren();
    if (!write('draft', el.value)) toast('Черновик не сохранён', 'err');
  }
  function parse(raw, date) {
    const parts = raw
      .split(/[,;\n]+(?!\d)|\s+и\s+(?=записал|потратил|заработал)/iu)
      .map((x) => x.trim())
      .filter(Boolean);
    return parts.map((text) => {
      const m = text.match(
        /^(?:сегодня\s+)?(заработал[аи]?|получил[аи]?|потратил[аи]?)\s+(\d+(?:[.,]\d{1,2})?)\s*(?:₽|руб\.?)?$/iu,
      );
      if (m && uIncomeMinor(m[2]))
        return { kind: /потратил/i.test(m[1]) ? 'Расход' : 'Доход', amount: uIncomeMinor(m[2]), text, date };
      if (/^юрист[ыа]? (?:не ответили|молчат)$/iu.test(text))
        return { kind: 'Юристы · ожидание', text, date };
      if (/микрофон/iu.test(text)) return { kind: 'Стендап · уточнить время и место', text, date };
      if (/шутк/iu.test(text)) return { kind: 'Материал · заметка', text, date };
      return { kind: 'Заметка', text, date };
    });
  }
  function prepare() {
    const el = $('#ppreview'),
      raw = $('#pinput').value.trim(),
      date = uToday();
    const rows = parse(raw, date);
    if (
      !rows.length ||
      rows.length > 30 ||
      rows.some((x) => x.text.length > 160) ||
      new Set(rows.map((x) => x.text.toLowerCase())).size !== rows.length
    ) {
      el.textContent = 'Нужно от 1 до 30 разных строк по 160 символов.';
      preview = null;
      return;
    }
    preview = { rows, raw, date, session: uDBSession, view: JSON.stringify(UMOORAStore.pack(state)) };
    el.innerHTML =
      rows
        .map((x) => line(x.kind + (x.amount ? ' · ' + uIncomeRub(x.amount) : ''), x.date + ' · ' + x.text))
        .join('') +
      '<small>Также сохранится отметка о разборе в заметках для проверки повторов.</small>' +
      btn('Подтвердить запись', 'apply()');
  }
  async function apply() {
    const p = preview;
    if (
      !p ||
      !uDBGuard() ||
      uDBPending ||
      uIncomeJournal.pending ||
      uDBOther ||
      !navigator.onLine ||
      p.session !== uDBSession ||
      p.date !== uToday() ||
      p.view !== JSON.stringify(UMOORAStore.pack(state))
    )
      return toast('Обнови данные и предпросмотр', 'err');
    const uid = uDBProfile,
      epoch = uDBEpoch,
      driver = uDBDriver,
      valid = () => uDBOwn() && uid === uDBProfile && epoch === uDBEpoch && p.session === uDBSession;
    preview = null;
    uDBBusy = true;
    uDBStatus();
    try {
      const next = structuredClone(state),
        income = [],
        instant = new Date().toISOString();
      const fingerprint = JSON.stringify(
        p.rows
          .map((x) => [x.kind, x.amount || x.text.toLowerCase(), x.date])
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      );
      if (next.notes.some((n) => n.tags?.includes('джарвис') && n.text === fingerprint))
        throw Error('duplicate');
      next.notes.push({
        id: 'n_' + crypto.randomUUID(),
        title: 'Джарвис · ' + p.date,
        text: fingerprint,
        tags: ['джарвис'],
        date: p.date,
      });
      for (const x of p.rows) {
        const id = crypto.randomUUID();
        if (x.kind === 'Доход')
          income.push(
            uIncomeRow('income_' + id, {
              title: 'Джарвис',
              kind: 'income',
              date: x.date,
              amountMinor: x.amount,
            }),
          );
        else if (x.kind === 'Расход')
          next.spends.push({
            id: 'sp_' + id,
            date: instant,
            amount: x.amount / 100,
            merchant: 'Джарвис',
            category: 'other',
          });
        else if (x.kind.startsWith('Юристы') || x.kind.startsWith('Стендап'))
          next.lifeTasks.push({
            id: uMakeId(),
            title: x.text,
            group: x.kind.startsWith('Юристы') ? 'legal' : 'standup',
            priority: 'normal',
            status: x.kind.startsWith('Юристы') ? 'waiting' : 'open',
            due: '',
            createdAt: instant,
            next: x.kind.split(' · ')[1],
            demo: false,
          });
        else
          next.notes.push({
            id: 'n_' + id,
            title: x.kind,
            text: x.text,
            tags: [x.kind.startsWith('Материал') ? 'стендап' : 'входящие'],
            date: x.date,
          });
      }
      const writes = UMOORAStore.changes(p.session.view, UMOORAStore.pack(next), p.session.records);
      UMOORAStore.validateWrites(writes);
      await uDBFirestore.runTransaction(async (tx) => {
        if (!valid()) throw Error();
        const refs = writes.map((w) => driver.ref(uid, w.id)),
          extra = income.map((x) => uIncomeCollection(uid).doc(x.id));
        const snaps = await Promise.all([...refs, ...extra].map((r) => tx.get(r)));
        if (
          !valid() ||
          snaps.some((s, i) =>
            i < writes.length ? (s.exists ? s.data().rev : 0) !== writes[i].expected : s.exists,
          )
        )
          throw Error();
        writes.forEach(({ data, kind, expected }, i) =>
          tx.set(refs[i], {
            data,
            kind,
            rev: expected + 1,
            deleted: false,
            updatedAt: driver.serverTimestamp(),
          }),
        );
        income.forEach(({ id, ...x }, i) => tx.set(extra[i], { ...x, createdAt: driver.serverTimestamp() }));
      });
      if (!valid()) return;
      write('draft', '');
      uDBNotify();
      uDBBusy = false;
      await uDBLoad(uid, true);
      if (uDBOwn() && uid === uDBProfile) toast('Записано. Проверь статус синхронизации');
    } catch (e) {
      if (valid())
        toast(
          e.message === 'duplicate'
            ? 'Такой набор уже записан'
            : 'Запись не подтверждена. Сверь облако перед повтором',
          'err',
        );
    } finally {
      if (valid()) {
        uDBBusy = false;
        uDBStatus();
      }
    }
  }
  async function report() {
    const start = day(uToday(), -6),
      end = day(uToday(), 1),
      session = uDBSession;
    const within = (v) => {
      const date = String(v).length === 10 ? v : standupDay(v);
      return date >= start && date < end;
    };
    const work = uTasks().filter((t) => t.group === 'work' && within(t.updatedAt));
    const debt = total(state.debts, 'current');
    const first = versions.find((v) => !v.draft && standupDay(v.at) < start);
    const base = first && JSON.parse(first.value).finance?.data.debts;
    const msg = [
      [
        'Расходы',
        total(
          state.spends.filter((x) => within(x.date)),
          'amount',
        ) + ' ₽',
      ],
      [
        'Остаток долгов',
        debt +
          ' ₽ · ' +
          (base
            ? 'изменение с последнего снимка до недели ' + (debt - total(base, 'current')) + ' ₽'
            : 'нет снимка до недели'),
      ],
      [
        'Стендап',
        state.oneTime.filter(
          (x) => x.type === 'standup' && !x.tentative && within(x.date) && Date.parse(x.date) <= Date.now(),
        ).length +
          ' прошедших по плану · ' +
          state.jokes.filter((x) => within(x.date)).length +
          ' новых шуток',
      ],
      ['Работа', work.map((t) => t.title).join(', ') || 'Нет обновлений'],
      [
        'Больше двух недель без движения',
        uTasks()
          .filter(
            (t) =>
              t.status !== 'done' &&
              (t.updatedAt || t.createdAt || '9999').slice(0, 10) <= day(uToday(), -14),
          )
          .map((t) => t.title)
          .join(', ') || 'Нет',
      ],
    ];
    showOverlay(
      'Сводка за 7 дней',
      esc(start + ' — ' + uToday()) +
        '<div id="pamount">Загрузка журнала…</div>' +
        msg.map((x) => line(...x)).join(''),
    );
    const el = $('#pamount');
    try {
      const q = await uIncomeCollection(uDBProfile)
        .where('date', '>=', start)
        .where('date', '<', end)
        .limit(501)
        .get({ source: 'server' });
      if (session !== uDBSession || !el.isConnected) return;
      if (q.docs.length > 500) throw Error();
      el.textContent =
        'Доход по журналу ' +
        uIncomeRub(
          total(
            q.docs.map((d) => uIncomeRow(d.id, d.data())),
            'amountMinor',
          ),
        ) +
        ' · смены отдельно ' +
        total(
          state.shifts.filter((x) => within(x.date)),
          'total',
        ) +
        ' ₽';
    } catch {
      el.textContent = 'Журнал доходов недоступен или неполон';
    }
  }
  function start() {
    window.addEventListener('online', () => {
      if (
        uDBOwn() &&
        !uDBBusy &&
        !uDBPending &&
        !uDBSession.error &&
        uDBError === 'Нет сети. Локальный черновик в этой вкладке.'
      ) {
        uDBError = '';
        saveState();
        toast('Проверяю версию и сохраняю черновик');
      }
    });
    setInterval(() => {
      if (!uDBOwn() || document.hidden || uDBBusy || !safe()) return;
      if (uDBOther && navigator.onLine) uDBLoad(uDBProfile, true);
      else if (
        document.body.dataset.place === 'today' &&
        !document.querySelector('main :focus, main details[open]')
      ) {
        const heroEl = $('.vhero'),
          homeEl = $('.pday'),
          rows = uTasks(),
          active = rows.filter((t) => t.status !== 'done');
        if (heroEl && homeEl) {
          heroEl.outerHTML = hero(plan(rows)[0], active, rows.length - active.length);
          homeEl.outerHTML = home(active);
        }
      }
    }, 60000);
  }
  return {
    blocked,
    stale,
    start,
    plan,
    fields,
    validate,
    home,
    hero,
    options,
    configure,
    agenda,
    series,
    repeat,
    ics,
    section,
    video,
    setlist,
    history,
    restore,
    backup,
    reset,
    snapshot,
    safe,
    inbox,
    draft,
    clearDraft,
    prepare,
    parse,
    apply,
    report,
  };
})();
