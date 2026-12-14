/*
 * Разгон в ленте – мини-повтор из «где я был» (features/tracks): ночной город района из векторных данных,
 * камера на орбите, светящийся след, пин в пути с пламенем, машина и выше 120 км/ч – патруль с мигалкой.
 * Модули tracks берём как есть; цикл draw() – сокращённая копия draw() из tracks.js (строки 281–369)
 * без визитов, глушилки и текста сторис. Проигрываем только отрезок за рулём – за 6 s, потом стоп
 * на финальном кадре; пламя и шевроны крутятся, пока пост виден.
 * Пламя рисуется на canvas из той же точки трека, что и светящийся след (сопло – в точке, ось – назад
 * по курсу), поэтому след и пламя – одна линия; DOM-пламя пина в этой сцене выключено.
 * Скорость – по прогрессу, а не по точке трека: монотонно растёт до числа события к 85 % и держится.
 *
 *   window.FeedRide.mount(sceneEl, { speed: 147, who, out }) → { play(), pause(), still() }
 *   out – необязательный элемент вне пина, куда пишется то же число (крупная скорость поверх сцены)
 */
import { loadCity, drawCity } from "../tracks/city-map.js";
import { prepareReplay, replayPoint, orbitView, followView, pursuitPoint, driveHeading } from "../tracks/camera.js";
import { vehiclePresence, drawLightTrail } from "../tracks/concepts.js";

const A = "../../assets";
const RIDE_MS = 6000;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const image = (src) => { const img = new Image(); img.src = src; return img; };
const loaded = (img) => img.complete && img.naturalWidth;
const flame = image(`${A}/pin/fire-trail-atlas.webp`);
const arrows = image(`${A}/pin/arrows.png`);
const reverseArrows = image(`${A}/tails/arrows-reverse.png`);
const mix = (a, b, t) => a + (b - a) * t;

// машина и патруль – один three.js на всю ленту, грузится при первом разгоне в экране
let carPromise = null;
const car = () => (carPromise ||= import("../tracks/car.js").then((m) => m.makeCar()).catch(() => null));

// день – сценарий 5 ноября (Васильевский остров) из tracks/data.js, разгон до нужной скорости
function dayFor(speed) {
  const base = scenarios.find((s) => s.date === "2026-11-05");
  const guides = base.guides.map((g) => (g.acceleration ? { ...g, acceleration: [speed > 120 ? 66 : 40, speed] } : g));
  return buildDay({ ...base, guides });
}

const START = 20, REACH = 0.85;
const speedAt = (k, speed) => Math.round(START + (speed - START) * (1 - (1 - Math.min(1, k / REACH)) ** 2));

const HOLD = 1600;                                  // в цикле: финальный кадр держится, потом разгон заново

