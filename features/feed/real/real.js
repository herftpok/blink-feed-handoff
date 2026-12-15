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
  const SRC = /^\w+$/.test(Q.get("data") || "") ? `real/data-${Q.get("data")}.local.json` : "real/data.local.json";
  let api = await fetch(SRC).then((r) => r.json()).catch(() => null);
  if (!api) { $("#list").innerHTML = `<p class="real-missing">нет ${esc(SRC)}</p>`; return; }
  const CASE = Q.get("case");
  if (CASE === "empty") api = { ...api, items: [] };
  if (CASE === "one") api = { ...api, items: api.items.filter((i) => i.type === "checkin").slice(0, 1) };
  if (CASE === "new") api = { ...api, new_count: 5, items: api.items.map((i, k) => (k < 5 ? { ...i, is_new: true } : i)) };
  if (CASE === "nameless") api = { ...api, people: Object.fromEntries(Object.entries(api.people).map(([k, p]) => [k, { ...p, name: "" }])) };
  const last = api.items.length ? Math.max(...api.items.map((i) => i.ts)) : Date.now() / 1000;
  const now = Number(Q.get("now")) || last + 3600;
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
  const verb = (id, m, f) => (P[id]?.g === "m" ? m : P[id]?.g === "f" ? f : null);
  // пол не указан – фраза без рода, через тире
  const said = (id, m, f, what) => { const v = verb(id, m, f); return v ? `${nick(id)} ${v} ${what}` : `${nick(id)} – ${what}`; };
  const hhmm = (ts) => { const d = new Date((ts + 3 * 3600) * 1000); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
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
  const want = (item) => `<button class="mag-act pressable" type="button" data-want>${item.type === "gift" || item.type === "frame" ? "хочу такую" : "хочу такой"}</button>`;
  // цена – монета без слова «монет», неразрывно с числом
  const coin = (n, cls = "") => `<span class="real-price ${cls}"><img class="real-price__coin" src="${A}/market/coin.png" alt="монет">${n}</span>`;
  const forPrice = (n) => (n != null ? ` за${NB}${coin(n)}` : "");

  // ── Картинки ─────────────────────────────────────────────────────────
  // аватар с бэка – обычное фото с фоном: тёмная подложка и буква сразу, фото проявляется по загрузке
  const face = (id, cls) => P[id]?.photo
    ? `<img class="${cls} real-img" src="${esc(P[id].photo)}" alt="" loading="lazy" decoding="async">`
    : `<span class="${cls} feed__initial" aria-hidden="true">${esc((name(id) || "?")[0])}</span>`;
  const sq = (id, cls, style = "") => `<span class="real-sq ${cls}" data-l="${esc((name(id) || " ")[0])}"${style ? ` style="${style}"` : ""}>${face(id, "real-sq__img")}</span>`;
  const pin = (id, size, o = {}) => window.BlinkPin.markup({ name: name(id), photo: P[id]?.photo, flat: true, size, tag: "span", assets: A, ...o });

  // ── Чекины: всё на фото – лицо в углу, внизу имя, место, время на затемнении ──
  const shot = (who, s, o = {}) => `<button class="real-shot ${o.cls || ""} pressable" type="button" aria-label="${esc(`${name(who)}, ${s.place}, ${hhmm(s.ts)}`)}"${o.style ? ` style="${o.style}"` : ""}>
      <img class="real-shot__img real-img" src="${esc(s.photo)}" alt="" loading="lazy">
      ${o.noFace ? "" : sq(who, "real-shot__face")}${o.pill ? `<span class="real-pill real-shot__pill">${o.pill}</span>` : ""}
      <span class="real-shot__text">${o.name ? `<span class="real-shot__name">${nick(who)}</span>` : ""}
        <span class="real-shot__place">${esc(s.emoji)} ${esc(s.place)}</span>${caps(o.when || hhmm(s.ts))}</span>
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
  function friends(b) {
    if (b.others.length === 1) {
      const [a, o] = [b.hub, b.others[0]];
      const title = name(o) ? line(nick(a)) + line(`и ${nick(o)}`) : line(nick(a));
      return `<article class="mag-block real-love" data-io><button class="real-love__card pressable" type="button" aria-label="${esc(strip(title))}">
          ${sq(a, "real-love__a")}${sq(o, "real-love__b")}
          <span class="real-love__text">${caps(`${name(o) ? "новые друзья" : "новый друг"} ${hhmm(b.ts)}`)}<span class="real-love__title">${title}</span></span>
        </button></article>`;
    }
    const n = b.others.length;
    const lay = CHAIN[Math.min(n, 4)];
    const shown = n > 4 ? b.others.slice(0, 3) : b.others;
    const faces = shown.map((id, i) => sq(id, "real-love__face", `--x:${lay.at[i][0]}px;--y:${lay.at[i][1]}px;--r:${lay.at[i][2]}deg;--s:${lay.s}px;--i:${i}`)).join("")
      + (n > 4 ? `<span class="real-love__more" style="--x:${lay.at[3][0]}px;--y:${lay.at[3][1]}px;--i:3">+${n - 3}</span>` : "");
    const known = b.others.filter(name);
    const list = known.length ? `<span class="real-love__names">${known.slice(0, 3).map((id) => esc(name(id))).join(", ")}${known.length > 3 ? ` и ещё ${known.length - 3}` : ""}</span>` : "";
    return `<article class="mag-block real-love" data-io><button class="real-love__card${list ? " real-love__card--names" : ""} pressable" type="button" aria-label="${esc(`${name(b.hub)}, ${count(n, ["новый друг", "новых друга", "новых друзей"])}`)}">
        ${sq(b.hub, "real-love__hero")}${faces}
        <span class="real-love__text">${caps(`новые друзья ${hhmm(b.ts)}`)}
          <span class="real-love__title">${line(nick(b.hub))}${line(count(n, ["новый друг", "новых друга", "новых друзей"]))}</span>${list}</span>
      </button></article>`;
  }

  // ── Подарок: предмет с лицом дарителя прилетает на фото получателя ───
  function gift(b) {
    const what = ITEM[b.item.type]?.[0] || "подарок";
    const title = name(b.who) ? `${nick(b.who)} дарит ${what}` : `${what} в подарок`;
    return `<article class="mag-block real-gift" data-io>
      <button class="real-gift__card pressable" type="button" aria-label="${esc(`${strip(title)} «${b.item.name}» для ${name(b.to)}, ${hhmm(b.ts)}`)}">
        <span class="real-gift__text">${caps(`подарок ${hhmm(b.ts)}`)}<span class="real-gift__title">${title}</span></span>
        ${sq(b.to, "real-gift__receiver")}
        <span class="real-gift__chip">${nick(b.to)}</span>
        <span class="real-gift__fly"><img class="real-gift__item" src="${esc(b.item.image_url)}" alt="">${sq(b.who, "real-gift__giver")}</span>
      </button></article>`;
  }

  // ── Покупка: ячейка маркета «от Лёши», цена в ячейке, лицо наклейкой ──
  const cell = (item, cls = "", priceCls = "") => `<span class="real-cell ${cls}">
      <span class="real-cell__glow" aria-hidden="true"><img src="${esc(item.image_url)}" alt=""></span>
      <span class="real-cell__item"><img class="real-cell__art" src="${esc(item.image_url)}" alt=""></span>
      <span class="real-cell__price ${priceCls}">${item.price ? `<img src="${A}/market-hub/lesha/coin.svg" alt="монет"><span data-count="${item.price}">${item.price}</span>` : `<span class="real-cell__note">бесплатно</span>`}</span>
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
      title = said(b.who, "купил", "купила", `стиль «${esc(one.name)}»${forPrice(one.price)}`);
    } else if (items.length === 1) {
      stage = `<span class="real-show${right ? " real-show--right" : ""}">${cell(one, "real-show__cell")}${sq(b.who, "real-show__face")}</span>`;
      title = said(b.who, "купил", "купила", `«${esc(one.name)}»`);
    } else {
      const three = [...items].sort((a, c) => c.price - a.price).slice(0, 3);
      stage = `<span class="real-fan real-fan--${three.length}">${three.map((i) => cell(i, "real-fan__cell")).join("")}${sq(b.who, "real-fan__face")}</span>`;
      title = said(b.who, "купил", "купила", count(items.length, f));
    }
    return `<article class="mag-block real-buy" data-io>
      <button class="real-buy__art pressable" type="button" aria-label="${esc(strip(title))}">${stage}</button>
      ${caps(`${items.length === 1 ? CAPS[one.type] || "предмет" : "покупки"} ${hhmm(b.ts)}`)}
      <h3 class="mag__mid real-buy__title">${title}</h3>
      ${want(one)}</article>`;
  }

  // один предмет у нескольких друзей: 2 – лица на углах, 3+ – стопка из трёх и «+N»
  function together(b) {
    const n = b.who.length;
    const it = b.item;
    const both = n === 2 && b.who.every(name);
    const map = it.type === "map_style";
    const title = map
      ? (both ? `${nick(b.who[0])} и ${nick(b.who[1])} купили стиль «${esc(it.name)}»` : `стиль «${esc(it.name)}» купили ${count(n, ["друг", "друга", "друзей"])}`) + forPrice(it.price)
      : both ? `${nick(b.who[0])} и ${nick(b.who[1])} – «${esc(it.name)}»` : `«${esc(it.name)}» у ${count(n, ["друга", "друзей", "друзей"])}`;
    const corners = n === 2 ? b.who.map((id, i) => sq(id, `real-corner real-corner--${i}`, `--i:${i}`)).join("") : "";
    const named = [...b.who.filter((id) => name(id) && P[id]?.photo), ...b.who.filter((id) => !(name(id) && P[id]?.photo))];
    const stack = n >= 3 ? `<span class="real-stack">${named.slice(0, 3).map((id, i) => sq(id, "real-stack__face", `--i:${i}`)).join("")}${n > 3 ? `<span class="real-stack__more" style="--i:3">+${n - 3}</span>` : ""}</span>` : "";
    const stage = map
      ? `<span class="real-style${n >= 3 ? " real-style--stack" : ""}">${frame(it)}${corners}${stack}</span>`
      : `<span class="real-show real-show--flat${n >= 3 ? " real-show--stack" : ""}">${cell(it, "real-show__cell")}${corners}${stack}</span>`;
    return `<article class="mag-block real-buy" data-io>
      <button class="real-buy__art pressable" type="button" aria-label="${esc(strip(title))}">${stage}</button>
      ${caps(`${CAPS[it.type] || "предмет"} ${hhmm(b.ts)}`)}
      <h3 class="mag__mid real-buy__title">${title}</h3>
      ${want(it)}</article>`;
  }

  // ── Гексы: чистый снимок, подпись курсивом в толстой обводке, тёмная кнопка ──
  const hexPrice = (h) => h.price ?? h.coins ?? null;                            // в ответе бэка цены пока нет
  const hexCard = (h, small) => `<span class="hex-card real-hex${small ? " hex-card--small" : ""}">
      <span class="hex-card__inner"><img class="hex-card__map real-hex__map real-img" src="${esc(h.snapshot_url)}" alt="" loading="lazy">
        ${h.text ? `<span class="hex-card__caption real-hex__caption" aria-hidden="true">${esc(h.text)}</span>` : ""}</span>
      <span class="hex-card__counters">
        <span class="hex-card__counter" aria-label="${h.likes || 0} лайков"><img src="${A}/hex/heart.webp" alt=""><span class="real-hex__num">${short(h.likes || 0)}</span></span>
        <span class="hex-card__counter" aria-label="${h.views || 0} просмотров"><img src="${A}/hex/eyes.webp" alt=""><span class="real-hex__num">${short(h.views || 0)}</span></span>
      </span></span>`;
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
          <span class="feed-ride-post__speed real-ride__speed"><span data-ride-speed>${lead.kmh}</span><span class="feed-ride-post__unit">км/ч</span></span>
          <span class="real-ride__name">${nick(lead.who)}</span>
        </span></div></article>`;
  }

  // ── Модульная сетка дня: плитки T (175 × 311), S (175 × 151.5), W (358 × 151.5) ──
  const SPAN = { stack: ["t", "s", "s"], duo: ["t", "t"], chess: ["t", "s", "s", "t"], shelf: ["t", "t", "w"] };
  const AREA = { stack: ["t", "a", "b"], duo: ["t", "u"], chess: ["t", "a", "b", "u"], shelf: ["t", "u", "w"] };
  const faces2 = (ids, cls) => `<span class="real-tile__faces">${ids.slice(0, 3).map((id, i) => sq(id, cls, `--i:${i}`)).join("")}${ids.length > 3 ? `<span class="real-tile__more">+${ids.length - 3}</span>` : ""}</span>`;
  const whoOf = (b) => [].concat(b.who);
  const itemOf = (b) => b.item || b.items[0];
  const cellPrice = (item) => `<span class="real-tile__price">${item.price ? `<img src="${A}/market-hub/lesha/coin.svg" alt="монет"><span data-count="${item.price}">${item.price}</span>` : "бесплатно"}</span>`;

  function rideTile(b, size, area) {
    const x = b.rides[0];
    return `<div class="real-tile real-tile--ride real-tile--${size}" style="--area:${area}">
      <button class="real-tile__scene pressable" type="button" aria-label="${esc(`${name(x.who)} ${x.kmh} км/ч, ${hhmm(x.ts)}`)}"><span class="feed-ride" data-ride="${x.kmh}" data-who="${x.who}"></span></button>
      ${size === "s" ? "" : `<span class="real-tile__when">${caps(hhmm(x.ts))}</span>`}
      <span class="real-tile__ride"><span class="real-tile__speed"><span data-ride-speed>${x.kmh}</span><span class="feed-ride-post__unit">км/ч</span></span><span class="real-tile__name">${nick(x.who)}</span></span>
    </div>`;
  }

  // фраза малой плитки: кто, что сделал и что купил – «2 друга купили стиль карты «гарри поттер»»
  const sayBuy = (ids, it) => {
    const what = `${ITEM[it.type]?.[0] || "предмет"} «${esc(it.name)}»`;
    if (ids.length > 1) return `<span class="real-tile__who">${count(ids.length, ["друг", "друга", "друзей"])}</span> купили ${what}`;
    return said(ids[0], "купил", "купила", what);
  };

  function buyTile(b, size, area) {
    const it = itemOf(b), ids = whoOf(b), many = ids.length > 1;
    const label = many ? `«${it.name}» у ${count(ids.length, ["друга", "друзей", "друзей"])}` : `${name(ids[0])} – «${it.name}»`;
    if (size === "t") {
      const text = many
        ? (ids.length === 2 && ids.every(name) ? `${nick(ids[0])} и ${nick(ids[1])} – «${esc(it.name)}»` : `«${esc(it.name)}» у ${count(ids.length, ["друга", "друзей", "друзей"])}`)
        : said(ids[0], "купил", "купила", `«${esc(it.name)}»`);
      return `<button class="real-tile real-tile--buy real-tile--t real-half pressable" type="button" style="--area:${area}" aria-label="${esc(label)}">
        <span class="real-half__stage">${cell(it, "real-tile__cell")}${faces2(ids, "real-tile__face")}</span>
        <span class="feed-tile__text">${text} <span class="feed-time">${hhmm(b.ts)}</span></span></button>`;
    }
    const map = it.type === "map_style";
    return `<button class="real-tile real-tile--buy real-tile--s${map ? " real-tile--style" : ""} pressable" type="button" style="--area:${area}" aria-label="${esc(label)}">
      ${map ? `<img class="real-tile__map" src="${esc(it.image_url)}" alt="">${ids.length === 1 ? `<span class="feed-snap__pin real-tile__pin">${pin(ids[0], 36)}</span>` : ""}`
        : `<span class="real-cell__glow real-tile__glow" aria-hidden="true"><img src="${esc(it.image_url)}" alt=""></span><img class="real-cell__art real-tile__item" src="${esc(it.image_url)}" alt="">`}
      ${map && ids.length === 1 ? "" : faces2(ids, "real-tile__face")}${cellPrice(it)}
      <span class="real-tile__say">${sayBuy(ids, it)}</span>
    </button>`;
  }

  const loveTile = (b, area) => `<button class="real-tile real-tile--love real-tile--t pressable" type="button" style="--area:${area}" aria-label="${esc(`${name(b.hub)} и ${name(b.others[0])} теперь друзья`)}">
      ${sq(b.hub, "real-tile__pal real-tile__pal--a")}${sq(b.others[0], "real-tile__pal real-tile__pal--b")}
      <span class="real-love__text real-tile__text">${caps(`друзья ${hhmm(b.ts)}`)}<span class="real-love__title">${line(nick(b.hub))}${name(b.others[0]) ? line(`и ${nick(b.others[0])}`) : ""}</span></span></button>`;

  function tile(x, size, area) {
    const b = x.b;
    if (b.kind === "checkin" || b.kind === "story") {
      const s = b.shots[x.shot || 0];
      const first = !x.shot;
      return shot(b.who, s, { cls: `real-shot--half real-tile real-tile--${size}`, name: first, pill: b.kind === "story" && first ? count(b.shots.length, ["место", "места", "мест"]) : "", style: `--area:${area}` });
    }
    if (b.kind === "rides") return rideTile(b, size, area);
    if (b.kind === "friends") return loveTile(b, area);
    return buyTile(b, size, area);
  }

  function gridBlock(g) {
    const slots = [...(g.tall || []).slice(0, 1), ...(g.small || []), ...(g.tall || []).slice(1), ...(g.wide ? [g.wide] : [])];
    const html = slots.map((x, i) => tile(x, SPAN[g.tpl][i], AREA[g.tpl][i])).join("");
    return `<section class="mag-block real-grid real-grid--${g.tpl}${g.flip ? " real-grid--flip" : ""}" data-io>${html}</section>`;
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
    }
    return "";
  }
  const dayHead = (title, date, first) => `<h2 class="mag-day${first ? " mag-day--first" : ""}">${title}<span class="mag-day__date">${date}</span></h2>`;
  const markNew = (h) => h.replace(/class="mag__caps"/g, 'class="mag__caps mag__caps--new"').replace(/class="feed-time"/g, 'class="feed-time real-time--new"');
  let html = "";
  if (feed.fresh.length) {
    html += feed.fresh.map((b) => markNew(block(b))).join("");
    html += `<p class="caps-label mag-seen-mark" role="separator">новое закончилось</p>`;
  }
  feed.days.forEach((d, i) => {
    html += dayHead(d.title, d.date, !feed.fresh.length && i === 0);
    html += d.blocks.map(block).join("");
  });
  if (!html)
    html = `<div class="feed__empty"><div class="empty-state">
      <img class="empty-state__sticker" src="${A}/stickers/blink.webp" alt="">
      <h3 class="empty-state__title">пока тихо</h3>
      <p class="empty-state__text">добавь друзей – здесь появится всё, что у них происходит</p></div></div>`;
  else if (feed.end) html += `<div class="feed__end"><img src="${A}/stickers/blink.webp" alt=""><span>на этом всё</span></div>`;
  $("#list").innerHTML = html;

  document.querySelectorAll(".real-img").forEach((img) => {
    const done = () => img.classList.add("is-loaded");
    if (img.complete && img.naturalWidth) done(); else { img.addEventListener("load", done); img.addEventListener("error", () => img.classList.add("is-broken")); }
  });

  // ── Движение: как watch() в feed.js – .is-in один раз по появлению, .is-live пока в экране ──
  const screen = $("#screen-feed");
  screen.classList.toggle("feed--motion", motion());
  const rideOf = new Map();
  const mountRides = () => document.querySelectorAll("[data-ride]").forEach((el) => {
    if (el.dataset.mounted || !window.FeedRide) return;
    el.dataset.mounted = "1";
    const out = el.closest("[data-post]")?.querySelector("[data-ride-speed]");
    const r = window.FeedRide.mount(el, { speed: Number(el.dataset.ride), who: { name: name(el.dataset.who), live: P[el.dataset.who].photo }, still: !motion(), out, loop: true, flame: false });
    el.querySelectorAll(".pin__photo").forEach((img) => img.classList.add("pin__photo--flat"));
    rideOf.set(el.closest("[data-io]"), r);
    if (el.closest(".is-in") && motion()) r.play();
  });

  const tween = (ms, fn) => { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / ms); fn(1 - (1 - k) ** 3); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
  const playCount = (el) => { if (!motion()) return; const to = Number(el.dataset.count); setTimeout(() => tween(600, (k) => (el.textContent = Math.round(to * k))), 500); };
  const io = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting, intersectionRatio }) => {
    target.classList.toggle("is-live", isIntersecting && motion());
    const r = rideOf.get(target);
    if (r && !isIntersecting) r.pause();
    else if (r && isIntersecting && target.classList.contains("is-in") && motion() && !r.running) r.play();
    if (intersectionRatio >= 0.35 && !target.classList.contains("is-in")) {
      target.classList.add("is-in");
      if (r) motion() ? r.play() : r.still();
      target.querySelectorAll("[data-count]").forEach(playCount);
    }
  }), { root: $("#scroll"), threshold: [0, 0.35] });
  document.querySelectorAll("[data-io]").forEach((el) => io.observe(el));
  mountRides();
  addEventListener("feedride", mountRides);

  // «хочу такой»: экрана товара в задаче нет – предмет только отвечает на нажатие
  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-want]");
    const art = b?.closest(".real-buy")?.querySelector(".real-cell__art, .real-frame");
    if (!art || !motion()) return;
    art.classList.remove("is-knock"); void art.offsetWidth; art.classList.add("is-knock");
  });

  // колонка: что сделано с данными
  const blocks = feed.days.reduce((s, d) => s + d.blocks.length, 0) + feed.fresh.length;
  const groups = {};
  feed.log.forEach((l) => {
    const k = /разгон/.test(l.what) ? "разгоны" : /друзей в один день|за минуты/.test(l.why) ? "покупки" : /серия/.test(l.why) ? "серии" : /место|одно фото/.test(l.why) ? "повтор места" : /имени/.test(l.why) ? "без имени и ника" : "прочее";
    (groups[k] ||= []).push(l);
  });
  $("#log").innerHTML = `<p class="spec__lead">${count(api.items.length, ["событие", "события", "событий"])} → ${count(blocks, ["блок", "блока", "блоков"])} в ${count(feed.days.length, ["дне", "днях", "днях"])}</p>`
    + Object.entries(groups).map(([k, list]) => `<section class="spec__card"><h3 class="spec__title">${k} ${list.length}</h3><ul class="spec__list">${list.map((l) => `<li>${esc(l.what)}: ${esc(l.why)}</li>`).join("")}</ul></section>`).join("");
})();
