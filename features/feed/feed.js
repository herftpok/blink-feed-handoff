/*
 * Лента, третий круг. Вход на карте (лицо из свежего события и звезда с числом новых) → экран на весь рост.
 * Событие с картинкой – карточка-пост: шапка (кто, когда, что) → сцена → подвал с действием.
 * Личное уведомление без картинки – строка на чёрном. Карусели – «гексы друзей», «хотят в друзья», «возможные».
 * Соседние модули всегда разной формы и с разной сценой (правило 33 – в чтении «пост = ячейка списка»).
 * Разгон – мини-повтор из «где я был» (feed-ride.js), покупка – сцена по типу товара, как на экране
 * товара в редизайне маркета (хвост на пине, стикер броском, наклейка в профиле, стиль карты).
 * Адрес: ?state=map|feed|one|few|empty &new= &vip=1 &meet=1|2|5 &chat=6|12|120 &long=1 &nophoto=1
 *        &live=1 &hex=1|3|soon &buy=tail|sticker|gift|style &req=1|3 &checkin=1|3 &speed=96|147 &still=1
 */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const A = "../../assets";
  const Q = new URLSearchParams(location.search);

  const esc = (v) =>
    String(v).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const plural = (n, f) => {
    const a = Math.abs(n) % 100, b = a % 10;
    return a > 10 && a < 20 ? f[2] : b > 1 && b < 5 ? f[1] : b === 1 ? f[0] : f[2];
  };
  const NB = " ";

  // Люди – пак avatars/; n – номер файла people/*-n.webp
  const PEOPLE = {
    // f – женский род в глаголах («купила»); пол – из профиля, без него приложение берёт форму без рода
    sonya: { name: "sonya", n: 4, f: true },
    timur: { name: "timur", n: 2 },
    natashka: { name: "natashka", n: 1, f: true },
    lyova: { name: "lyova", n: 3 },
    vasya: { name: "vasya", n: 5 },
  };
  const LONG = "aleksandrovich_the_great";
  // журнал пишет имена по-русски, а не ники (решение пользователя 10.12)
  const RU = { sonya: "соня", timur: "тимур", natashka: "наташка", lyova: "лёва", vasya: "вася" };
  const LONG_RU = "константин константинопольский";
  // падежи пяти имён стенда: «в гостях у наташки», «подарила тимуру». Откуда формы в продукте – решает команда
  const GEN = { sonya: "сони", timur: "тимура", natashka: "наташки", lyova: "лёвы", vasya: "васи" };
  const DAT = { sonya: "соне", timur: "тимуру", natashka: "наташке", lyova: "лёве", vasya: "васе" };
  const gen = (id) => (S.view === "b" && !(S.long && id === "lyova") ? GEN[id] : nick(id));
  const dat = (id) => (S.view === "b" && !(S.long && id === "lyova") ? DAT[id] : nick(id));

  const S = {
    view: "a", fill: "full", fresh: 3, meet: 2, chat: 12, hex: "1", buy: "tail", req: 1, checkin: 3, speed: 147,
    vip: false, live: false, long: false, nophoto: false, still: false,
    added: new Set(), liked: new Set(), react: {}, open: false,
  };
  const KEYS = { view: "view", state: "fill", new: "fresh", meet: "meet", chat: "chat", hex: "hex", buy: "buy", req: "req", checkin: "checkin", speed: "speed" };
  for (const [q, k] of Object.entries(KEYS)) {
    const v = Q.get(q);
    if (v == null) continue;
    S[k] = typeof S[k] === "number" ? Number(v) : v;
  }
  if (["map", "feed"].includes(S.fill)) S.fill = "full";
  for (const k of ["vip", "live", "long", "nophoto", "still"]) if (Q.get(k) === "1") S[k] = true;
  // ?solo=1 – лента уже открыта и карты под ней нет (ссылка для показа): без «назад» и без въезда
  const SOLO = Q.get("solo") === "1";

  const nick = (id) => (id === "me" ? "ты" : S.long && id === "lyova" ? (S.view === "b" ? LONG_RU : LONG) : S.view === "b" ? RU[id] : PEOPLE[id].name);
  const photo = (id, kind = "photo") =>
    id === "me" ? `${A}/people/me-cutout.webp` : S.nophoto ? null : `${A}/people/${kind}-${PEOPLE[id].n}.webp`;
  const face = (id, cls) => {
    const src = photo(id);
    return src
      ? `<img class="${cls}" src="${src}" alt="">`
      : `<span class="${cls} feed__initial" aria-hidden="true">${esc(nick(id)[0])}</span>`;
  };
  const pin = (id, size, o = {}) =>
    window.BlinkPin.markup({ name: nick(id), photo: photo(id, "live"), size, tag: "span", assets: A, ...o });

  // ── Данные ленты ────────────────────────────────────────────────────
  // Названия мест и подписи гексов демонстрационные: откуда их берёт приложение, в задаче нет.
  // Товары – из каталога редизайна маркета (features/market-hub/market-hub.js → ITEMS)
  const BUYS = {
    tail: { who: "sonya", id: "fire", kind: "хвост", acc: "хвост", name: "огонь", price: 500, tail: "tails/rocket.webp" },
    sticker: { who: "lyova", id: "chihuahua", kind: "стикер", acc: "стикер", name: "чихуахуа", price: 5, art: "market-hub/clear/stickers/chihuahua.webp" },
    gift: { who: "natashka", id: "crown", kind: "наклейка", acc: "наклейку", name: "корона", price: 50, art: "market-hub/clear/gifts/crown.webp", extra: " в профиль" },
    style: { who: "vasya", id: "minecraft", kind: "стиль карты", acc: "стиль карты", name: "майнкрафт", price: 3000, style: "minecraft" },
  };
  const HEXES = [
    { who: "sonya", count: 7, timer: "35:21:05", caption: "сегодня собираемся у меня на районе", likes: 158, views: "2.4k", mx: "40%", my: "40%" },
    { who: "lyova", count: 4, timer: "12:40:18", caption: "ищу, с кем погонять в футбол после школы", likes: 37, views: "612", mx: "70%", my: "60%" },
    { who: "natashka", count: 9, timer: "47:05:51", caption: "кто тоже живёт здесь – пишите", likes: 211, views: "3.1k", mx: "20%", my: "70%" },
  ];
  const CHECKINS = ["fountain-roses", "pond-boats", "rink-night"];
  const REACTIONS = ["fire", "thumbs-up", "eyes", "shit"];
  const MEET_PEOPLE = ["lyova", "sonya", "timur", "natashka", "vasya"];

  // Порядок на стенде; первые S.fresh – новые. old – «раньше»: в А парами, в Б – последней парой
  function modules() {
    const m = [];
    if (S.live) m.push({ type: "meet", id: "meet-live", live: true, who: S.meet === 1 ? ["lyova"] : MEET_PEOPLE.slice(0, S.meet), place: "на чистых прудах", spot: "чистые пруды" });
    m.push({ type: "speed", id: "speed", who: "timur", speed: S.speed, time: "5 мин" });
    m.push({ type: "buy", id: "buy", ...(BUYS[S.buy] || BUYS.tail), time: "10 мин" });
    m.push(S.req >= 2 ? { type: "requests", time: "1 ч" } : { type: "request", who: "vasya", time: "1 ч" });
    if (!S.live) m.push({ type: "meet", id: "meet", who: S.meet === 1 ? ["lyova"] : MEET_PEOPLE.slice(0, S.meet), place: "в парке горького", spot: "парк горького", time: "3 ч" });
    m.push({ type: "chat", time: "1 ч" });
    m.push(S.hex === "3" ? { type: "hexes", time: "1 ч" } : { type: "hex", id: "hex", ...HEXES[0], soon: S.hex === "soon", time: "2 ч" });
    m.push({ type: "answer", who: "timur", time: "5 ч" });
    m.push({ type: "checkin", id: "checkin", who: "natashka", n: S.checkin, time: "2 ч" });
    m.push({ type: "guests", time: "6 ч" });
    // события журнала (раунд 9): только в виде Б. Расстояние, минуты и дни – демо-значения стенда
    if (S.view === "b") {
      m.push({ type: "trip", id: "trip", who: "sonya", city: "в казани", land: "kazan-tower", km: 720, time: "4 ч" });
      m.push({ type: "bday", id: "bday", who: "natashka", time: "сегодня" });
      m.push({ type: "visit", id: "visit", who: "timur", host: "natashka", minutes: 40, time: "3 ч" });
      m.push({ type: "friends", id: "friends", who: ["lyova", "sonya"], time: "5 ч" });
      m.push({ type: "gifthome", id: "gifthome", gift: { who: "sonya", to: "timur", kind: "наклейку", name: "корона", art: "gifts/crown", time: "2 ч" }, home: { who: "lyova", days: 2, minutes: 12, time: "6 ч" } });
      m.push({ type: "vip", id: "vip", who: "vasya", time: "7 ч" });
    }
    m.push({ type: "old", time: "вчера" });

    const head = S.live ? 1 : 0;
    const list = S.fill === "one" ? m.slice(0, head + 1) : S.fill === "few" ? m.slice(0, head + 3) : S.fill === "empty" ? [] : m;
    let left = S.fresh;
    return list.map((x) => (x.live || x.type === "old" ? x : { ...x, isNew: left-- > 0 }));
  }

  // ── Тексты: ник, действие по роду, время в конце ────────────────────
  const g = (id, m, f) => (PEOPLE[id]?.f ? f : m);
  const ago = (t) => (/^\d+ (мин|ч)$/.test(t) ? `${t.replace(" ", NB)} назад` : t);
  const nickTag = (id) => `<span class="feed-nick">${esc(nick(id))}</span>`;
  const timeTag = (x) =>
    x.live ? `<span class="feed-time feed-time--live"><span class="live-dot" aria-hidden="true"></span>сейчас</span>`
      : `<span class="feed-time${x.isNew ? " is-new" : ""}">${ago(x.time)}</span>`;
  const people = (ids) => {
    const n = ids.length;
    if (n === 1) return nickTag(ids[0]);
    if (n === 2) return `${nickTag(ids[0])} и ${nickTag(ids[1])}`;
    if (n === 3) return `${nickTag(ids[0])}, ${nickTag(ids[1])} и ${nickTag(ids[2])}`;
    const rest = n - 2;
    return `${nickTag(ids[0])}, ${nickTag(ids[1])} и ещё ${rest}${NB}${plural(rest, ["друг", "друга", "друзей"])}`;
  };
  const strip = (html) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

  // фраза события – HTML (ники жирным) без времени; aria – та же фраза текстом
  function phrase(x) {
    switch (x.type) {
      case "speed":
        return x.speed > 120 ? `за ${nickTag(x.who)} гнался патруль` : `${nickTag(x.who)} ${g(x.who, "разогнался", "разогналась")} до ${x.speed}${NB}км/ч`;
      case "buy":
        return `${nickTag(x.who)} ${g(x.who, "купил", "купила")} ${x.acc} «${x.name}»${x.extra || ""}`;
      case "meet":
        if (x.who.length === 1) return x.live ? `вы с ${nickTag(x.who[0])} сейчас вместе ${x.place}` : `вы с ${nickTag(x.who[0])} встретились ${x.place}`;
        return x.live ? `${people(x.who)} сейчас вместе ${x.place}` : `${people(x.who)} встретились ${x.place}`;
      case "chat": {
        const n = S.chat;
        return `в чате школы № 564 ${n} ${plural(n, ["новое сообщение", "новых сообщения", "новых сообщений"])}`;
      }
      case "hex":
        return x.soon ? `у ${nickTag(x.who)} аренда гекса закончится через 59:12`
          : `${nickTag(x.who)} ${g(x.who, "купил", "купила")} ${x.count} ${plural(x.count, ["гекс", "гекса", "гексов"])} на карте`;
      case "answer":
        return `${nickTag(x.who)} ${g(x.who, "ответил", "ответила")} на твой вопрос`;
      case "checkin":
        return x.n >= 2 ? `${nickTag(x.who)} ${g(x.who, "выложил", "выложила")} ${x.n} ${plural(x.n, ["чекин", "чекина", "чекинов"])} из парка горького`
          : `${nickTag(x.who)} ${g(x.who, "отметился", "отметилась")} в парке горького`;
      case "request":
        return `${nickTag(x.who)} хочет к тебе в друзья`;
      case "guests":
        return S.vip ? `${nickTag("vasya")} и ещё 2 смотрели твой профиль` : "3 человека смотрели твой профиль";
    }
    return "";
  }
  const line = (x) => `<p class="feed-post__text">${phrase(x)} ${timeTag(x)}</p>`;
  const label = (x) => strip(`${phrase(x)} ${x.live ? "сейчас" : ago(x.time)}`);

  // ── Мелкие части ────────────────────────────────────────────────────
  const avatar = (id, cls = "") => `<span class="avatar feed-post__avatar ${cls}">${face(id, "avatar__img")}</span>`;

  // ряд действий как в Threads: стикеры 24 без подложек, справа «написать» или «ответить»
  function actions(x, who, end = "write") {
    const n = S.react[x.id] || {};
    const tail = end === "reply"
      ? `<button class="feed-act feed-act--text pressable" type="button" data-write="${who}"><i class="icon icon--reply-checkin" aria-hidden="true"></i>ответить</button>`
      : `<button class="feed-act pressable" type="button" data-write="${who}" aria-label="написать: ${esc(nick(who))}"><i class="icon icon--chat" aria-hidden="true"></i></button>`;
    return `<div class="feed-actions"><span class="feed-actions__react" role="group" aria-label="реакция">${REACTIONS.map((r) => `
        <button class="feed-react pressable${n[r] ? " is-on" : ""}" type="button" data-react="${r}" data-card="${x.id}" aria-label="реакция ${r}${n[r] ? `, ${n[r]}` : ""}">
          <img src="${A}/stickers/${r}.webp" alt="">${n[r] > 1 ? `<span class="feed-react__count" aria-hidden="true">x${n[r]}</span>` : ""}
        </button>`).join("")}</span>${tail}</div>`;
  }

  const price = (x) => `<span class="feed-price"><img src="${A}/market/coin.png" alt="">${x.price.toLocaleString("ru-RU")}</span>`;
  const want = (x) => `<button class="feed-want pressable" type="button" data-go="market">${x.kind === "наклейка" ? "ХОЧУ ТАКУЮ" : "ХОЧУ ТАКОЙ"}</button>`;
  const addBtn = (id, cls = "") => {
    const done = S.added.has(id);
    return `<button class="button ${done ? "button--secondary" : "button--primary"} feed-add ${cls} pressable" type="button" data-add="${id}" aria-pressed="${done}">${done ? '<i class="icon icon--check" aria-label="заявка принята"></i>' : "добавить"}</button>`;
  };

  // ── Сцены ───────────────────────────────────────────────────────────
  // встреча: пины и пунктир в одной системе координат W×H; якорь пина – низ кадра по центру (.pin)
  const MEET_AT = {
    2: [[163, 136, 52, -150, 40], [227, 136, 52, 150, -20]],
    5: [[195, 160, 52, 0, 70], [128, 132, 36, -140, 30], [262, 132, 36, 140, 40], [160, 96, 20, -120, -60], [230, 96, 20, 130, -50]],
  };
  function meetScene(x, W = 390, H = 220) {
    const ids = x.who.length === 1 ? [x.who[0], "me"] : x.who;
    const at = (ids.length >= 5 ? MEET_AT[5] : MEET_AT[2]).slice(0, ids.length);
    const kx = W / 390, ky = H / 220;
    const pt = ([px, py, s, fx, fy]) => ({ x: px * kx, y: py * ky + (H > 220 ? (H - 220) / 2 - py * (ky - 1) : 0), s, fx, fy });
    const P = at.map(pt);
    const lines = P.map((q) => `<line x1="${q.x + q.fx}" y1="${q.y + q.fy}" x2="${q.x}" y2="${q.y}"/>`).join("");
    const pins = P.map((q, i) => {
      const id = ids[i];
      const markup = id === "me"
        ? window.BlinkPin.markup({ name: "ты", photo: `${A}/people/me-cutout.webp`, size: q.s, tag: "span", assets: A })
        : pin(id, q.s);
      return `<span class="feed-meet__pin" style="--x:${(q.x / W) * 100}%;--y:${q.y}px;--fx:${q.fx}px;--fy:${q.fy}px;--delay:${i * 0.08}s">${markup}</span>`;
    }).join("");
    return `<img class="feed-meet__map" src="${A}/map/map-hd.webp" alt="">
      ${x.live ? '<span class="feed-meet__glow" aria-hidden="true"></span>' : ""}
      <svg class="feed-meet__paths" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${pins}
      ${ids.length >= 5 ? `<span class="sticker-number feed-meet__count" aria-hidden="true">${ids.length}</span>` : ""}`;
  }

  // хвост – пин купившего в пути, хвост прикреплён к кадру (.mw-rider__wing из маркета)
  const rider = (b) => `<span class="mw-rider" aria-hidden="true">
      ${b.tail ? `<span class="mw-rider__wing"><img class="mw-rider__tail" src="${A}/${b.tail}" alt=""></span>` : ""}
      ${b.follower ? `<img class="mw-rider__follower" src="${A}/${b.follower}" alt="">` : ""}
      ${pin(b.who, 52, { state: "moving", speed: 34 })}
    </span>`;

  function buyScene(b) {
    if (b.tail || b.follower)
      return `<span class="feed-buy feed-buy--tail" data-scene>
        <img class="feed-buy__map" src="${A}/market/map-tail.webp" alt="">
        <span class="feed-buy__rider">${rider(b)}</span></span>`;
    if (b.style)
      return `<span class="feed-buy feed-buy--style" data-scene>
        <span class="feed-snap feed-snap--under"><img src="${A}/map-styles/standard-light-mid.webp" alt=""></span>
        <span class="feed-snap feed-snap--over"><img src="${A}/map-styles/${b.style}-mid.webp" alt="">
          <span class="feed-snap__pin">${pin(b.who, 52, { state: "staying", minutes: 12 })}</span></span></span>`;
    if (b.kind === "наклейка") {
      const slots = [[-104, -44], [-142, 22], [-104, 86], [104, 86], [142, 22]]
        .map(([sx, sy], k) => `<i class="feed-pf__slot icon icon--badge-star" style="--x:${sx};--y:${sy};--i:${k}" aria-hidden="true"></i>`).join("");
      return `<span class="feed-buy feed-buy--gift" data-scene><span class="feed-pf">
          ${slots}
          ${S.nophoto ? "" : `<img class="feed-pf__me" src="${A}/people/cutout-${PEOPLE[b.who].n}.webp" alt="">`}
          <img class="feed-pf__rim" src="${A}/friends/rim-offline.png" alt="">
          <span class="feed-pf__nick">${esc(nick(b.who))}</span>
          <img class="feed-pf__new" src="${A}/${b.art}" alt="">
        </span></span>`;
    }
    // стикер – серией летит в тебя на карте; сам товар наклеен на край окна
    return `<span class="feed-buy feed-buy--sticker" data-scene>
      <span class="feed-buy__window">
        <img class="feed-buy__map" src="${A}/market/map-tail.webp" alt="">
        <span class="feed-throw__pin">${window.BlinkPin.markup({ name: "ты", photo: `${A}/people/me-cutout.webp`, size: 52, state: "home", online: true, tag: "span", assets: A })}</span>
        ${[0, 1, 2, 3, 4].map((k) => `<img class="feed-throw__sticker" src="${A}/${b.art}" alt="" style="--k:${k}">`).join("")}
      </span>
      <img class="feed-buy__item" src="${A}/${b.art}" alt=""></span>`;
  }

  function hexCard(h, small, ro = false) {
    const word = plural(h.count, ["гекс", "гекса", "гексов"]);
    const liked = S.liked.has(h.who);
    return `<span class="hex-card${small ? " hex-card--small" : ""}">
      <span class="hex-card__inner" style="--map-x:${h.mx};--map-y:${h.my}">
        <img class="hex-card__map" src="${A}/map/map-hd.webp" alt="">
        <img class="hex-card__area" src="${A}/hex/area.webp" alt="">
        <span class="hex-card__title" aria-hidden="true">${h.count} ${word}</span>
        <span class="hex-card__timer" aria-hidden="true"><img class="hex-card__clock" src="${A}/hex/clock.png" alt="">${h.soon ? "59:12" : h.timer}</span>
        <span class="hex-card__caption" aria-hidden="true">${esc(h.caption)}</span>
      </span>
      ${ro ? "" : avatar(h.who, "hex-card__author")}
      <span class="hex-card__counters">
        ${ro ? `<span class="hex-card__counter" aria-label="${h.likes} лайков"><img src="${A}/hex/heart.webp" alt=""><span>${h.likes}</span></span>` : `<button class="hex-card__counter hex-card__like pressable${liked ? " is-on" : ""}" type="button" data-like="${h.who}" aria-pressed="${liked}" aria-label="лайк гексу ${esc(nick(h.who))}, ${h.likes + (liked ? 1 : 0)}">
          <img src="${A}/hex/heart.webp" alt=""><span data-count="${h.likes + (liked ? 1 : 0)}">${h.likes + (liked ? 1 : 0)}</span></button>`}
        <span class="hex-card__counter" aria-label="${h.views} просмотров"><img src="${A}/hex/eyes.webp" alt=""><span>${h.views}</span></span>
      </span>
    </span>`;
  }
  const hexHit = (h) => `<button class="feed-hex-hit" type="button" data-go="map" data-hex aria-label="гекс ${esc(nick(h.who))} на карте: ${h.count} ${plural(h.count, ["гекс", "гекса", "гексов"])}, аренда ещё ${h.soon ? "меньше часа" : `${parseInt(h.timer, 10)} ч`}"></button>`;

  function carousel(title, count, isNew, items, cls = "") {
    return `<section class="feed-carousel ${cls}" aria-label="${esc(title)}">
      <h3 class="section-title feed-carousel__head">${title}${count ? ` <span class="section-title__count feed-carousel__count${isNew ? " is-new" : ""}">${count}</span>` : ""}</h3>
      <div class="feed-carousel__track">${items}</div>
    </section>`;
  }

  // карточка «возможные» с экрана друзей (styles/screens/friends.css)
  function suggestion(id) {
    const done = S.added.has(id);
    return `<div class="suggestion"><div class="suggestion__card">
        <img class="suggestion__pattern" src="${A}/icons/star-pattern.svg" alt="">
        <span class="suggestion__name">${esc(nick(id))}</span>
        ${S.nophoto ? `<span class="suggestion__placeholder" aria-hidden="true"><span>${esc(nick(id))}</span></span>` : `<img class="suggestion__photo" src="${A}/people/cutout-${PEOPLE[id].n}.webp" alt="">`}
        <button class="button ${done ? "button--secondary" : "button--primary"} suggestion__action pressable" type="button" data-add="${id}" aria-pressed="${done}">${done ? '<i class="icon icon--check" aria-label="заявка принята"></i>' : "добавить"}</button>
      </div>
      <span class="suggestion__mutual"><span class="face-stack" aria-hidden="true">${["sonya", "timur", "natashka"].filter((p) => p !== id).map((p) => face(p, "face-stack__img")).join("")}</span>7 общих</span>
    </div>`;
  }

  const cutout = (id, size) => S.nophoto
    ? `<span class="feed-cutout feed-cutout--empty" style="--cutout-size:${size}px" aria-hidden="true"><span>${esc(nick(id))}</span></span>`
    : `<span class="cutout feed-cutout" style="--cutout-size:${size}px">
        <span class="cutout__person"><img class="cutout__img" src="${A}/people/cutout-${PEOPLE[id].n}.webp" alt=""></span>
        <img class="cutout__rim" src="${A}/friends/rim-offline.png" alt=""></span>`;

  // ── Вариант А: лента по Threads, у каждого типа свой силуэт ─────────
  const post = (x, cls, inner, attrs = "") => `<article class="feed-post feed-post--${cls}" data-id="${x.id || x.type}" data-post ${attrs}>${inner}</article>`;

  function moduleA(x) {
    switch (x.type) {
      case "speed":
        // F: тёмная сцена от края до края, текст поверх, затемнение сверху и снизу
        return post(x, "speed", `
          <button class="feed-ride-post pressable" type="button" data-go="map" data-scene aria-label="${esc(`${strip(phrase(x))}, ${x.speed} км/ч, ${ago(x.time)}`)}">
            <span class="feed-ride" data-ride="${x.speed}" data-who="${x.who}"></span>
            <span class="feed-ride-post__over">
              <span class="feed-ride-post__speed"><span data-ride-speed>${x.speed}</span><span class="feed-ride-post__unit">км/ч</span></span>
              <span class="feed-ride-post__who">${avatar(x.who)}<span class="feed-post__text ellipsis">${phrase(x)} ${timeTag(x)}</span></span>
            </span>
          </button>
          <div class="feed-post__pad">${actions(x, x.who)}</div>`);
      case "buy":
        return post(x, `buy feed-post--buy-${S.buy}`, `
          <div class="feed-post__grid">${avatar(x.who)}<div class="feed-post__body">${line(x)}</div></div>
          <button class="feed-post__media feed-post__media--${S.buy} pressable" type="button" data-go="market" aria-label="${esc(label(x))}">${buyScene(x)}</button>
          <div class="feed-post__grid feed-post__grid--foot"><span></span><div class="feed-post__foot">${price(x)}${want(x)}</div></div>`);
      case "request":
        return post(x, "request", `
          <span class="feed-spot feed-spot--pink" aria-hidden="true"></span>
          ${cutout(x.who, 112)}
          <h3 class="feed-request__title">${phrase(x)}</h3>
          <p class="feed-request__meta"><span class="face-stack" aria-hidden="true">${["sonya", "timur", "natashka"].map((p) => face(p, "face-stack__img")).join("")}</span>7 общих друзей<span class="feed-time feed-request__ago">${ago(x.time)}</span></p>
          ${addBtn(x.who, "feed-request__add")}`, S.added.has(x.who) ? 'data-done' : "");
      case "requests":
        return `<div class="feed-post feed-post--requests" data-post><span class="feed-spot feed-spot--pink feed-spot--corner" aria-hidden="true"></span>${carousel("хотят в друзья", 3, x.isNew, ["vasya", "natashka", "lyova"].map(suggestion).join(""))}</div>`;
      case "meet": {
        const ids = x.who;
        const faces = ids.length > 2
          ? `<span class="face-stack feed-post__stack" aria-hidden="true">${ids.slice(0, 3).map((p) => face(p, "face-stack__img")).join("")}</span>`
          : `<span class="feed-post__pair" aria-hidden="true">${face(ids[0], "feed-post__pair-img")}${ids[1] ? face(ids[1], "feed-post__pair-img") : `<img class="feed-post__pair-img" src="${A}/people/me-cutout.webp" alt="">`}</span>`;
        return post(x, `meet${x.live ? " feed-post--live" : ""}`, `
          <div class="feed-post__grid">${faces}<div class="feed-post__body">${line(x)}</div></div>
          <button class="feed-meet pressable" type="button" data-go="map" data-scene aria-label="${esc(label(x))}">${meetScene(x)}</button>
          <div class="feed-post__grid feed-post__grid--foot"><span></span>${actions(x, ids[0])}</div>`);
      }
      case "chat": {
        const n = S.chat > 99 ? "99+" : S.chat;
        return post(x, "chat", `
          <div class="feed-post__grid">
            <span class="feed-thread" aria-hidden="true"><img class="feed-thread__art" src="../gorky-park/art/school-chat.png" alt=""><span class="feed-thread__line"></span>
              <span class="face-stack">${["vasya", "sonya"].map((p) => face(p, "face-stack__img")).join("")}</span></span>
            <div class="feed-post__body">
              <div class="feed-chat__top">${line(x)}<span class="badge-star feed-chat__star"><i class="icon icon--badge-star" aria-hidden="true"></i><span class="badge-star__value">${n}</span></span></div>
              <p class="feed-chat__msg ellipsis">${nickTag("vasya")} кто делал домашку по химии</p>
              <p class="feed-chat__msg ellipsis">${nickTag("sonya")} я, но там половина неправильно</p>
              <button class="feed-act feed-act--text pressable" type="button" data-go="school"><i class="icon icon--reply-checkin" aria-hidden="true"></i>ответить</button>
            </div>
          </div>`);
      }
      case "hex":
        return post(x, "hex", `
          <div class="feed-hex" data-scene>${hexHit(x)}${hexCard(x)}</div>
          <p class="feed-post__text feed-post__under">${phrase(x)} ${timeTag(x)}</p>`, "data-hex");
      case "hexes":
        return `<div class="feed-post feed-post--hexes" data-post>${carousel("гексы друзей", HEXES.length, x.isNew,
          HEXES.map((h) => `<div class="feed-hex-tile">${hexHit(h)}${hexCard(h, true)}</div>`).join(""))}</div>`;
      case "answer":
        return post(x, "answer", `
          <div class="feed-post__grid">${avatar(x.who)}<div class="feed-post__body">${line(x)}
            <button class="feed-qa pressable" type="button" data-go="school" aria-label="${esc(label(x))}">
              <span class="feed-qa__q"><img class="feed-qa__sticker" src="${A}/stickers/question.webp" alt=""><span class="bubble bubble--out">кто в классе тебе нравится</span></span>
              <span class="feed-qa__a"><span class="bubble bubble--in">ну вообще я бы сказал, но вдруг ты увидишь</span></span>
            </button>
            <button class="feed-act feed-act--text pressable" type="button" data-go="school"><i class="icon icon--reply-checkin" aria-hidden="true"></i>ответить</button>
          </div></div>`);
      case "checkin": {
        const photos = (x.n >= 3 ? CHECKINS : x.n === 2 ? CHECKINS.slice(0, 2) : [x.img || CHECKINS[0]]);
        const media = x.n >= 3
          ? `<div class="feed-strip" data-scene>${photos.map((c, i) => `<button class="feed-strip__photo pressable" type="button" data-go="checkin" style="--delay:${i * 0.08}s" aria-label="чекин ${i + 1} из ${photos.length}"><img src="${A}/gorky-park/photos/${c}.webp" alt=""></button>`).join("")}</div>`
          : `<div class="feed-post__grid"><span></span><div class="feed-shots feed-shots--${photos.length}" data-scene>${photos.map((c, i) => `<button class="feed-shot pressable" type="button" data-go="checkin" style="--delay:${i * 0.08}s" aria-label="${esc(label(x))}"><img src="${A}/gorky-park/photos/${c}.webp" alt="">${i === 0 ? '<span class="feed-shot__place"><i class="icon icon--location" aria-hidden="true"></i>парк горького</span>' : ""}</button>`).join("")}</div></div>`;
        return post(x, "checkin", `
          <div class="feed-post__grid">${avatar(x.who)}<div class="feed-post__body">${line(x)}</div></div>
          ${media}
          <div class="feed-post__grid feed-post__grid--foot"><span></span>${actions(x, x.who, "reply")}</div>`);
      }
      case "guests": {
        const ids = ["vasya", "sonya", "lyova"];
        return post(x, "guests", `
          <span class="feed-spot feed-spot--theme" aria-hidden="true"></span>
          <button class="feed-guests pressable" type="button" data-go="guests" aria-label="${esc(label(x))}">
            <span class="feed-guests__stack${S.vip ? "" : " is-locked"}">${ids.map((p) => `<span class="feed-guests__img">${face(p, "feed-guests__photo")}</span>`).join("")}</span>
            ${S.vip ? "" : `<img class="feed-guests__vip" src="${A}/market-hub/chips/vip.png" alt="">`}
            <img class="feed-guests__eyes" src="${A}/stickers/eyes.webp" alt="">
            <span class="sticker-number feed-guests__plus" aria-hidden="true">+3</span>
          </button>
          <div class="feed-guests__body">${line(x)}${S.vip ? "" : '<button class="feed-want pressable" type="button" data-go="vip">УЗНАТЬ КТО</button>'}</div>`);
      }
      case "old":
        return `<section class="feed-post feed-post--old" data-post aria-label="раньше">
          <p class="caps-label feed-old__label">раньше</p>
          <div class="feed-old">
            <div class="feed-old__col">${oldTile("checkin")}${oldTile("meet")}</div>
            <div class="feed-old__col">${oldTile("speed")}${oldTile("hex")}</div>
          </div></section>`;
    }
    return "";
  }

  // «раньше»: плитки в две колонки, сцены стоят на финальном кадре
  function oldTile(kind) {
    if (kind === "checkin") {
      const x = { type: "checkin", who: "lyova", n: 1, time: "вчера" };
      return `<button class="feed-tile feed-tile--photo pressable" type="button" data-go="checkin"><span class="feed-tile__media"><img src="${A}/gorky-park/photos/pond-boats.webp" alt=""></span><span class="feed-tile__text">${phrase(x)} ${timeTag(x)}</span></button>`;
    }
    if (kind === "speed") {
      const x = { type: "speed", who: "natashka", speed: 96, time: "8.12" };
      return `<button class="feed-tile feed-tile--speed pressable" type="button" data-go="map"><span class="feed-tile__media"><span class="feed-ride" data-ride="96" data-who="natashka" data-loop></span><span class="feed-tile__num">96<span>км/ч</span></span></span><span class="feed-tile__text">${phrase(x)} ${timeTag(x)}</span></button>`;
    }
    if (kind === "hex") {
      const h = HEXES[2], x = { type: "hex", ...h, time: "вчера" };
      return `<button class="feed-tile feed-tile--hex pressable" type="button" data-go="map" data-hex><span class="feed-tile__media"><img class="feed-tile__map" src="${A}/map/map-hd.webp" alt=""><img class="feed-tile__area" src="${A}/hex/area.webp" alt=""></span><span class="feed-tile__text">${phrase(x)} ${timeTag(x)}</span></button>`;
    }
    const x = { type: "meet", who: ["natashka", "vasya"], place: "в кофейне", time: "вчера" };
    return `<button class="feed-tile feed-tile--meet pressable" type="button" data-go="map"><span class="feed-tile__media"><img src="${A}/map/map-hd.webp" alt="">
        <span class="feed-tile__pin" style="--x:42%">${pin("natashka", 36)}</span><span class="feed-tile__pin" style="--x:62%">${pin("vasya", 36)}</span></span>
      <span class="feed-tile__text">${phrase(x)} ${timeTag(x)}</span></button>`;
  }

  // ── Вариант Б: журнал – крупные заголовки, сквирклы, пары, стопки ──
  const caps = (t) => `<p class="mag__caps">${t}</p>`;
  const capsTime = (x) => (x.live ? "сейчас" : ago(x.time));

  // ── данные журнала ──
  // хвост в журнале – «медузы» (фигурка летит за пином, market-hub ITEMS.jelly); лента остаётся с «огнём»
  // хвост в журнале – живая вырезка из ролика упаковки (market/tails/bare-*.webp, анимированный WebP с прозрачностью):
  // у «кристалла» фигурка целиком в кадре, без обрезанных краёв
  const TAIL_B = { id: "crystal", name: "кристалл", price: 6, tail: null, follower: "market/tails/bare-crystal.webp" };
  // кнопка-действие внутри блока – средняя (40, r12, как «добавить» в карточках), стоит там, где её ищут:
  // в углу карты гекса, в карточке гостей под текстом, под чатом, под покупкой. На всю ширину – только «добавить» в заявке
  const cta = (go, text, cls = "") => `<button class="mag-act ${cls} pressable" type="button" data-go="${go}">${text}</button>`;
  const wantB = (x) => cta("market", x.kind === "наклейка" ? "хочу такую" : "хочу такой", "mag-act--under");
  // реплики чата школы – демонстрационные
  const CHAT = [["vasya", "кто делал домашку по химии"], ["sonya", "я, но там половина неправильно"], ["timur", "скиньте фотку расписания на завтра"],
    ["natashka", "физры не будет, физрук заболел"], ["lyova", "кто идёт после уроков в парк"], ["vasya", "я, только зарядку возьму"]];
  // вопрос из прототипа школ (~/Downloads/schools/src/data/questions.js → q6)
  const QA = { to: "timur", q: "у тебя можно списать матан, только честно", a: "можно, но беру пирожками", mine: false };
  // пины над меткой места: сдвиг x, подъём y, размер, наклон
  const MEET_ARC = {
    2: [[-28, 0, 52, -4], [28, 0, 52, 4]],
    5: [[-96, 10, 36, -6], [-50, 0, 52, -4], [0, -6, 52, 0], [50, 0, 52, 4], [96, 10, 36, 6]],
  };

  function chatRow([id, text], i) {
    return `<span class="mag-chat__row${i % 2 ? " mag-chat__row--shift" : ""}">${face(id, "mag-chat__face")}
      <span class="mag-chat__body"><span class="mag-chat__nick">${esc(nick(id))}</span><span class="bubble bubble--in mag-chat__bubble">${esc(text)}</span></span></span>`;
  }

  function moduleB(x) {
    switch (x.type) {
      case "request": {
        // живое фото – вырезка без фона (анимированный WebP с прозрачностью, build_feed_live) на свечении темы
        const live = S.nophoto
          ? cutout(x.who, 220)
          : `<span class="mag-request__live"><img class="mag-request__video" src="${A}/feed/${motion() ? "polina" : "polina-still"}.webp" alt=""></span>`;
        return `<article class="mag mag--request" data-post data-id="request">
          ${caps(capsTime(x))}
          <h3 class="mag__title"><span class="feed-nick">поля</span> хочет к тебе в друзья</h3>
          <span class="mag-request__hero">${live}</span>
          ${addBtn(x.who, "mag__cta")}
        </article>`;
      }
      case "requests":
        return `<div class="mag-block" data-post>${carousel("хотят в друзья", 3, x.isNew, ["vasya", "natashka", "lyova"].map(suggestion).join(""), "mag-carousel")}</div>`;
      case "speed":
        // разгон по кругу и без пламени: пламя – это хвост «огонь» из маркета, его timur не покупал
        return `<article class="mag mag--speed" data-post data-id="${x.id}">
          <button class="mag__scene pressable" type="button" data-go="map" data-scene aria-label="${esc(label(x))}"><span class="feed-ride" data-ride="${x.speed}" data-who="${x.who}" data-loop data-noflame></span></button>
          <span class="mag__over">${caps(capsTime(x))}<h3 class="mag__title">${esc(nick(x.who))} ${x.speed}${NB}км/ч</h3></span>
        </article>`;
      case "buy": {
        if (x.tail) x = { ...x, ...TAIL_B };
        const art = x.tail || x.follower
          ? `<span class="mag-buy__frame mag-buy__frame--map"><img class="feed-buy__map" src="${A}/market/map-tail.webp" alt=""><span class="feed-buy__rider">${rider(x)}</span></span>`
          : x.style
            ? `<span class="mag-buy__frame mag-buy__frame--map"><img class="feed-buy__map" src="${A}/map-styles/${x.style}-mid.webp" alt=""><span class="feed-snap__pin">${pin(x.who, 52, { state: "staying", minutes: 12 })}</span></span>`
            : `<span class="feed-spot feed-spot--market" aria-hidden="true"></span><img class="mag-buy__item" src="${A}/${x.art}" alt="">`;
        return `<article class="mag-block mag-buy" data-post data-id="buy">
          <button class="mag-buy__art pressable" type="button" data-go="market" data-scene aria-label="${esc(`${label(x)}, ${x.price.toLocaleString("ru-RU")} ${plural(x.price, ["блинкоин", "блинкоина", "блинкоинов"])}`)}">${art}</button>
          ${caps(capsTime(x))}
          <h3 class="mag__mid">${phrase(x)}</h3>
          ${wantB(x)}
        </article>`;
      }
      case "meet": {
        const ids = x.who.length === 1 ? [x.who[0], "me"] : x.who;
        const arc = (ids.length >= 5 ? MEET_ARC[5] : MEET_ARC[2]).slice(0, ids.length);
        const pins = arc.map(([dx, dy, size, r], i) => {
          const id = ids[i];
          const markup = id === "me"
            ? window.BlinkPin.markup({ name: "ты", photo: `${A}/people/me-cutout.webp`, size, tag: "span", assets: A })
            : pin(id, size);
          return `<span class="mag-meet__pin" style="--dx:${dx}px;--dy:${dy}px;--r:${r}deg;--i:${i}">${markup}</span>`;
        }).join("");
        const who = x.who.length === 1 ? `вы с ${esc(nick(x.who[0]))}`
          : x.who.length === 2 ? `${esc(nick(x.who[0]))} и ${esc(nick(x.who[1]))}`
          : `${x.who.length} ${plural(x.who.length, ["друг", "друга", "друзей"])}`;
        return `<article class="mag mag--meet" data-post data-id="${x.id}">
          <button class="mag__scene mag-meet pressable" type="button" data-go="map" data-scene aria-label="${esc(label(x))}">
            <img class="mag-meet__map" src="${A}/map/map-hd.webp" alt="">
            <span class="mag-meet__spot">
              <span class="mag-meet__ring" aria-hidden="true"></span>
              ${pins}
            </span>
          </button>
          <span class="mag__over">${caps(capsTime(x))}<h3 class="mag__sticker-title">${who} вместе</h3></span>
        </article>`;
      }
      case "chat": {
        const rows = [...CHAT, ...CHAT.slice(0, 3)].map(chatRow).join("");
        return `<article class="mag-block mag-chat" data-post data-id="chat">
          <button class="mag-chat__btn pressable" type="button" data-go="school" data-scene aria-label="${esc(label(x))}">
            ${caps("чат школы № 564")}
            <span class="mag__title">${S.chat} ${plural(S.chat, ["новое сообщение", "новых сообщения", "новых сообщений"])}</span>
            <span class="mag-chat__window"><span class="mag-chat__list">${rows}</span></span>
          </button>
          ${cta("school", "перейти в школу", "mag-act--under")}</article>`;
      }
      case "hex":
        return `<article class="mag-block mag-hex" data-post data-id="hex" data-hex>
          <div class="mag-hex__head">${avatar(x.who, "mag-hex__author")}<span class="mag-hex__text"><h3 class="mag-hex__title">${phrase(x)}</h3><span class="mag-hex__time">${capsTime(x)}</span></span></div>
          <div class="feed-hex" data-scene>${hexHit(x)}${hexCard(x, false, true)}${cta("hex-shop", "купить гексы", "mag-act--corner")}</div></article>`;
      case "hexes":
        return `<div class="mag-block" data-post>${carousel("гексы друзей", HEXES.length, x.isNew, HEXES.map((h) => `<div class="feed-hex-tile">${hexHit(h)}${hexCard(h, true, true)}</div>`).join(""), "mag-carousel")}</div>`;
      case "answer":
        return "";                                       // в Б ответ – в паре с чекином
      case "checkin": {
        const ans = { type: "answer", who: QA.to, time: "5 ч" };
        const n = Math.max(1, x.n);
        return `<section class="mag-pair" data-post>
          <span class="mag-photo-wrap">
            <button class="mag-photo pressable" type="button" data-go="checkin" data-scene aria-label="${esc(label(x))}">
              <img src="${A}/gorky-park/photos/${CHECKINS[0]}.webp" alt="">
              <span class="mag-photo__text">${caps("чекин")}<span class="mag-photo__title">${esc(nick(x.who))} в парке горького</span></span>
            </button>
            ${avatar(x.who, "mag-photo__author")}
          </span>
          <button class="mag-notes pressable" type="button" data-go="school" aria-label="${esc(`${strip(phrase(ans))}: ${QA.q} – ${QA.a}`)}">
            <span class="mag-notes__stack">
              <span class="mag-note mag-note--q"><span class="mag-note__to">${esc(nick(QA.to))},</span> ${esc(QA.q)}</span>
              <span class="mag-note mag-note--a"><span class="mag-note__who">${face(QA.to, "mag-note__face")}${esc(nick(QA.to))}</span>${esc(QA.a)}</span>
              <img class="mag-notes__sticker" src="${A}/stickers/question.webp" alt="">
            </span>
            <span class="mag-notes__title">${nickTag(QA.to)} ${g(QA.to, "ответил", "ответила")} на ${QA.mine ? "твой вопрос" : "вопрос"}</span>
          </button>
        </section>`;
      }
      case "guests": {
        // по экрану «смотри гостей» (скрин пользователя): тёмная карточка, крупные размытые вырезки гостей,
        // глаза в углу, заголовок и строка внизу; вся карточка ведёт в blink vip. С vip лица чёткие
        const ids = ["natashka", "vasya", "sonya"];
        const people = ids.map((id, i) => `<img class="mag-guests__person" src="${A}/people/cutout-${PEOPLE[id].n}.webp" alt="" style="--i:${i}">`).join("");
        return `<article class="mag-block mag-guests${S.vip ? " is-open" : ""}" data-post data-id="guests">
          <${S.vip ? `button class="mag-guests__card pressable" type="button" data-go="guests" aria-label="${esc(strip(phrase(x)))}"` : 'div class="mag-guests__card"'}>
            <span class="mag-guests__people" aria-hidden="true">${people}</span>
            <img class="mag-guests__eyes" src="${A}/stickers/eyes.webp" alt="">
            <span class="mag-guests__text">
              <span class="mag-guests__title">${phrase(x)}</span>
              <span class="mag-guests__sub">${S.vip ? "вася, наташка и соня заглядывали в профиль" : "узнай, кто заглядывал в профиль или тапал по пину на карте"}</span>
              ${S.vip ? "" : cta("vip", "узнать кто", "mag-act--in")}
            </span>
          </${S.vip ? "button" : "div"}>
        </article>`;
      }
      case "trip": {
        // карточка на цвете суши карты: город – его 3D-достопримечательность с карты Blink (Blink Landmarks),
        // справа в трети; пин друга у подножия; текст в левом верхнем углу (раунд 10)
        const title = `${esc(nick(x.who))} ${x.city}`;
        return `<article class="mag-block mag-trip" data-post data-id="trip">
          <button class="mag-trip__card pressable" type="button" data-go="map" data-scene aria-label="${esc(`${title}, ${x.km} км от дома`)}">
            <img class="mag-trip__land" src="${A}/landmarks/${x.land}.webp" alt="">
            <span class="mag-trip__pin">${pin(x.who, 52, { state: "staying" })}</span>
            <span class="mag-trip__text">
              ${caps(capsTime(x))}
              <span class="mag__title mag-trip__title">${esc(nick(x.who))}<br>${x.city}</span>
              <span class="mag-trip__km">${x.km}${NB}км от дома</span>
            </span>
          </button>
        </article>`;
      }
      case "bday":
        // белый сквиркл: фото внутри с полем 20 (радиус 56 − 20 = 36), имя и тёмная «подарить» справа
        return `<article class="mag-block mag-bday" data-post data-id="bday">
          <div class="mag-bday__card">
            <span class="mag-bday__art" aria-hidden="true">
              <span class="mag-bday__photo">${S.nophoto ? face(x.who, "mag-tile__face") : `<img class="mag-bday__cutout" src="${A}/people/cutout-${PEOPLE[x.who].n}.webp" alt="">`}</span>
              <img class="mag-bday__gift" src="${A}/market/gift.webp" alt="">
            </span>
            <span class="mag-bday__text">
              ${caps("день рождения")}
              <h3 class="mag-bday__name">${esc(nick(x.who))}</h3>
              ${cta("market", "подарить", "mag-act--bday")}
            </span>
          </div>
        </article>`;
      case "visit": {
        // карточка-карта с чётким краем: хозяйка – пином «дома» (домик у кадра), гость стоит перед ней.
        // пины в правой нижней трети, текст – стикер-текстом в левой верхней
        const text = `${nickTag(x.who)} в гостях<br>у ${esc(gen(x.host))}`;
        return `<article class="mag-block mag-visit" data-post data-id="visit">
          <button class="mag-visit__card pressable" type="button" data-go="map" data-scene aria-label="${esc(strip(text))}">
            <img class="mag-visit__tiles" src="${A}/map/map-hd.webp" alt="">
            <span class="mag-visit__host">${pin(x.host, 52, { state: "home" })}</span>
            <span class="mag-visit__guest">${pin(x.who, 52, { state: "staying", minutes: x.minutes })}</span>
            <span class="mag-visit__text">${caps(capsTime(x))}<span class="mag__sticker-title mag-visit__title">${text}</span></span>
          </button>
        </article>`;
      }
      case "friends": {
        // розовая карточка (роль «заявки»: дружба – принятая заявка). Два фото склеены в одну наклейку
        // с общей белой обводкой, на стыке – галочка, как у кнопки «добавлен»
        const [a, b] = x.who;
        return `<article class="mag-block mag-friends" data-post data-id="friends">
          <div class="mag-friends__card">
            <span class="mag-friends__pair" aria-hidden="true">
              <span class="mag-friends__photo mag-friends__photo--a">${face(a, "mag-tile__face")}</span>
              <span class="mag-friends__photo mag-friends__photo--b">${face(b, "mag-tile__face")}</span>
            </span>
            <span class="mag-friends__check" aria-hidden="true"><i class="icon icon--check"></i></span>
            ${caps(capsTime(x))}
            <h3 class="mag-friends__title">${nickTag(a)} и ${nickTag(b)}<br>теперь друзья</h3>
          </div>
        </article>`;
      }
      case "gifthome": {
        const { gift: gf, home: hm } = x;
        const giftText = `${nickTag(gf.who)} ${g(gf.who, "подарил", "подарила")} ${esc(dat(gf.to))} ${gf.kind} «${gf.name}»`;
        const homeText = `${esc(nick(hm.who))} ${g(hm.who, "вернулся", "вернулась")}`;
        return `<section class="mag-pair mag-pair--gift" data-post>
          <button class="mag-gift pressable" type="button" data-go="market" aria-label="${esc(`${strip(giftText)}, ${ago(gf.time)}`)}">
            <span class="mag-gift__pile" aria-hidden="true">
              <img class="mag-gift__box" src="${A}/market/gift.webp" alt="">
              <img class="mag-gift__item" src="${A}/market-hub/clear/${gf.art}.webp" alt="">
              <span class="mag-gift__face mag-gift__face--from">${face(gf.who, "mag-tile__face")}</span>
              <span class="mag-gift__face mag-gift__face--to">${face(gf.to, "mag-tile__face")}</span>
            </span>
            <span class="mag-notes__title">${giftText} <span class="feed-time">${ago(gf.time)}</span></span>
          </button>
          <button class="mag-home pressable" type="button" data-go="map" aria-label="${esc(`${homeText}, не было ${hm.days} ${plural(hm.days, ["день", "дня", "дней"])}`)}">
            <img class="mag-home__map" src="${A}/map/map-hd.webp" alt="">
            <span class="mag-home__pin">${pin(hm.who, 52, { state: "home", minutes: hm.minutes })}</span>
            <span class="mag__sticker-title mag-home__title">${homeText}</span>
            <span class="mag-home__away">не было ${hm.days}${NB}${plural(hm.days, ["день", "дня", "дней"])}</span>
          </button>
        </section>`;
      }
      case "vip":
        return `<article class="mag-block mag-vip" data-post data-id="vip">
          ${caps(capsTime(x))}
          <h3 class="mag__mid">${nickTag(x.who)} ${g(x.who, "купил", "купила")} blink vip</h3>
          <button class="mag-vip__art pressable" type="button" data-go="vip" aria-label="${esc(`${nick(x.who)} ${g(x.who, "купил", "купила")} blink vip`)}">
            <span class="mag-vip__photo">${face(x.who, "mag-tile__face")}</span>
            <img class="mag-vip__star" src="${A}/market/vip-star.png" alt="">
            <img class="mag-vip__logo" src="${A}/market-hub/item/vip-logo.png" alt="">
          </button>
        </article>`;
      case "old":
        return `<section class="mag-pair mag-pair--old" data-post aria-label="раньше">
          <button class="mag-photo mag-photo--speed pressable" type="button" data-go="map">
            <span class="feed-ride" data-ride="96" data-who="natashka" data-loop data-noflame></span>
            <span class="mag-photo__num">96<span>км/ч</span></span>
            <span class="mag-photo__text">${caps("8.12")}<span class="mag-photo__title">${esc(nick("natashka"))}</span></span>
          </button>
          <button class="mag-stack pressable" type="button" data-go="checkin" aria-label="${esc(nick("lyova"))} выложил 3 чекина вчера">
            <span class="mag-stack__pile">${CHECKINS.map((c, i) => `<span class="feed-photo mag-stack__photo" style="--i:${i}"><img src="${A}/gorky-park/photos/${c}.webp" alt=""></span>`).join("")}</span>
            <span class="mag-notes__title">${nickTag("lyova")} выложил 3 чекина</span>
          </button>
        </section>`;
    }
    return "";
  }


  // ── Журнал: неделя событий ─────────────────────────────────────────
  // сегодня – крупные блоки; прошлые дни – просмотренное, собранное в плотные сетки дня
  // (мозаика 2:1 и 1:2, обложка, тройка, пара, строки). Чекины – фото парка горького (gorky-park/photos),
  // предметы и цены – ITEMS из market-hub.js; числа скорости – как у разгонов стенда
  const WEEK = [
    { day: "вчера", date: "9.12", blocks: [
      { kind: "mosaic", big: { t: "ride", who: "natashka", speed: 96, time: "21:40" },
        small: [{ t: "photo", who: "sonya", photo: "neskuchny-path", time: "18:05" }, { t: "item", who: "lyova", art: "stickers/chihuahua", kind: "стикер", name: "чихуахуа", price: 5, time: "15:30" }] },
      { kind: "rows", rows: [{ t: "hex", who: "lyova", count: 4, time: "16:10" }, { t: "meet", who: ["timur", "vasya"], time: "13:25" }, { t: "friends", who: ["natashka", "vasya"], time: "11:40" }] },
    ] },
    { day: "вторник", date: "8.12", blocks: [
      { kind: "cover-meet", who: ["sonya", "timur", "natashka", "lyova", "vasya"], time: "19:50" },
      { kind: "mosaic", flip: true, big: { t: "photo", who: "lyova", photo: "pioneer-pond", time: "17:20" },
        small: [{ t: "style", who: "vasya", name: "майнкрафт", price: 3000, time: "14:00" }, { t: "gift", who: "natashka", to: "lyova", art: "gifts/chocolate", kind: "наклейку", name: "шоколад", time: "11:45" }] },
    ] },
    { day: "понедельник", date: "7.12", blocks: [
      { kind: "pair", end: false, a: { t: "ride", who: "timur", speed: 112, time: "22:15" }, b: { t: "photo", who: "natashka", photo: "garage", time: "18:30" } },
      { kind: "rows", rows: [{ t: "tail", who: "timur", name: "лапки", price: 15, time: "12:05" }, { t: "vip", who: "timur", time: "10:30" }, { t: "guests", count: 5, time: "09:40" }] },
    ] },
    { day: "воскресенье", date: "6.12", blocks: [
      { kind: "trio", items: [{ who: "sonya", photo: "krymsky-sunset" }, { who: "lyova", photo: "pond-swans" }, { who: "vasya", photo: "embankment" }], time: "17:00" },
      { kind: "rows", rows: [{ t: "meet", who: ["me", "sonya"], time: "15:10" }, { t: "hex", who: "natashka", count: 9, time: "11:20" }, { t: "trip", who: "lyova", city: "в сочи", land: "sochi-fountain", time: "09:10" }] },
    ] },
    { day: "суббота", date: "5.12", blocks: [
      { kind: "cover-ride", who: "timur", speed: 96, time: "23:30" },
      { kind: "pair", end: true, a: { t: "photo", who: "natashka", photo: "rink-night", time: "20:15" }, b: { t: "home", who: "sonya", days: 3, time: "13:40" } },
    ] },
    { day: "пятница", date: "4.12", blocks: [
      { kind: "mosaic", big: { t: "visit", who: "vasya", host: "sonya", time: "19:05" },
        small: [{ t: "item", who: "vasya", art: "tails/crystal", kind: "хвост", name: "кристалл", price: 6, time: "16:30" }, { t: "item", who: "lyova", art: "gifts/chocolate", kind: "наклейка", name: "шоколад", price: 3, time: "10:15" }] },
      { kind: "rows", rows: [{ t: "meet", who: ["lyova", "timur", "vasya"], time: "18:40" }] },
    ] },
  ];

  const coinChip = (price) => `<span class="mag-tile__price"><img src="${A}/market/coin.png" alt="">${price.toLocaleString("ru-RU")}</span>`;
  const names = (ids) => {
    const n = ids.map((id) => (id === "me" ? "ты" : esc(nick(id))));
    return n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} и ${n[n.length - 1]}`;
  };
  // фраза прошлого события – с именем жирным, глагол по роду
  function pastPhrase(e) {
    const who = (id) => `<span class="feed-nick">${esc(nick(id))}</span>`;
    switch (e.t) {
      case "ride": return `${who(e.who)} ${e.speed}${NB}км/ч`;
      case "photo": return `${who(e.who)} в парке горького`;
      case "item": return `${who(e.who)} ${g(e.who, "купил", "купила")} ${e.kind === "наклейка" ? "наклейку" : e.kind} «${e.name}»`;
      case "style": return `${who(e.who)} ${g(e.who, "купил", "купила")} стиль «${e.name}»`;
      case "tail": return `${who(e.who)} ${g(e.who, "купил", "купила")} хвост «${e.name}»`;
      case "hex": return `${who(e.who)} ${g(e.who, "купил", "купила")} ${e.count} ${plural(e.count, ["гекс", "гекса", "гексов"])}`;
      case "meet": return e.who[0] === "me" ? `ты и ${who(e.who[1])} встретились` : `<span class="feed-nick">${names(e.who)}</span> встретились`;
      case "guests": return `${e.count} ${plural(e.count, ["человек", "человека", "человек"])} смотрели твой профиль`;
      case "friends": return `<span class="feed-nick">${names(e.who)}</span> теперь друзья`;
      case "vip": return `${who(e.who)} ${g(e.who, "купил", "купила")} blink vip`;
      case "trip": return `${who(e.who)} ${e.city}`;
      case "home": return `${who(e.who)} ${g(e.who, "вернулся", "вернулась")}`;
      case "gift": return `${who(e.who)} ${g(e.who, "подарил", "подарила")} ${esc(dat(e.to))} ${e.kind} «${e.name}»`;
      case "visit": return `${who(e.who)} в гостях у ${esc(gen(e.host))}`;
    }
    return "";
  }
  const corner = (id, cls = "mag-tile__author") => `<span class="${cls}">${face(id, "mag-tile__face")}</span>`;

  // плитка недели: фото, разгон, предмет, стиль карты
  function weekTile(e, size) {
    const label = esc(strip(`${pastPhrase(e)}, ${e.time}`));
    if (e.t === "home")
      return `<button class="mag-tile mag-tile--${size} mag-tile--map pressable" type="button" data-go="map" aria-label="${label}">
        <img class="mag-tile__img" src="${A}/map/map-hd.webp" alt=""><span class="mag-tile__pin">${pin(e.who, 36, { state: "home" })}</span></button>`;
    if (e.t === "visit")
      return `<button class="mag-tile mag-tile--${size} mag-tile--map mag-tile--visit pressable" type="button" data-go="map" aria-label="${label}">
        <img class="mag-tile__img" src="${A}/map/map-hd.webp" alt="">
        <span class="mag-tile__host">${pin(e.host, 36, { state: "home" })}</span>
        <span class="mag-tile__guest">${pin(e.who, 36, { state: "staying" })}</span>
        ${size === "big" ? `<span class="mag__sticker-title mag-home__title">${pastPhrase(e)}</span>` : ""}</button>`;
    if (e.t === "gift")
      // подарок: плитка – фото получателя, подаренное наклеено в правом нижнем углу, даритель – в левом верхнем
      return `<button class="mag-tile mag-tile--${size} mag-tile--gift pressable" type="button" data-go="market" aria-label="${label}">
        ${S.nophoto ? `<span class="mag-tile__img feed__initial">${esc(nick(e.to)[0])}</span>` : `<img class="mag-tile__img" src="${photo(e.to)}" alt="">`}
        <img class="mag-tile__sticker" src="${A}/market-hub/clear/${e.art}.webp" alt="">${corner(e.who)}</button>`;
    if (e.t === "photo")
      return `<button class="mag-tile mag-tile--${size} mag-tile--photo pressable" type="button" data-go="checkin" aria-label="${label}">
        <img class="mag-tile__img" src="${A}/gorky-park/photos/${e.photo}.webp" alt="">${corner(e.who)}
        ${size === "big" ? `<span class="mag-tile__text">${caps("чекин")}<span class="mag-tile__title">${pastPhrase(e)}</span></span>` : ""}</button>`;
    if (e.t === "ride")
      return `<button class="mag-tile mag-tile--${size} mag-tile--ride pressable" type="button" data-go="map" aria-label="${label}">
        <span class="feed-ride" data-ride="${e.speed}" data-who="${e.who}" data-loop data-noflame></span>
        <span class="mag-photo__num">${e.speed}<span>км/ч</span></span>
        ${size === "big" ? `<span class="mag-tile__text"><span class="mag-tile__title">${esc(nick(e.who))}</span></span>` : ""}</button>`;
    if (e.t === "style")
      return `<button class="mag-tile mag-tile--${size} mag-tile--style pressable" type="button" data-go="market" aria-label="${label}">
        <img class="mag-tile__img" src="${A}/map-styles/minecraft-mid.webp" alt=""><span class="mag-tile__pin">${pin(e.who, 36, { state: "staying" })}</span>${coinChip(e.price)}</button>`;
    return `<button class="mag-tile mag-tile--${size} mag-tile--item pressable" type="button" data-go="market" aria-label="${label}">
        <span class="feed-spot feed-spot--market" aria-hidden="true"></span>
        <img class="mag-tile__art" src="${A}/market-hub/clear/${e.art}.webp" alt="">${corner(e.who)}${coinChip(e.price)}</button>`;
  }

  function weekRow(e) {
    const lead = e.t === "meet" || e.t === "friends"
      ? `<span class="mag-row__faces">${e.who.slice(0, 2).map((id) => id === "me" ? `<img class="mag-row__face" src="${A}/people/me-cutout.webp" alt="">` : face(id, "mag-row__face")).join("")}</span>`
      : e.t === "guests" ? `<img class="mag-row__sticker" src="${A}/stickers/eyes.webp" alt="">`
      : `<span class="avatar mag-row__avatar">${face(e.who, "avatar__img")}</span>`;
    const thumb = e.t === "hex" ? `<span class="mag-row__thumb mag-row__thumb--hex"><img src="${A}/map/map-hd.webp" alt=""><img class="mag-row__area" src="${A}/hex/area.webp" alt=""></span>`
      : e.t === "tail" ? `<span class="mag-row__thumb mag-row__thumb--item"><img src="${A}/market-hub/clear/tails/paws.webp" alt=""></span>`
      : e.t === "trip" ? `<span class="mag-row__thumb mag-row__thumb--land"><img src="${A}/landmarks/${e.land}.webp" alt=""></span>`
      : e.t === "vip" ? `<img class="mag-row__chip" src="${A}/market-hub/chips/vip.png" alt="">`
      : "";
    const go = e.t === "tail" ? "market" : e.t === "guests" || e.t === "vip" ? "vip" : "map";
    return `<button class="mag-row pressable" type="button" data-go="${go}" aria-label="${esc(strip(`${pastPhrase(e)}, ${e.time}`))}">
      ${lead}<span class="mag-row__text">${pastPhrase(e)} <span class="feed-time">${e.time}</span></span>${thumb}</button>`;
  }

  function weekBlock(b) {
    switch (b.kind) {
      case "mosaic":
        return `<section class="mag-block mag-mosaic${b.flip ? " mag-mosaic--flip" : ""}" data-post>
          ${weekTile(b.big, "big")}<span class="mag-mosaic__col">${b.small.map((e) => weekTile(e, "small")).join("")}</span></section>`;
      case "pair":
        return `<section class="mag-block mag-wpair${b.end ? " mag-wpair--end" : ""}" data-post>
          ${[b.a, b.b].map((e) => `<span class="mag-wpair__cell">${weekTile(e, e.t === "photo" ? "tall" : "square")}<span class="feed-tile__text">${pastPhrase(e)} <span class="feed-time">${e.time}</span></span></span>`).join("")}</section>`;
      case "trio":
        return `<section class="mag-block mag-trio" data-post>${caps(`${b.items.length} ${plural(b.items.length, ["чекин", "чекина", "чекинов"])}`)}
          <span class="mag-trio__grid">${b.items.map((e) => `<span class="mag-trio__cell">${weekTile({ ...e, t: "photo", time: b.time }, "small")}<span class="mag-trio__name">${esc(nick(e.who))}</span></span>`).join("")}</span></section>`;
      case "rows":
        return `<section class="mag-block mag-rows" data-post>${b.rows.map(weekRow).join("")}</section>`;
      case "cover-meet": {
        // россыпь: все пины 36, слева кучка из трёх, справа двое, между ними пусто (решение ui-designer, раунд 10)
        const SCATTER = [[-115, 4, -5], [-61, -42, 3], [-19, 32, -2], [67, -22, 6], [121, 26, -4]];
        const at = b.who.length >= 3 ? SCATTER : b.who.map((_, i) => [(i - (b.who.length - 1) / 2) * 44, 0, 0]);
        const pins = b.who.map((id, i) => `<span class="mag-meet__pin" style="--dx:${at[i][0]}px;--dy:${at[i][1]}px;--r:${at[i][2]}deg;--i:${i}">${pin(id, 36)}</span>`).join("");
        const who = b.who.length === 2 ? names(b.who) : `${b.who.length} ${plural(b.who.length, ["друг", "друга", "друзей"])}`;
        return `<article class="mag mag-cover mag-cover--meet" data-post>
          <button class="mag__scene pressable" type="button" data-go="map" aria-label="${esc(`${who} встретились, ${b.time}`)}">
            <img class="mag-meet__map" src="${A}/map/map-hd.webp" alt=""><span class="mag-cover__spot">${pins}</span></button>
          <span class="mag__over">${caps(b.time)}<h3 class="mag__sticker-title mag-cover__title">${who} встретились</h3></span>
        </article>`;
      }
      case "cover-ride":
        return `<article class="mag mag-cover mag-cover--ride" data-post>
          <button class="mag__scene pressable" type="button" data-go="map" aria-label="${esc(`${nick(b.who)} ${b.speed} км/ч, ${b.time}`)}"><span class="feed-ride" data-ride="${b.speed}" data-who="${b.who}" data-loop data-noflame></span></button>
          <span class="mag__over">${caps(b.time)}<h3 class="mag-cover__ride">${esc(nick(b.who))} ${b.speed}${NB}км/ч</h3></span>
        </article>`;
    }
    return "";
  }

  const dayHead = (d, first = false) => `<h2 class="mag-day${first ? " mag-day--first" : ""}">${d.day}<span class="mag-day__date">${d.date}</span></h2>`;
  const SEEN_MARK = `<p class="caps-label mag-seen-mark" role="separator">новое закончилось</p>`;
  // новое – розовым текстом: капс-подпись блока (время), у блока без подписи – заголовок и время (класс на корне)
  const markNew = (html) => /<p class="mag__caps/.test(html)
    ? html.replace(/<p class="mag__caps([^"]*)">/, `<p class="mag__caps$1 mag__caps--new">`)
    : html.replace(/class="/, 'class="mag--unread ');

  // порядок Б: чередование форм – сквиркл, пара, текст, сквиркл-сцена, картинка, карта, карточка, белый сквиркл
  // раунд 9: город, день рождения, в гостях, дружба, пара «подарок + вернулся», vip – каждое своей формы
  const ORDER_B = ["meet-live", "request", "requests", "trip", "checkin", "bday", "speed", "chat", "visit", "buy", "friends", "meet", "gifthome", "vip", "hex", "hexes", "guests", "old"];

  const tilesBlock = () => `<section class="feed-tiles" aria-label="добавить с помощью">
      <h3 class="caps-label feed__tiles-title">добавить с помощью</h3>
      <div class="add-tiles">
        <button class="add-tile pressable" type="button"><i class="icon icon--bump" aria-hidden="true"></i>трях</button>
        <button class="add-tile pressable" type="button"><i class="icon icon--phone" aria-hidden="true"></i>номер</button>
        <button class="add-tile pressable" type="button"><i class="icon icon--link" aria-hidden="true"></i>ссылка</button>
        <button class="add-tile pressable" type="button"><i class="icon icon--contacts" aria-hidden="true"></i>тел книга</button>
      </div></section>`;
  const possible = () => `<div class="feed-post feed-post--possible" data-post>${carousel("возможные друзья", "", false, ["natashka", "timur", "sonya"].map(suggestion).join(""), S.view === "b" ? "mag-carousel" : "")}</div>`;

  function render() {
    let ms = modules();
    let html = "";
    screen.classList.toggle("feed--mag", S.view === "b");
    if (!ms.length) {
      html = `<div class="feed__empty"><div class="empty-state">
        <img class="empty-state__sticker" src="${A}/stickers/blink.webp" alt="">
        <h3 class="empty-state__title">пока тихо</h3>
        <p class="empty-state__text">добавь друзей – здесь появится всё, что у них происходит</p></div></div>${tilesBlock()}${possible()}`;
    } else if (S.view === "b") {
      const key = (x) => (x.id === "meet-live" ? "meet-live" : x.type);
      // журнал: сегодня крупно, дальше неделя; первые S.fresh блоков – новые (звезда), после них граница
      // новые (их отметил modules() по времени: самые свежие) идут первыми, потом граница и просмотренное
      const byForm = (a, b) => ORDER_B.indexOf(key(a)) - ORDER_B.indexOf(key(b));
      const today = ms.filter((x) => x.type !== "old");
      const fresh = today.filter((x) => x.isNew || x.live).sort(byForm);
      ms = [...fresh, ...today.filter((x) => !(x.isNew || x.live)).sort(byForm)];
      let left = fresh.length + (S.fresh > today.length ? S.fresh - today.length : 0), marked = false;
      const put = (block) => {
        if (!block) return;
        if (left > 0) { html += markNew(block); left -= 1; return; }
        if (S.fresh > 0 && !marked) { html += SEEN_MARK; marked = true; }
        html += block;
      };
      ms.forEach((x) => {
        put(moduleB(x));
        if (x.type === "guests") html += possible();
      });
      if (!ms.some((x) => x.type === "guests")) html += possible();
      if (S.fill === "full") WEEK.forEach((d) => {
        html += dayHead(d);
        d.blocks.forEach((b) => put(weekBlock(b)));
      });
      html += `<div class="feed__end"><img src="${A}/stickers/blink.webp" alt=""><span>на этом всё</span></div>`;
    } else {
      ms.forEach((x, i) => {
        html += moduleA(x);
        if (x.type === "guests" || (ms.length < 9 && i === ms.length - 1 && x.type !== "old")) html += possible();
      });
      html += `<div class="feed__end"><img src="${A}/stickers/blink.webp" alt=""><span>на этом всё</span></div>`;
    }
    rides.forEach((r) => r.pause());
    rides.clear();
    $("#list").innerHTML = html;
    mountRides();
    renderEntry();
    watch();
  }

  // ── Разгон: мини-повтор «где я был» (feed-ride.js, модуль) ─────────
  const rides = new Map();
  function mountRides() {
    if (!window.FeedRide) return;
    $$("[data-ride]").forEach((el) => {
      const id = el.dataset.who;
      const out = el.closest("[data-post]")?.querySelector("[data-ride-speed]");
      rides.set(el, window.FeedRide.mount(el, { speed: Number(el.dataset.ride), who: { name: nick(id), live: photo(id, "live") }, still: !motion() || "still" in el.dataset, out, loop: "loop" in el.dataset, flame: !("noflame" in el.dataset) }));
    });
  }
  // модуль разгона грузится после первой отрисовки: сцены разгона играют заново, когда он готов
  addEventListener("feedride", () => {
    mountRides();
    $$("[data-ride]").forEach((r) => r.closest("[data-post]")?.classList.toggle("is-in", false));
    watch();
  });

  // ── Сцены: один раз при входе в экран, циклы – пока виден ──────────
  const reducedMQ = matchMedia("(prefers-reduced-motion: reduce)");
  function motion() { return !S.still && !reducedMQ.matches; }

  function tween(ms, fn) {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      fn(1 - (1 - k) ** 3);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function playCount(el) {
    if (!motion()) return;
    const to = Number(el.dataset.count);
    // после нажатия (лайк) счёт уже настоящий – досчёт его не перебивает
    tween(600, (k) => { if (!("hold" in el.dataset)) el.textContent = Math.round(to * k); });
  }

  let io;
  function watch() {
    screen.classList.toggle("feed--motion", motion());
    io?.disconnect();
    io = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting, intersectionRatio }) => {
      target.classList.toggle("is-live", isIntersecting && motion());
      const ride = target.querySelector("[data-ride]");
      const r = ride && rides.get(ride);
      if (r && !isIntersecting) r.pause();
      // петля (журнал): после паузы за краем экрана играет снова, как только сцена видна
      else if (r && "loop" in ride.dataset && target.classList.contains("is-in") && motion() && !r.running) r.play();
      if (intersectionRatio >= 0.6 && !target.classList.contains("is-in")) {
        target.classList.add("is-in");
        if (r) motion() ? r.play() : r.still();
        target.querySelectorAll("[data-count]").forEach(playCount);
      } else if (r && isIntersecting && target.classList.contains("is-in") && intersectionRatio < 0.6 && !motion()) r.still();
    }), { root: $("#scroll"), threshold: [0, 0.6] });
    $$("#list > *").forEach((m) => io.observe(m));
    if (!motion()) rides.forEach((r) => r.still());
  }

  // ── Вход на карте ───────────────────────────────────────────────────
  function renderEntry() {
    const ms = modules();
    const n = S.open || !ms.length ? 0 : S.fresh + (S.live ? 1 : 0);
    const leadId = ms[0] ? [].concat(ms[0].who)[0] : null;
    const shown = n > 99 ? "99+" : n;
    $("#entry").innerHTML = (leadId ? face(leadId, "feed-entry__photo") : `<img class="feed-entry__photo" src="${A}/stickers/blink.webp" alt="">`)
      + (n ? `<span class="badge-star feed-entry__star"><i class="icon icon--badge-star" aria-hidden="true"></i><span class="badge-star__value">${shown}</span></span>` : "");
    $("#entry").setAttribute("aria-label", n ? `лента: ${shown} ${plural(n, ["новое", "новых", "новых"])}` : "лента");
  }

  // ── Экран ───────────────────────────────────────────────────────────
  const screen = $("#screen-feed");
  function open() {
    S.open = true;
    screen.classList.add("is-open");
    $("#app").classList.add("has-push");
    $("#scroll").scrollTop = 0;
    renderEntry();
    screen.focus({ preventScroll: true });
  }
  function close() {
    S.open = false;
    screen.classList.remove("is-open");
    $("#app").classList.remove("has-push");
    $("#fresh").hidden = true;
    $("#entry").focus({ preventScroll: true });
    S.fresh = 0;
    syncPanel();
    render();
  }

  $("#entry").addEventListener("click", open);
  $("#back").addEventListener("click", close);
  addEventListener("keydown", (e) => e.key === "Escape" && S.open && !SOLO && close());
  $("#scroll").addEventListener("scroll", () => $("#feed-head").classList.toggle("is-stuck", $("#scroll").scrollTop > 4), { passive: true });

  // Свайп от левого края – назад
  let sx = null;
  screen.addEventListener("pointerdown", (e) => { sx = e.clientX - screen.getBoundingClientRect().left < 24 ? e.clientX : null; });
  screen.addEventListener("pointerup", (e) => { if (sx != null && e.clientX - sx > 80) close(); sx = null; });

  // реакция: стикер летит из кнопки в пин сцены, у кнопки растёт счётчик серии
  function react(btn) {
    const id = btn.dataset.card, r = btn.dataset.react;
    const n = (S.react[id] ||= {});
    n[r] = (n[r] || 0) + 1;
    btn.classList.add("is-on");
    btn.setAttribute("aria-label", `реакция ${r}, ${n[r]}`);
    let count = btn.querySelector(".feed-react__count");
    if (n[r] > 1) {
      if (!count) btn.insertAdjacentHTML("beforeend", '<span class="feed-react__count" aria-hidden="true"></span>');
      btn.querySelector(".feed-react__count").textContent = `x${n[r]}`;
    }
    const cardEl = btn.closest("[data-post]");
    const target = cardEl.querySelector("[data-scene] .pin__frame") || cardEl.querySelector("[data-scene]");
    if (!motion() || !target) return;
    const from = btn.getBoundingClientRect(), to = target.getBoundingClientRect(), box = screen.getBoundingClientRect();
    const fly = document.createElement("img");
    fly.className = "feed-fly";
    fly.src = btn.querySelector("img").src;
    fly.alt = "";
    fly.style.setProperty("--x", `${from.left - box.left}px`);
    fly.style.setProperty("--y", `${from.top - box.top}px`);
    screen.append(fly);
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2;
    fly.animate([
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 40}px) scale(0.8)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0 },
    ], { duration: 600, easing: "cubic-bezier(0.32, 0.72, 0, 1)" }).finished.then(() => {
      fly.remove();
      const hit = cardEl.querySelector("[data-scene] .pin");
      hit?.animate([{ transform: "scale(1)" }, { transform: "scale(0.92)" }, { transform: "scale(1)" }], { duration: 240, composite: "add" });
    });
  }

  // Нажатия: только через существующие экраны
  $("#list").addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) {
      const id = add.dataset.add;
      if (S.added.has(id)) S.added.delete(id); else S.added.add(id);
      const done = S.added.has(id);
      const check = '<i class="icon icon--check" aria-label="заявка принята"></i>';
      add.setAttribute("aria-pressed", String(done));
      add.classList.toggle("button--primary", !done);
      add.classList.toggle("button--secondary", done);
      add.innerHTML = done ? check : "добавить";
      // заявка принята – розовое пятно гаснет: внимание снято
      add.closest("[data-post]")?.toggleAttribute("data-done", done);
      return;
    }
    const like = e.target.closest("[data-like]");
    if (like) {
      const id = like.dataset.like;
      const on = !S.liked.has(id);
      if (on) S.liked.add(id); else S.liked.delete(id);
      const h = HEXES.find((y) => y.who === id);
      const n = h.likes + (on ? 1 : 0);
      like.classList.toggle("is-on", on);
      like.setAttribute("aria-pressed", String(on));
      like.setAttribute("aria-label", `лайк гексу ${nick(id)}, ${n}`);
      const value = like.querySelector("span");
      value.dataset.count = n; value.dataset.hold = "";
      value.textContent = n;
      return;
    }
    const r = e.target.closest("[data-react]");
    if (r) return react(r);
    const write = e.target.closest("[data-write]");
    if (write) return; // экран переписки – в основном прототипе (#/chat/<id>); здесь только отклик
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (!go) return;
    if (go === "map") {
      // назад на карту, к месту события
      const hex = e.target.closest("[data-hex]");
      close();
      $("#pins").innerHTML = hex
        ? `<img class="feed-map-area" src="${A}/hex/area.webp" alt="гекс">`
        : `<span class="feed-map-pin">${pin("timur", 52, { state: "moving", speed: S.speed })}</span>`;
    } else if (go === "market") location.href = `../market-hub/index.html?item=${S.view === "b" && S.buy === "tail" ? TAIL_B.id : (BUYS[S.buy] || BUYS.tail).id}`;
    else if (go === "school") location.href = "../onboarding-school/school.html";
    // чекин и гости: экранов одного чекина, чужого профиля и подписки в проекте нет – только отклик
  });

  $("#fresh").addEventListener("click", () => {
    $("#scroll").scrollTo({ top: 0, behavior: motion() ? "smooth" : "auto" });
    $("#fresh").hidden = true;
  });

  // ── Пульт ───────────────────────────────────────────────────────────
  function syncPanel() {
    $$("[data-set]").forEach((b) => b.setAttribute("aria-checked", String(String(S[b.dataset.set]) === b.dataset.v)));
    $$("[data-flag]").forEach((b) => b.setAttribute("aria-pressed", String(S[b.dataset.flag])));
  }
  $$("[data-set]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.set;
      S[k] = typeof S[k] === "number" ? Number(b.dataset.v) : b.dataset.v;
      syncPanel();
      render();
    })
  );
  $$("[data-flag]").forEach((b) =>
    b.addEventListener("click", () => {
      S[b.dataset.flag] = !S[b.dataset.flag];
      syncPanel();
      render();
    })
  );
  $("#incoming").addEventListener("click", () => {
    S.fresh += 1;
    syncPanel();
    if (S.open) {
      $("#fresh").hidden = false;
      $("#fresh").textContent = `${S.fresh} ${plural(S.fresh, ["новое", "новых", "новых"])}`;
    } else render();
  });
  $("#reset").addEventListener("click", () => location.assign(location.pathname));
  reducedMQ.addEventListener("change", render);

  function fit() {
    const body = $(".stage__body");
    if (innerWidth <= 480) return body.style.removeProperty("--stage-zoom");
    const room = innerHeight - $(".stage__head").offsetHeight - 56;
    body.style.setProperty("--stage-zoom", Math.min(1, room / 844).toFixed(3));
  }
  fit();
  addEventListener("resize", fit);

  syncPanel();
  render();
  if (SOLO) {
    $("#app").classList.add("app--solo");
    document.querySelector(".stage")?.classList.add("stage--solo");   // пульт прячем, сбоку – виды карточек
    $("#back").hidden = true;
    open();
  } else if (Q.get("state") && Q.get("state") !== "map") open();
})();
