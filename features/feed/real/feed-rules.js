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
 *    у meet приходят координаты, у trip – km_from_home и landmark_model_id;
 *  – раунд 28 (контракт /api/feed для тестеров): news – пост blink news, market_new – новые товары маркета за день.
 *    Их priority (19 и 20) выше всех событий друзей, поэтому место у них по правилу, а не по весу (place ниже).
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

  // вес – только отсюда (раунд 35): priority бэка – обратная шкала (1 – важнее всего), по ней встреча падала вниз, а vip всплывал.
  // День рождения выше любой серии с добавками; «друг в твоём городе» – повод увидеться, поэтому YOUR_CITY, а не home
  const YOUR_CITY = 14;
  const BASE = { bday: 20, gift: 15, friends: 14, meet: 13, trip: 12, answer: 11, guests: 10, checkin: 9, chat: 8, visit: 8,
    hexes: 7, home: 6, vip: 4, buy: 3, speed: 2, news: 19, market_new: 20 };
  // разгоны: max_speed_kmh показываем как есть (точки шлются раз в ~5 с, пик на этом отрезке реален).
  // Скрываем неинтересное, а не «фейки»: медленнее 120 не показываем, в дне – один, самый быстрый
  const RIDE = { minKmh: 120, perDay: 1, chaseKmh: 120 };
  const HOME_RE = /^(дом|дома|home|домой)$/i;
  const TRIP = { minKm: 100 };          // ближе 100 км от дома – не поездка, а другой район (16 км по москве)
  const MEET = { sameKm: 1, perDay: 2, homeH: 12 }; // двое вместе дольше 12 ч – живут вместе, а не встретились; встречи дальше 1 км друг от друга – разные встречи; в дне до двух
  // дружб в секции – две карточки (раунд 36): личная – у кого больше всего новых друзей, остальные – одна сводка с лицами
  const FRIENDS = { cards: 2 };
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
    const today = dayKey(now);
    // «новое» копится за несколько дней, но на экране это одна секция – все лимиты и склейки считаем на неё, как на один день
    const sec = (x) => (x.isNew ? "new" : dayKey(x.ts));
    // день рождения и гости – сутки по москве (ts дня рождения – 00:00 мск): западнее москвы это было бы «вчера»
    const mskDay = (ts) => Math.min(today, Math.floor((ts + 3 * 3600) / DAY));

    // ── 2. События ─────────────────────────────────────────────────────
    const ev = [], guests = [], maybe = [], mnew = [];
    for (let it of api.items || []) {
      if (it.mock) { note(it.id, "заглушка бэка (mock=1)"); continue; }
      if (it.type === "birthday") it = { ...it, type: "bday" };   // бэк шлёт birthday, у нас – bday
      // без actors: гости профиля и возможные друзья – люди в data
      if (it.type === "guests") { guests.push(it); continue; }
      if (it.type === "maybe_friends") { maybe.push(it); continue; }
      if (it.type === "market_new") { mnew.push(it); continue; }      // без actors: товары в data
      // чат школы (контракт 21.12): без actors, непрочитанное – unread, реплики – last_messages [{ author_id, text, ts }].
      // Список бывает пустым при unread > 0: стикеры и медиа без подписи в него не входят
      if (it.type === "chat" && !(it.actors || []).length) {
        const d = it.data || {};
        it = { ...it, actors: ["0"], data: { school: d.school, count: d.unread ?? d.count ?? 0, messages: d.last_messages
          ? [...d.last_messages].sort((x, y) => (x.ts || 0) - (y.ts || 0)).map((m) => (Array.isArray(m) ? m : [m.author_id, m.text])) : d.messages || [] } };
      }
      let a = (it.actors || []).map(String);
      // новый друг, которого нет в people, не роняет всю карточку – только сам выпадает
      if (it.type === "friends" && P[a[0]]) a = a.filter((x) => P[x]);
      if (it.type === "friends" && a.length < 2) { note(it.id, "нет ни одного нового друга в people"); continue; }
      const d = { ...(it.data || {}) };
      if (d.item) d.item = { ...d.item, name: low(d.item.name) };
      // текст поста blink news – авторский: регистр и эмодзи не трогаем
      if ("text" in d) d.text = it.type === "news" ? unent(d.text).trim() : low(d.text);
      for (const k of ["place_name", "city", "school", "question", "answer"]) if (k in d) d[k] = low(d[k]);
      if (d.messages) d.messages = d.messages.filter(Array.isArray).map(([who, t]) => [String(who), low(t)]);
      const e = { id: it.id, type: it.type, ts: it.ts, isNew: !!it.is_new, prio: BASE[it.type] ?? 1, actors: a, d };
      if (!(it.type in BASE)) { note(it.id, "неизвестный тип – пропуск, лента не падает"); continue; }
      if (it.type !== "chat" && (!a.length || a.some((x) => !P[x]))) { note(it.id, "человека нет в people"); continue; }
      if ((it.type === "buy" || it.type === "gift") && !e.d.item?.image_url) { note(it.id, "товар без картинки"); continue; }
      if (it.type === "checkin" && !e.d.photo_url) { note(it.id, "чекин без фото"); continue; }
      if (it.type === "speed") {
        e.kmh = Math.round(e.d.max_speed_kmh || 0);
        if (e.kmh < RIDE.minKmh) { note(it.id, `разгон ${e.kmh} – медленнее ${RIDE.minKmh}`); continue; }
      }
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
      // встреча «сейчас» и «в гостях» – состояние на момент ответа, даже если началось вчера: место в сегодня
      b.day = b.live || b.kind === "visit" || b.kind === "visits" ? today : b.kind === "bday" || b.kind === "guests" ? mskDay(b.ts) : dayKey(b.ts);
      blocks.push(b);
    };

    for (const e of ev.filter((x) => x.type === "gift"))
      add({ kind: "gift", who: e.actors[0], to: e.actors[1], item: e.d.item, prio: e.prio }, [e]);

    // покупки: один человек с паузами до 10 минут – один блок; один предмет у 2+ друзей в один день – один блок
    // с людьми вокруг предмета. Между днями не склеиваем: каждый день видно, кто что купил
    const buys = ev.filter((x) => x.type === "buy");
    const taken = new Set();
    for (const list of group(buys, (x) => `${x.d.item.id}:${sec(x)}`).values()) {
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
    // контракт 21.12: одно событие на человека – actors [герой, новые друзья…]; три и больше – уже серия
    for (const x of ev.filter((y) => y.type === "friends" && y.actors.length > 2))
      add({ kind: "friends", hub: x.actors[0], others: x.actors.slice(1), total: Math.max(x.d.count || 0, x.actors.length - 1),
        prio: x.prio + Math.min(3, x.actors.length - 2) }, [x]);   // actors – до 10 новых, всего – count
    const fr = ev.filter((x) => x.type === "friends" && x.actors.length === 2);
    const usedF = new Set(), deg = {};
    fr.forEach((x) => x.actors.forEach((a) => (deg[a] = (deg[a] || 0) + 1)));
    for (const hub of Object.keys(deg).filter((a) => deg[a] >= 2 && named(a)).sort((a, b) => deg[b] - deg[a]))
      for (const run of runs(fr.filter((x) => !usedF.has(x) && x.actors.includes(hub)), DAY)) {
        if (run.length < 2) continue;
        run.forEach((x) => usedF.add(x));
        add({ kind: "friends", hub, others: run.map((x) => x.actors.find((y) => y !== hub)), prio: run[0].prio + Math.min(3, run.length - 1) }, run);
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
    for (const [key, list] of [...group(ev.filter((x) => x.type === "speed"), sec).entries()]) {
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
    // друг приехал в твой город: бэк шлёт и home (your_city), и trip в тот же город – оставляем home
    const came = new Set(ev.filter((x) => x.type === "home").map((x) => `${x.actors[0]}:${x.d.city}`));
    for (const x of ev.filter((y) => y.type === "trip" && came.has(`${y.actors[0]}:${y.d.city}`))) {
      ev.splice(ev.indexOf(x), 1);
      note(x.id, "тот же город уже в карточке «домой» / «в твоём городе»");
    }
    one("trip", (e) => ({ kind: "trip", who: e.actors[0], city: e.d.city, km: e.d.km, land: e.d.landmark_url || null }));
    // variant: back_home – вернулся в свой город, your_city – приехал в твой. minutes_home – сколько в городе, а не дома: на пин не ставим
    for (const e of ev.filter((x) => x.type === "home")) {
      const here = e.d.variant === "your_city";
      add({ kind: "home", who: e.actors[0], here, days: here ? 0 : e.d.days_away || 0, minutes: e.d.minutes, prio: here ? YOUR_CITY : e.prio }, [e]);
    }
    // в гостях: у одного хозяина за день – один блок, гости вокруг его дома (четыре «в гостях у сони» подряд – одна карта)
    for (const list of group(ev.filter((x) => x.type === "visit"), (x) => x.actors[1]).values()) {
      const who = uniq(list.map((x) => x.actors[0]));
      if (who.length > 1) note(`в гостях у ${nm(list[0].actors[1])}`, `${who.length} гостей за день → один блок`);
      add(who.length === 1
        ? { kind: "visit", who: who[0], host: list[0].actors[1], minutes: list[0].d.minutes, prio: list[0].prio }
        : { kind: "visits", host: list[0].actors[1], guests: who, prio: list[0].prio + Math.min(3, who.length - 1) }, list);
    }
    one("answer", (e) => ({ kind: "answer", who: e.actors[0], q: e.d.question, a: e.d.answer, mine: !!(e.d.is_mine ?? e.d.mine) }));
    one("vip", (e) => ({ kind: "vip", who: e.actors[0] }));
    // встреча: одна группа – одно место (точки ближе 1 км) в один день; разные города – разные встречи.
    // Нет координат – склеиваем по дню, как раньше. Та же пара в то же время «в гостях» – остаётся «в гостях».
    // В дне до двух встреч: идущие сейчас, потом где больше людей
    const visits = ev.filter((x) => x.type === "visit");
    const roomies = (x) => {
      const h = ((x.d.ended_ts || now) - (x.d.started_ts || x.ts)) / 3600;
      if (x.actors.length > 2 || h <= MEET.homeH || (!x.d.live && !x.d.ended_ts)) return false;
      note(x.id, `двое вместе ${Math.round(h)} ч – похоже, живут вместе`);
      return true;
    };
    for (const list of group(ev.filter((x) => x.type === "meet" && !roomies(x)), sec).values()) {
      const spots = [];
      for (const x of list) {
        const at = x.d.lat != null && x.d.lon != null ? { lat: x.d.lat, lon: x.d.lon } : null;
        // склеиваем только один день и одно состояние: вчерашние люди не стоят на карте «сейчас»
        const near = spots.find((g) => dayKey(g.list[0].ts) === dayKey(x.ts) && !!g.list[0].d.live === !!x.d.live && ((!at && !g.at) || (at && g.at && km(at, g.at) < MEET.sameKm)));
        if (near) near.list.push(x); else spots.push({ at, list: [x] });
      }
      const groups = spots.map((g) => ({ g, who: uniq(g.list.flatMap((x) => x.actors)), live: g.list.some((x) => x.d.live) }))
        .filter(({ g, who }) => {
          const dup = who.length === 2 && visits.some((v) => Math.abs(v.ts - g.list[0].ts) < 3 * 3600 && v.actors.every((a) => who.includes(a)));
          if (dup) note("встреча", "та же пара «в гостях» – встречу не показываем");
          return !dup;
        })
        .sort((a, b) => b.live - a.live || b.who.length - a.who.length || b.who.filter(named).length - a.who.filter(named).length || b.g.list[0].ts - a.g.list[0].ts);
      if (groups.length > MEET.perDay) note("встречи дня", `${groups.length} мест → ${MEET.perDay}, остальные в лог`);
      for (const { g, who, live } of groups.slice(0, MEET.perDay)) {
        if (g.list.length > 1) note("встреча", `${g.list.length} в одном месте → одна`);
        // ts у прошедшей – когда разошлись; на карточке – когда встретились, и только если это тот же день
        const from = Math.min(...g.list.map((x) => x.d.started_ts || x.ts));
        add({ kind: "meet", who, live, from: dayKey(from) === dayKey(g.list[0].ts) ? from : null, at: g.at, prio: g.list[0].prio + Math.min(3, who.length - 2) + (live ? 1 : 0) }, g.list);
      }
    }
    // гости профиля (blink vip): в ленте только последний день – одни и те же «гости» каждый день не нужны.
    // Лица – только тех, кто есть в people и с фото; без vip списка нет – блок не показываем
    const lastG = guests.filter((g) => g.data?.is_vip).sort((a, b) => b.ts - a.ts)[0];
    if (guests.length > 1) note("гости профиля", `${guests.length} дней → только последний`);
    if (lastG) {
      const who = (lastG.data.viewers || lastG.refs || []).map(String).filter((id) => P[id]);
      if (who.length) add({ kind: "guests", who, count: Math.max(lastG.data.count || 0, who.length), prio: BASE.guests },
        [{ ts: lastG.ts, isNew: !!lastG.is_new }]);
    }
    // чат: один блок на школу в день – сообщения суммой, последние 6 реплик
    for (const list of group(ev.filter((x) => x.type === "chat"), (x) => `${x.d.school}:${dayKey(x.ts)}`).values()) {
      const msgs = list.flatMap((x) => x.d.messages || []).slice(-6).filter(([w]) => P[w]);
      add({ kind: "chat", school: list[0].d.school, count: list.reduce((s, x) => s + (x.d.count || 0), 0), msgs, prio: list[0].prio }, list);
    }

    // blink news: пост – блок; без текста не бывает (бэк шлёт только посты с текстом). Превью без картинки – пост текстом
    one("news", (e) => ({ kind: "news", who: e.actors[0], text: e.d.text, media: e.d.media?.preview_url && e.d.media.type !== 3 ? e.d.media : null,   // 1 – картинка, 2 – видео, 3 – аудио: без превью
      read: !!e.d.is_read, chat: e.d.chat_id, msg: e.d.message_id }));
    // новые товары маркета: одна карточка на день; товар без картинки не показываем, без товаров – нет блока
    for (const it of mnew) {
      const items = (it.data?.items || []).filter((x) => x.image_url).map((x) => ({ ...x, name: low(x.name) }));
      if (!items.length) { note(it.id, "новые товары без картинок"); continue; }
      add({ kind: "mnew", items, count: Math.max(it.data.count || 0, items.length), prio: BASE.market_new }, [{ ts: it.ts, isNew: !!it.is_new }]);
    }
    // в «новом» – одна новость и одна витрина новинок (самые свежие), остальные уходят в свои дни
    for (const k of ["news", "mnew"]) blocks.filter((b) => b.kind === k && b.isNew).sort((a, b) => b.ts - a.ts).slice(1).forEach((b) => {
      b.isNew = false;
      note(`${KIND[k]} ${b.ts}`, "в «новом» уже есть такая карточка – в свой день");
    });

    // ── 4. Право быть героем ───────────────────────────────────────────
    let shown = blocks.filter((b) => {
      const lead = ["together", "rides", "meet", "chat", "guests", "mnew"].includes(b.kind) ? null : b.kind === "friends" ? b.hub : b.kind === "visits" ? b.host : b.who;
      if (lead === null || named(lead) || b.kind === "friends") return true;   // дружба без имени героя – лицом в сводке
      note(`${KIND[b.kind]} ${lead}`, "у героя нет имени и ника – бэку нужен username");
      return false;
    });

    // дружбы секции: личная карточка (больше всего новых друзей, при равенстве свежее) и сводка «6 друзей добавили новых друзей».
    // Без имени – только лицом в сводке; одна такая дружба – не показываем
    for (const list of group(shown.filter((b) => b.kind === "friends"), (b) => (b.isNew ? "new" : b.day)).values()) {
      const size = (b) => b.total ?? b.others.length;
      const lead = list.filter((b) => named(b.hub)).sort((a, b) => size(b) - size(a) || b.ts - a.ts)[0];
      const more = list.filter((b) => b !== lead);
      const who = uniq(more.map((b) => b.hub)).filter((id) => id !== lead?.hub);
      if (!more.length) continue;
      if (who.length === 1 && lead && named(who[0])) { more[0].second = true; shown = shown.filter((b) => !more.slice(1).includes(b)); continue; }
      shown = shown.filter((b) => !more.includes(b));
      if (who.length < 2) { note("дружба", "у героя нет имени и ника – бэку нужен username"); continue; }
      const seen = (id) => (P[id]?.photo ? 2 : 0) + (named(id) ? 1 : 0);
      const ts = Math.max(...more.map((b) => b.ts));
      shown.push({ kind: "pals", who: who.sort((a, b) => seen(b) - seen(a)), prio: 12, ts, day: more[0].day, isNew: more[0].isNew });
      note("дружбы секции", `${list.length} → личная карточка и сводка на ${who.length}`);
    }

    // ── 5. Новое сверху, дальше дни ────────────────────────────────────
    gridN = 0;
    // новое – по тем же правилам сетки, что и день (раунд 34: 43 непросмотренных крупно подряд – та же стена)
    const fresh = order(shown.filter((b) => b.isNew));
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
  const FORM = { gift: "card", friends: "card", pals: "card", bday: "card", trip: "card", guests: "card", meet: "map", home: "map", visit: "map", visits: "map",
    buy: "buy", together: "buy", vip: "buy", story: "story", checkin: "checkin", hex: "hex", rides: "rides", grid: "grid", answer: "answer", chat: "chat",
    news: "chat", mnew: "buy" };
  let gridN = 0;                                                    // зеркалим сетки через одну по всей ленте

  // ── Модули без фото (раунд 33, решение ui-designer) ──────────────────
  // Модулем становится почти любое событие дня; полным блоком – герой дня и то, что в плитку не влезает.
  // Формы: t – высокий 1 × 2, s – малый 1 × 1, w – полка 2 × 1
  const SHAPES = (b) => {
    switch (b.kind) {
      case "rides": return "sw";
      case "home": case "visit": case "together": case "vip": return "ts";
      case "buy": return b.items.length === 1 ? "ts" : "";
      case "friends": return b.others.length === 1 || b.second ? "s" : "ws";   // высокой дружбы нет: два лица не держат 310 pt
      case "pals": return "w";
      case "meet": return b.live ? "" : b.who.length >= 3 ? "w" : "s";        // идёт сейчас – всегда крупно; высокая – пустая карта
      case "trip": return b.land ? "" : "ts";                                 // с моделью города – всегда крупно
    }
    return "";
  };
  const isPal = (b) => b.kind === "friends" && b.others.length === 1;
  const has = (b, s) => SHAPES(b).includes(s);
  // семьи, которые не стоят рядом ни в одной сетке, ни в соседних блоках: фиолетовые дружбы и ночные карты встреч
  const famOf = (b) => (b.kind === "friends" || b.kind === "pals" ? "pal" : b.kind === "meet" ? "meet" : null);
  const fams = (b) => (b.kind === "grid" ? [...(b.tall || []), ...(b.small || []), ...(b.wide ? [b.wide] : [])].map((x) => famOf(x.b)) : [famOf(b)]).filter(Boolean);
  const clash = (a, b) => !!a && !!b && fams(a).some((f) => fams(b).includes(f));
  const ROWS = { stack: 2, duo: 2, quad: 2, roof: 2, chess: 3, shelf: 3, pair: 1, bar: 1 };
  const byW = (a, b) => b.prio - a.prio || b.ts - a.ts;

  function order(list, grids = true) {
    let rest = [...list].sort(byW);
    const take = (x) => { rest = rest.filter((y) => y !== x); return x; };
    const grid = (tpl, slots) => {
      const all = [...(slots.tall || []), ...(slots.small || []), ...(slots.wide ? [slots.wide] : [])].map((x) => x.b);
      rest.push({ kind: "grid", tpl, ...slots, prio: Math.max(...all.map((x) => x.prio)), ts: Math.max(...all.map((x) => x.ts)), isNew: all.some((x) => x.isNew) });
    };
    let hero = null;
    if (grids) {
      // герой дня – самый тяжёлый блок, если он умеет быть плиткой (иначе он и так крупный). Пара-дружба героем не бывает
      // встреча, которая идёт сейчас, – сама герой: её ещё можно застать
      const lv = rest.find((b) => b.kind === "meet" && b.live);
      if (lv) hero = take(lv);
      else if (rest[0] && SHAPES(rest[0]) && !isPal(rest[0]) && rest[0].kind !== "pals") hero = take(rest[0]);
      const singles = () => rest.filter((b) => b.kind === "checkin");
      const story2 = () => rest.find((b) => b.kind === "story" && b.shots.length === 2);
      // модули для сеток с фото: заезд, домой, в гостях, vip, одиночные покупки и «вместе» от лёгкой к тяжёлой,
      // дальше поездки, встречи, серии и пары дружб. Ответ на вопрос – только высокий слот рядом с одним фото
      const OLD = ["rides", "home", "visit", "vip"];
      const mods = () => [...OLD.flatMap((k) => rest.filter((b) => b.kind === k)),
        ...rest.filter((b) => (b.kind === "buy" && b.items.length === 1) || b.kind === "together").sort((a, b) => a.prio - b.prio),
        ...rest.filter((b) => !OLD.includes(b.kind) && b.kind !== "buy" && b.kind !== "together" && SHAPES(b) && !isPal(b)),
        ...rest.filter(isPal)].filter((b) => has(b, "s"));
      const two = (m) => { const b = m.slice(1).find((x) => !clash(m[0], x)); return b ? [m[0], b] : []; };
      const answer = () => rest.find((b) => b.kind === "answer");
      for (;;) {
        const st = story2(), one = singles();
        let photos = null;
        if (st) photos = [{ b: take(st), shot: 0 }, { b: st, shot: 1 }];
        else if (one.length >= 2) photos = [{ b: take(one[0]) }, { b: take(one[1]) }];
        if (photos) {
          const m = two(mods()), w = rest.find((b) => has(b, "w"));
          if (m.length) grid("chess", { tall: photos, small: m.map((b) => ({ b: take(b) })) });
          else if (w) grid("shelf", { tall: photos, wide: { b: take(w) } });
          else grid("duo", { tall: photos });
          continue;
        }
        if (one.length === 1) {
          const ph = { b: take(one[0]) }, m = two(mods()), t = mods().find((b) => has(b, "t")), ans = answer();
          if (ans) grid("duo", { tall: [ph, { b: take(ans) }] });
          else if (m.length) grid("stack", { tall: [ph], small: m.map((b) => ({ b: take(b) })) });
          else if (t) grid("duo", { tall: [ph, { b: take(t) }] });
          else rest.push(ph.b);                                     // пары нет – соло (рисует рендер)
          break;
        }
        break;
      }
      // без фото (раунд 36): полки W – личная дружба, сводка дружб, встреча от трёх; остальные – малые S. Нечётная малая
      // становится высокой (столбик) или полкой, а не дырой в сетке
      let M = rest.filter((b) => b.kind !== "grid" && SHAPES(b)).sort(byW);
      const shelf = (b) => b.kind === "pals" || (b.kind === "friends" && b.others.length > 1 && has(b, "w")) || (b.kind === "meet" && has(b, "w"));
      const W = M.filter(shelf), S = M.filter((b) => !shelf(b));
      const cut = (x) => S.splice(S.indexOf(x), 1)[0];
      // пара малых: из разных семей, если есть из чего выбрать; две дружбы или две встречи рядом не стоят
      const couple = () => { const a = S.shift(); return [a, cut(S.find((b) => !clash(a, b) && base(a) !== base(b)) || S.find((b) => !clash(a, b)) || S[0])]; };
      if (S.length % 2) {
        const tall = S.length > 1 && S.find((b) => has(b, "t")), bar = S.find((b) => has(b, "w"));
        if (tall) { cut(tall); grid("stack", { tall: [{ b: take(tall) }], small: couple().map((b) => ({ b: take(b) })) }); }
        else if (bar) W.push(cut(bar));
        else S.shift();                                             // одна малая без пары – полным блоком
      }
      const twos = [];
      while (S.length) twos.push(couple());
      for (const w of W) {
        const k = twos.findIndex((p) => !p.some((b) => clash(w, b)));
        const p = k < 0 ? null : twos.splice(k, 1)[0];
        if (p) grid("roof", { wide: { b: take(w) }, small: p.map((b) => ({ b: take(b) })) });
        else grid("bar", { wide: { b: take(w) } });
      }
      while (twos.length) {
        const p = twos.shift(), k = twos.findIndex((q) => !q.some((x) => p.some((y) => clash(x, y))));
        const all = k < 0 ? p : [...p, ...twos.splice(k, 1)[0]];
        grid(all.length === 4 ? "quad" : "pair", { small: all.map((b) => ({ b: take(b) })) });
      }
    }
    rest.sort(byW);
    // форма, которой больше, чем всех остальных вместе, берётся первой – иначе день кончится двумя одинаковыми подряд
    const pick = (all, prev) => {
      const free = all.filter((b) => !clash(prev, b)), pool = free.length ? free : all;      // сперва то, что не повторяет соседа
      const cnt = {};
      pool.forEach((b) => (cnt[base(b)] = (cnt[base(b)] || 0) + 1));
      const crowd = Object.keys(cnt).find((k) => cnt[k] > pool.length - cnt[k] && (!prev || k !== base(prev)));
      const i = crowd ? pool.findIndex((b) => base(b) === crowd) : pool.findIndex((b) => !prev || base(b) !== base(prev));
      return all.splice(all.indexOf(pool[i < 0 ? 0 : i]), 1)[0];
    };
    const next = (G, prev) => G.splice(Math.max(0, G.findIndex((b) => !clash(prev, b))), 1)[0];
    const out = hero ? [hero] : [];
    if (!grids) while (rest.length) out.push(pick(rest, out[out.length - 1]));
    else {
      // ритм дня: герой, дальше сетка и полный блок по очереди; два полных подряд – только когда сеток не осталось
      const G = rest.filter((b) => b.kind === "grid"), F = rest.filter((b) => b.kind !== "grid");
      while (G.length || F.length) {
        const prev = out[out.length - 1];
        if (!G.length) out.push(pick(F, prev));
        else if (!F.length || (prev && prev.kind !== "grid")) out.push(next(G, prev));
        else if (!prev) out.push(G[0].prio >= F[0].prio ? G.shift() : pick(F, prev));
        else out.push(pick(F, prev));
      }
    }
    // встреча, которая идёт сейчас, – первой: это единственное событие, которое ещё можно застать
    const live = out.filter((b) => b.kind === "meet" && b.live);
    const res = place([...live, ...out.filter((b) => !live.includes(b))]);
    // соседние сетки срастаются в мозаику (зазор 8 вместо 48), не выше 4 рядов; зеркало – через одну в порядке показа
    let rows = 0;
    res.forEach((b, i) => {
      if (b.kind !== "grid") { rows = 0; return; }
      b.flip = gridN++ % 2 === 1;
      b.join = res[i - 1]?.kind === "grid" && !clash(res[i - 1], b) && rows + ROWS[b.tpl] <= 4;
      rows = b.join ? rows + ROWS[b.tpl] : ROWS[b.tpl];
    });
    return res;
  }

  // news и market_new стоят не по весу бэка (19 и 20 задавили бы друзей): новость – вторым блоком, новинки маркета –
  // после третьего (или последними); следующие такие же – через три блока. Рядом с блоком той же семьи не встают
  // (новость – не рядом с чатом, новинки – не рядом с покупкой), между новостью и новинками – хотя бы один блок друзей
  const SERVICE = ["news", "mnew"];
  function place(out) {
    const res = out.filter((b) => !SERVICE.includes(b.kind));
    if (!res.length) return [...out.filter((b) => b.kind === "news"), ...out.filter((b) => b.kind === "mnew")];
    const put = (b, at) => {
      for (let i = Math.min(at, res.length); i <= res.length; i++)
        if ((!res[i - 1] || base(res[i - 1]) !== base(b)) && (!res[i] || base(res[i]) !== base(b))) return res.splice(i, 0, b);
      res.push(b);
    };
    out.filter((b) => b.kind === "mnew").forEach((b, i) => put(b, 3 + i * 4));
    out.filter((b) => b.kind === "news").forEach((b, i) => put(b, res.length < 3 ? 0 : 1 + i * 4));
    return res;
  }
  const base = (b) => FORM[b.kind] || b.kind;

  // ── Утилиты ──────────────────────────────────────────────────────────
  const KIND = { gift: "подарок", together: "покупка", buy: "покупка", friends: "дружба", pals: "дружбы", story: "чекины", checkin: "чекин", hex: "гексы", rides: "разгоны",
    bday: "день рождения", trip: "поездка", meet: "встреча", visit: "в гостях", visits: "в гостях", home: "домой", answer: "ответ", vip: "blink vip", chat: "чат школы", guests: "гости профиля",
    news: "blink news", mnew: "новинки маркета" };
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

  window.FeedRules = { build, RIDE, KIND, FORM, TRIP, MEET, FRIENDS };
})();
