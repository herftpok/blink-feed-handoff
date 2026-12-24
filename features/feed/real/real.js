/* Примерка ленты на реальном ответе бэка: real/data.local.json → FeedRules.build → разметка журнала.
 * Рендер только рисует блоки из правил; что и где стоит, решает feed-rules.js. Формы – решение ui-designer
 * (раунд 15): у блока одна сцена, вся информация на ней или вплотную; анимации – по появлению в экране.
 * ?data=2 – ответ другого юзера (real/data-2.local.json); ?now=<unix> – «сейчас» для заголовков дней; ?case=empty|one|new|nameless – состояния на тех же данных. */
(async function () {
  const A = "../../assets";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const NB = " ";

  const Q = new URLSearchParams(location.search);
  // ?data=2 – другой юзер: real/data-2.local.json (тоже не в git)
  // ?data=demo – демо-неделя на людях стенда со всеми типами (real/demo.json, собирает tools/feed_demo.py)
  // ?data=demo24 – обезличенная копия живой ленты от 24.12 (real/demo-24.json, собирает tools/feed_anon.py)
  const DEMO = /^demo(\d*)$/.exec(Q.get("data") || "");
  const SRC = DEMO ? `real/demo${DEMO[1] && "-"}${DEMO[1]}.json` : /^\w+$/.test(Q.get("data") || "") ? `real/data-${Q.get("data")}.local.json` : "real/data.local.json";
  // каталог карточек (cards.html): данные и раскладку даёт window.FeedCatalog, рисуем теми же функциями
  const CAT = window.FeedCatalog || null;
  let api = CAT ? await CAT.api() : await fetch(SRC).then((r) => r.json()).catch(() => null);
  if (!api) { $("#list").innerHTML = `<p class="real-missing">нет ${esc(SRC)}</p>`; return; }
  const CASE = Q.get("case");
  // news и market_new бэк пока шлёт только тестерам: если в ответе их нет – моки (?mock=0 – без них).
  // Аккаунт blink news и товары – стенда; время – от последнего события ответа
  if (!CAT && Q.get("mock") !== "0" && !api.items.some((i) => i.type === "news" || i.type === "market_new")) {
    const t = api.items.length ? Math.max(...api.items.map((i) => i.ts)) : Math.floor(Date.now() / 1000);
    const BN = 562028150, st = (f, type, name, price, id) => ({ id, type, name, price, image_url: `${A}/market-hub/clear/${f}.webp` });
    api = { ...api, people: { ...api.people, [BN]: { id: BN, name: "blink news", sex: 0, avatar_url: `${A}/system/app-icon.png`, online: false } },
      items: [...api.items,
        { id: "news:mock-1", type: "news", ts: t - 900, is_new: true, priority: 19, actors: [BN], data: { chat_id: 1565463941562435, message_id: 1,
          text: "Каток в парке Горького открыт ⛸️ Отметься там чекином – друзья увидят тебя на карте",
          media: { type: 1, preview_url: `${A}/gorky-park/photos/rink-night.webp`, width: 1080, height: 1920 }, is_read: false } },
        { id: "market_new:mock-1", type: "market_new", ts: t - 2400, is_new: true, priority: 20, actors: [], data: { count: 5, items: [
          st("stickers/penguin", "sticker", "пингвин", 7, 385), st("stickers/chihuahua", "sticker", "чихуахуа", 12, 386), st("tails/crystal", "tail", "кристалл", 40, 387)] } },
        { id: "news:mock-2", type: "news", ts: t - 30 * 3600, is_new: false, priority: 19, actors: [BN], data: { chat_id: 1565463941562435, message_id: 2,
          text: "Починили уведомления о сообщениях. Если они не приходили, обнови приложение", media: null, is_read: true } },
        { id: "market_new:mock-2", type: "market_new", ts: t - 52 * 3600, is_new: false, priority: 20, actors: [], data: { count: 1, items: [
          st("stickers/slipper", "sticker", "тапок", 5, 390)] } }] };
  }
  if (CASE === "empty") api = { ...api, items: [] };
  if (CASE === "one") api = { ...api, items: api.items.filter((i) => i.type === "checkin").slice(0, 1) };
  if (CASE === "new") api = { ...api, new_count: 5, items: api.items.map((i, k) => (k < 5 ? { ...i, is_new: true } : i)) };
  if (CASE === "nameless") api = { ...api, people: Object.fromEntries(Object.entries(api.people).map(([k, p]) => [k, { ...p, name: "" }])) };
  const last = api.items.length ? Math.max(...api.items.map((i) => i.ts)) : Date.now() / 1000;
  const now = Number(Q.get("now")) || CAT?.now || last + 3600;
  const feed = window.FeedRules.build(api, { now, tz: 3 });
  const P = feed.people;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const motion = () => !reduced.matches;

  // ── Текст ────────────────────────────────────────────────────────────
  const plural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2];
  const count = (n, f) => `${n}${NB}${plural(n, f)}`;
  const name = (id) => P[id]?.name || "";
  const nick = (id) => `<span class="feed-nick real-nick">${esc(name(id))}</span>`;
  const line = (h) => `<span class="real-line">${h}</span>`;                     // строка заголовка со своим многоточием
  // «имя и имя» одной строкой: сокращается длинное имя, короткое и «и» видны всегда; без второго – «имя и друг»
  const namesLine = (a, b) => {
    const long = (x, y) => ([...name(x)].length <= 9 && [...name(y)].length > [...name(x)].length ? " real-names__n--keep" : "");
    return `<span class="real-line real-names"><span class="real-names__n${b ? long(a, b) : ""}">${nick(a)}</span><span class="real-names__and">\u00a0и${b ? "\u00a0" : "\u00a0друг"}</span>${b ? `<span class="real-names__n${long(b, a)}">${nick(b)}</span>` : ""}</span>`;
  };
  const verb = (id, m, f) => (P[id]?.g === "m" ? m : P[id]?.g === "f" ? f : null);
  // пол не указан – фраза без рода, через тире
  const said = (id, m, f, what) => { const v = verb(id, m, f); return v ? `${nick(id)} ${v} ${what}` : `${nick(id)} – ${what}`; };
  const clock = (ts) => { const d = new Date((ts + 3 * 3600) * 1000); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  // в «новом» лежат события за несколько дней, заголовка дня над ними нет: у вчерашних и старше перед временем – дата.
  // В днях дата уже в заголовке
  let inNew = false;
  const dayN = (ts) => Math.floor((ts + 3 * 3600) / 86400);
  const hhmm = (ts) => { if (!inNew || dayN(ts) === dayN(now)) return clock(ts);
    if (dayN(ts) === dayN(now) - 1) return `вчера ${clock(ts)}`;
    const d = new Date((ts + 3 * 3600) * 1000); return `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")} ${clock(ts)}`; };
  const dmy = (ts) => { const d = new Date((ts + 3 * 3600) * 1000); return `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
  const short = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n));
  const ITEM = {
    sticker: ["стикер", "стикера", "стикеров"], map_style: ["стиль карты", "стиля карты", "стилей карты"],
    gift: ["наклейку", "наклейки", "наклеек"], tail: ["хвост", "хвоста", "хвостов"], frame: ["рамку", "рамки", "рамок"],
  };
  const CAPS = { sticker: "стикер", map_style: "стиль карты", gift: "наклейка", tail: "хвост", frame: "рамка" };
  const kindOf = (items) => { const t = [...new Set(items.map((i) => i.type))]; return t.length === 1 && ITEM[t[0]] ? ITEM[t[0]] : ["предмет", "предмета", "предметов"]; };
  const caps = (t) => `<p class="mag__caps">${t}</p>`;
  const strip = (h) => h.replace(/<[^>]+>/g, "");
  // «тоже хочу» – открывает карточку товара в маркете (data-open="market-item"; экрана в задаче нет – только отклик)
  const want = (item) => `<button class="mag-act pressable" type="button" data-want data-open="market-item"${item.id != null ? ` data-item="${esc(item.id)}"` : ""}>тоже хочу</button>`;
  // цена – монета без слова «монет», неразрывно с числом
  const coin = (n, cls = "") => `<span class="real-price ${cls}"><img class="real-price__coin" src="${A}/market/coin.png" alt="монет">${n}</span>`;
  const forPrice = (n) => (n ? ` за${NB}${coin(n)}` : "");   // 0 – «бесплатно» не пишем, цены нет

  // ── Картинки ─────────────────────────────────────────────────────────
  // аватар с бэка – обычное фото с фоном: тёмная подложка и буква сразу, фото проявляется по загрузке
  const face = (id, cls) => P[id]?.photo
    ? `<img class="${cls} real-img" src="${esc(P[id].photo)}" alt="" loading="lazy" decoding="async">`
    : `<span class="${cls} feed__initial" aria-hidden="true">${esc((name(id) || "?")[0])}</span>`;
  const sq = (id, cls, style = "") => `<span class="real-sq ${cls}" data-l="${esc((name(id) || " ")[0])}"${style ? ` style="${style}"` : ""}>${face(id, "real-sq__img")}</span>`;
  // лицо-кнопка: тап открывает профиль (data-open="profile"); наклон держит transform, нажатие – свойство scale
  const tapFace = (id, cls, style = "") => `<button class="real-sq real-tap ${cls}" type="button" data-open="profile" data-id="${esc(id)}" aria-label="${esc(`профиль ${name(id) || "друга"}`)}" data-l="${esc((name(id) || " ")[0])}"${style ? ` style="${style}"` : ""}>${face(id, "real-sq__img")}</button>`;
  // предмет словами без кавычек: «стикер пчела», «наклейку корона»
  const thing = (it) => `${ITEM[it.type]?.[0] || "предмет"} ${esc(it.name)}`;
  // число, которое досчитывает: ширина под конечное число цифр, единица («км/ч») не ездит
  const num = (n, attr) => `<span class="real-num" ${attr} style="--digits:${String(n).length}">${n}</span>`;
  const pin = (id, size, o = {}) => window.BlinkPin.markup({ name: name(id), photo: P[id]?.photo, flat: true, size, tag: "span", assets: A, ...o });

  // ── Чекины: всё на фото – лицо в углу, внизу имя, место, время на затемнении ──
  const shot = (who, s, o = {}) => `<button class="real-shot ${o.cls || ""} pressable" type="button" data-open="checkin" aria-label="${esc(`${name(who)}, ${s.place}, ${hhmm(s.ts)}`)}"${o.style ? ` style="${o.style}"` : ""}>
      <img class="real-shot__img real-img" src="${esc(s.photo)}" alt="" loading="lazy">
      ${o.noFace ? "" : sq(who, "real-shot__face")}${o.pill ? `<span class="real-pill real-shot__pill">${o.pill}</span>` : ""}
      <span class="real-shot__text"><span class="real-shot__time">${o.when || hhmm(s.ts)}</span>${o.name ? `<span class="real-shot__name">${nick(who)}</span>` : ""}
        <span class="real-shot__place">${esc(s.emoji)} ${esc(s.place)}</span></span>
    </button>`;
  // чекин без пары в сетке – соло 233 × 414 у края колонки, лицо уходит с фото в свободное поле
  let soloN = 0;
  const checkin = (b) => `<article class="mag-block real-solo${soloN++ % 2 ? " real-solo--flip" : ""}" data-io>
      ${shot(b.who, b.shots[0], { cls: "real-shot--one real-shot--solo", name: true, noFace: true, when: hhmm(b.ts) })}${sq(b.who, "real-solo__face")}</article>`;
  function story(b) {
    const shots = b.shots.slice(-7).reverse();                                    // свежее первым
    const pill = count(shots.length, ["место", "места", "мест"]);
    if (shots.length === 2)
      return `<section class="mag-block real-pair" data-io>${shots.map((s, i) => shot(b.who, s, { cls: "real-shot--half", name: i === 0, pill: i === 0 ? pill : "" })).join("")}</section>`;
    return `<section class="real-story" data-io><div class="real-strip">${shots.map((s, i) =>
      shot(b.who, s, { cls: "real-shot--strip", name: i === 0, pill: i === 0 ? pill : "", style: `--delay:${(i * 0.06).toFixed(2)}s` })).join("")}</div></section>`;
  }

  // ── Дружба: фото на свечении справа сверху, имена слева внизу на тёмном ──
  const CHAIN = {
    2: { s: 96, at: [[156, 20, 4], [238, 60, -3]] },
    3: { s: 80, at: [[152, 24, 4], [212, 72, -3], [258, 20, 4]] },
    4: { s: 64, at: [[156, 20, -4], [228, 32, 5], [172, 92, 4], [244, 104, -5]] },
  };
  // пара: «наташка и тимур» / «теперь друзья»; серия: «соня добавила» / «2 новых друга». Времени и списка имён нет.
  // Лица – кнопки профиля, «+N» – весь список новых друзей героя
  function friends(b) {
    if (b.others.length === 1) {
      const [a, o] = [b.hub, b.others[0]];
      const title = name(o) ? namesLine(a, o) + line("теперь друзья") : line(nick(a)) + line("новый друг");
      return `<article class="mag-block real-love" data-io><div class="real-love__card" role="group" aria-label="${esc(strip(title))}">
          ${tapFace(a, "real-love__a")}${tapFace(o, "real-love__b real-pop")}
          <span class="real-love__text"><span class="real-love__title">${title}</span></span>
        </div></article>`;
    }
    const n = b.total ?? b.others.length;                // в ответе до 10 новых, всего – count
    const lay = CHAIN[Math.min(n, 4)];
    const shown = n > 4 ? b.others.slice(0, 3) : b.others;
    const faces = shown.map((id, i) => tapFace(id, "real-love__face real-pop", `--x:${lay.at[i][0]}px;--y:${lay.at[i][1]}px;--r:${lay.at[i][2]}deg;--s:${lay.s}px;--i:${i}`)).join("")
      + (n > 4 ? `<button class="real-love__more real-tap real-pop" type="button" data-open="friends" data-id="${esc(b.hub)}" aria-label="${esc(`все новые друзья ${name(b.hub)}`)}" style="--x:${lay.at[3][0]}px;--y:${lay.at[3][1]}px;--i:3">+${n - 3}</button>` : "");
    const what = count(n, ["нового друга", "новых друга", "новых друзей"]);
    const v = verb(b.hub, "добавил", "добавила");
    const title = line(v ? `${nick(b.hub)} ${v}` : nick(b.hub)) + line(what);
    return `<article class="mag-block real-love" data-io><div class="real-love__card" role="group" aria-label="${esc(strip(title))}">
        ${tapFace(b.hub, "real-love__hero")}${faces}
        <span class="real-love__text"><span class="real-love__title">${title}</span></span>
      </div></article>`;
  }

  // ── Подарок: предмет с лицом дарителя прилетает на фото получателя ───
  // без капса со временем; цена монетами в заголовке; тап – карточка товара в маркете
  function gift(b) {
    const what = ITEM[b.item.type]?.[0] || "подарок";
    // две строки, у каждой своё многоточие: «тимур дарит» / «наклейку за 50»
    const title = name(b.who) ? line(`${nick(b.who)} дарит`) + line(`${what}${forPrice(b.item.price)}`) : line(`${what} в подарок`) + (b.item.price ? line(forPrice(b.item.price).trim()) : "");
    return `<article class="mag-block real-gift" data-io>
      <button class="real-gift__card pressable" type="button" data-open="market-item" data-item="${esc(b.item.id ?? "")}" aria-label="${esc(`${strip(title)} «${b.item.name}»${name(b.to) ? ` для ${name(b.to)}` : ""}`)}">
        <span class="real-gift__text"><span class="real-gift__title">${title}</span></span>
        ${sq(b.to, "real-gift__receiver")}
        ${name(b.to) ? `<span class="real-gift__chip">${nick(b.to)}</span>` : ""}
        <span class="real-gift__fly"><img class="real-gift__item" src="${esc(b.item.image_url)}" alt="">${sq(b.who, "real-gift__giver")}</span>
      </button></article>`;
  }

  // ── Покупка: ячейка маркета «от Лёши», цена в ячейке, лицо наклейкой ──
  const cell = (item, cls = "", priceCls = "") => `<span class="real-cell ${cls}${item.type === "map_style" ? " real-cell--map" : ""}">
      ${item.type === "sticker" ? `<span class="real-cell__glow" aria-hidden="true"><img src="${esc(item.image_url)}" alt=""></span>` : ""}
      <span class="real-cell__item"><img class="real-cell__art" src="${esc(item.image_url)}" alt=""></span>
      ${item.price ? `<span class="real-cell__price ${priceCls}"><img src="${A}/market-hub/lesha/coin.svg" alt="монет"><span>${item.price}</span></span>` : ""}
    </span>`;
  // стиль карты – снимок стиля в белой рамке
  const frame = (item, inner = "") => `<span class="mag-buy__frame real-frame"><img class="feed-buy__map" src="${esc(item.image_url)}" alt="">${inner}</span>`;

  let side = 0; // витрины чередуют наклон и угол лица
  function buy(b) {
    const items = b.items;
    const one = items[0];
    const f = kindOf(items);
    const right = side++ % 2 === 1;
    let stage, title;
    if (items.length === 1 && one.type === "map_style") {
      stage = `<span class="real-style">${frame(one, `<span class="feed-snap__pin">${pin(b.who, 52)}</span>`)}</span>`;
      title = said(b.who, "купил", "купила", `${thing(one)}${forPrice(one.price)}`);
    } else if (items.length === 1) {
      stage = `<span class="real-show${right ? " real-show--right" : ""}">${cell(one, "real-show__cell")}${sq(b.who, "real-show__face real-pop")}</span>`;
      title = said(b.who, "купил", "купила", thing(one));
    } else {
      const three = [...items].sort((a, c) => c.price - a.price).slice(0, 3);
      stage = `<span class="real-fan real-fan--${three.length}">${three.map((i) => cell(i, "real-fan__cell")).join("")}${sq(b.who, "real-fan__face real-pop")}</span>`;
      title = said(b.who, "купил", "купила", count(items.length, f));
    }
    return `<article class="mag-block real-buy" data-io>
      <button class="real-buy__art pressable" type="button" data-open="market-item" data-item="${esc(one.id ?? "")}" aria-label="${esc(strip(title))}">${stage}</button>
      <h3 class="mag__mid real-buy__title">${title}</h3>
      ${want(one)}</article>`;
  }

  // один предмет у нескольких друзей: 2 – лица на углах, 3+ – стопка из трёх и «+N»
  function together(b) {
    const n = b.who.length;
    const it = b.item;
    const both = n === 2 && b.who.every(name);
    const map = it.type === "map_style";
    // «вася и алеся купили стикер кот», «7 друзей купили стикер кот»; у стиля карты – цена в заголовке
    const title = `${both ? `${nick(b.who[0])} и ${nick(b.who[1])}` : count(n, ["друг", "друга", "друзей"])} купили ${thing(it)}${map ? forPrice(it.price) : ""}`;
    const corners = n === 2 ? b.who.map((id, i) => sq(id, `real-corner real-corner--${i} real-pop`, `--i:${i}`)).join("") : "";
    const named = [...b.who.filter((id) => name(id) && P[id]?.photo), ...b.who.filter((id) => !(name(id) && P[id]?.photo))];
    const stack = n >= 3 ? `<span class="real-stack">${named.slice(0, 3).map((id, i) => sq(id, "real-stack__face real-pop", `--i:${i}`)).join("")}${n > 3 ? `<span class="real-stack__more real-pop" style="--i:3">+${n - 3}</span>` : ""}</span>` : "";
    const stage = map
      ? `<span class="real-style${n >= 3 ? " real-style--stack" : ""}">${frame(it)}${corners}${stack}</span>`
      : `<span class="real-show real-show--flat${n >= 3 ? " real-show--stack" : ""}">${cell(it, "real-show__cell")}${corners}${stack}</span>`;
    return `<article class="mag-block real-buy" data-io>
      <button class="real-buy__art pressable" type="button" data-open="market-item" data-item="${esc(it.id ?? "")}" aria-label="${esc(strip(title))}">${stage}</button>
      <h3 class="mag__mid real-buy__title">${title}</h3>
      ${want(it)}</article>`;
  }

  // ── Гексы: чистый снимок, подпись курсивом в толстой обводке, тёмная кнопка ──
  const hexPrice = (h) => h.price ?? h.coins ?? null;
  // ноль не показываем: «0 лайков» на чужом участке читается как провал
  const counter = (n, what, icon) => (n ? `<span class="hex-card__counter" aria-label="${n} ${what}"><img src="${A}/hex/${icon}.webp" alt=""><span class="real-hex__num">${short(n)}</span></span>` : "");                            // в ответе бэка цены пока нет
  const hexCard = (h, small) => `<span class="hex-card real-hex${small ? " hex-card--small" : ""}">
      <span class="hex-card__inner"><img class="hex-card__map real-hex__map real-img" src="${esc(h.snapshot_url)}" alt="" loading="lazy">
        ${h.text ? `<span class="hex-card__caption real-hex__caption" aria-hidden="true">${esc(h.text)}</span>` : ""}</span>
      <span class="hex-card__counters">${counter(h.likes, "лайков", "heart")}${counter(h.views, "просмотров", "eyes")}</span></span>`;
  function hex(b) {
    const prices = b.plots.map(hexPrice);
    const sum = prices.every((x) => x != null) ? prices.reduce((s, x) => s + x, 0) : null;
    const title = said(b.who, "купил", "купила", count(b.cells, ["гекс", "гекса", "гексов"]) + forPrice(sum));
    const top = `<div class="mag-hex__head"><span class="avatar mag-hex__author">${face(b.who, "avatar__img")}</span><span class="mag-hex__text"><h3 class="mag-hex__title">${title}</h3><span class="mag-hex__time">${hhmm(b.ts)}</span></span></div>`;
    const buyBtn = (cls) => `<button class="mag-act ${cls} pressable" type="button">купить гексы</button>`;
    if (b.plots.length === 1)
      return `<article class="mag-block mag-hex" data-io>${top}<div class="feed-hex">${hexCard(b.plots[0], false)}${buyBtn("mag-act--corner real-act--dark")}</div></article>`;
    return `<article class="mag-hex real-hexes" data-io><div class="real-hexes__head">${top}</div>
      <div class="feed-carousel__track">${b.plots.map((h) => `<div class="feed-hex-tile">${hexCard(h, true)}</div>`).join("")}</div>
      <div class="real-hexes__foot">${buyBtn("")}</div></article>`;
  }

  // ── Заезд дня: один друг с самым большим разгоном за день – живая сцена, без табло и счётчика ──
  function rides(b) {
    const lead = b.rides[0];
    return `<article class="mag-block real-race"><div class="real-ride" data-io data-post>
        <button class="real-ride__scene pressable" type="button" aria-label="${esc(`${name(lead.who)} ${lead.kmh} км/ч`)}"><span class="feed-ride" data-ride="${lead.kmh}" data-who="${lead.who}"></span></button>
        <span class="real-ride__top">${caps(hhmm(lead.ts))}</span>
        <span class="real-ride__over">
          <span class="feed-ride-post__speed real-ride__speed">${num(lead.kmh, "data-ride-speed")}<span class="feed-ride-post__unit">км/ч</span></span>
          <span class="real-ride__name">${nick(lead.who)}</span>
        </span></div></article>`;
  }


  // ── Типы стенда (раунд 19, решение ui-designer): бэк их пока не шлёт, поля – допущение ──────────
  // три семьи: карточка на градиенте (день рождения, поездка), карта-плитка (домой, в гостях, встреча –
  // люди только пинами, текст белым на затемнении), блок без подложки (vip, чат, ответ)
  const MAPPOS = ["30% 18%", "72% 64%", "18% 82%", "62% 30%", "46% 52%"];
  let mapN = 0;
  const mapImg = () => `<img class="real-map__img" src="${A}/map/map-hd.webp" alt="" style="--pos:${MAPPOS[mapN++ % MAPPOS.length]}">`;
  const pinAt = (id, size, x, y, o = {}, i = 0) => `<span class="real-pin" style="--x:${x};--y:${y};--i:${i}">${pin(id, size, o)}</span>`;
  // на пине до часа – минуты, дальше целые часы: «421 мин» не читается
  const stay = (m) => (m == null ? {} : m < 60 ? { minutes: m } : { sticker: Math.floor(m / 60), unit: "ч" });
  const daysAway = (n) => count(n, ["день", "дня", "дней"]);
  // «саша снова дома» / «её не было 3 дня»; пол не указан – «не было 3 дня»; меньше суток – второй строки нет; времени нет
  const away = (b) => (b.days >= 1 ? `${P[b.who]?.g === "m" ? "его " : P[b.who]?.g === "f" ? "её " : ""}не было ${daysAway(b.days)}` : "");
  // приехал в твой город (your_city): «саша в твоём городе», пин без домика. Минут на пине нет: minutes_home – сколько в городе, а не дома
  const homeSay = (b) => (b.here ? "в твоём городе" : "снова дома");
  const homePin = (b) => (b.here ? {} : { state: "home" });
  function homeTile(b, size, area) {
    const label = `${name(b.who)} ${homeSay(b)}${away(b) ? `, ${away(b)}` : ""}`;
    if (size === "s") return `<button class="real-tile real-tile--map real-tile--s pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(label)}">
        ${mapImg()}${pinAt(b.who, 36, "75%", "52%", homePin(b))}
        <span class="real-tile__say real-map__say">${nick(b.who)} ${homeSay(b)}${away(b) ? `, ${away(b)}` : ""}</span></button>`;
    return `<button class="real-tile real-tile--map real-tile--t pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(label)}">
        ${mapImg()}${pinAt(b.who, 52, "50%", "45%", homePin(b))}
        <span class="real-shot__text"><span class="real-shot__name">${nick(b.who)}</span><span class="real-shot__place">${homeSay(b)}</span>${away(b) ? `<span class="real-shot__place real-shot__place--sub">${away(b)}</span>` : ""}</span></button>`;
  }
  const home = (b) => `<article class="mag-block real-map" data-io><button class="real-map__card pressable" type="button" data-open="profile" data-id="${esc(b.who)}" aria-label="${esc(`${name(b.who)} ${homeSay(b)}${away(b) ? `, ${away(b)}` : ""}`)}">
      ${mapImg()}${pinAt(b.who, 52, "75%", "69%", homePin(b))}
      <span class="real-map__text"><span class="real-map__title">${b.here || [...name(b.who)].length > 6 ? line(nick(b.who)) + line(homeSay(b)) : line(`${nick(b.who)} снова дома`)}</span>${away(b) ? `<span class="real-map__sub">${away(b)}</span>` : ""}</span></button></article>`;

  // в гостях: «тимур дома» / «лёва у него в гостях» – имена в именительном, падеж у местоимения; пол хозяина не указан – «лёва в гостях». Пол гостя не важен.
  // Капса «в гостях» и времени нет
  const toHost = (host) => (P[host]?.g === "m" ? "у\u00a0него " : P[host]?.g === "f" ? "у\u00a0неё " : "");
  const cameLine = (b) => `${nick(b.who)} ${toHost(b.host)}в\u00a0гостях`;
  const visitLabel = (b) => `${name(b.host)} дома, ${strip(cameLine(b))}`;
  function visitTile(b, size, area) {
    if (size === "s") return `<button class="real-tile real-tile--map real-tile--s pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(visitLabel(b))}">
        ${mapImg()}${pinAt(b.host, 36, "59%", "50%", { state: "home" })}${pinAt(b.who, 36, "77%", "58%", { state: "staying", ...stay(b.minutes) }, 1)}
        <span class="real-tile__say real-map__say">${nick(b.host)} дома, ${cameLine(b)}</span></button>`;
    return `<button class="real-tile real-tile--map real-tile--visit real-tile--t pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(visitLabel(b))}">
        ${mapImg()}${pinAt(b.host, 52, "40%", "41%", { state: "home" })}${pinAt(b.who, 52, "66%", "49%", { state: "staying", ...stay(b.minutes) }, 1)}
        <span class="real-shot__text"><span class="real-shot__name">${nick(b.host)} дома</span><span class="real-shot__place">${cameLine(b)}</span></span></button>`;
  }
  const visit = (b) => `<article class="mag-block real-map" data-io><button class="real-map__card real-map__card--visit pressable" type="button" data-open="profile" data-id="${esc(b.who)}" aria-label="${esc(visitLabel(b))}">
      ${mapImg()}${pinAt(b.host, 52, "70%", "34%", { state: "home" })}${pinAt(b.who, 52, "86%", "44%", { state: "staying", ...stay(b.minutes) }, 1)}
      <span class="real-map__text"><span class="real-map__title">${line(`${nick(b.host)} дома`)}<span class="real-line real-line--keep"><span class="real-line__nick">${nick(b.who)}</span><span>\u00a0${toHost(b.host)}в\u00a0гостях</span></span></span></span></button></article>`;

  // несколько гостей у одного хозяина за день: дом хозяина в центре, гости пинами вокруг; без падежей –
  // «вася собрал» / «дома 4 гостя»; пол не указан – «вася дома» / «и 4 гостя»; имена строкой ниже
  const GUESTS_AT = [["40%", "34%"], ["86%", "32%"], ["86%", "62%"], ["18%", "32%"], ["63%", "17%"]];   // вокруг дома (62%, 46%); слева внизу – текст, туда пины не ставим
  function visits(b) {
    const ids = b.guests.slice(0, 5);
    const pins = ids.map((id, i) => pinAt(id, ids.length > 3 && i > 2 ? 36 : 52, GUESTS_AT[i][0], GUESTS_AT[i][1], { state: "staying" }, i + 1)).join("");
    const known = b.guests.filter(name);
    const list = known.slice(0, 3).map((id) => esc(name(id))).join(", ") + (known.length > 3 ? ` и ещё ${known.length - 3}` : "");
    const v = verb(b.host, "собрал", "собрала");
    const n = count(b.guests.length, ["гостя", "гостя", "гостей"]);
    const title = v ? line(`${nick(b.host)} ${v}`) + line(`дома ${n}`) : line(`${nick(b.host)} дома`) + line(`и ${n}`);
    return `<article class="mag-block real-meet real-visits" data-io><button class="real-meet__card pressable" type="button" aria-label="${esc(`${strip(title)}: ${known.map(name).join(", ")}`)}">
        ${nightMap()}${pinAt(b.host, 52, "62%", "46%", { state: "home" })}${pins}
        <span class="real-map__text"><span class="real-map__title">${title}</span>${list ? `<span class="real-map__sub">${list}</span>` : ""}</span>
      </button></article>`;
  }

  // карта места нам недоступна: у встречи только lat/lon, тайлов под них нет, а «чужой» район со «спбгу» врёт.
  // Поэтому абстрактная ночная карта из ночлегов (overnights/map-night.webp) – без подписей, разбавляет светлые карты
  const NIGHTPOS = ["50% 30%", "22% 68%", "78% 58%", "40% 82%"];
  let nightN = 0;
  const nightMap = () => `<img class="real-meet__map real-meet__map--night" src="${A}/overnights/map-night.webp" alt="" style="--pos:${NIGHTPOS[nightN++ % NIGHTPOS.length]}">`;

  // встреча – единственная большая карта: пины дугой в правой трети. Место неизвестно (только координаты) – без подписи
  // пины не в ряд, а вразброс вокруг одной точки – как люди на карте, когда стоят рядом
  const MEET_ARC = {
    2: [[-30, -8, 52, -6], [34, 16, 52, 5]],
    3: [[-48, 6, 52, -6], [6, -30, 52, 4], [54, 18, 52, -3]],
    4: [[-74, 14, 36, -8], [-26, -22, 52, 5], [30, 10, 52, -4], [80, -24, 36, 7]],
    5: [[-106, 4, 36, 6], [-58, -26, 52, -5], [-8, 14, 52, 4], [42, -30, 52, -3], [84, 8, 36, 8]] };   // крайний 36 не заходит за скругление карточки
  // время – когда встретились; началось в другой день – без времени (from: null)
  const meetWhen = (b) => (b.from === null ? "встреча" : `встреча ${hhmm(b.from ?? b.ts)}`);
  // двое: оба с именем – «саша и лёва вместе»; имя у одного – «саша и друг вместе»; от трёх – «5 друзей вместе»
  const meetDuo = (b) => { if (b.who.length !== 2) return null; const n = b.who.filter(name); return n.length === 2 ? namesLine(n[0], n[1]) : n.length ? namesLine(n[0]) : null; };
  function meet(b) {
    const ids = b.who.slice(0, 5);
    const arc = MEET_ARC[Math.max(2, ids.length)];
    const pins = arc.map(([dx, dy, size, r], i) => `<span class="mag-meet__pin" style="--dx:${dx}px;--dy:${dy}px;--r:${r}deg;--i:${i}">${pin(ids[i], size)}</span>`).join("");
    const duo = meetDuo(b);
    const title = duo ? duo + line("вместе") : line(`${count(b.who.length, ["друг", "друга", "друзей"])} вместе`);
    return `<article class="mag-block real-meet${b.live ? " real-meet--live" : ""}" data-io><button class="real-meet__card pressable" type="button" aria-label="${esc(strip(title))}">
        ${nightMap()}
        <span class="real-meet__spot">${pins}</span>
        <span class="real-map__text">${caps(b.live ? "сейчас" : meetWhen(b))}<span class="real-map__title">${title}</span></span>
      </button></article>`;
  }

  // ответ на вопрос: стопка записок (вопрос, ответ внахлёст, стикер-вопрос); T – в сетке рядом с фото
  const notes = (b) => `<span class="mag-notes__stack real-notes">
      <span class="mag-note mag-note--q real-note">${esc(b.q)}</span>
      <span class="mag-note mag-note--a real-note"><span class="mag-note__who">${sq(b.who, "real-note__face")}${nick(b.who)}</span>${esc(b.a)}</span>
      <img class="mag-notes__sticker" src="${A}/stickers/question.webp" alt=""></span>`;
  const answerSay = (b) => said(b.who, "ответил", "ответила", b.mine ? "на твой вопрос" : "на вопрос");
  const answerTile = (b, area) => `<button class="real-tile real-tile--answer real-tile--t pressable" type="button" style="--area:${area}" aria-label="${esc(`${strip(answerSay(b))}: ${b.q} – ${b.a}`)}">
      ${notes(b)}<span class="real-answer__text"><span class="real-tile__say real-answer__say">${answerSay(b)}</span></span></button>`;
  const answer = (b) => `<article class="mag-block real-answer" data-io><button class="real-answer__card pressable" type="button" aria-label="${esc(`${strip(answerSay(b))}: ${b.q} – ${b.a}`)}">
      ${notes(b)}</button><h3 class="mag__mid real-buy__title">${answerSay(b)}</h3></article>`;

  // blink vip – покупка: фото, звезда со свечением, логотип внахлёст
  const vipSay = (b) => `${nick(b.who)} теперь\u00a0VIP`;   // VIP – всегда большими
  const vip = (b) => `<article class="mag-block real-buy real-vip" data-io>
      <button class="real-buy__art pressable" type="button" aria-label="${esc(strip(vipSay(b)))}"><span class="real-vip__stage">
        <span class="real-cell__glow real-vip__glow" aria-hidden="true"><img src="${A}/market/vip-star.png" alt=""></span>
        ${sq(b.who, "real-vip__photo real-pop")}<img class="real-vip__star real-cell__art" src="${A}/market/vip-star.png" alt=""><img class="real-vip__logo" src="${A}/market-hub/item/vip-logo.png" alt="">
      </span></button>
      <h3 class="mag__mid real-buy__title">${vipSay(b)}</h3>${want({ type: "vip" })}</article>`;
  const vipTile = (b, size, area) => `<button class="real-tile real-tile--buy real-tile--vip real-tile--${size === "s" ? "s" : "s real-tile--tall"} pressable" type="button" style="--area:${area}" aria-label="${esc(strip(vipSay(b)))}">
      <span class="real-cell__glow real-tile__glow" aria-hidden="true"><img src="${A}/market/vip-star.png" alt=""></span><img class="real-cell__art real-tile__item" src="${A}/market/vip-star.png" alt="">
      ${faces2([b.who], "real-tile__face")}${say2(line(nick(b.who)), "теперь VIP")}</button>`;

  // день рождения: gradients/08 – пятно слева за фото, правая половина тёмная под текст; коробки нет
  const bday = (b) => `<article class="mag-block real-bday" data-io><div class="real-bday__card">
      ${sq(b.who, "real-bday__photo")}
      <span class="real-bday__text">${caps("день рождения")}<span class="real-bday__name">${nick(b.who)}</span>
        <button class="mag-act real-bday__act pressable" type="button" data-want>подарить</button></span>
    </div></article>`;

  // поездка: город в именительном – падежей с бэка не будет («лёва» / «казань»); gradients/11, 3D-достопримечательность города в правой трети, пин у подножия; нет модели – пин в трети
  // Нет модели города – вместо башни расстояние крупным числом, как скорость у заезда: «9181 км от дома».
  // Длинный город («лос-анджелес») – мельче, слово не рвём
  // «наташка посетила» / «город лос-анджелес»: слово «город» держит название в именительном (посетила москву → посетила город москва).
  // Капса «поездка» и ника под фото нет
  // пол не пришёл – глагол без рода: «андрей прибывает» / «в город лос-анджелес»
  const tripLines = (b) => { const v = verb(b.who, "посетил", "посетила"); return v ? [`${name(b.who)} ${v}`, `город ${b.city || ""}`] : [`${name(b.who)} прибывает`, `в город ${b.city || ""}`]; };
  const tripSay = (b) => { const v = verb(b.who, "посетил", "посетила"); return v ? line(`${nick(b.who)} ${v}`) + line(`город ${esc(b.city)}`) : line(`${nick(b.who)} прибывает`) + line(`в город ${esc(b.city)}`); };
  const trip = (b) => `<article class="mag-block mag-trip real-trip${b.land ? "" : " real-trip--far"}" data-io>
      <button class="mag-trip__card pressable" type="button" data-open="profile" data-id="${esc(b.who)}" aria-label="${esc(`${strip(tripSay(b))}${b.km ? `, ${b.km} км от дома` : ""}`)}">
        ${b.land ? `<img class="mag-trip__land" src="${esc(b.land)}" alt="">` : ""}
        <span class="real-trip__who${b.land ? "" : " real-trip__who--far"}">${sq(b.who, "real-trip__face real-pop")}</span>
        <span class="mag-trip__text"><span class="real-trip__title${Math.max(...tripLines(b).map((s) => [...s].length)) > 15 ? " real-trip__title--long" : ""}">${tripSay(b)}</span>
          ${b.km && b.land ? `<span class="real-pill real-trip__km">${b.km}${NB}км от дома</span>` : ""}</span>
        ${b.km && !b.land ? `<span class="real-trip__far"><span class="feed-ride-post__speed real-trip__num">${num(b.km, "")}<span class="feed-ride-post__unit">км от дома</span></span></span>` : ""}
      </button></article>`;

  // гости профиля (blink vip): глаза – метафора «тебя смотрели», лица гостей веером; свой градиент (16), не как у дружб
  const GUEST_FAN = [[150, 28, -6], [214, 64, 5], [262, 22, -4], [178, 104, 4], [246, 118, -5]];
  function guests(b) {
    const ids = [...b.who.filter((id) => P[id]?.photo), ...b.who.filter((id) => !P[id]?.photo)].slice(0, 4);
    const faces = ids.map((id, i) => tapFace(id, "real-love__face real-pop", `--x:${GUEST_FAN[i][0]}px;--y:${GUEST_FAN[i][1]}px;--r:${GUEST_FAN[i][2]}deg;--s:${i ? 64 : 80}px;--i:${i}`)).join("")
      + (b.count > ids.length ? `<span class="real-love__more real-pop" style="--x:${GUEST_FAN[4][0]}px;--y:${GUEST_FAN[4][1]}px;--i:4">+${b.count - ids.length}</span>` : "");
    const title = line("твой профиль") + line(`смотрели ${count(b.count, ["человек", "человека", "человек"])}`);
    return `<article class="mag-block real-love real-guests" data-io><div class="real-love__card real-guests__card" role="group" aria-label="${esc(strip(title))}">
        <img class="real-guests__eyes" src="${A}/stickers/eyes.webp" alt="">${faces}
        <span class="real-love__text">${caps(`гости профиля ${hhmm(b.ts)}`)}<span class="real-love__title">${title}</span></span>
      </div></article>`;
  }

  // чат школы: заголовок и пара баблов под ним; шесть реплик листаются по одной, пока блок в экране
  function chat(b) {
    const row = ([id, text], i) => `<span class="mag-chat__row${i % 2 ? " mag-chat__row--shift" : ""}">${sq(id, "real-chat__face")}
        <span class="mag-chat__body"><span class="mag-chat__nick">${esc(name(id))}</span><span class="bubble bubble--in mag-chat__bubble">${esc(text)}</span></span></span>`;
    const loop = b.msgs.length === 6;
    const rows = (loop ? [...b.msgs, ...b.msgs.slice(0, 3)] : b.msgs.slice(-2)).map(row).join("");
    return `<article class="mag-block mag-chat real-chat" data-io>
      <button class="mag-chat__btn pressable" type="button" aria-label="${esc(`чат ${b.school}: ${b.count} новых сообщений`)}">
        <span class="real-chat__school">${esc(b.school)}</span>
        <span class="mag__mid real-chat__title">${count(b.count, ["новое сообщение", "новых сообщения", "новых сообщений"])}</span>
        ${b.msgs.length ? `<span class="mag-chat__window${b.msgs.length < 2 ? " real-chat__window--one" : ""}"><span class="mag-chat__list${loop ? "" : " real-chat__list--still"}">${rows}</span></span>` : ""}
      </button>
      <button class="mag-act mag-act--under pressable" type="button">перейти в школу</button></article>`;
  }

  // ── blink news (раунд 32): как пост в Threads, но шапкой – аватар канала скруглённым квадратом 40 в одну строку с именем,
  // галочкой и временем; пост под ними во всю ширину ленты: текст, превью (прямое: в посте бывает видео), вместо реакций –
  // кнопка «читать». Капса, розового и точек нет
  function news(b) {
    const go = `data-open="chat" data-chat="${esc(b.chat)}" data-message="${esc(b.msg)}"`;
    const ar = b.media ? Math.max(0.8, Math.min(1.91, b.media.width / b.media.height)).toFixed(3) : 0;   // 9:16 – до 4:5, панорама – до 1.91
    const who = name(b.who) || "blink news";
    return `<article class="mag-block real-news" data-io>
      <button class="real-news__post pressable" type="button" ${go} aria-label="${esc(`пост ${who}: ${b.text}`)}">
        <span class="real-news__head">${sq(b.who, "real-news__face")}<span class="real-news__name">${esc(who)}</span><i class="icon icon--check real-news__verified" aria-hidden="true"></i><span class="real-news__time">${hhmm(b.ts)}</span></span>
        <span class="real-news__text">${esc(b.text)}</span>
        ${b.media ? `<img class="real-news__media real-img" src="${esc(b.media.preview_url)}" alt="" loading="lazy" style="--ar:${ar}">` : ""}</button>
      <button class="mag-act real-news__act pressable" type="button" ${go}>читать</button></article>`;
  }

  // ── новинки маркета за день: «в маркете новый стикер – тапок» / «в маркете 5 новых товаров»; без подписи, цен и названий.
  // Один товар – витрина (тап – карточка товара), несколько – стопка от 2 до 5 (тап – маркет); кнопка «в маркет» ведёт в маркет ──
  const NEWW = { sticker: "новый стикер", tail: "новый хвост", map_style: "новый стиль карты", gift: "новая наклейка", frame: "новая рамка" };
  function mnew(b) {
    const one = b.items[0], bare = (it) => ({ ...it, price: 0 });
    const title = b.count === 1 ? `в маркете ${NEWW[one.type] || "новый товар"} – ${esc(one.name)}` : line("в маркете") + line(count(b.count, ["новый товар", "новых товара", "новых товаров"]))   // число со словами – одной строкой;
    let stage;
    if (b.items.length === 1)
      stage = `<button class="real-buy__art pressable" type="button" data-open="market-item" data-item="${esc(one.id ?? "")}" aria-label="${esc(strip(title))}"><span class="real-show real-show--flat">${cell(bare(one), "real-show__cell")}</span></button>`;
    else {
      const list = b.items.slice(0, 5), n = list.length, mid = (n - 1) / 2;
      stage = `<button class="real-buy__art real-mnew__stack real-mnew__stack--${n} pressable" type="button" data-open="market" aria-label="${esc(strip(title))}">${list.map((it, i) =>
        `<span class="real-mnew__card" style="--i:${i};--d:${(i - mid).toFixed(1)};--z:${n - Math.ceil(Math.abs(i - mid))}">${cell(bare(it), "real-mnew__cell")}</span>`).join("")}</button>`;
    }
    return `<article class="mag-block real-buy real-mnew" data-io>
      ${stage}
      <h3 class="mag__mid real-buy__title">${title}</h3>
      <button class="mag-act mag-act--under pressable" type="button" data-open="market">в маркет</button></article>`;
  }

  // возможные друзья – не событие: карусель карточек экрана друзей после первого дня
  // статичное фото – как пин: скруглённый квадрат в белой обводке с наклоном, без затемнения; кнопка ниже фото, не на нём.
  // Имя, а без него ник (username); нет ни того ни другого – строки нет, фото крупнее и по центру
  const suggestions = (list) => `<section class="mag-block real-suggest" aria-label="возможные друзья">
      <h2 class="real-suggest__head">возможные друзья</h2>
      <div class="real-suggest__track">${list.map((s, i) => `<div class="real-sg"><div class="real-sg__card${name(s.id) ? "" : " real-sg__card--noname"}">
          <img class="real-sg__pattern" src="${A}/icons/star-pattern.svg" alt="">
          ${name(s.id) ? `<span class="real-sg__name">${esc(name(s.id))}</span>` : ""}
          ${sq(s.id, `real-sg__photo${i % 2 ? " real-sg__photo--r" : ""}`)}
          <button class="button button--primary real-sg__add pressable" type="button" data-add aria-pressed="false" aria-label="${esc(`добавить ${name(s.id) || "в друзья"}`)}">добавить</button></div>
        ${s.n ? `<span class="real-sg__mutual">${s.mutual.length ? `<span class="real-sg__faces" aria-hidden="true">${s.mutual.slice(0, 2).map((m, k) => sq(m, "real-sg__mface", `--i:${k}`)).join("")}</span>` : ""}${count(s.n, ["общий", "общих", "общих"])}</span>` : ""}
      </div>`).join("")}
      <div class="real-sg"><button class="real-sg__card suggestion__card--all real-sg__all pressable" type="button" data-open="friends">
          <img class="real-sg__pattern" src="${A}/icons/star-pattern.svg" alt="">
          <img class="suggestion__eyes" src="${A}/friends/eyes.webp" alt="">
          <span class="suggestion__all-label">посмотреть<br>всех</span></button></div></div></section>`;

  // ── Модульная сетка дня: плитки T (175 × 311), S (175 × 151.5), W (358 × 151.5) ──
  const SPAN = { stack: ["t", "s", "s"], duo: ["t", "t"], chess: ["t", "s", "s", "t"], shelf: ["t", "t", "w"], quad: ["s", "s", "s", "s"], roof: ["s", "s", "w"], pair: ["s", "s"], bar: ["w"] };
  const AREA = { stack: ["t", "a", "b"], duo: ["t", "u"], chess: ["t", "a", "b", "u"], shelf: ["t", "u", "w"], quad: ["a", "b", "c", "d"], roof: ["a", "b", "w"], pair: ["a", "b"], bar: ["w"] };
  // до трёх лиц; больше – два и «+N», чтобы ряд не заходил на цену и предмет
  const faces2 = (all, cls) => ((ids, more) => `<span class="real-tile__faces">${ids.map((id, i) => sq(id, `${cls} real-pop`, `--i:${i}`)).join("")}${more ? `<span class="real-tile__more real-pop" style="--i:2">+${more}</span>` : ""}</span>`)(all.slice(0, all.length > 3 ? 2 : 3), all.length > 3 ? all.length - 2 : 0);
  const whoOf = (b) => [].concat(b.who);
  const itemOf = (b) => b.item || b.items[0];
  const cellPrice = (item) => (item.price ? `<span class="real-tile__price"><img src="${A}/market-hub/lesha/coin.svg" alt="монет"><span>${item.price}</span></span>` : "");

  function rideTile(b, size, area) {
    const x = b.rides[0];
    return `<div class="real-tile real-tile--ride real-tile--${size}" style="--area:${area}">
      <button class="real-tile__scene pressable" type="button" aria-label="${esc(`${name(x.who)} ${x.kmh} км/ч, ${hhmm(x.ts)}`)}"><span class="feed-ride" data-ride="${x.kmh}" data-who="${x.who}"></span></button>
      ${size === "s" ? `<span class="real-tile__ride">${caps("разгон")}<span class="real-tile__name">${nick(x.who)}</span></span>`   /* скорость – на пине, второго числа нет */
        : `<span class="real-tile__when">${caps(hhmm(x.ts))}</span>
      <span class="real-tile__ride"><span class="real-tile__speed">${num(x.kmh, "data-ride-speed")}<span class="feed-ride-post__unit">км/ч</span></span><span class="real-tile__name">${nick(x.who)}</span></span>`}
    </div>`;
  }

  // фраза малой плитки: кто, что сделал и что купил – «2 друга купили стиль карты гарри поттер», до трёх строк
  const sayBuy = (ids, it) => {
    const what = thing(it);
    if (ids.length > 1) return `<span class="real-tile__who">${count(ids.length, ["друг", "друга", "друзей"])}</span> купили ${what}`;
    return said(ids[0], "купил", "купила", what);
  };

  function buyTile(b, size, area) {
    const it = itemOf(b), ids = whoOf(b), many = ids.length > 1;
    const label = many ? `${count(ids.length, ["друг", "друга", "друзей"])} купили ${strip(thing(it))}` : `${name(ids[0])} купил ${strip(thing(it))}`;
    const map = it.type === "map_style";
    return `<button class="real-tile real-tile--buy real-tile--s${size === "t" ? " real-tile--tall" : ""}${map ? " real-tile--style" : ""} pressable" type="button" data-open="market-item" data-item="${esc(it.id ?? "")}" style="--area:${area}" aria-label="${esc(label)}">
      ${map ? `<img class="real-tile__map" src="${esc(it.image_url)}" alt="">${ids.length === 1 ? `<span class="feed-snap__pin real-tile__pin">${pin(ids[0], 36)}</span>` : ""}`
        : `${it.type === "sticker" ? `<span class="real-cell__glow real-tile__glow" aria-hidden="true"><img src="${esc(it.image_url)}" alt=""></span>` : ""}<img class="real-cell__art real-tile__item" src="${esc(it.image_url)}" alt="">`}
      ${map && ids.length === 1 ? "" : faces2(ids, "real-tile__face")}${cellPrice(it)}
      <span class="real-tile__say">${sayBuy(ids, it)}</span>
    </button>`;
  }

  // ── Плитки дружбы и встречи (раунд 36, решение ui-designer). Правило фразы: имя может сократиться, смысл – своя строка целиком ──
  const say2 = (who, what, cls = "") => `<span class="real-tile__say real-tile__say--two ${cls}">${who}${line(what)}</span>`;
  const palWhat = (b) => (name(b.others[0]) ? "теперь друзья" : "новый друг");
  const palWho = (b) => (name(b.others[0]) ? namesLine(b.hub, b.others[0]) : line(nick(b.hub)));
  // пара S: два лица 56 внахлёст слева сверху
  const palTile = (b, area) => `<div class="real-tile real-tile--pal real-tile--s" role="group" style="--area:${area}" aria-label="${esc(`${name(b.hub)}${name(b.others[0]) ? ` и ${name(b.others[0])}` : ""} ${palWhat(b)}`)}">
      ${tapFace(b.hub, "real-tile__duo real-tile__duo--a")}${tapFace(b.others[0], "real-tile__duo real-tile__duo--b real-pop")}
      ${say2(palWho(b), palWhat(b))}</div>`;

  const crowd = (b, n, cls) => {
    const ids = b.others.slice(0, b.others.length > n ? n - 1 : n), more = (b.total ?? b.others.length) - ids.length;
    return ids.map((id, i) => sq(id, `${cls} real-pop`, `--i:${i}`)).join("") + (more ? `<span class="real-tile__more ${cls} real-pop" style="--i:${ids.length}">+${more}</span>` : "");
  };
  const allNew = (b, inner, cls) => `<button class="real-tap ${cls}" type="button" data-open="friends" data-id="${esc(b.hub)}" aria-label="${esc(`все новые друзья ${name(b.hub)}`)}">${inner}</button>`;
  // серия плиткой: «костя» / «2 новых друга» – без глагола, поэтому пол не важен; герой крупнее, новые друзья рядом
  function seriesTile(b, size, area) {
    const what = count(b.total ?? b.others.length, ["новый друг", "новых друга", "новых друзей"]), label = `${name(b.hub)}: ${what}`;
    const wide = size === "w";
    return `<div class="real-tile real-tile--series real-tile--${wide ? "w" : "s"}" role="group" style="--area:${area}" aria-label="${esc(label)}">
        <span class="real-tile__row">${tapFace(b.hub, "real-tile__lead")}${allNew(b, wide ? crowd(b, 4, "real-tile__mid") : crowd(b, 2, "real-tile__mini"), wide ? "real-tile__mids" : "real-tile__minis")}</span>
        ${wide ? `<span class="real-tile__cap">${line(nick(b.hub))}${line(what)}</span>` : say2(line(nick(b.hub)), what)}</div>`;
  }
  // сводка дружб секции: лица тех, у кого новые друзья, – до пяти и «+N»
  function palsTile(b, area) {
    const n = b.who.length, ids = b.who.slice(0, n > 6 ? 5 : 6), who = count(n, ["друг", "друга", "друзей"]);
    return `<div class="real-tile real-tile--series real-tile--pals${n < 4 ? " real-tile--few" : ""} real-tile--w" role="group" style="--area:${area}" aria-label="${esc(`${who} добавили новых друзей`)}">
        <span class="real-tile__row">${ids.map((id, i) => tapFace(id, "real-tile__head real-pop", `--i:${i}`)).join("")}${n > ids.length ? `<span class="real-tile__more real-tile__head real-pop" style="--i:${ids.length}">+${n - ids.length}</span>` : ""}</span>
        <span class="real-tile__cap">${line(who)}${line("добавили новых друзей")}</span></div>`;
  }

  // встреча: ночная карта, пины (до трёх по 36, дальше по 20, не больше пяти). S – двое, W – от трёх.
  // Кадр карты и расстановка пинов чередуются, чтобы две встречи в ленте не были одной картинкой
  const MEET_AT = { w: [[["66%", "40%"], ["80%", "26%"], ["90%", "54%"], ["56%", "22%"], ["74%", "62%"]], [["72%", "58%"], ["58%", "36%"], ["86%", "38%"], ["94%", "66%"], ["70%", "24%"]]],
    s: [[["38%", "36%"], ["62%", "46%"]], [["64%", "34%"], ["40%", "50%"]]] };
  let meetN = 0;
  function meetTile(b, size, area) {
    const n = b.who.length, k = size === "w" ? "w" : "s", at = MEET_AT[k][meetN++ % 2];
    const pins = b.who.slice(0, at.length).map((id, i) => pinAt(id, i < 3 ? 36 : 20, at[i][0], at[i][1], {}, i)).join("");
    const duo = meetDuo(b), who = duo || line(count(n, ["друг", "друга", "друзей"]));
    const text = k === "s" ? say2(who, "вместе", "real-map__say")
      : `<span class="real-shot__text">${caps(meetWhen(b))}<span class="real-tile__title">${line(`${count(n, ["друг", "друга", "друзей"])} вместе`)}</span></span>`;
    return `<div class="real-tile real-tile--map real-tile--meet real-tile--${k}" role="group" style="--area:${area}" aria-label="${esc(`${strip(who)} вместе`)}">
        ${nightMap()}${pins}${text}</div>`;
  }

  // поездка без модели города: T – на gradients/11, фото 88, число досчитывает; S – лицо 32, «1421 км» на месте цены
  function tripTile(b, size, area) {
    const label = `${strip(tripSay(b))}${b.km ? `, ${b.km} км от дома` : ""}`;
    if (size === "s") {
      const v = verb(b.who, "посетил", "посетила");
      return `<button class="real-tile real-tile--trip real-tile--s pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(label)}">
        ${faces2([b.who], "real-tile__face")}${b.km ? `<span class="real-tile__price real-tile__km">${b.km}${NB}<small>км</small></span>` : ""}
        <span class="real-tile__say">${v ? `${nick(b.who)} ${v} город ${esc(b.city)}` : `${nick(b.who)} прибывает в город ${esc(b.city)}`}</span></button>`;
    }
    return `<button class="real-tile real-tile--trip real-tile--t pressable" type="button" data-open="profile" data-id="${esc(b.who)}" style="--area:${area}" aria-label="${esc(label)}">
        <span class="real-tile__text real-tile__text--top"><span class="real-tile__title">${verb(b.who, "посетил", "посетила") ? tripSay(b) : line(nick(b.who)) + line("прибывает") + line(`в город ${esc(b.city)}`)}</span></span>
        ${sq(b.who, "real-tile__traveler real-pop")}
        ${b.km ? `<span class="real-tile__ride"><span class="real-tile__speed real-tile__speed--km">${num(b.km, "")}<span class="feed-ride-post__unit">км от дома</span></span></span>` : ""}</button>`;
  }

  function tile(x, size, area) {
    const b = x.b;
    if (b.kind === "checkin" || b.kind === "story") {
      const s = b.shots[x.shot || 0];
      const first = !x.shot;
      return shot(b.who, s, { cls: `real-shot--half real-tile real-tile--${size}`, name: first, pill: b.kind === "story" && first ? count(b.shots.length, ["место", "места", "мест"]) : "", style: `--area:${area}` });
    }
    if (b.kind === "rides") return rideTile(b, size, area);
    if (b.kind === "home") return homeTile(b, size, area);
    if (b.kind === "visit") return visitTile(b, size, area);
    if (b.kind === "answer") return answerTile(b, area);
    if (b.kind === "vip") return vipTile(b, size, area);
    if (b.kind === "friends") return b.others.length > 1 ? seriesTile(b, size, area) : palTile(b, area);
    if (b.kind === "pals") return palsTile(b, area);
    if (b.kind === "meet") return meetTile(b, size, area);
    if (b.kind === "trip") return tripTile(b, size, area);
    return buyTile(b, size, area);
  }

  function gridBlock(g) {
    const slots = [...(g.tall || []).slice(0, 1), ...(g.small || []), ...(g.tall || []).slice(1), ...(g.wide ? [g.wide] : [])];
    const html = slots.map((x, i) => tile(x, SPAN[g.tpl][i], AREA[g.tpl][i])).join("");
    return `<section class="mag-block real-grid real-grid--${g.tpl}${g.flip ? " real-grid--flip" : ""}${g.join ? " real-grid--join" : ""}" data-io>${html}</section>`;
  }

  // ── Сборка ───────────────────────────────────────────────────────────
  function block(b) {
    switch (b.kind) {
      case "friends": return friends(b);
      case "gift": return gift(b);
      case "buy": return buy(b);
      case "together": return together(b);
      case "hex": return hex(b);
      case "checkin": return checkin(b);
      case "story": return story(b);
      case "rides": return rides(b);
      case "grid": return gridBlock(b);
      case "bday": return bday(b);
      case "trip": return trip(b);
      case "meet": return meet(b);
      case "home": return home(b);
      case "visit": return visit(b);
      case "visits": return visits(b);
      case "guests": return guests(b);
      case "answer": return answer(b);
      case "vip": return vip(b);
      case "chat": return chat(b);
      case "news": return news(b);
      case "mnew": return mnew(b);
    }
    return "";
  }
  const dayHead = (title, date, first) => `<h2 class="mag-day${first ? " mag-day--first" : ""}">${title}<span class="mag-day__date">${date}</span></h2>`;
  const markNew = (h) => h.replace(/class="mag__caps"/g, 'class="mag__caps mag__caps--new"').replace(/class="feed-time"/g, 'class="feed-time real-time--new"');
  let html = "";
  if (CAT) html = CAT.render({ block, tile, markNew, suggestions, P, asNew: (f) => { inNew = true; const h = markNew(f()); inNew = false; return h; } });
  else if (feed.fresh.length) {
    inNew = true;
    html += feed.fresh.map((b) => markNew(block(b))).join("");
    inNew = false;
    html += `<p class="caps-label mag-seen-mark" role="separator">новое закончилось</p>`;
  }
  if (!CAT) feed.days.forEach((d, i) => {
    html += dayHead(d.title, d.date, !feed.fresh.length && i === 0);
    html += d.blocks.map(block).join("");
    if (i === 0 && feed.suggest?.length) html += suggestions(feed.suggest);   // после первого дня, один раз
  });
  if (!CAT && !feed.days.length && feed.fresh.length && feed.suggest?.length) html += suggestions(feed.suggest);   // дней нет – после «нового»
  if (!html)
    html = `<div class="feed__empty"><div class="empty-state">
      <img class="empty-state__sticker" src="${A}/stickers/blink.webp" alt="">
      <h3 class="empty-state__title">пока тихо</h3>
      <p class="empty-state__text">добавь друзей – здесь появится всё, что у них происходит</p></div></div>`;
  else if (feed.end && !CAT) html += `<div class="feed__end"><img src="${A}/stickers/blink.webp" alt=""><span>на этом всё</span></div>`;
  $("#list").innerHTML = html;

  // подпись гекса – до четырёх строк. line-clamp прячет пятую, но в поле под обводку виден её верх – поэтому режем по словам сами
  document.fonts.ready.then(() => document.querySelectorAll(".real-hex__caption").forEach((el) => {
    const words = el.textContent.split(/\s+/);
    while (words.length > 1 && el.scrollHeight > el.clientHeight + 2) { words.pop(); el.textContent = `${words.join(" ").replace(/[.,!?–]+$/, "")}…`; }
  }));

  document.querySelectorAll(".real-img").forEach((img) => {
    // фото из кэша или загруженное заранее встаёт сразу; проявляем только то, что догрузилось на глазах
    const done = () => { const card = img.closest("[data-io]"); if (!card || !card.classList.contains("is-live")) img.classList.add("is-instant"); img.classList.add("is-loaded"); };
    if (img.complete && img.naturalWidth) done(); else { img.addEventListener("load", done); img.addEventListener("error", () => img.classList.add("is-broken")); }
  });

  // ── Движение: как watch() в feed.js – .is-in один раз по появлению, .is-live пока в экране ──
  const screen = $("#screen-feed");
  screen.classList.toggle("feed--motion", motion());
  const rideOf = new Map();
  const mountRides = () => document.querySelectorAll("[data-ride]").forEach((el) => {
    if (el.dataset.mounted || !window.FeedRide) return;
    el.dataset.mounted = "1";
    const out = el.closest("[data-post], .real-tile")?.querySelector("[data-ride-speed]");   // крупное число = число на пине
    const r = window.FeedRide.mount(el, { speed: Number(el.dataset.ride), who: { name: name(el.dataset.who), live: P[el.dataset.who].photo }, still: !motion(), out, loop: true, flame: false });
    el.querySelectorAll(".pin__photo").forEach((img) => img.classList.add("pin__photo--flat"));
    rideOf.set(el.closest("[data-io]"), r);
    if (el.closest(".is-in") && motion()) r.play();
  });

  const io = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting, intersectionRatio }) => {
    target.classList.toggle("is-live", isIntersecting && motion());
    const r = rideOf.get(target);
    if (r && !isIntersecting) r.pause();
    else if (r && isIntersecting && target.classList.contains("is-in") && motion() && !r.running) r.play();
    if (intersectionRatio >= 0.15 && !target.classList.contains("is-in")) {
      target.classList.add("is-in");
      if (r) motion() ? r.play() : r.still();
    }
  }), { root: $("#scroll"), rootMargin: `-${$("#feed-head")?.offsetHeight || 0}px 0px 0px 0px`, threshold: [0, 0.15] });   // под шапкой – не видно
  document.querySelectorAll("[data-io]").forEach((el) => io.observe(el));
  mountRides();
  addEventListener("feedride", mountRides);

  // шапка: стекло проявляется с первым пикселем прокрутки, в покое его нет
  {
    const sc = $("#scroll"), head = $("#feed-head");
    if (head?.classList.contains("real-head")) {
      const update = () => head.classList.toggle("is-stuck", sc.scrollTop > 4);
      sc.addEventListener("scroll", update, { passive: true });
      update();
    }
  }

  // «добавить» в возможных друзьях – меняется на галочку на месте
  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b || b.getAttribute("aria-pressed") === "true") return;
    b.setAttribute("aria-pressed", "true");
    b.classList.replace("button--primary", "button--secondary");
    b.innerHTML = '<i class="icon icon--check" aria-label="заявка отправлена"></i>';
  });

  // «хочу такой»: экрана товара в задаче нет – предмет только отвечает на нажатие
  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-want]");
    const art = b?.closest(".real-buy")?.querySelector(".real-cell__art, .real-frame") || b?.closest(".real-bday")?.querySelector(".real-bday__photo");
    if (!art || !motion()) return;
    art.classList.remove("is-knock"); void art.offsetWidth; art.classList.add("is-knock");
  });

  // колонка: что сделано с данными
  if (CAT) return;
  const blocks = feed.days.reduce((s, d) => s + d.blocks.length, 0) + feed.fresh.length;
  const groups = {};
  feed.log.forEach((l) => {
    const k = /разгон/.test(l.what) ? "разгоны" : /друзей в один день|за минуты/.test(l.why) ? "покупки" : /серия/.test(l.why) ? "серии" : /место|одно фото/.test(l.why) ? "повтор места" : /имени/.test(l.why) ? "без имени и ника" : "прочее";
    (groups[k] ||= []).push(l);
  });
  $("#log").innerHTML = `<p class="spec__lead">${count(api.items.length, ["событие", "события", "событий"])} → ${count(blocks, ["блок", "блока", "блоков"])} в ${count(feed.days.length, ["дне", "днях", "днях"])}</p>`
    + Object.entries(groups).map(([k, list]) => `<section class="spec__card"><h3 class="spec__title">${k} ${list.length}</h3><ul class="spec__list">${list.map((l) => `<li>${esc(l.what)}: ${esc(l.why)}</li>`).join("")}</ul></section>`).join("");
})();
