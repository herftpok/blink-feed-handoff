/* Лента, вид Б «журнал»: правила сборки из ответа /api/activity-feed.
 *
 *   FeedRules.build(api, { now, tz }) → { people, fresh, days, log, end }
 *
 * Чистая функция без DOM. На входе ответ бэка как есть ({ items, people, seen_ts, new_count, next_cursor }),
 * на выходе: fresh – непросмотренное (is_new) крупными блоками, дальше дни; в каждом дне – блоки готовой
 * формы в порядке показа. Рендер только рисует. log – что скрыто или склеено и почему.
 *
 * Принципы (раунд 14):
 *  – сверху только то, что ещё не видел, дальше разбивка по дням; раздела «главное» нет;
 *  – ничего не прячем как «фейк»: скрываем только неинтересное и повторы, и так, чтобы что-то осталось всегда;
 *  – контента мало, поэтому всё крупное: строк с миниатюрами нет;
 *  – типы, которые реально приходят: speed, buy, gift, checkin, friends, hexes;
 *  – типы стенда, которых бэк пока не шлёт (раунд 19, поля – допущение, см. RULES.md раздел 0):
 *    bday, trip, meet, visit, home, answer, vip, chat;
 *  – раунд 21 (третий юзер): guests – гости профиля (blink vip), maybe_friends – возможные друзья событием;
 *    у meet приходят координаты, у trip – km_from_home и landmark_model_id.
 */
