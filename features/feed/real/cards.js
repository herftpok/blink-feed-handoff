/* Каталог карточек ленты (features/feed/cards.html): каждый вид блока при всех входных данных и во всех формах,
 * в которых он встаёт в ленту (крупно, в сетке T / S / W, лентой, каруселью). Рисует real.js – те же функции, что в ленте;
 * здесь только данные (люди стенда, предметы маркета) и раскладка по разделам. Блоки собраны напрямую в форме, которую
 * отдаёт feed-rules.js, поэтому видно и то, до чего на живых данных очередь доходит редко. */
(function () {
  const A = "../../assets";
  const TS = 1797329100;                                              // 15.12, 13:05 по Москве

  // люди стенда (real/demo.json) и крайние случаи: без фото, без имени, длинное имя, пол не указан
  const PEOPLE = [
    [1, "наташка", 2, "people/photo-1.webp"], [2, "тимур", 1, "people/photo-2.webp"], [3, "лёва", 1, "people/photo-3.webp"],
    [4, "соня", 2, "people/photo-4.webp"], [5, "вася", 1, "people/photo-5.webp"], [6, "маша", 2, "people/masha.webp"],
    [7, "алеся", 2, "people/alesya.webp"], [8, "валентин", 1, "people/valentin.webp"], [9, "кира", 2, "people/kekova.webp"],
    [10, "гоша", 1, "people/kapibar.webp"], [11, "рома", 1, "people/tarakanus.webp"],
    [12, "дима", 1, null], [13, "", 2, "people/natashka.webp"], [14, "александра_кристина2009", 2, "people/thumb-photo.webp"], [15, "саша", 0, "people/photo-5.webp"], [16, "", 1, "people/live-hd-2.webp"], [17, "blink news", 0, "system/app-icon.png"],
  ];
  const people = Object.fromEntries(PEOPLE.map(([id, name, sex, ph]) => [id, { id, name, sex, avatar_url: ph ? `${A}/${ph}` : null, online: false, last_online_ts: 0 }]));
  const ids = (...n) => n.map(String);
  const crowd = (n, from = 1) => Array.from({ length: n }, (_, i) => String(((from - 1 + i) % 11) + 1));
  const NONAME = "13", NONAME2 = "16", NOPHOTO = "12", LONG = "14", NOSEX = "15";

  const item = (type, name, price, path) => ({ type, name, price, image_url: `${A}/${path}` });
  const IT = {
    penguin: item("sticker", "пингвин", 7, "market-hub/clear/stickers/penguin.webp"),
    bee: item("sticker", "пчела", 4, "market-hub/clear/stickers/bee.webp"),
    cat: item("sticker", "кот", 12, "market-hub/clear/stickers/cat.webp"),
    anime: item("sticker", "аниме", 15, "market-hub/clear/stickers/anime.webp"),
    emo: item("sticker", "эмо", 9, "market-hub/clear/stickers/emo.webp"),
    free: item("sticker", "сердце", 0, "market-hub/clear/stickers/heart.webp"),
    tail: item("tail", "кристалл", 40, "market-hub/clear/tails/crystal.webp"),
    crown: item("gift", "корона", 50, "market-hub/clear/gifts/crown.webp"),
    potter: item("map_style", "гарри поттер", 90, "map-styles/potter-mid.webp"),
    mine: item("map_style", "майнкрафт", 90, "map-styles/minecraft-mid.webp"),
    slipper: item("sticker", "тапок", 5, "market-hub/clear/stickers/slipper.webp"),
    chihuahua: item("sticker", "чихуахуа", 12, "market-hub/clear/stickers/chihuahua.webp"),
    skull: item("sticker", "череп", 8, "market-hub/clear/stickers/skull.webp"),
    jelly: item("tail", "желе", 30, "market-hub/clear/tails/jelly.webp"),
  };
  const PH = (f) => `${A}/gorky-park/photos/${f}.webp`;
  const SHOTS = [["парк горького", "🌳", "pond-boats"], ["каток", "⛸️", "rink-night"], ["набережная", "🌊", "embankment"], ["фонтан", "⛲", "fountain-roses"],
    ["гараж", "🎨", "garage"], ["крымский мост", "🌉", "krymsky-sunset"], ["нескучный сад", "🌳", "neskuchny-palace"]]
    .map(([place, emoji, f], i) => ({ place, emoji, photo: PH(f), home: false, ts: TS - i * 3000 }));
  const plot = (text, likes, views, n = 1) => ({ cells_count: 3, text, likes, views, snapshot_url: `${A}/feed/demo-hex-${n}.webp` });

  // ── блоки в форме feed-rules.js ───────────────────────────────────────
  const checkin = (who, s = SHOTS[0]) => ({ kind: "checkin", who, shots: [s], ts: s.ts });
  const story = (who, n) => ({ kind: "story", who, shots: SHOTS.slice(0, n).reverse(), ts: TS });
  const pair = (hub, o) => ({ kind: "friends", hub, others: [o], ts: TS });
  const chain = (hub, others) => ({ kind: "friends", hub, others, ts: TS });
  const buy = (who, ...items) => ({ kind: "buy", who, items, ts: TS });
  const together = (who, it) => ({ kind: "together", who, item: it, ts: TS });
  const ride = (who, kmh) => ({ kind: "rides", rides: [{ who, kmh, ts: TS }], ts: TS });
  const home = (who, days, minutes = 12) => ({ kind: "home", who, days, minutes, ts: TS });
  const visit = (who, host, minutes = 40) => ({ kind: "visit", who, host, minutes, ts: TS });
  const answer = (who, mine) => ({ kind: "answer", who, q: mine ? "кто идёт на каток в субботу" : "у тебя можно списать матан, только честно", a: mine ? "я, если ты возьмёшь коньки" : "можно, но беру пирожками", mine, ts: TS });
  const vip = (who) => ({ kind: "vip", who, ts: TS });
  // blink news: пост с превью (вертикаль / квадрат / горизонталь) или текстом; is_read – прочитан ли в чате
  const BN = "17", POST = "Каток в парке Горького открыт ⛸️ Отметься там чекином – друзья увидят тебя на карте";
  const news = (media, read = false, text = POST) => ({ kind: "news", who: BN, text, read, chat: 1565463941562435, msg: 1,
    media: media && { type: 1, preview_url: PH(media[0]), width: media[1], height: media[2] }, ts: TS });
  const pals = (who) => ({ kind: "pals", who, ts: TS });
  const mnew = (count, ...items) => ({ kind: "mnew", count, items: items.map((x, i) => ({ ...x, id: 400 + i })), ts: TS });
  const MSGS = [["5", "кто делал домашку по химии"], ["4", "я, но там половина неправильно"], ["2", "скиньте фотку расписания на завтра"],
    ["1", "физры не будет, физрук заболел"], ["3", "ура"], ["6", "а контрольная по алгебре в силе?"]];

  // сетка: слот – { b, shot? }; порядок слотов – как в gridBlock (высокий, малые, второй высокий, полка)
  const grid = (tpl, tall, small = [], wide = null, flip = false) => ({ kind: "grid", tpl, flip, tall, small, wide });
  const s = (b, shot) => (shot == null ? { b } : { b, shot });
  const C = (n) => checkin(String(n), SHOTS[n % SHOTS.length]);

  // ── разделы: вход (что меняется в данных) и формы (как блок встаёт в ленту) ──
  const SECTIONS = [
    { id: "checkin", title: "чекин", data: "checkin: фото места, место, эмодзи", rows: [
      ["данные", [["одно фото, соло слева", checkin("1")], ["соло справа – соло чередуют край", checkin("2", SHOTS[1])], ["нет фото человека – буква", checkin(NOPHOTO, SHOTS[2])],
        ["длинное место", checkin("4", { ...SHOTS[3], place: "фонтан у главного входа в парк горького" })], ["место «дома»", checkin("5", { ...SHOTS[4], place: "дома", emoji: "🏡", home: true })],
        ["непросмотренное – время всё равно серое", checkin("6", SHOTS[5]), "new"]]],
      ["формы", [["крупно: соло 233 × 414", checkin("7", SHOTS[6])], ["T в дуэте: два фото", grid("duo", [s(C(1)), s(C(2))])],
        ["T в столбике с двумя S", grid("stack", [s(C(3))], [s(buy("4", IT.bee)), s(home("6", 2))])], ["T в шахматке", grid("chess", [s(C(5)), s(C(6))], [s(vip("7")), s(buy("8", IT.cat))])],
        ["T на полке с разгоном W", grid("shelf", [s(C(9)), s(C(10))], [], s(ride("11", 187)))]]],
    ] },
    { id: "story", title: "серия мест", data: "чекины одного человека подряд (пауза ≤ 48 ч), одно место – одно фото", rows: [
      ["данные", [["2 места – два фото рядом", story("1", 2)], ["3 места – лента с вылетом", story("2", 3)], ["4 места", story("3", 4)], ["5 мест", story("4", 5)], ["7 мест – больше не показываем", story("5", 7)]]],
      ["формы", [["2 места в сетке: дуэт T + T", grid("duo", [s(story("6", 2), 0), s(story("6", 2), 1)])], ["2 места в шахматке", grid("chess", [s(story("7", 2), 0), s(story("7", 2), 1)], [s(ride("8", 143)), s(buy("9", IT.emo))])]]],
    ] },
    { id: "friends", title: "дружба", data: "friends: двое; серия – у одного 2+ дружбы за сутки", rows: [
      ["данные", [["пара", pair("1", "2")], ["пара, у второго нет имени – «новый друг»", pair("3", NONAME)], ["пара с длинным именем", pair(LONG, "4")],
        ["серия: 2 друга", chain("5", ids(6, 7))], ["3 друга", chain("1", ids(2, 3, 4))], ["4 друга – без счётчика", chain("2", ids(5, 6, 7, 8))],
        ["8 друзей – три лица и «+5»", chain("3", crowd(8, 4))], ["бэк прислал 10 из 21 – «21 нового друга»", { ...chain("2", crowd(9, 3)), total: 21 }], ["серия, у друзей нет имён", chain("4", [NONAME, NONAME2])], ["непросмотренное", pair("6", "7"), "new"]]],
      ["формы", [["крупно: одна пара на весь день", pair("8", "9")], ["S: пара рядом с фото", grid("stack", [s(C(1))], [s(pair("10", "11")), s(buy("2", IT.cat))])],
        ["S: «новый друг», у второго нет имени", grid("pair", [], [s(pair("3", NONAME)), s(vip("4"))])], ["S: длинное имя сокращается, смысл – нет", grid("pair", [], [s(pair(LONG, "4")), s(buy(LONG, IT.bee))])],
        ["S: вторая дружба секции серией", grid("pair", [], [s(chain("5", crowd(6, 6))), s(home("8", 2))])],
        ["W: личная карточка, 2 новых друга", grid("bar", [], [], s(chain("7", ids(8, 9))))], ["W: 10 новых друзей – герой, четыре лица и «+6»", grid("bar", [], [], s(chain("3", crowd(10, 4))))],
        ["W: сводка, 2 друга", grid("bar", [], [], s(pals(ids(1, 2))))], ["W: сводка, 4 друга", grid("bar", [], [], s(pals(ids(3, 4, 5, 6))))], ["W: сводка, 14 друзей – пять лиц и «+9»", grid("bar", [], [], s(pals(crowd(14, 1))))],
        ["W: крыша над двумя S", grid("roof", [], [s(buy("11", IT.cat)), s(vip("3"))], s(chain("5", crowd(6, 6))))]]],
    ] },
    { id: "gift", title: "подарок", data: "gift: кто дарит, кому, предмет", rows: [
      ["данные", [["наклейка", { kind: "gift", who: "2", to: "1", item: IT.crown, ts: TS }], ["стикер", { kind: "gift", who: "3", to: "4", item: IT.cat, ts: TS }],
        ["хвост", { kind: "gift", who: "5", to: "6", item: IT.tail, ts: TS }], ["у дарителя нет имени", { kind: "gift", who: NONAME, to: "7", item: IT.crown, ts: TS }],
        ["бесплатно – без цены", { kind: "gift", who: "4", to: "5", item: { ...IT.crown, price: 0 }, ts: TS }], ["нет фото у получателя", { kind: "gift", who: "1", to: NOPHOTO, item: IT.crown, ts: TS }], ["длинное имя получателя", { kind: "gift", who: "8", to: LONG, item: IT.crown, ts: TS }]]],
      ["формы", [["только крупно – в сетку не идёт", { kind: "gift", who: "9", to: "10", item: IT.crown, ts: TS }]]],
    ] },
    { id: "buy", title: "покупка", data: "buy: соседние покупки одного человека с паузой ≤ 10 мин – один блок", rows: [
      ["данные", [["1 стикер", buy("1", IT.penguin)], ["1 стикер – наклон в другую сторону", buy("2", IT.bee)], ["хвост", buy("3", IT.tail)], ["наклейка", buy("4", IT.crown)],
        ["бесплатно – цены нет", buy("6", IT.free)], ["пол не указан – через тире", buy(NOSEX, IT.cat)], ["длинный ник", buy(LONG, IT.anime)], ["1 стиль карты – снимок и пин", buy("7", IT.potter)],
        ["2 предмета – веер", buy("8", IT.penguin, IT.cat)], ["3 стикера", buy("9", IT.penguin, IT.cat, IT.anime)], ["5 стикеров – три самых дорогих", buy("10", IT.penguin, IT.cat, IT.anime, IT.bee, IT.emo)],
        ["разные типы – «3 предмета»", buy("11", IT.tail, IT.crown, IT.cat)], ["2 стиля карты", buy("1", IT.potter, IT.mine)], ["непросмотренное", buy("2", IT.emo), "new"]]],
      ["формы", [["крупно: витрина", buy("3", IT.anime)], ["T в дуэте", grid("duo", [s(C(4)), s(buy("5", IT.cat))])], ["S: стикер", grid("stack", [s(C(6))], [s(buy("7", IT.penguin)), s(buy("8", IT.bee))])],
        ["S: стиль карты, один покупатель – пин", grid("stack", [s(C(9))], [s(buy("10", IT.potter)), s(buy("11", IT.free))])]]],
    ] },
    { id: "together", title: "один предмет у нескольких", data: "buy: тот же предмет в тот же день у 2+ друзей", rows: [
      ["данные", [["2 друга с именами – лица на углах", together(ids(1, 2), IT.penguin)], ["2, у одного нет имени", together(["3", NONAME], IT.cat)], ["3 друга – стопка лиц", together(ids(4, 5, 6), IT.bee)],
        ["4 друга – «+1»", together(ids(7, 8, 9, 10), IT.anime)], ["7 друзей – «+4»", together(crowd(7, 2), IT.emo)], ["стиль карты, двое", together(ids(1, 3), IT.potter)], ["стиль карты, 3 друга", together(ids(2, 4, 6), IT.mine)]]],
      ["формы", [["крупно", together(ids(5, 7), IT.cat)], ["T в дуэте", grid("duo", [s(C(8)), s(together(ids(9, 10), IT.penguin))])],
        ["S: стикер у троих", grid("stack", [s(C(11))], [s(together(ids(1, 2, 3), IT.bee)), s(together(ids(4, 5), IT.cat))])], ["S: стиль карты у двоих", grid("stack", [s(C(1))], [s(together(ids(6, 7), IT.potter)), s(buy("8", IT.emo))])]]],
    ] },
    { id: "hex", title: "гексы", data: "hexes: участки одного человека за день, подпись, лайки, просмотры", rows: [
      ["данные", [["1 участок: подпись, лайки, просмотры", { kind: "hex", who: "4", plots: [plot("сегодня собираемся у меня на районе", 158, 2400)], cells: 7, ts: TS }],
        ["без подписи", { kind: "hex", who: "5", plots: [plot("", 12, 340, 2)], cells: 3, ts: TS }], ["0 лайков – счётчика нет", { kind: "hex", who: "6", plots: [plot("кто тоже живёт здесь – пишите", 0, 25)], cells: 3, ts: TS }],
        ["2 участка – карусель", { kind: "hex", who: "7", plots: [plot("ищу, с кем погонять в футбол после школы", 21, 840, 2), plot("кто тоже живёт здесь – пишите", 3, 60)], cells: 6, ts: TS }],
        ["3 участка", { kind: "hex", who: "8", plots: [plot("сегодня собираемся у меня на районе", 92, 1434), plot("", 0, 19, 2), plot("кто тут?", 1, 29)], cells: 9, ts: TS }]]],
      ["формы", [["только крупно – в сетку не идёт", { kind: "hex", who: "9", plots: [plot("кто тут?", 16, 445, 2)], cells: 3, ts: TS }]]],
    ] },
    { id: "rides", title: "разгон", data: "speed: в дне один самый быстрый с именем", rows: [
      ["данные", [["96 км/ч", ride("1", 96)], ["299 км/ч", ride("2", 299)], ["длинный ник", ride(LONG, 187)]]],
      ["формы", [["крупно: живая сцена", ride("3", 143)], ["S: скорость только на пине", grid("pair", [], [s(ride("4", 255)), s(ride(LONG, 187))])],
        ["S в шахматке", grid("chess", [s(C(7)), s(C(8))], [s(ride("9", 210)), s(buy("10", IT.bee))])], ["W на полке", grid("shelf", [s(C(11)), s(C(1))], [], s(ride("2", 276)))]]],
    ] },
    { id: "bday", title: "день рождения", data: "birthday: именинник", rows: [
      ["данные", [["с фото", { kind: "bday", who: "4", ts: TS }], ["без вырезки – фото в рамке", { kind: "bday", who: "7", ts: TS }], ["без фото", { kind: "bday", who: NOPHOTO, ts: TS }], ["длинное имя", { kind: "bday", who: LONG, ts: TS }]]],
      ["формы", [["только крупно", { kind: "bday", who: "9", ts: TS }]]],
    ] },
    { id: "trip", title: "поездка", data: "trip: город, км от дома (от 100), модель города", rows: [
      ["данные", [["есть модель города", { kind: "trip", who: "3", city: "казань", km: 720, land: `${A}/landmarks/kazan-tower.webp`, ts: TS }],
        ["нет модели – справа небо", { kind: "trip", who: "1", city: "сочи", km: 1360, land: null, ts: TS }], ["длинный город", { kind: "trip", who: "2", city: "лос-анджелес", km: 9181, land: null, ts: TS }],
        ["модель с полями – холст 305", { kind: "trip", who: "5", city: "париж", km: 2486, land: `${A}/landmarks/paris.webp`, ts: TS }], ["нет км", { kind: "trip", who: "1", city: "токио", km: null, land: `${A}/landmarks/tokyo.webp`, ts: TS }], ["нет фото", { kind: "trip", who: NOPHOTO, city: "минск", km: 688, land: null, ts: TS }],
        ["пол не указан – «прибывает»", { kind: "trip", who: "15", city: "лос-анджелес", km: 9181, land: null, ts: TS }]]],
      ["формы", [["с моделью города – только крупно", { kind: "trip", who: "5", city: "москва", km: 636, land: `${A}/landmarks/msk-mgu.webp`, ts: TS }],
        ["без модели: T и S в столбике", grid("stack", [s({ kind: "trip", who: "6", city: "нижний новгород", km: 405, land: null, ts: TS })], [s({ kind: "trip", who: "7", city: "москва", km: 1421, land: null, ts: TS }), s({ kind: "trip", who: "15", city: "лос-анджелес", km: 9181, land: null, ts: TS })])]]],
    ] },
    { id: "meet", title: "встреча", data: "meet: кто вместе, идёт ли сейчас; места ближе 1 км за день – одна встреча", rows: [
      ["данные", [["2 с именами", { kind: "meet", who: ids(1, 2), ts: TS }], ["2, у одного нет имени – «соня и друг»", { kind: "meet", who: ["3", NONAME], ts: TS }],
        ["3 друга", { kind: "meet", who: ids(4, 5, 6), ts: TS }], ["4 друга – крайние 36", { kind: "meet", who: ids(7, 8, 9, 10), ts: TS }], ["5 друзей", { kind: "meet", who: crowd(5, 2), ts: TS }],
        ["7 друзей – пять пинов", { kind: "meet", who: crowd(7, 3), ts: TS }], ["началась в другой день – без времени", { kind: "meet", who: ids(2, 9), from: null, ts: TS }], ["идёт сейчас – «сейчас»", { kind: "meet", who: ids(1, 4), live: true, ts: TS }]]],
      ["формы", [["крупно: герой дня или идёт сейчас", { kind: "meet", who: ids(5, 8, 11), ts: TS }],
        ["W от трёх человек", grid("bar", [], [], s({ kind: "meet", who: ids(6, 7, 8), ts: TS }))], ["W: 8 друзей, крыша", grid("roof", [], [s(buy("1", IT.bee)), s(vip("2"))], s({ kind: "meet", who: crowd(8, 4), ts: TS }))],
        ["S: двое", grid("pair", [], [s({ kind: "meet", who: ids(1, 2), ts: TS }), s(buy("9", IT.cat))])], ["S: у одного нет имени", grid("pair", [], [s(vip("5")), s({ kind: "meet", who: ["3", NONAME], ts: TS })])],
        ["S: длинное имя", grid("pair", [], [s({ kind: "meet", who: [LONG, "4"], ts: TS }), s(home("6", 1))])]]],
    ] },
    { id: "home", title: "домой", data: "home: сколько не было, сколько уже дома ", rows: [
      ["данные", [["не было 2 дня", home("4", 2)], ["меньше суток – без пилюли", home("5", 0)], ["пол не указан – без «его / её»", home(NOSEX, 3)], ["your_city – «в твоём городе», пин без домика", { ...home("8", 0), here: true }]]],
      ["формы", [["крупно: полка 358 × 152", home("6", 5)], ["T в дуэте", grid("duo", [s(C(7)), s(home("8", 2))])], ["S в столбике", grid("stack", [s(C(9))], [s(home("10", 1)), s(buy("11", IT.cat))])]]],
    ] },
    { id: "visit", title: "в гостях", data: "visit: гость, хозяин, сколько гость там", rows: [
      ["данные", [["один гость", visit("2", "3")], ["длинный ник гостя", visit(LONG, "4")]]],
      ["формы", [["крупно: полка", visit("5", "6", 103)], ["T в дуэте", grid("duo", [s(C(7)), s(visit("8", "9"))])], ["S в столбике", grid("stack", [s(C(10))], [s(visit("11", "1", 185)), s(buy("2", IT.bee))])]]],
    ] },
    { id: "visits", title: "в гостях, несколько гостей", data: "visit: у одного хозяина за день 2+ гостя – одна карта", rows: [
      ["данные", [["2 гостя", { kind: "visits", host: "4", guests: ids(1, 2), ts: TS }], ["3 гостя", { kind: "visits", host: "5", guests: ids(6, 7, 8), ts: TS }],
        ["4 гостя – 4-й пин 36", { kind: "visits", host: "1", guests: ids(2, 3, 9, 10), ts: TS }], ["5 гостей", { kind: "visits", host: "11", guests: crowd(5, 1), ts: TS }],
        ["7 гостей – пять пинов", { kind: "visits", host: "6", guests: crowd(7, 4), ts: TS }], ["у гостей нет имён – без строки имён", { kind: "visits", host: "2", guests: [NONAME, NONAME2], ts: TS }],
        ["пол хозяина не указан", { kind: "visits", host: "15", guests: ids(1, 2, 3), ts: TS }]]],
      ["формы", [["только крупно: ночная карта", { kind: "visits", host: "3", guests: ids(4, 5, 6), ts: TS }]]],
    ] },
    { id: "guests", title: "гости профиля", data: "guests: сколько смотрели (count), кто (viewers), только blink vip, только последний день", rows: [
      ["данные", [["1 гость", { kind: "guests", who: ids(1), count: 1, ts: TS }], ["2 гостя", { kind: "guests", who: ids(2, 3), count: 2, ts: TS }], ["4 гостя", { kind: "guests", who: ids(4, 5, 6, 7), count: 4, ts: TS }],
        ["6 – четыре лица и «+2»", { kind: "guests", who: crowd(6, 2), count: 6, ts: TS }], ["19, бэк прислал 10", { kind: "guests", who: crowd(10, 1), count: 19, ts: TS }],
        ["без имён", { kind: "guests", who: [NONAME, NONAME2], count: 2, ts: TS }]]],
      ["формы", [["только крупно", { kind: "guests", who: ids(8, 9, 10), count: 3, ts: TS }]]],
    ] },
    { id: "answer", title: "ответ на вопрос", data: "answer: вопрос, ответ, твой ли вопрос (бэк пока не шлёт)", rows: [
      ["данные", [["чужой вопрос", answer("1", false)], ["твой вопрос", answer("2", true)], ["пол не указан", answer(NOSEX, false)]]],
      ["формы", [["крупно: записки без пары", answer("3", false)], ["T в дуэте рядом с одним фото", grid("duo", [s(C(4)), s(answer("5", true))])]]],
    ] },
    { id: "vip", title: "blink vip", data: "vip: кто купил (бэк пока не шлёт)", rows: [
      ["данные", [["теперь VIP", vip("1")], ["длинный ник", vip(LONG)]]],
      ["формы", [["крупно", vip("2")], ["T в дуэте", grid("duo", [s(C(3)), s(vip("4"))])], ["S в столбике", grid("stack", [s(C(5))], [s(vip("6")), s(buy("7", IT.cat))])]]],
    ] },
    { id: "chat", title: "чат школы", data: "chat: школа, новых сообщений, реплики", rows: [
      ["данные", [["реплик нет (стикеры, фото) – без баблов", { kind: "chat", school: "школа № 46", count: 1, msgs: [], ts: TS }], ["1 сообщение – одна реплика", { kind: "chat", school: "школа № 564", count: 1, msgs: MSGS.slice(0, 1), ts: TS }],
        ["2 реплики – без прокрутки", { kind: "chat", school: "школа № 564", count: 4, msgs: MSGS.slice(0, 2), ts: TS }],
        ["6 реплик – листаются", { kind: "chat", school: "лицей № 1535", count: 12, msgs: MSGS, ts: TS }], ["120 сообщений", { kind: "chat", school: "школа № 57", count: 120, msgs: MSGS, ts: TS }]]],
      ["формы", [["только крупно", { kind: "chat", school: "гимназия № 1514", count: 5, msgs: MSGS.slice(2, 4), ts: TS }]]],
    ] },
    { id: "news", title: "blink news", data: "news: пост канала, превью первой картинки или null (бэк шлёт тестерам; в ленте – мок)", rows: [
      ["данные", [["вертикальное превью – до 4:5", news(["rink-night", 1080, 1920])], ["квадратное превью", news(["fountain-roses", 1080, 1080])],
        ["горизонтальное превью", news(["krymsky-sunset", 1920, 1080], true)], ["без превью – только текст", news(null, true, "Починили уведомления о сообщениях. Если они не приходили, обнови приложение")],
        ["длинный текст", news(["embankment", 1080, 1350], false, "Мы обновили карту: теперь видно, где друзья были днём, а где вечером. Нажми на пин друга – и увидишь его путь за сегодня. Если не хочешь, чтобы путь видели, выключи это в настройках приватности")],
        ["длинный текст с переносами, без превью – до 8 строк", news(null, false, "Собирайся, мы едем в лагерь 🏕️\n\nЛетний лагерь Blink Summer Camp пройдёт с 30 сентября по 10 октября (да, осенью! а чё такого, если хочется лета?)\n\n☀️ общение и тусовки с друзьями\n🐸 ежедневные задания и приколы\n🍬 лагерная валюта и призы")],
        ["одна строка", news(["krymsky-sunset", 1920, 1080], true, "Мы обновились 🚀")],
        ["непросмотренное – выглядит так же", news(["garage", 1080, 1920]), "new"]]],
      ["формы", [["только крупно – в сетку не идёт", news(["pond-boats", 1080, 1080], true)]]],
    ] },
    { id: "mnew", title: "новинки маркета", data: "market_new: товары дня (до 10), count – сколько всего новых (бэк шлёт тестерам; в ленте – мок)", rows: [
      ["данные", [["1 стикер – витрина", mnew(1, IT.slipper)], ["1 стиль карты", mnew(1, IT.potter)], ["1 хвост", mnew(1, IT.tail)],
        ["2 товара – стопка", mnew(2, IT.penguin, IT.chihuahua)], ["3 товара", mnew(3, IT.cat, IT.tail, IT.bee)], ["4 товара", mnew(4, IT.anime, IT.crown, IT.skull, IT.emo)],
        ["пришло 3 из 7 – в стопке 3, в заголовке 7", mnew(7, IT.penguin, IT.chihuahua, IT.tail)],
        ["10 товаров – в стопке 5", mnew(10, IT.penguin, IT.bee, IT.cat, IT.anime, IT.emo, IT.slipper, IT.chihuahua, IT.skull, IT.tail, IT.jelly)],
        ["со стилем карты", mnew(3, IT.emo, IT.mine, IT.crown)]]],
      ["формы", [["только крупно – в сетку не идёт", mnew(2, IT.skull, IT.jelly)]]],
    ] },
    { id: "suggest", title: "возможные друзья", data: "maybe_friends: люди с фото, общие друзья; после первого дня", suggest: true, rows: [
      ["данные", [["1 человек", [{ id: "1", mutual: ids(2, 3), n: 6 }]], ["3 человека", [{ id: "4", mutual: ids(5, 6), n: 16 }, { id: "7", mutual: ids(8), n: 3 }, { id: "9", mutual: ids(10, 11), n: 2 }]],
        ["без ника, без общих, 1 общий", [{ id: NONAME, mutual: ids(1, 2), n: 4 }, { id: "5", mutual: [], n: 0 }, { id: "6", mutual: ids(7), n: 1 }]],
        ["длинный ник, 6 человек – лента", [{ id: LONG, mutual: ids(1, 2), n: 21 }, ...ids(2, 3, 4, 5, 6).map((id, i) => ({ id, mutual: ids(7, 8), n: 2 + i }))]]]],
    ] },
    { id: "grids", title: "сетки дня", data: "колонка 2 × 175, ряд 151.5, гаттер 8; T – 1 × 2, S – 1 × 1, W – 2 × 1; через одну зеркалятся", rows: [
      ["шаблоны", [["столбик: T + две S", grid("stack", [s(C(1))], [s(buy("2", IT.cat)), s(home("3", 2))])], ["столбик, зеркально", grid("stack", [s(C(4))], [s(vip("5")), s(visit("6", "7"))], null, true)],
        ["дуэт: T + T", grid("duo", [s(C(8)), s(C(9))])], ["шахматка: T над S, S над T", grid("chess", [s(C(10)), s(C(11))], [s(ride("1", 199)), s(together(ids(2, 3), IT.bee))])],
        ["шахматка, зеркально", grid("chess", [s(C(4)), s(C(5))], [s(buy("6", IT.potter)), s(home("7", 1))], null, true)], ["полка: T, T и W", grid("shelf", [s(C(8)), s(C(9))], [], s(ride("10", 231)))],
        ["без фото: столбик, высокая – покупка", grid("stack", [s(buy("11", IT.penguin))], [s(ride("1", 288)), s(vip("2"))])], ["без фото: высокая – стиль карты", grid("stack", [s(together(ids(3, 4), IT.potter))], [s(buy("1", IT.emo)), s(home("2", 1))], null, true)], ["без фото: дуэт", grid("duo", [s(buy("3", IT.anime)), s(together(ids(4, 5, 6), IT.cat))])],
        ["четвёрка: четыре S", grid("quad", [], [s(pair("1", "2")), s(ride("3", 154)), s({ kind: "trip", who: "4", city: "казань", km: 720, land: null, ts: TS }), s(vip("5"))])],
        ["четвёрка, зеркально", grid("quad", [], [s(pair("6", "7")), s({ kind: "meet", who: ids(5, 1), ts: TS }), s(buy("8", IT.bee)), s(home("9", 2))], null, true)],
        ["ряд из двух S", grid("pair", [], [s(vip("8")), s(buy("9", IT.cat))])], ["одна полка W", grid("bar", [], [], s(ride("10", 210)))],
        ["крыша: W над двумя S", grid("roof", [], [s(ride("11", 201)), s(pair("1", "3"))], s({ kind: "meet", who: crowd(6, 5), ts: TS }))],
        ["крыша, зеркально – полка снизу", grid("roof", [], [s(pair("2", "4")), s(home("5", 3))], s(chain("6", crowd(4, 7))), true)]]],
    ] },
  ];

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // данные стенда – ещё и для страницы правок front-27.html
  window.FeedKit = { pals, TS, people, ids, crowd, NONAME, NONAME2, NOSEX, LONG, IT, SHOTS, checkin, pair, chain, buy, together, ride, home, visit, answer, vip, news, mnew, MSGS, grid, s };
  window.FeedCatalog = {
    api: async () => ({ items: [], people, next_cursor: null }),
    render({ block, markNew, suggestions }) {
      const nav = `<nav class="cat-nav" aria-label="виды карточек">${SECTIONS.map((x) => `<a class="cat-nav__chip pressable" href="#${x.id}">${x.title}</a>`).join("")}</nav>`;
      const body = SECTIONS.map((sec) => `<section class="cat-sec" id="${sec.id}" aria-labelledby="${sec.id}-h">
          <header class="cat-sec__head"><h2 class="cat-sec__title" id="${sec.id}-h">${sec.title}</h2><p class="cat-sec__data">${esc(sec.data)}</p></header>
          ${sec.rows.map(([row, cases]) => `<div class="cat-row"><h3 class="cat-row__title">${row}</h3><div class="cat-row__list">${cases.map(([label, b, flag]) => {
            const h = sec.suggest ? suggestions(b) : flag === "new" ? markNew(block(b)) : block(b);
            return `<figure class="cat-case"><figcaption class="cat-case__label">${esc(label)}</figcaption><div class="cat-case__phone feed__list">${h}</div></figure>`;
          }).join("")}</div></div>`).join("")}
        </section>`).join("");
      return nav + body;
    },
  };
})();
