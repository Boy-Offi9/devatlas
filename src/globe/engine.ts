/* devatlas globe engine — dotted-land orthographic globe on a 2D canvas.
 *
 * World view: slow spin, drag to rotate, Ghana pulses. Zoom in (click Ghana or
 * call focus()) and the dots get dense, Ghana’s outline appears, and every region
 * becomes a clickable marker sized by developer count.
 *
 * Land: Natural Earth 110m rings. The Ghana outline and region centres are
 * hand-placed approximations — fine for a graphic, not for surveying.
 */
import { LAND_RINGS } from "./land";

const W = 420, CX = 210, CY = 210, R0 = 200;
const D = Math.PI / 180;
const BASE_TILT = -0.35;
const ZOOM = 13.1;                      // R0 × ZOOM ≈ 2620 units per radian in Ghana view
const GHANA = { lat: 7.9, lon: -1.0 };

type LonLat = [number, number];
const GHANA_POLY: LonLat[] = [
  [-3.2, 5.1], [-2.1, 4.73], [-1.0, 5.0], [0.0, 5.6], [0.9, 5.8], [1.2, 6.1],
  [0.7, 6.9], [0.6, 7.5], [0.55, 8.2], [0.35, 8.9], [0.15, 9.6], [0.0, 10.3],
  [0.0, 11.1], [-0.7, 11.1], [-2.9, 11.0], [-2.7, 10.4], [-2.8, 9.6],
  [-2.6, 8.8], [-2.7, 8.0], [-2.9, 7.3], [-3.1, 6.5], [-3.0, 5.8],
];

export const REGION_GEO: Record<string, [number, number]> = {
  "Ahafo": [7.0, -2.4], "Ashanti": [6.7, -1.6], "Bono": [7.7, -2.3],
  "Bono East": [7.9, -1.1], "Central": [5.6, -1.2], "Eastern": [6.4, -0.5],
  "Greater Accra": [5.75, -0.1], "Northern": [9.5, -1.0], "North East": [10.5, -0.6],
  "Oti": [7.9, 0.3], "Savannah": [9.0, -1.8], "Upper East": [10.8, -0.8],
  "Upper West": [10.3, -2.3], "Volta": [6.7, 0.45], "Western": [5.3, -2.2],
  "Western North": [6.3, -2.7],
};

export interface RegionPoint { name: string; count: number }
export interface GlobeOptions {
  onSelect?: (region: string) => void;
  onFocusChange?: (focused: boolean) => void;
}
export interface GlobeEngine {
  setRegions(list: RegionPoint[]): void;
  setActive(name: string | null): void;
  refreshColors(): void;
  focus(): void;
  unfocus(): void;
  /** swing the globe towards a region (focused view) before its list scrolls in */
  peek(name: string): void;
  destroy(): void;
  /** test hooks */
  _state: State;
  _step(): void;
  _draw(): void;
}

interface Marker { name: string; count: number; x: number; y: number; z: number; rad: number }
interface State {
  rot: number; tilt: number; k: number; tRot: number; tTilt: number; tK: number;
  focused: boolean; dragging: boolean; spin: boolean;
  hover: string | null; active: string | null; regions: RegionPoint[]; pts: Marker[];
}
interface Colors { ink: string; hot: string; paper: string; gInk: string; gHot: string; gLine: string; gLimb: string }

// ---------- geometry (module-level: computed once, shared by every engine) ----------
const bbox = LAND_RINGS.map((r) => {
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
  for (const [x, y] of r) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, x1, y0, y1] as const;
});