(function () {
  const DAY = 86400;

  // ── 1. Люди ──────────────────────────────────────────────────────────
  // весь текст из данных – строчными, как всё в Blink: имена, места, названия предметов, подписи гексов.
  // Имя: пустое → ник (username); нет и его → null: героем такой человек не бывает, но остаётся лицом в группе
  // бэк иногда шлёт имя уже экранированным («аня&amp;&amp;») – раскрываем, экранирует фронт один раз
  const unent = (s) => String(s || "").replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
  const low = (s) => unent(s).trim().toLocaleLowerCase("ru");
  function person(p) {
    return {
      id: String(p.id),
      name: low(p.name) || low(p.username) || null,
      g: p.sex === 1 ? "m" : p.sex === 2 ? "f" : null, // 0 – пол не указан: фраза без рода, через тире
      photo: p.avatar_url || null,
      online: !!p.online,
    };
  }

  const BASE = { bday: 16, gift: 15, friends: 14, meet: 13, trip: 12, answer: 11, guests: 10, checkin: 9, chat: 8, visit: 8,
    hexes: 7, home: 6, vip: 4, buy: 3, speed: 2 };                    // если priority не пришёл
  // разгоны: max_speed_kmh показываем как есть (точки шлются раз в ~5 с, пик на этом отрезке реален).
  // Скрываем неинтересное, а не «фейки»: у человека в день – один, самый быстрый; в дне – до шести самых
  // быстрых одним блоком «заезд дня»; медленнее 60 – только если в дне есть три других; лучший – всегда.
  // Один человек – не чаще раза в два дня, если в дне есть кем его заменить
  const RIDE = { minKmh: 60, perDay: 1, chaseKmh: 120 };   // в ленте – один, самый быстрый за день
  const HOME_RE = /^(дом|дома|home|домой)$/i;
  const TRIP = { minKm: 100 };          // ближе 100 км от дома – не поездка, а другой район (16 км по москве)
  const MEET = { sameKm: 1, perDay: 3 }; // встречи дальше 1 км друг от друга – разные встречи; в дне до трёх
  // расстояние между точками, км (равнопромежуточная проекция – на таких расстояниях хватает)
  const km = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371; };

  function build(api, opt = {}) {
    const now = opt.now ?? Math.floor(Date.now() / 1000);
    const tz = opt.tz ?? 3; // часы от UTC; в продукте – с устройства
    const log = [];
    const note = (what, why) => log.push({ what, why });
    const P = {};
    for (const p of Object.values(api.people || {})) P[String(p.id)] = person(p);
    const named = (id) => !!P[id]?.name;
    const nm = (id) => P[id]?.name || "без имени";
    const dayKey = (ts) => Math.floor((ts + tz * 3600) / DAY);

    // ── 2. События ─────────────────────────────────────────────────────
    const ev = [], guests = [], maybe = [];
    for (let it of api.items || []) {
      if (it.type === "birthday") it = { ...it, type: "bday" };   // бэк шлёт birthday, у нас – bday
      // без actors: гости профиля и возможные друзья – люди в data
      if (it.type === "guests") { guests.push(it); continue; }
      if (it.type === "maybe_friends") { maybe.push(it); continue; }
      const a = (it.actors || []).map(String);
      const d = { ...(it.data || {}) };
      if (d.item) d.item = { ...d.item, name: low(d.item.name) };
      if ("text" in d) d.text = low(d.text);
      for (const k of ["place_name", "city", "school", "question", "answer"]) if (k in d) d[k] = low(d[k]);
      if (d.messages) d.messages = d.messages.map(([who, t]) => [String(who), low(t)]);
      const e = { id: it.id, type: it.type, ts: it.ts, isNew: !!it.is_new, prio: it.priority ?? BASE[it.type] ?? 1, actors: a, d };
      if (!(it.type in BASE)) { note(it.id, "неизвестный тип – пропуск, лента не падает"); continue; }
      if (!a.length || a.some((x) => !P[x])) { note(it.id, "человека нет в people"); continue; }
      if ((it.type === "buy" || it.type === "gift") && !e.d.item?.image_url) { note(it.id, "товар без картинки"); continue; }
      if (it.type === "checkin" && !e.d.photo_url) { note(it.id, "чекин без фото"); continue; }
      if (it.type === "speed") e.kmh = Math.round(e.d.max_speed_kmh || 0);
      if (it.type === "trip") e.d.km = e.d.km ?? e.d.km_from_home;
      if (it.type === "trip" && e.d.km != null && e.d.km < TRIP.minKm) { note(it.id, `поездка ${e.d.km} км от дома – ближе ${TRIP.minKm}, не поездка`); continue; }
      if (it.type === "checkin") {
        e.home = HOME_RE.test((e.d.place_name || "").trim()) || e.d.place_emoji === "🏡";
        e.place = e.home ? "дома" : (e.d.place_name || "").trim();
      }
      ev.push(e);
    }
    ev.sort((a, b) => b.ts - a.ts);

    // ── 3. Склейка повторов (только то, что правда повтор) ─────────────
    const blocks = [];
    const add = (b, members) => {
      b.isNew = members.some((m) => m.isNew);
      b.ts = b.ts ?? members[0].ts;
      b.day = dayKey(b.ts);
      blocks.push(b);
    };

    for (const e of ev.filter((x) => x.type === "gift"))
      add({ kind: "gift", who: e.actors[0], to: e.actors[1], item: e.d.item, prio: e.prio }, [e]);

    // покупки: один человек с паузами до 10 минут – один блок; один предмет у 2+ друзей в один день – один блок
    // с людьми вокруг предмета. Между днями не склеиваем: каждый день видно, кто что купил
    const buys = ev.filter((x) => x.type === "buy");
    const taken = new Set();
    for (const list of group(buys, (x) => `${x.d.item.id}:${dayKey(x.ts)}`).values()) {
      const who = uniq(list.map((x) => x.actors[0]));
      if (who.length < 2) continue;
      list.forEach((x) => taken.add(x));
      add({ kind: "together", item: list[0].d.item, who, prio: list[0].prio + who.length }, list);
      note(`«${list[0].d.item.name}»`, `${who.length} друзей в один день → один блок с людьми`);
    }
    for (const list of group(buys.filter((x) => !taken.has(x)), (x) => x.actors[0]).values())
      for (const run of runs(list, 600)) {
        add({ kind: "buy", who: run[0].actors[0], items: run.map((x) => x.d.item), prio: run[0].prio + run.length - 1 }, run);
        if (run.length > 1) note(`покупки ${nm(run[0].actors[0])}`, `${run.length} за минуты → один блок`);
      }

    // дружбы: у кого 2+ новых друзей за сутки – серия вокруг него; одиночная – пара
    const fr = ev.filter((x) => x.type === "friends");
    const usedF = new Set(), deg = {};
    fr.forEach((x) => x.actors.forEach((a) => (deg[a] = (deg[a] || 0) + 1)));
    for (const hub of Object.keys(deg).filter((a) => deg[a] >= 2 && named(a)).sort((a, b) => deg[b] - deg[a]))
      for (const run of runs(fr.filter((x) => !usedF.has(x) && x.actors.includes(hub)), DAY)) {
        if (run.length < 2) continue;
        run.forEach((x) => usedF.add(x));
        add({ kind: "friends", hub, others: run.map((x) => x.actors.find((y) => y !== hub)), prio: run[0].prio + run.length }, run);
        note(`дружбы ${nm(hub)}`, `${run.length} за сутки → одна серия`);
      }
    for (const x of fr.filter((y) => !usedF.has(y))) {
      const [a, b] = named(x.actors[0]) ? x.actors : [x.actors[1], x.actors[0]];
      add({ kind: "friends", hub: a, others: [b], prio: x.prio }, [x]);
    }

    // чекины: у одного человека с паузами до 48 ч – серия; одно место – одно фото (самое свежее)
    for (const list of group(ev.filter((x) => x.type === "checkin"), (x) => x.actors[0]).values())
      for (const run of runs(list, 48 * 3600)) {
        const seen = new Set(), shots = [];
        for (const x of run) {
          const key = x.place.toLowerCase();
          if (seen.has(key)) { note(`чекин ${nm(x.actors[0])}`, `«${x.place}» второй раз – одно фото`); continue; }
          seen.add(key);
          shots.push({ photo: x.d.photo_url, place: x.place, emoji: x.d.place_emoji || "", home: x.home, ts: x.ts });
        }
        shots.reverse(); // слева направо по времени
        if (shots.length >= 2) note(`чекины ${nm(run[0].actors[0])}`, `${shots.length} мест → одна серия`);
        add({ kind: shots.length >= 2 ? "story" : "checkin", who: run[0].actors[0], shots, from: shots[0].ts, prio: run[0].prio + shots.length - 1 }, run);
      }

    // гексы: участки одного человека за день – один блок; у каждого участка своя карточка (текст, лайки, просмотры)
    for (const list of group(ev.filter((x) => x.type === "hexes"), (x) => `${x.actors[0]}:${dayKey(x.ts)}`).values())
      add({ kind: "hex", who: list[0].actors[0], plots: list.map((x) => x.d), cells: list.reduce((n, x) => n + (x.d.cells_count || 0), 0),
        prio: list[0].prio + Math.min(3, Math.max(...list.map((x) => x.d.likes || 0)) / 20) }, list);

    // разгоны – по дням: в ленте один друг с самым большим разгоном за день (только с именем), остальные – в лог
    for (const [key, list] of [...group(ev.filter((x) => x.type === "speed"), (x) => dayKey(x.ts)).entries()].sort((a, b) => b[0] - a[0])) {
      const best = [...group(list, (x) => x.actors[0]).values()].map((l) => l.reduce((m, x) => (x.kmh > m.kmh ? x : m)));
      best.sort((a, b) => b.kmh - a.kmh);
      const pick = best.filter((x) => named(x.actors[0])).slice(0, RIDE.perDay);
      const more = best.filter((x) => !pick.includes(x));
      if (!pick.length) { note(`разгоны ${key}`, "у всех нет имени"); continue; }
      if (list.length > pick.length) note(`разгоны дня`, `${list.length} → самый быстрый ${nm(pick[0].actors[0])} ${pick[0].kmh} км/ч`);
      const rides = pick.map((x) => ({ who: x.actors[0], kmh: x.kmh, chase: x.kmh >= RIDE.chaseKmh, points: x.d.points, ts: x.ts }));
      add({ kind: "rides", rides, more: more.map((x) => x.actors[0]), ts: pick[0].ts, prio: 2 + rides[0].kmh / 100 }, pick);
    }

    // типы стенда: по одному блоку на событие, кроме встреч и чатов
    const one = (type, f) => ev.filter((x) => x.type === type).forEach((e) => add({ ...f(e), prio: e.prio }, [e]));
    one("bday", (e) => ({ kind: "bday", who: e.actors[0] }));
    // landmark_model_id → картинка модели (Blink Landmarks); нет модели – без башни, никакой «башни по умолчанию»
    one("trip", (e) => ({ kind: "trip", who: e.actors[0], city: e.d.city, km: e.d.km, land: e.d.landmark_url || null }));
    one("home", (e) => ({ kind: "home", who: e.actors[0], days: e.d.days_away || 0, minutes: e.d.minutes }));
    // в гостях: у одного хозяина за день – один блок, гости вокруг его дома (четыре «в гостях у сони» подряд – одна карта)
    for (const list of group(ev.filter((x) => x.type === "visit"), (x) => `${x.actors[1]}:${dayKey(x.ts)}`).values()) {
      const who = uniq(list.map((x) => x.actors[0]));
      if (who.length > 1) note(`в гостях у ${nm(list[0].actors[1])}`, `${who.length} гостей за день → один блок`);
      add(who.length === 1
        ? { kind: "visit", who: who[0], host: list[0].actors[1], minutes: list[0].d.minutes, prio: list[0].prio }
        : { kind: "visits", host: list[0].actors[1], guests: who, prio: list[0].prio + Math.min(3, who.length - 1) }, list);
    }
    one("answer", (e) => ({ kind: "answer", who: e.actors[0], q: e.d.question, a: e.d.answer, mine: !!e.d.mine }));
    one("vip", (e) => ({ kind: "vip", who: e.actors[0] }));
    // встреча: одна группа – одно место (точки ближе 1 км) в один день; разные города – разные встречи.
    // Нет координат – склеиваем по дню, как раньше. Та же пара в то же время «в гостях» – остаётся «в гостях».
    // В дне до трёх встреч: идущие сейчас, потом где больше людей
    const visits = ev.filter((x) => x.type === "visit");
    for (const list of group(ev.filter((x) => x.type === "meet"), (x) => dayKey(x.ts)).values()) {
      const spots = [];
      for (const x of list) {
        const at = x.d.lat != null && x.d.lon != null ? { lat: x.d.lat, lon: x.d.lon } : null;
        const near = spots.find((g) => (!at && !g.at) || (at && g.at && km(at, g.at) < MEET.sameKm));
        if (near) near.list.push(x); else spots.push({ at, list: [x] });
      }
      const groups = spots.map((g) => ({ g, who: uniq(g.list.flatMap((x) => x.actors)), live: g.list.some((x) => x.d.live) }))
        .filter(({ g, who }) => {
          const dup = who.length === 2 && visits.some((v) => Math.abs(v.ts - g.list[0].ts) < 3 * 3600 && v.actors.every((a) => who.includes(a)));
          if (dup) note("встреча", "та же пара «в гостях» – встречу не показываем");
          return !dup;
        })
        .sort((a, b) => b.live - a.live || b.who.length - a.who.length || b.g.list[0].ts - a.g.list[0].ts);
      if (groups.length > MEET.perDay) note("встречи дня", `${groups.length} мест → ${MEET.perDay}, остальные в лог`);
      for (const { g, who, live } of groups.slice(0, MEET.perDay)) {
        if (g.list.length > 1) note("встреча", `${g.list.length} в одном месте → одна`);
        add({ kind: "meet", who, live, at: g.at, prio: g.list[0].prio + Math.min(3, who.length - 2) + (live ? 1 : 0) }, g.list);
      }
    }
    // гости профиля (blink vip): в ленте только последний день – одни и те же «гости» каждый день не нужны.
    // Лица – только тех, кто есть в people и с фото; без vip списка нет – блок не показываем
    const lastG = guests.filter((g) => g.data?.is_vip).sort((a, b) => b.ts - a.ts)[0];
    if (guests.length > 1) note("гости профиля", `${guests.length} дней → только последний`);
    if (lastG) {
      const who = (lastG.data.viewers || lastG.refs || []).map(String).filter((id) => P[id]);
      if (who.length) add({ kind: "guests", who, count: Math.max(lastG.data.count || 0, who.length), prio: lastG.priority ?? BASE.guests },
        [{ ts: lastG.ts, isNew: !!lastG.is_new }]);
    }
    // чат: один блок на школу в день – сообщения суммой, последние 6 реплик
    for (const list of group(ev.filter((x) => x.type === "chat"), (x) => `${x.d.school}:${dayKey(x.ts)}`).values()) {
      const msgs = list.flatMap((x) => x.d.messages || []).slice(-6).filter(([w]) => P[w]);
      add({ kind: "chat", school: list[0].d.school, count: list.reduce((s, x) => s + (x.d.count || 0), 0), msgs, prio: list[0].prio }, list);
    }

    // ── 4. Право быть героем ───────────────────────────────────────────
    const shown = blocks.filter((b) => {
      const lead = ["together", "rides", "meet", "chat", "guests"].includes(b.kind) ? null : b.kind === "friends" ? b.hub : b.kind === "visits" ? b.host : b.who;
      if (lead === null || named(lead)) return true;
      note(`${KIND[b.kind]} ${lead}`, "у героя нет имени и ника – бэку нужен username");
      return false;
    });

    // ── 5. Новое сверху, дальше дни ────────────────────────────────────
    gridN = 0;
    const fresh = order(shown.filter((b) => b.isNew), false);   // новое – крупно, без сеток; одиночный чекин и там соло
    const days = [];
    for (const [key, list] of [...group(shown.filter((b) => !b.isNew), (b) => b.day).entries()].sort((a, b) => b[0] - a[0]))
      days.push({ key, ...dayTitle(key, dayKey(now)), blocks: order(list) });
    // возможные друзья: событие maybe_friends (последнее) или поле suggestions; без фото карточку не показываем
    const lastM = maybe.sort((a, b) => b.ts - a.ts)[0];
    const raw = lastM ? (lastM.data?.people || []).map((x) => ({ id: x.id, mutual: x.mutual_ids || [], n: x.mutual_count })) : api.suggestions || [];
    const suggest = raw.filter((s) => P[String(s.id)]?.photo).map((s) => {
      const mutual = (s.mutual || []).map(String).filter((m) => P[m]);
      return { id: String(s.id), mutual, n: Math.max(s.n || 0, mutual.length) };
    }).sort((a, b) => !!P[b.id].name - !!P[a.id].name || b.n - a.n);   // с именем – первыми
    return { people: P, fresh, days, suggest, log, end: !api.next_cursor };
  }

  // ── Порядок в дне ────────────────────────────────────────────────────
  // По весу, соседние блоки – разной формы (правило 33). Фото и малые модули дня собираются в одну модульную
  // сетку (решение ui-designer, раунд 16): колонка 2 × 175, ряд 151.5, гаттер 8; чекин 9:16 – модуль 1 × 2.
  //   stack – T + две S;  duo – T + T;  chess – T над S слева, S над T справа;  shelf – T, T и полка W снизу.
  // Слот: { b: блок, shot?: индекс фото серии }. Одиночный чекин без пары – соло 233 × 414, не на весь экран.
  // форма для порядка – по семье: две карточки на градиенте, две карты или две витрины подряд не встают
  const FORM = { gift: "card", friends: "card", bday: "card", trip: "card", guests: "card", meet: "map", home: "map", visit: "map", visits: "map",
    buy: "buy", together: "buy", vip: "buy", story: "story", checkin: "checkin", hex: "hex", rides: "rides", grid: "grid", answer: "answer", chat: "chat" };
  let gridN = 0;                                                    // зеркалим сетки через одну по всей ленте

  function order(list, grids = true) {
    let rest = [...list].sort((a, b) => b.prio - a.prio || b.ts - a.ts);
    const take = (x) => { rest = rest.filter((y) => y !== x); return x; };
    const grid = (tpl, slots) => {
      const all = [...(slots.tall || []), ...(slots.small || []), ...(slots.wide ? [slots.wide] : [])].map((x) => x.b);
      rest.push({ kind: "grid", tpl, flip: gridN++ % 2 === 1, ...slots, prio: Math.max(...all.map((x) => x.prio)), ts: Math.max(...all.map((x) => x.ts)), isNew: all.some((x) => x.isNew) });
    };
    if (grids) {
      const singles = () => rest.filter((b) => b.kind === "checkin");
      const story2 = () => rest.find((b) => b.kind === "story" && b.shots.length === 2);
      // модули: заезд, домой, в гостях, vip, дальше одиночные покупки и «вместе» от лёгкой к тяжёлой.
      // Ответ на вопрос – только высокий слот рядом с одним фото (дуэт)
      const mods = () => [...["rides", "home", "visit", "vip"].flatMap((k) => rest.filter((b) => b.kind === k)),
        ...rest.filter((b) => (b.kind === "buy" && b.items.length === 1) || b.kind === "together").sort((a, b) => a.prio - b.prio)];
      const answer = () => rest.find((b) => b.kind === "answer");
      for (;;) {
        const st = story2(), one = singles();
        let photos = null;
        if (st) photos = [{ b: take(st), shot: 0 }, { b: st, shot: 1 }];
        else if (one.length >= 2) photos = [{ b: take(one[0]) }, { b: take(one[1]) }];
        if (photos) {
          const m = mods();
          if (m.length >= 2) grid("chess", { tall: photos, small: [{ b: take(m[0]) }, { b: take(m[1]) }] });
          else if (m.length === 1 && m[0].kind === "rides") grid("shelf", { tall: photos, wide: { b: take(m[0]) } });
          else grid("duo", { tall: photos });
          continue;
        }
        if (one.length === 1) {
          const ph = { b: take(one[0]) }, m = mods(), ans = answer();
          const pal = rest.find((b) => b.kind === "friends" && b.others.length === 1);
          if (ans) grid("duo", { tall: [ph, { b: take(ans) }] });
          else if (m.length >= 2) grid("stack", { tall: [ph], small: [{ b: take(m[0]) }, { b: take(m[1]) }] });
          else if (m.length === 1) grid("duo", { tall: [ph, { b: take(m[0]) }] });
          else if (pal) grid("duo", { tall: [ph, { b: take(pal) }] });
          else rest.push(ph.b);                                     // пары нет – соло (рисует рендер)
          break;
        }
        break;
      }
      // без фото: из трёх модулей – столбик (высокий – заезд или самая тяжёлая покупка), из двух – дуэт
      const m = mods();
      if (m.length >= 3) {
        const t = m.find((b) => b.kind === "rides") || m[m.length - 1];
        const s2 = m.filter((b) => b !== t).slice(0, 2);
        grid("stack", { tall: [{ b: take(t) }], small: s2.map((b) => ({ b: take(b) })) });
      } else if (m.length === 2) grid("duo", { tall: m.map((b) => ({ b: take(b) })) });
    }
    rest.sort((a, b) => b.prio - a.prio || b.ts - a.ts);
    const out = [];
    while (rest.length) {
      const prev = out[out.length - 1];
      // формы, которой больше, чем всех остальных вместе, берём первой – иначе день кончится двумя одинаковыми подряд
      const cnt = {};
      rest.forEach((b) => (cnt[base(b)] = (cnt[base(b)] || 0) + 1));
      const crowd = Object.keys(cnt).find((k) => cnt[k] > rest.length - cnt[k] && (!prev || k !== base(prev)));
      let i = crowd ? rest.findIndex((b) => base(b) === crowd) : rest.findIndex((b) => !prev || base(b) !== base(prev));
      out.push(rest.splice(i < 0 ? 0 : i, 1)[0]);
    }
    return out;
  }
  const base = (b) => FORM[b.kind] || b.kind;

  // ── Утилиты ──────────────────────────────────────────────────────────
  const KIND = { gift: "подарок", together: "покупка", buy: "покупка", friends: "дружба", story: "чекины", checkin: "чекин", hex: "гексы", rides: "разгоны",
    bday: "день рождения", trip: "поездка", meet: "встреча", visit: "в гостях", visits: "в гостях", home: "домой", answer: "ответ", vip: "blink vip", chat: "чат школы", guests: "гости профиля" };
  function group(list, key) {
    const m = new Map();
    for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  }
  const uniq = (a) => [...new Set(a)];
  function runs(list, gap) {
    const s = [...list].sort((a, b) => b.ts - a.ts), out = [];
    for (const e of s) {
      const last = out[out.length - 1];
      if (last && last[last.length - 1].ts - e.ts <= gap) last.push(e); else out.push([e]);
    }
    return out;
  }
  const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  function dayTitle(key, today) {
    const d = new Date(key * DAY * 1000);
    return { title: key === today ? "сегодня" : key === today - 1 ? "вчера" : WD[d.getUTCDay()], date: `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}` };
  }

  window.FeedRules = { build, RIDE, KIND, FORM, TRIP, MEET };
})();
