/* Карточки-открытки (раунд 37, дизайн «Карточки ленты · 29»): поездка, день рождения, подарок, дружба.
 *
 *   FeedArt.ready              – промис: Montserrat загружен, можно мерить строки
 *   FeedArt.card(b, P, form)   – HTML карточки; form: "l" | "t" | "s" | "w"
 *   FeedArt.paint(root)        – нарисовать фоны (canvas), вызывать после вставки HTML
 *
 * Все размеры – в pt холста 390: L и W – 358 в ширину, S и T – 175. Карточка масштабируется целиком: координата
 * в стилях – число × var(--u), где --u – ширина карточки / её размер в pt. Для текста y – оптический центр строки.
 *
 * Фон (градиент, блики, конфетти, орбиты, зерно) рисует canvas: он детерминирован по b.ts. Люди, предметы, тексты и
 * зоны нажатия – обычный HTML. Фото людей в canvas не попадают: с чужого домена они запретили бы читать пиксели.
 */
(function () {
  const A = "../../assets";
  const C = { white: "#ffffff", black: "#000000", pink: "#ff75e1", ice: "#73edff", lilac: "#cf91ff", yellow: "#ffe421", dark: "#111111" };
  const NB = "\u00a0";
  const SIZE = { trip: { l: [358, 304], t: [175, 311], s: [175, 151.5] }, bday: { l: [358, 208] }, gift: { l: [358, 324] },
    friends: { l: [358, 270], s: [175, 151.5], w: [358, 151.5] }, pals: { w: [358, 151.5] } };

  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c}`;
  const km = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} км`;

  // ── Текст: меряем заранее, поэтому после вставки ничего не прыгает ───
  const ruler = document.createElement("canvas").getContext("2d");
  const TRACK = -0.016;
  const width = (t, s, wt = 800, track = TRACK) => { ruler.font = `${wt} ${s * 10}px Montserrat`; return ruler.measureText(t).width / 10 + [...String(t)].length * s * track; };
  // имя сокращаем многоточием по буквам
  function fit(t, s, wt, max) {
    if (width(t, s, wt) <= max) return t;
    const a = [...t];
    while (a.length && width(`${a.join("")}…`, s, wt) > max) a.pop();
    return `${a.join("")}…`;
  }
  const vars = (o) => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `--${k}:${typeof v === "number" ? +v.toFixed(4) : v}`).join(";");
  // строка: x, y – точка привязки; не влезла в max – сжимается по горизонтали, смысл не режем
  function text(t, x, y, s, wt, o = {}) {
    const k = o.max ? Math.min(1, o.max / width(t, s, wt, o.track)) : 1;
    return `<span class="art__t art__t--${wt}${o.center ? " art__t--mid" : ""}${o.ink === "black" ? " art__t--black" : ""}" style="${vars({ x, y, s, tr: o.track, sk: o.skew ? `${(Math.atan(o.skew) * 180) / Math.PI}deg` : null, k: k < 1 ? k : null })}">${esc(t).replace(/ /g, NB)}</span>`;
  }

  // ── Предметы и люди ──────────────────────────────────────────────────
  // картинка вписана в квадрат size с центром (x, y); shadow – мягкая тень под предметом
  const sticker = (src, x, y, size, r = 0, shadow = 0, cls = "") => `<img class="art__img ${cls}" src="${esc(src)}" alt="" style="${vars({ x, y, w: size, r: `${r}deg`, sh: shadow || null })}">`;
  // лицо: сквиркл с радиусом 38 % и белой рамкой; нет фото – буква на тёмном
  const face = (P, id, x, y, size, r = 0, border = 2.5) => `<span class="art__face" data-l="${esc((P[id]?.name || "друг")[0])}" style="${vars({ x, y, w: size, r: `${r}deg`, b: border })}">
      <span class="art__photo">${P[id]?.photo ? `<img class="real-img" src="${esc(P[id].photo)}" alt="" decoding="async">` : ""}</span></span>`;
  // готовая вырезка есть только у людей стенда; из приложения приходит фото – тогда рамка 68 % от стороны вырезки
  const CUTS = ["girl-bench", "boy-hood", "boy-glasses", "girl-cafe", "boy-rails"];
  const cutout = (P, id) => {
    if (P[id]?.cutout) return P[id].cutout;
    const f = P[id]?.photo || "", n = CUTS.findIndex((c) => f.includes(`avatar-${c}`)) + 1 || Number(f.match(/people\/photo-(\d)/)?.[1]);
    return n ? `${A}/people-around/cutout-hd-${n}.webp` : null;
  };
  const PAD = 14;                                                          // поле холста вокруг вырезки: контур 4 и тень
  const portrait = (P, id, x, y, size, r, border = 4) => (cutout(P, id)
    ? `<canvas class="art__cut" data-cut="${esc(cutout(P, id))}" data-size="${size}" data-border="${border}" style="${vars({ x, y, w: size + PAD * 2, r: `${r}deg` })}" aria-hidden="true"></canvas>`
    : face(P, id, x, y, size * 0.68, r, border));
  const tag = (t, x, y, w, h, s, o = {}) => `<span class="art__tag${o.light ? " art__tag--light" : ""}" style="${vars({ x, y, w, h, r: `${o.r || 0}deg`, rad: o.rad ?? h / 2 })}"></span>`
    + `<span class="art__spin" style="${vars({ x, y, r: `${o.r || 0}deg` })}">${text(t, 0, -0.5, s, 800, { center: true, max: w - 12, ink: o.light ? "black" : null })}</span>`;
  const fade = (from, to, power) => `<span class="art__fade" style="${vars({ from, to, power })}"></span>`;
  const spark = (x, y, r, a = 0, ink = C.white) => { const k = r * 0.76; return `<path transform="translate(${x} ${y}) rotate(${a})" fill="${ink}" d="M0 ${-r}Q0 0 ${k} 0Q0 0 0 ${r}Q0 0 ${-k} 0Q0 0 0 ${-r}"/>`; };
  const over = (w, h, inner) => `<svg class="art__over" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;

  // ── Карточки ─────────────────────────────────────────────────────────
  function card(b, P, form = "l", o = {}) {
    const [w, h] = SIZE[b.kind][form];
    const large = form === "l", small = w < 200, mid = w / 2;
    const name = (id) => P[id]?.name || "друг";
    const say = (id, m, f, z = "") => (P[id]?.g === "m" ? m : P[id]?.g === "f" ? f : z);
    const zones = [];
    const zone = (x, y, zw, zh, open, id, label, round) => zones.push(`<button class="art__zone${round ? " art__zone--round" : ""}" type="button" data-open="${open}" data-id="${esc(id)}" aria-label="${esc(label)}" style="${vars({ x, y, w: zw, h: zh })}"></button>`);
    const tapFace = (id, x, y, s) => zone(x - s / 2, y - s / 2, s, s, "profile", id, `профиль ${name(id)}`, true);
    let html = "", label = "", bg = "", whole = null;

    const caption = (first, second) => {
      const max = w - (small ? 18 : 32), s1 = small ? 13 : 17, s2 = small ? 16 : 25;
      return text(fit(first, s1, 700, max), mid, h - (small ? 42 : 52), s1, 700, { center: true, max })
        + text(second, mid, h - (small ? 23 : 27), s2, 800, { center: true, max, track: -0.025 });
    };

    // пара: два портрета и сердце
    const pair = (a, z) => {
      const budget = large ? 322 : 157, s = large ? 19 : 13, two = !!P[z]?.name;
      let both = name(a);
      if (two) {
        const room = budget - width(" и ", s, 700) - 3;
        const left = Math.min(width(name(a), s, 700) + 1, Math.max(room / 2, room - width(name(z), s, 700) - 1));
        both = `${fit(name(a), s, 700, left)} и ${fit(name(z), s, 700, room - left)}`;
      }
      const title = two ? "теперь друзья" : "новый друг";
      label = `${name(a)}${two ? ` и ${name(z)}` : ""} ${title}`;
      bg = "pair";
      if (large) {
        html = portrait(P, a, 101, 116, 194, -6) + portrait(P, z, 254, 118, 195, 6) + fade(150, 211, 0.96) + fade(157, 226, 0.78)
          + sticker(`${A}/stickers/heart.webp`, 180, 150, 62, -13, 9)
          + over(w, h, spark(37, 34, 13, -12) + spark(54, 22, 5) + spark(183, 66, 8, 12) + spark(315, 154, 12, 8) + spark(20, 141, 7))
          + text(fit(both, 19, 700, 322), mid, 203, 19, 700, { center: true, max: w - 24 })
          + text(title, mid, 236, 38, 900, { center: true, max: w - 24, skew: -0.15, track: -0.026 });
        tapFace(a, 96, 112, 150); tapFace(z, 262, 112, 150);
      } else {
        html = face(P, a, 62, 54, 69, -11, 3) + face(P, z, 114, 52, 68, 10, 3) + sticker(`${A}/stickers/heart.webp`, 88, 76, 32, -10) + fade(82, h, 0.95) + caption(both, title);
        tapFace(a, 62, 54, 69); tapFace(z, 114, 52, 68);
      }
    };

    // серия и сводка: группа лиц и «+N»
    const crowd = (ids, summary) => {
      const n = Math.max(b.total || 0, ids.length);
      let first = summary ? plural(ids.length, "друг", "друга", "друзей") : name(b.hub);
      let second = summary ? "добавили новых друзей" : plural(n, "новый друг", "новых друга", "новых друзей");
      label = first;
      if (!summary && large) {
        const end = say(b.hub, " добавил", " добавила");
        label = name(b.hub) + end;
        first = fit(first, 17, 700, 323 - width(end, 17, 700)) + end;
        if (n % 10 === 1 && n % 100 !== 11 && end) second = `${n} нового друга`;
      }
      label += ` ${second}`;
      bg = large ? "crowd-l" : "crowd";
      const all = summary ? ids : [b.hub, ...ids];
      if (large) {
        html = face(P, all[0], mid, 78, 101, -4, 4); tapFace(all[0], mid, 78, 101);
        const at = [[82, 67, -13], [271, 71, 12], [114, 140, 11], [243, 141, -9]];
        const row = ids.slice(0, n > 4 || n > ids.length ? 3 : 4);
        row.forEach((id, i) => { const [x, y, r] = at[i]; html += face(P, id, x, y, 66, r, 3); tapFace(id, x, y, 66); });
        if (n > row.length) {
          const [x, y, r] = at[row.length];
          html += tag(`+${n - row.length}`, x, y, 67, 67, 22, { light: true, r, rad: 24 });
          zone(x - 33.5, y - 33.5, 67, 67, "friends", b.hub, `все новые друзья ${name(b.hub)}`, true);
        }
        html += sticker(`${A}/star-burst/star.webp`, 181, 150, 50, 13);
      } else {
        const size = small ? 43 : 62, limit = small ? 4 : 6, step = size * 0.78;
        const more = (!summary && n > ids.length) || all.length > limit;
        const row = all.slice(0, more ? limit - 1 : limit), len = row.length + (more ? 1 : 0);
        const x = (i) => mid + (i - (len - 1) / 2) * step;
        row.forEach((id, i) => {
          html += face(P, id, x(i), 49 + (i % 2 ? 3 : -3), size, (i % 2 ? 1 : -1) * 7, size * 0.05);
          if (!small || i === 0) tapFace(id, x(i), 49 + (i % 2 ? 3 : -3), size);
        });
        if (more) {
          html += tag(`+${n - row.length + (summary ? 0 : 1)}`, x(len - 1), 49, size, size, size * 0.34, { light: true, r: 6, rad: size * 0.38 });
          if (!summary && !small) zone(x(len - 1) - size / 2, 49 - size / 2, size, size, "friends", b.hub, `все новые друзья ${name(b.hub)}`, true);
        }
        if (small && !summary) zone(x(0) + size / 2, 24, (len - 1) * step, 51, "friends", b.hub, `все новые друзья ${name(b.hub)}`, true);
      }
      html += caption(first, second);
    };

    const birthday = () => {
      const who = name(b.who), big = cutout(P, b.who)?.endsWith("3.webp");       // у этой вырезки больше воздуха над головой
      label = `день рождения, ${who}. подарить`;
      whole = ["gift-picker", b.who]; bg = "bday";
      html = portrait(P, b.who, 268, big ? 137 : 124, big ? 201 : 177, 4)
        + sticker(`${A}/market-hub/clear/gifts/crown.webp`, 280, 42, 76, 12, 6) + sticker(`${A}/market/gift.webp`, 194, 171, 83, -8, 8)
        + over(w, h, spark(326, 64, 11, 0, C.black) + spark(173, 76, 7, 0, C.black))
        + text("день рождения", 19, 60, 17, 800, { max: 164, ink: "black" })
        + text(fit(who, 43, 900, 173), 17, 94, 43, 900, { max: 171, track: -0.027, skew: -0.1, ink: "black" })
        + tag("ПОДАРИТЬ", 83, 154, 128, 43, 13, { rad: 16 });
    };

    const trip = () => {
      const who = name(b.who), v = say(b.who, "посетил", "посетила", "прибывает в"), city = b.city || "новый город";
      label = `${who} ${v} город ${city}${b.km ? `, ${km(b.km)} от дома` : ""}`;
      whole = ["profile", b.who]; bg = large ? "trip-l" : "trip";
      if (large) {
        const max = b.land ? 229 : 315;
        const dots = Array.from({ length: 12 }, (_, i) => [[32 + i * 8, 186], [32 + i * 8, 275], [32, 186 + i * 8], [120, 186 + i * 8]]).flat().map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.8"/>`).join("");
        // Париж и Токио – модели с полями вокруг, им нужен холст крупнее
        html = (b.land ? sticker(b.land, 286, 155, /\/(paris|tokyo)\./.test(b.land) ? 305 : 225, 7, 4, "art__land") : "")
          + text(`${fit(who, 17, 700, 110)} ${v} город`, 21, 42, 17, 700, { max }) + text(city, 16, 84, 55, 900, { skew: -0.15, track: -0.027, max })
          + over(w, h, `<path class="art__route" d="M-2 200C95 154 197 227 176 179C158 141 115 208 235 154"/>`)
          + sticker(`${A}/overnights/airplane.webp`, 225, 150, 72, 17)
          + over(w, h, `<g transform="rotate(-10 76 231)" fill="${C.white}">${dots}<path d="M32 186h88v89h-88z"/></g>`)
          + `<span class="art__stamp" data-l="${esc(who[0])}">${P[b.who]?.photo ? `<img class="real-img" src="${esc(P[b.who].photo)}" alt="" decoding="async">` : ""}</span>`
          + (b.km ? tag(`${km(b.km)} от дома`, 190, 252, 131, 28, 12, { r: 4, rad: 8 }) : "");
      } else {
        const tail = ` ${v}`;
        html = face(P, b.who, mid - 15, h * 0.32, small && h < 170 ? 62 : 93, -9, 3) + sticker(`${A}/overnights/airplane.webp`, mid + 34, h * 0.37, h < 170 ? 53 : 76, 7)
          + (h > 170 && b.km ? tag(`${km(b.km)} от дома`, mid, h * 0.65, 133, 30, 13) : "") + fade(h * 0.54, h, 0.8)
          + caption(fit(who, 13, 700, 155 - width(tail, 13, 700)) + tail, `город ${city}`);
      }
    };

    const THING = { gift: "наклейку", sticker: "стикер", tail: "хвост", frame: "рамку", map_style: "стиль карты" };
    const present = () => {
      const it = b.item, known = !!P[b.who]?.name, price = Number(it.price) || 0, thing = THING[it.type] || "подарок";
      const first = known ? `${fit(name(b.who), 21, 700, 250)} дарит` : `${it.type === "gift" ? "наклейка" : thing} в подарок`;
      label = `${known ? `${name(b.who)} дарит ${thing}` : first}${price ? ` за ${price} монет` : ""} «${it.name}»${P[b.to]?.name ? ` для ${P[b.to].name}` : ""}`;
      whole = ["market-item", it.id ?? ""]; bg = "gift";
      html = face(P, b.who, 84, 108, 97, -13, 4) + face(P, b.to, 274, 113, 97, 11, 4) + over(w, h, spark(135, 62, 12) + spark(226, 181, 9)) + fade(149, 300, 0.83)
        + sticker(it.image_url, mid, 125, 133, 4, 0, "art__fly") + text(first, mid, 224, 21, 700, { center: true, max: w - 24 });
      if (price) {
        const l = known ? `${thing} за` : "за", n = String(price), a = width(l, 26, 800), left = (w - a - 39 - width(n, 26, 800)) / 2;
        html += text(l, left, 257, 26, 800) + sticker(`${A}/market/coin.png`, left + a + 18, 258, 26) + text(n, left + a + 36, 257, 26, 800);
      } else if (known) html += text(thing, mid, 257, 26, 800, { center: true });
      html += tag("ТОЖЕ ХОЧУ", mid, 297, 138, 36, 12, { light: true });
    };

    if (b.kind === "friends") b.others.length === 1 && !(b.total > 1) ? pair(b.hub, b.others[0]) : crowd(b.others, false);
    if (b.kind === "pals") crowd(b.who, true);
    if (b.kind === "bday") birthday();
    if (b.kind === "trip") trip();
    if (b.kind === "gift") present();

    const canvas = `<canvas class="art__bg" data-art="${bg}" data-w="${w}" data-h="${h}" data-seed="${1 + (Math.abs(b.ts || 41) % 100000)}" aria-hidden="true"></canvas>`;
    const cls = `art art--${b.kind} art--${form}${o.cls ? ` ${o.cls}` : ""}`, style = vars({ w0: w, h0: h, area: o.area });
    return whole
      ? `<button class="${cls} art--tap" type="button" data-open="${whole[0]}" data-${whole[0] === "market-item" ? "item" : "id"}="${esc(whole[1])}" aria-label="${esc(label)}" style="${style}"><span class="art__in">${canvas}${html}</span></button>`
      : `<div class="${cls}" role="group" aria-label="${esc(label)}" style="${style}"><div class="art__in">${canvas}${html}${zones.join("")}</div></div>`;
  }

  // ── Фон на canvas ────────────────────────────────────────────────────
  const cache = {};
  const load = (src) => (cache[src] ||= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));

  async function background(el) {
    const { art } = el.dataset, w = +el.dataset.w, h = +el.dataset.h, mid = w / 2;
    const img = await load(art.startsWith("trip") ? `${A}/gorky-park/photos/garage.webp` : `${A}/gradients/${art === "gift" ? 16 : 92}.webp`);
    const dpr = Math.min(2.5, Math.max(2, devicePixelRatio || 1));
    el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
    const x = el.getContext("2d", { willReadFrequently: true });
    x.scale(dpr, dpr); x.imageSmoothingQuality = "high";
    let seed = +el.dataset.seed;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const saved = (fn) => { x.save(); fn(); x.restore(); };
    const alpha = (a, fn) => saved(() => { x.globalAlpha *= a; fn(); });
    const fill = (c) => { x.fillStyle = c; x.fillRect(0, 0, w, h); };
    const cover = () => { if (!img) return; const z = Math.max(w / img.width, h / img.height); x.drawImage(img, (w - z * img.width) / 2, (h - z * img.height) / 2, z * img.width, z * img.height); };
    const shade = (a, z, c, max) => { const g = x.createLinearGradient(0, a, 0, z); g.addColorStop(0, `${c}00`); g.addColorStop(1, c); alpha(max, () => { x.fillStyle = g; x.fillRect(0, a, w, h - a); }); };
    const glow = (u, v, r, c, a) => { const g = x.createRadialGradient(u, v, 0, u, v, r); g.addColorStop(0, c); g.addColorStop(1, `${c}00`); alpha(a, () => { x.fillStyle = g; x.fillRect(u - r, v - r, 2 * r, 2 * r); }); };
    const orbit = (u, v, a, b, deg, c, line = 1.5, dash = []) => saved(() => { x.beginPath(); x.ellipse(u, v, a, b, (deg * Math.PI) / 180, 0, Math.PI * 2); x.strokeStyle = c; x.lineWidth = line; x.setLineDash(dash); x.stroke(); });
    const star = (u, v, r, a) => saved(() => { x.translate(u, v); x.rotate((a * Math.PI) / 180); x.beginPath(); x.moveTo(0, -r); for (let i = 0; i < 4; i++) { const z = (i * Math.PI) / 2; x.quadraticCurveTo(0, 0, Math.cos(z) * r * (i % 2 ? 1 : 0.76), Math.sin(z) * r); } x.fillStyle = C.white; x.fill(); });
    const glints = (n) => { for (let i = 0; i < n; i++) { const u = rnd() * w, v = rnd() * h, r = rnd(); alpha(0.3 + 0.7 * r, () => { if (r > 0.85) star(u, v, r * 7, rnd() * 36 - 18); else { x.beginPath(); x.arc(u, v, 0.3 + r, 0, Math.PI * 2); x.fillStyle = C.white; x.fill(); } }); } };

    if (art === "pair") {
      fill(C.dark); cover(); glow(mid, h * 0.55, w * 0.56, C.lilac, 0.88); glints(85);
      orbit(mid, h * 0.46, w * 0.56, h * 0.28, -17, `${C.white}70`, 1.25); orbit(mid, h * 0.47, w * 0.54, h * 0.28, -14, `${C.white}45`, 0.65);
    } else if (art.startsWith("crowd")) {
      fill(C.dark); cover(); glints(60); glow(mid, h * 0.36, w * 0.4, C.lilac, 0.55); shade(h * 0.38, h, C.black, 0.75);
      if (art === "crowd-l") orbit(mid, 100, 167, 61, -13, `${C.white}66`);
    } else if (art === "gift") {
      fill(C.dark); cover(); glints(82); orbit(mid, 120, 168, 60, 13, `${C.white}66`, 1.8);
    } else if (art === "bday") {
      fill(C.yellow); glow(247, 92, 193, C.white, 0.53);
      for (let i = 0; i < 68; i++) {
        const u = rnd() * w, v = rnd() * h;
        if (u < 166 && v > 34 && v < 182) continue;                        // под текстом чисто
        const a = rnd() * 180;
        saved(() => { x.translate(u, v); x.rotate((a * Math.PI) / 180); x.beginPath(); x.roundRect(0, 0, 2 + rnd() * 3, 4 + rnd() * 8, 1); x.fillStyle = [C.black, C.white, C.pink, C.lilac, C.ice][i % 5]; x.fill(); });
      }
    } else {
      // небо – верх фото, развёрнутый на 180°: светлое книзу
      if (img) saved(() => { x.translate(w, h); x.scale(-1, -1); x.drawImage(img, img.width * 0.1, 0, img.width * 0.9, img.height * 0.177, 0, 0, w, h); });
      shade(0, h, C.white, 0.84); glow(mid, h, w * 0.66, C.white, 0.85);
      if (art === "trip-l") alpha(0.23, () => { const g = x.createLinearGradient(0, 0, 0, 149); g.addColorStop(0, C.black); g.addColorStop(1, `${C.black}00`); x.fillStyle = g; x.fillRect(0, 0, w, 150); });
      else orbit(mid, h * 0.34, w * 0.59, h * 0.13, -19, C.white, 1.8, [4, 5]);
    }
    // зерно: убирает ступеньки на градиентах
    const px = x.getImageData(0, 0, el.width, el.height), p = px.data;
    for (let i = 0; i < p.length; i += 4) { const d = (rnd() - 0.5) * 7; p[i] += d; p[i + 1] += d; p[i + 2] += d; }
    x.putImageData(px, 0, 0);
  }

  // вырезка с белым контуром по силуэту: 24 копии силуэта по кругу, сверху сам портрет
  async function cut(el) {
    const img = await load(el.dataset.cut);
    if (!img) return;
    const size = +el.dataset.size, border = +el.dataset.border, dpr = Math.min(2.5, Math.max(2, devicePixelRatio || 1));
    el.width = el.height = Math.round((size + PAD * 2) * dpr);
    const x = el.getContext("2d"), k = size / Math.max(img.width, img.height), iw = img.width * k, ih = img.height * k, u = PAD + (size - iw) / 2, v = PAD + (size - ih) / 2;
    x.scale(dpr, dpr); x.imageSmoothingQuality = "high";
    x.save(); x.shadowColor = "#00000077"; x.shadowBlur = 8 * dpr; x.shadowOffsetY = 8 * dpr * 0.45; x.drawImage(img, u, v, iw, ih); x.restore();
    const mask = document.createElement("canvas"); mask.width = Math.round(iw * dpr); mask.height = Math.round(ih * dpr);
    const m = mask.getContext("2d"); m.drawImage(img, 0, 0, mask.width, mask.height); m.globalCompositeOperation = "source-in"; m.fillStyle = C.white; m.fillRect(0, 0, mask.width, mask.height);
    for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; x.drawImage(mask, u + Math.cos(a) * border, v + Math.sin(a) * border, iw, ih); }
    x.drawImage(img, u, v, iw, ih);
  }

  // фон рисуем за экран до карточки: на экране она уже готова
  function paint(root = document, scroller = null) {
    const io = new IntersectionObserver((list) => list.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      io.unobserve(target);
      (target.dataset.art ? background : cut)(target);
    }), { root: scroller, rootMargin: "1200px 0px" });
    root.querySelectorAll("canvas[data-art], canvas[data-cut]").forEach((c) => io.observe(c));
  }

  const ready = Promise.race([
    Promise.all([600, 700, 800, 900].map((w) => document.fonts.load(`${w} 20px Montserrat`, "аяb1"))),
    new Promise((ok) => setTimeout(ok, 3000)),
  ]);
  window.FeedArt = { ready, card, paint };
})();