function mount(scene, { speed, who, still = false, out = null, loop = false, flame: withFlame = true }) {
  const day = dayFor(speed);
  const route = prepareReplay(day);
  const runs = [...new Set(route.runs)].filter(Boolean);
  const drive = runs.find((r) => r.mode === "drive" && !r.gap);
  const from = drive.start, to = drive.end - (drive.end - drive.start) * 0.002;
  const path = new Path2D();
  for (const run of runs) {
    if (run.gap) continue;
    run.curve.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y)));
  }
  const sample = (p) => {
    const pos = replayPoint(route, p);
    if (pos.mode === "drive") pos.heading = driveHeading(pos.curve, pos.travelled);
    else {
      const a = replayPoint(route, Math.max(0, p - 0.009)), b = replayPoint(route, Math.min(1, p + 0.009));
      pos.heading = Math.atan2(b.y - a.y, b.x - a.x);
    }
    return pos;
  };
  const motion = () => !still && !reduced.matches;
  const cameraAt = (d, s, p, h) => (motion() ? orbitView(d, s, p, h) : followView(d, s, p, h));

  const canvas = document.createElement("canvas");
  canvas.className = "feed-ride__map";
  const host = document.createElement("span");
  host.className = "feed-ride__pin";
  host.innerHTML = window.BlinkPin.markup({ name: who.name, photo: who.live, size: 52, state: "moving", speed: 0, tag: "span", assets: A });
  scene.replaceChildren(canvas, host);
  const value = host.querySelector(".pin__time-value");
  host.querySelector(".pin__motion")?.remove();
  const chevrons = host.querySelector(".pin__badge--arrows");

  let city = null, paintCar = null, p = from, t0 = 0, raf = 0, flameFrame = 0, shown = -1, hit = false;
  const show = (v) => {
    if (v === shown) return;
    shown = v;
    value.textContent = v;
    if (out) out.textContent = v;
  };
  show(still ? speed : START);
  loadCity(day.area).then((c) => { city = c; draw(); });

  function size() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(scene.clientWidth * dpr), h = Math.round(scene.clientHeight * dpr);
    if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  }

  // кадр атласа 160×112 → 90×60 pt, как drawVideoPin в tracks.js: позади точки по курсу
  function paintFlame(ctx, x, y, heading, unit) {
    if (!loaded(flame)) return;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(heading); ctx.scale(unit, unit);
    ctx.drawImage(flame, (flameFrame % 10) * 160, Math.floor(flameFrame / 10) * 112, 160, 112, -84, -30, 90, 60);
    ctx.restore();
  }

  function chevronsAt(time) {
    const arrow = Math.floor(time / 360) % 2 ? reverseArrows : arrows;
    if (chevrons && loaded(arrow) && chevrons.src !== arrow.src) chevrons.src = arrow.src;
  }

  function draw() {
    size();
    if (!canvas.width) return;
    const ctx = canvas.getContext("2d"), w = canvas.width, h = canvas.height;
    const unitsY = (h / w) * 600;
    ctx.save();
    ctx.fillStyle = "#15121f"; ctx.fillRect(0, 0, w, h);
    ctx.scale(w / 600, w / 600);
    const pos = sample(p);
    const view = cameraAt(day, sample, p, unitsY);
    const origin = view.at({ x: 0, y: 0 });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 600, unitsY); ctx.clip();
    ctx.save(); ctx.translate(origin.x, origin.y); ctx.scale(view.scale, view.scale);
    if (view.bounds) ctx.transform(view.a, view.b, view.c, view.d, 0, 0);
    if (city) drawCity(ctx, city, view, unitsY);
    const reach = 370 / view.scale;
    const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, reach);
    halo.addColorStop(0, "rgba(149,90,225,.17)"); halo.addColorStop(0.5, "rgba(29,20,56,.18)"); halo.addColorStop(1, "rgba(12,10,29,.55)");
    ctx.fillStyle = halo;
    const r = view.bounds;
    if (r) ctx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    else ctx.fillRect(view.cx - 300 / view.scale, view.cy - (unitsY * 0.58) / view.scale, 600 / view.scale, unitsY / view.scale);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    drawLightTrail(ctx, path, pos, view.scale, runs);
    ctx.restore(); ctx.restore();

    const { x, y } = view.at(pos);
    const unit = 600 / scene.clientWidth;                 // pt → единицы холста
    // к финишу машина тормозит, а событие – про пик: пламя горит по показанной скорости
    if (withFlame && pos.mode === "drive" && shown > 20) paintFlame(ctx, x, y, view.heading ? view.heading(pos.heading) : pos.heading, unit);
    const chasing = pos.mode === "drive" && pos.speed > 120;
    const beacon = chasing && motion() ? 0.5 - 0.5 * Math.cos(((p - from) * RIDE_MS) / 820 * 2 * Math.PI) : chasing ? 0.5 : 0;
    if (chasing && paintCar) {
      const follower = pursuitPoint(day, sample, route, p, pos, view, unitsY, RIDE_MS / (to - from), cameraAt);
      if (follower) {
        const patrol = view.at(follower);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 600, unitsY); ctx.clip();
        paintCar(ctx, patrol.x, patrol.y, view.heading ? view.heading(follower.heading) : follower.heading, p * 175, beacon);
        ctx.restore();
      }
    }
    if (view.heading) pos.heading = view.heading(pos.heading);
    const presence = paintCar ? vehiclePresence(pos, p, RIDE_MS / (to - from)) : 0;
    let pinX = x, foot = y;
    if (presence > 0) {
      ctx.save(); ctx.globalAlpha = presence;
      const roof = paintCar(ctx, x, y, pos.heading, p * 175, null, null);
      if (roof) { pinX = mix(x, roof.x, presence); foot = mix(y, roof.y, presence); }
      ctx.restore();
    }
    ctx.restore();
    host.style.setProperty("--x", `${(pinX / 600) * 100}%`);
    host.style.setProperty("--y", `${(foot / unitsY) * 100}%`);
    host.style.setProperty("--heading", `${pos.heading}rad`);
    host.style.setProperty("--speed-scale", chasing ? (1.12 + 0.3 * beacon).toFixed(3) : "1");
  }

  function frame(now) {
    if (!t0) t0 = now;
    if (loop && now - t0 > RIDE_MS + HOLD) { t0 = now; hit = false; scene.classList.toggle("is-hit", false); }
    const k = Math.min(1, (now - t0) / RIDE_MS);
    p = from + (to - from) * (1 - (1 - k) ** 2);
    show(speedAt(k, speed));
    // число дошло до события – один «стук» (scene.is-hit в feed.css)
    if (!hit && k >= REACH) { hit = true; scene.classList.add("is-hit"); }
    flameFrame = Math.floor(now * 0.03) % 60;
    chevronsAt(now);
    draw();                                         // после финиша город стоит, живут пламя, шевроны и мигалка
    raf = requestAnimationFrame(frame);
  }

  return {
    running: false,
    async play() {
      cancelAnimationFrame(raf);
      if (!motion()) return this.still();
      this.running = true;
      paintCar = paintCar || (await car());
      t0 = 0; hit = false; scene.classList.remove("is-hit"); show(START);
      raf = requestAnimationFrame(frame);
    },
    pause() { cancelAnimationFrame(raf); this.running = false; },
    still() {
      cancelAnimationFrame(raf);
      this.running = false;
      p = to; flameFrame = 0; draw(); show(speed);
    },
    setStill(v) { still = v; },
  };
}

window.FeedRide = { mount };
window.dispatchEvent(new Event("feedride"));