function inRing(ring: readonly LonLat[], lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function landAt(lon: number, lat: number): boolean {
  let inside = false;
  for (let k = 0; k < LAND_RINGS.length; k++) {
    const [x0, x1, y0, y1] = bbox[k]!;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    if (inRing(LAND_RINGS[k]!, lon, lat)) inside = !inside;
  }
  return inside;
}
export const inGhana = (lon: number, lat: number) => inRing(GHANA_POLY, lon, lat);

type Dot = [lat: number, lon: number, ghana: boolean];
function grid(latA: number, latB: number, lonA: number, lonB: number, step: number, trustOutline = false): Dot[] {
  const pts: Dot[] = [];
  for (let lat = latA; lat <= latB; lat += step)
    for (let lon = lonA; lon <= lonB; lon += step) {
      const gh = inGhana(lon, lat);
      // at zoom the 110m coastline is cruder than the Ghana outline, so the outline wins
      if ((gh && trustOutline) || landAt(lon, lat)) pts.push([lat, lon, gh]);
    }
  return pts;
}
let LAND: Dot[] | null = null;
let DENSE: Dot[] | null = null;
const world = () => (LAND ??= grid(-56, 75, -180, 180, 2.2));
const dense = () => (DENSE ??= grid(-1.5, 17.5, -10.5, 8.5, 0.15, true));
const wrap = (d: number) => ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

export function createGlobe(canvas: HTMLCanvasElement, opts: GlobeOptions = {}): GlobeEngine {
  const ctx = canvas.getContext("2d");
  const st: State = {
    rot: 0, tilt: BASE_TILT, k: 1, tRot: 0, tTilt: BASE_TILT, tK: 1,
    focused: false, dragging: false,
    spin: !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches),
    hover: null, active: null, regions: [], pts: [],
  };
  let col: Colors = { ink: "#000", hot: "#e85d1f", paper: "#fff", gInk: "#000", gHot: "#e85d1f", gLine: "#ccc", gLimb: "#aaa" };
  let raf = 0, last = 0, dead = false;
  let cssScale = 1;                       // rendered px per canvas unit (a phone shows 420 units in ~330px)
  const measure = () => { if (canvas.clientWidth) cssScale = canvas.clientWidth / W; };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
  ro?.observe(canvas); measure();

  function readColors() {
    const s = getComputedStyle(document.documentElement);
    const v = (n: string, fallback: string) => s.getPropertyValue(n).trim() || fallback;
    col = {
      ink: v("--ink", col.ink), hot: v("--hot", col.hot), paper: v("--paper", col.paper),
      gInk: v("--g-ink", col.gInk), gHot: v("--g-hot", col.gHot), gLine: v("--g-line", col.gLine), gLimb: v("--g-limb", col.gLimb),
    };
  }

  function proj(lat: number, lon: number): [number, number, number] {
    const la = lat * D, lo = lon * D + st.rot;
    const x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
    const y2 = y * Math.cos(st.tilt) - z * Math.sin(st.tilt);
    const z2 = y * Math.sin(st.tilt) + z * Math.cos(st.tilt);
    const R = R0 * st.k * 0.98;
    return [CX + x * R, CY - y2 * R, z2];
  }

  // ---------- drawing ----------
  function polyline(c: CanvasRenderingContext2D, points: [number, number, number][]) {
    c.beginPath();
    let pen = false;
    for (const [px, py, z] of points) {
      if (z < 0.05) { pen = false; continue; }
      if (pen) c.lineTo(px, py); else { c.moveTo(px, py); pen = true; }
    }
    c.stroke();
  }

  function drawGraticule(c: CanvasRenderingContext2D, f: number) {
    c.strokeStyle = col.gLine; c.lineWidth = 0.5;
    if (f < 0.98) {
      c.globalAlpha = 0.5 * (1 - f);
      for (let lon = 0; lon < 360; lon += 30) { const p: [number, number, number][] = []; for (let la = -90; la <= 90; la += 4) p.push(proj(la, lon)); polyline(c, p); }
      for (let la = -60; la <= 60; la += 30) { const p: [number, number, number][] = []; for (let lon = 0; lon <= 360; lon += 4) p.push(proj(la, lon)); polyline(c, p); }
    }
    if (f > 0.02) {
      c.globalAlpha = 0.55 * f;
      for (let lon = -10; lon <= 8; lon += 2) { const p: [number, number, number][] = []; for (let la = 0; la <= 16; la += 1) p.push(proj(la, lon)); polyline(c, p); }
      for (let la = 0; la <= 16; la += 2) { const p: [number, number, number][] = []; for (let lon = -10; lon <= 8; lon += 1) p.push(proj(la, lon)); polyline(c, p); }
    }
    c.globalAlpha = 1;
  }

  function drawLand(c: CanvasRenderingContext2D, pts: Dot[], alpha: number, size: (z: number) => number, fadeRim: boolean) {
    for (const [lat, lon, gh] of pts) {
      const [px, py, z] = proj(lat, lon);
      if (z < 0.05 || px < -8 || px > W + 8 || py < -8 || py > W + 8) continue;
      const s = size(z);
      let a = alpha * (0.28 + z * 0.62);
      if (fadeRim) {                       // dissolve towards the lens edge instead of a hard crop
        const edge = (206 - Math.hypot(px - CX, py - CY)) / 60;
        if (edge <= 0) continue;
        a *= Math.min(1, edge);
      }
      c.fillStyle = gh ? col.gHot : col.gInk;
      c.globalAlpha = a;
      c.fillRect(px - s / 2, py - s / 2, s, s);
    }
    c.globalAlpha = 1;
  }

  function drawMarkers(c: CanvasRenderingContext2D, f: number) {
    st.pts = [];
    if (f < 0.5) return;
    const a = (f - 0.5) * 2;
    const fontPx = Math.min(15, Math.max(10, 11 / cssScale));   // ~11 rendered px whatever the canvas size
    const minRad = 5 / cssScale;                                 // keep markers finger-sized
    c.font = `${fontPx}px ui-monospace, Menlo, monospace`;
    c.textBaseline = "middle";
    const items: Marker[] = [];
    for (const r of st.regions) {
      const g = REGION_GEO[r.name]; if (!g) continue;
      const [x, y, z] = proj(g[0], g[1]);
      if (z > 0.05) items.push({ name: r.name, count: r.count, x, y, z, rad: Math.max(minRad, 3.5 + Math.sqrt(r.count) * 0.55) });
    }
    items.sort((p, q) => q.count - p.count);   // big regions claim label space first
    const placed: { x: number; y: number; w: number; h: number; self?: Marker }[] =
      items.map((p) => ({ x: p.x - p.rad, y: p.y - p.rad, w: p.rad * 2, h: p.rad * 2, self: p }));
    for (const p of items) {
      const on = p.name === st.active, hv = p.name === st.hover;
      c.globalAlpha = a * (on || hv ? 0.4 : 0.22); c.fillStyle = col.hot;
      c.beginPath(); c.arc(p.x, p.y, p.rad, 0, Math.PI * 2); c.fill();
      c.globalAlpha = a; c.strokeStyle = col.hot; c.lineWidth = on || hv ? 2 : 1.2;
      c.beginPath(); c.arc(p.x, p.y, p.rad, 0, Math.PI * 2); c.stroke();
      c.fillStyle = col.hot; c.beginPath(); c.arc(p.x, p.y, 2, 0, Math.PI * 2); c.fill();
      st.pts.push(p);
    }
    for (const p of items) {
      const w = c.measureText(p.name).width, h = fontPx + 2, gap = p.rad + 4;
      const force = p.name === st.active || p.name === st.hover;
      const tries: [number, number][] = [[p.x + gap, p.y - h / 2], [p.x - gap - w, p.y - h / 2], [p.x - w / 2, p.y - gap - h], [p.x - w / 2, p.y + gap]];
      for (const [x, y] of tries) {
        const hit = placed.some((r) => r.self !== p && x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
        if (hit && !force) continue;
        placed.push({ x, y, w, h });
        c.globalAlpha = a; c.lineWidth = 3; c.lineJoin = "round";
        c.strokeStyle = col.paper; c.strokeText(p.name, x, y + h / 2);
        c.fillStyle = force ? col.hot : col.ink; c.fillText(p.name, x, y + h / 2);
        break;
      }
    }
    c.globalAlpha = 1;
  }

  function draw() {
    if (!ctx) return;
    const c = ctx;
    const R = R0 * st.k * 0.98, lens = Math.min(R, 206);
    const f = Math.max(0, Math.min(1, (st.k - 1) / (ZOOM - 1)));
    c.clearRect(0, 0, W, W);
    c.save();
    c.beginPath(); c.arc(CX, CY, lens, 0, Math.PI * 2); c.clip();
    drawGraticule(c, f);
    if (f < 0.98) drawLand(c, world(), 1 - f, (z) => 1.2 + z * 2.4, false);
    if (f > 0.02) {
      drawLand(c, dense(), f, () => 2.7, true);
      c.strokeStyle = col.gHot; c.lineWidth = 1.4; c.globalAlpha = 0.85 * f; c.lineJoin = "round";
      polyline(c, [...GHANA_POLY, GHANA_POLY[0]!].map(([lon, lat]) => proj(lat, lon)));
      c.globalAlpha = 1;
    }
    if (f < 0.95) {                         // pulsing Ghana marker in world view
      const pulse = 5 + 3.5 * Math.sin(Date.now() / 500);
      const [gx, gy, gz] = proj(GHANA.lat, GHANA.lon);
      if (gz > 0.05) {
        c.strokeStyle = col.gHot; c.globalAlpha = Math.max(0, 0.9 - pulse / 8) * (1 - f);
        c.beginPath(); c.arc(gx, gy, pulse + 3, 0, Math.PI * 2); c.stroke();
        c.fillStyle = col.gHot; c.globalAlpha = 0.9 * (1 - f);
        c.beginPath(); c.arc(gx, gy, 4, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      }
    }
    drawMarkers(c, f);
    c.restore();
    c.strokeStyle = col.gLimb; c.lineWidth = 1;
    c.beginPath(); c.arc(CX, CY, lens, 0, Math.PI * 2); c.stroke();
  }

  // ---------- animation ----------
  function step() {
    const e = 0.14;
    st.k += (st.tK - st.k) * e; if (Math.abs(st.tK - st.k) < 0.002) st.k = st.tK;
    st.tilt += (st.tTilt - st.tilt) * e;
    if (st.focused) st.rot += wrap(st.tRot - st.rot) * e;
    else if (!st.dragging && st.spin) st.rot += 0.0016;
  }
  function tick(now: number) {
    if (dead) return;
    if (now - last >= 33) { step(); draw(); last = now; }   // ~30fps is plenty
    raf = requestAnimationFrame(tick);
  }

  function setFocused(v: boolean) { st.focused = v; opts.onFocusChange?.(v); }
  function focus() {
    st.tK = ZOOM; st.tTilt = GHANA.lat * D;
    st.tRot = -GHANA.lon * D + Math.round((st.rot + GHANA.lon * D) / (2 * Math.PI)) * 2 * Math.PI;
    setFocused(true);
  }
  function unfocus() { st.tK = 1; st.tTilt = BASE_TILT; st.hover = null; setFocused(false); }
  function peek(name: string) {
    const g = REGION_GEO[name]; if (!g) return;
    st.tRot = -g[1] * D + Math.round((st.rot + g[1] * D) / (2 * Math.PI)) * 2 * Math.PI;
    st.tTilt = g[0] * D;
    st.active = name;
  }

  // ---------- input ----------
  const local = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / (r.width || W), ((e.clientY - r.top) * W) / (r.height || W)];
  };
  const regionAt = (x: number, y: number) => {
    let best: Marker | null = null, bd = 1e9;
    for (const p of st.pts) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= p.rad + Math.max(7, 16 / cssScale) && d < bd) { best = p; bd = d; }
    }
    return best;
  };
  const nearGhana = (x: number, y: number) => {
    const [gx, gy, gz] = proj(GHANA.lat, GHANA.lon);
    return gz > 0.05 && Math.hypot(gx - x, gy - y) < 30;
  };

  let down: { x: number; y: number; rot: number; tilt: number; moved: boolean } | null = null;
  const TILT_MIN = -1.15, TILT_MAX = 0.9;      // keep the poles/glance angles sane
  const onDown = (e: PointerEvent) => {
    const [x, y] = local(e);
    down = { x, y, rot: st.rot, tilt: st.tTilt, moved: false };
    st.dragging = !st.focused;
    if (st.focused) st.hover = regionAt(x, y)?.name ?? null;   // touch has no hover: show the label on press
    canvas.setPointerCapture?.(e.pointerId);
    if (!st.focused) canvas.classList.add("dragging");
  };
  const onMove = (e: PointerEvent) => {
    const [x, y] = local(e);
    if (down) {
      if (Math.hypot(x - down.x, y - down.y) > 4) down.moved = true;
      if (!st.focused) {
        st.rot = down.rot + (x - down.x) * 0.01;
        if (e.pointerType !== "touch") {         // vertical drags on touch belong to page scrolling (touch-action: pan-y)
          st.tilt = Math.max(TILT_MIN, Math.min(TILT_MAX, down.tilt + (y - down.y) * 0.008));
          st.tTilt = st.tilt;                   // keep the easing target under the pointer
        }
      }
      return;
    }
    const hit = st.focused ? regionAt(x, y) : null;
    st.hover = hit ? hit.name : null;
    canvas.classList.toggle("pointer", !!hit || (!st.focused && nearGhana(x, y)));
  };
  const endDrag = () => { down = null; st.dragging = false; canvas.classList.remove("dragging"); };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const [x, y] = local(e), moved = down.moved;
    endDrag();
    if (moved) return;
    if (st.focused) { const hit = regionAt(x, y); if (hit) opts.onSelect?.(hit.name); }
    else if (nearGhana(x, y)) focus();
  };
  const onLeave = () => { st.hover = null; };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", onLeave);

  // crisp on retina
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr; canvas.height = W * dpr;
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  readColors();
  raf = requestAnimationFrame(tick);

  return {
    setRegions(list) { st.regions = list; },
    setActive(name) { st.active = name; },
    refreshColors: readColors,
    focus, unfocus, peek,
    destroy() {
      dead = true; cancelAnimationFrame(raf); ro?.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", endDrag);
      canvas.removeEventListener("pointerleave", onLeave);
    },
    _state: st, _step: step, _draw: draw,
  };
}
