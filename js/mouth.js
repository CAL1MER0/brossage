/**
 * 2D mouth picture with the zone to brush highlighted and an animated toothbrush.
 *
 * The picture is MIRRORED: the child's right side is on the right of the screen,
 * as in a bathroom mirror.
 *
 * Two views:
 *  - "open": upper and lower teeth seen from above/below, as when the mouth is wide open
 *    (chewing and inner surfaces);
 *  - "smile": teeth together seen from the front (outer surfaces).
 */

const NS = 'http://www.w3.org/2000/svg';
const MOUTH_CENTER = { x: 200, y: 210 };

function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
}

const f = (n) => n.toFixed(1);
const lerp = (a, b, t) => a + (b - a) * t;
const norm = (v) => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};

/* ---------- Open view: dental arches seen from above/below ---------- */

// One quadrant, from the middle to the back, for a 7-year-old's mixed teeth:
// new permanent incisors, baby canine, two baby molars, first permanent molar.
const QUADRANT = [
  { kind: 'incisor', w: 23, d: 15 },
  { kind: 'incisor', w: 19, d: 14 },
  { kind: 'canine', w: 19, d: 18 },
  { kind: 'molar', w: 24, d: 25 },
  { kind: 'molar', w: 28, d: 29 },
  { kind: 'molar', w: 32, d: 31 },
];
const GAP = 3;

/** Half-ellipse arch; t = 0 is the middle front, t > 0 the child's right side. */
class Arch {
  constructor({ cx, cy, a, b, upper, scale = 1 }) {
    Object.assign(this, { cx, cy, a, b, upper, scale });
    this.table = [];
    let length = 0;
    let prev = this.point(0);
    const steps = 400;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * (Math.PI / 2);
      const p = this.point(t);
      length += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
      this.table.push([t, length]);
    }
    this.teeth = this._placeTeeth();
  }

  point(t) {
    const y = this.b * Math.cos(t);
    return { x: this.cx + this.a * Math.sin(t), y: this.upper ? this.cy - y : this.cy + y };
  }

  tangent(t) {
    return norm({ x: this.a * Math.cos(t), y: (this.upper ? 1 : -1) * this.b * Math.sin(t) });
  }

  /** Unit vector pointing out of the arch (towards lips and cheeks). */
  outward(t) {
    const tg = this.tangent(t);
    const p = this.point(t);
    const n = { x: tg.y, y: -tg.x };
    return n.x * (p.x - this.cx) + n.y * (p.y - this.cy) >= 0 ? n : { x: -n.x, y: -n.y };
  }

  /** Parameter t at a given arc length from the middle (one side). */
  paramAt(length) {
    const table = this.table;
    if (length <= 0) return 0;
    let lo = 0;
    let hi = table.length - 1;
    if (length >= table[hi][1]) return table[hi][0];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid][1] < length) lo = mid;
      else hi = mid;
    }
    const [t0, l0] = table[lo];
    const [t1, l1] = table[hi];
    return lerp(t0, t1, (length - l0) / (l1 - l0));
  }

  _placeTeeth() {
    const teeth = [];
    for (const side of ['right', 'left']) {
      const sign = side === 'right' ? 1 : -1;
      let length = GAP / 2;
      QUADRANT.forEach((spec, index) => {
        const w = spec.w * this.scale;
        const d = spec.d * this.scale;
        teeth.push({ ...spec, w, d, side, index, t: sign * this.paramAt(length + w / 2) });
        length += w + GAP;
      });
      this.endLength = length;
    }
    this.endT = this.paramAt(this.endLength);
    return teeth;
  }

  sideTeeth(side) {
    return this.teeth.filter((tooth) => tooth.side === side);
  }

  /** Tooth depth around parameter t, interpolated between tooth centres. */
  depthAt(side, t) {
    const teeth = this.sideTeeth(side);
    const at = Math.abs(t);
    if (at <= Math.abs(teeth[0].t)) return teeth[0].d;
    for (let i = 1; i < teeth.length; i += 1) {
      const a = Math.abs(teeth[i - 1].t);
      const b = Math.abs(teeth[i].t);
      if (at <= b) return lerp(teeth[i - 1].d, teeth[i].d, (at - a) / (b - a));
    }
    return teeth[teeth.length - 1].d;
  }

  /**
   * Points along the outer or inner edge of one side, from the back to the middle.
   * Each point has its position, the direction of travel and the direction towards the teeth.
   */
  rim(side, which, count = 40) {
    const sign = side === 'right' ? 1 : -1;
    const out = which === 'outer' ? 1 : -1;
    const points = [];
    for (let i = 0; i <= count; i += 1) {
      const t = sign * lerp(this.endT * 0.97, 0.02, i / count);
      const p = this.point(t);
      const n = this.outward(t);
      const offset = this.depthAt(side, t) / 2 + 6;
      points.push({
        x: p.x + n.x * offset * out,
        y: p.y + n.y * offset * out,
        toTeeth: { x: -n.x * out, y: -n.y * out },
      });
    }
    return withTravel(points);
  }

  /** Points over the molars of one side (chewing surfaces), from the back to the front. */
  molarTrack(side, count = 20) {
    const molars = this.sideTeeth(side).filter((tooth) => tooth.kind === 'molar');
    const from = molars[molars.length - 1].t;
    const to = molars[0].t;
    const points = [];
    for (let i = 0; i <= count; i += 1) {
      const p = this.point(lerp(from, to, i / count));
      points.push({ x: p.x, y: p.y, toTeeth: { x: 0, y: 0 } });
    }
    return withTravel(points);
  }
}

/** Adds the direction of travel to each point of a track. */
function withTravel(points) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    return { ...p, travel: norm({ x: b.x - a.x, y: b.y - a.y }) };
  });
}

function polyline(points) {
  return points.map((p, i) => `${i ? 'L' : 'M'} ${f(p.x)} ${f(p.y)}`).join(' ');
}

function drawOcclusalTooth(parent, arch, tooth, className) {
  const p = arch.point(tooth.t);
  const tg = arch.tangent(tooth.t);
  const angle = (Math.atan2(tg.y, tg.x) * 180) / Math.PI;
  const g = el('g', { class: className, transform: `translate(${f(p.x)} ${f(p.y)}) rotate(${f(angle)})` }, parent);
  const { w, d } = tooth;
  const radius = tooth.kind === 'incisor' ? d * 0.45 : tooth.kind === 'canine' ? Math.min(w, d) * 0.48 : w * 0.3;
  el('rect', { x: f(-w / 2), y: f(-d / 2), width: f(w), height: f(d), rx: f(radius) }, g);
  if (tooth.kind === 'molar') {
    el('path', { class: 'groove', d: `M ${f(-w * 0.22)} 0 L ${f(w * 0.22)} 0 M 0 ${f(-d * 0.2)} L 0 ${f(d * 0.2)}` }, g);
  }
  return g;
}

/* ---------- Smile view: teeth together, seen from the front ---------- */

// From the middle outwards; smaller towards the back to suggest depth.
const SMILE = [
  { w: 30, upper: 50, lower: 40 },
  { w: 25, upper: 43, lower: 37 },
  { w: 23, upper: 47, lower: 41 },
  { w: 21, upper: 38, lower: 33 },
  { w: 18, upper: 33, lower: 29 },
  { w: 15, upper: 27, lower: 24 },
];
const SMILE_GAP = 2.5;
const SMILE_OPENING = { cx: 200, cy: 212, rx: 172, ry: 92 };
const biteY = (x) => 214 - 0.0011 * (x - 200) ** 2;

function smileTeeth() {
  const teeth = [];
  for (const side of ['right', 'left']) {
    const sign = side === 'right' ? 1 : -1;
    let x = 200 + sign * 1.5;
    SMILE.forEach((spec, index) => {
      const x0 = sign > 0 ? x : x - spec.w;
      teeth.push({ ...spec, side, index, x0, xc: x0 + spec.w / 2 });
      x += sign * (spec.w + SMILE_GAP);
    });
  }
  return teeth;
}

/** Height of the upper or lower teeth at x, interpolated between tooth centres. */
function smileHeightAt(teeth, x, row) {
  const side = teeth.filter((t) => t.side === (x >= 200 ? 'right' : 'left'));
  const dx = Math.abs(x - 200);
  const centres = side.map((t) => ({ dx: Math.abs(t.xc - 200), h: t[row] }));
  if (dx <= centres[0].dx) return centres[0].h;
  for (let i = 1; i < centres.length; i += 1) {
    if (dx <= centres[i].dx) {
      return lerp(centres[i - 1].h, centres[i].h, (dx - centres[i - 1].dx) / (centres[i].dx - centres[i - 1].dx));
    }
  }
  return centres[centres.length - 1].h;
}

function drawSmileTooth(parent, tooth, row, className) {
  const yBite = biteY(tooth.xc);
  const h = tooth[row];
  const y = row === 'upper' ? yBite - h : yBite + 1.5;
  el('rect', { class: className, x: f(tooth.x0), y: f(y), width: f(tooth.w), height: f(h), rx: 7 }, parent);
}

/* ---------- The picture ---------- */

export class MouthView {
  constructor(svg) {
    this.svg = svg;
    svg.setAttribute('viewBox', '0 0 400 420');
    svg.innerHTML = '';
    this.upper = new Arch({ cx: 200, cy: 206, a: 134, b: 150, upper: true, scale: 1.2 });
    this.lower = new Arch({ cx: 200, cy: 218, a: 126, b: 138, upper: false, scale: 1.1 });
    this.smile = smileTeeth();
    this._buildOpenView();
    this._buildSmileView();
    this.brush = this._buildBrush();
    this.zone = null;
    this.track = null;
    this.clear();
  }

  _buildOpenView() {
    const g = el('g', { class: 'view view-open' }, this.svg);
    el('ellipse', { class: 'mouth-inside', cx: 200, cy: 210, rx: 188, ry: 198 }, g);
    el('ellipse', { class: 'palate', cx: 200, cy: 145, rx: 86, ry: 64 }, g);
    el('ellipse', { class: 'tongue', cx: 200, cy: 290, rx: 80, ry: 52 }, g);
    el('path', { class: 'tongue-line', d: 'M 200 262 L 200 318' }, g);
    for (const arch of [this.upper, this.lower]) {
      const points = [];
      for (let i = 0; i <= 60; i += 1) points.push(arch.point(lerp(-arch.endT * 1.02, arch.endT * 1.02, i / 60)));
      el('path', { class: 'gum-band', d: polyline(points), 'stroke-width': f(46 * arch.scale) }, g);
      for (const tooth of arch.teeth) drawOcclusalTooth(g, arch, tooth, 'tooth');
    }
    this.openHighlights = el('g', { class: 'highlights' }, g);
    this.openView = g;
  }

  _buildSmileView() {
    const g = el('g', { class: 'view view-smile' }, this.svg);
    const { cx, cy, rx, ry } = SMILE_OPENING;
    const clip = el('clipPath', { id: 'smile-clip' }, el('defs', {}, g));
    el('ellipse', { cx, cy, rx, ry }, clip);
    el('ellipse', { class: 'mouth-inside', cx, cy, rx, ry }, g);

    const inside = el('g', { 'clip-path': 'url(#smile-clip)' }, g);
    const upperEdge = [];
    const lowerEdge = [];
    for (let x = 380; x >= 20; x -= 6) {
      upperEdge.push({ x, y: biteY(x) - 0.55 * smileHeightAt(this.smile, x, 'upper') });
      lowerEdge.push({ x, y: biteY(x) + 0.55 * smileHeightAt(this.smile, x, 'lower') });
    }
    el('path', { class: 'gum', d: `M 20 90 L 380 90 ${polyline(upperEdge).replace('M', 'L')} Z` }, inside);
    el('path', { class: 'gum', d: `M 20 330 L 380 330 ${polyline(lowerEdge).replace('M', 'L')} Z` }, inside);
    for (const tooth of this.smile) {
      drawSmileTooth(inside, tooth, 'upper', 'tooth-front');
      drawSmileTooth(inside, tooth, 'lower', 'tooth-front');
    }
    this.smileHighlights = el('g', { class: 'highlights' }, inside);
    el('ellipse', { class: 'lips', cx, cy, rx: rx + 4, ry: ry + 4 }, g);
    this.smileView = g;
  }

  _buildBrush() {
    // Drawn with the bristles at (0, 0) and the handle along +x.
    const g = el('g', { class: 'brush' }, this.svg);
    el('rect', { class: 'brush-handle', x: 17, y: -5.5, width: 110, height: 11, rx: 5.5 }, g);
    el('rect', { class: 'brush-head', x: -21, y: -10, width: 42, height: 20, rx: 8 }, g);
    for (let i = 0; i < 4; i += 1) {
      el('rect', { class: 'brush-bristle', x: -15 + i * 8, y: -6, width: 5, height: 12, rx: 2.5 }, g);
    }
    return g;
  }

  /** Nothing highlighted, open view, no brush (before the first zone). */
  clear() {
    this.zone = null;
    this.track = null;
    this.openHighlights.innerHTML = '';
    this.smileHighlights.innerHTML = '';
    this._setView('open');
    this.brush.style.display = 'none';
  }

  setPaused(paused) {
    this.svg.classList.toggle('paused', paused);
  }

  _setView(name) {
    this.openView.classList.toggle('active', name === 'open');
    this.smileView.classList.toggle('active', name === 'smile');
  }

  showZone(zone) {
    this.zone = zone;
    this.openHighlights.innerHTML = '';
    this.smileHighlights.innerHTML = '';
    const { surface } = zone.phase;
    const arch = zone.arch === 'lower' ? this.lower : this.upper;

    if (surface === 'outer') {
      this._setView('smile');
      for (const tooth of this.smile.filter((t) => t.side === zone.side)) {
        drawSmileTooth(this.smileHighlights, tooth, 'upper', 'hl hl-tooth');
        drawSmileTooth(this.smileHighlights, tooth, 'lower', 'hl hl-tooth');
      }
      const sign = zone.side === 'right' ? 1 : -1;
      const points = [];
      for (let i = 0; i <= 20; i += 1) {
        const x = 200 + sign * lerp(135, 28, i / 20);
        points.push({ x, y: biteY(x), toTeeth: { x: 0, y: 0 } });
      }
      this.track = withTravel(points);
      this.handleDir = () => ({ x: sign, y: 0 });
    } else {
      this._setView('open');
      if (surface === 'chewing') {
        for (const tooth of arch.sideTeeth(zone.side).filter((t) => t.kind === 'molar')) {
          drawOcclusalTooth(this.openHighlights, arch, tooth, 'hl hl-tooth');
        }
        this.track = arch.molarTrack(zone.side);
      } else {
        const rim = arch.rim(zone.side, 'inner');
        el('path', { class: 'hl hl-rim', d: polyline(rim) }, this.openHighlights);
        this.track = rim;
      }
      // The handle points away from the middle of the mouth, as if coming out of it.
      this.handleDir = (p) => norm({ x: p.x - MOUTH_CENTER.x, y: p.y - MOUTH_CENTER.y });
    }
    this.brush.style.display = '';
  }

  /**
   * Moves the brush: it travels from the back to the front over the zone's time
   * (progress 0 → 1) and makes the zone's movement (timeMs drives the wiggle).
   */
  render(progress, timeMs) {
    if (!this.track || !this.zone) return;
    const track = this.track;
    const pos = Math.min(Math.max(progress, 0), 1) * (track.length - 1);
    const i = Math.min(Math.floor(pos), track.length - 2);
    const k = pos - i;
    const a = track[i];
    const b = track[i + 1];
    const p = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
    const t = timeMs / 1000;
    let dx = 0;
    let dy = 0;
    switch (this.zone.phase.movement) {
      case 'scrub': {
        const s = 7 * Math.sin(2 * Math.PI * 2.2 * t);
        dx = a.travel.x * s;
        dy = a.travel.y * s;
        break;
      }
      case 'circles':
        dx = 5 * Math.cos(2 * Math.PI * 1.6 * t);
        dy = 5 * Math.sin(2 * Math.PI * 1.6 * t);
        break;
      case 'sweep': {
        const s = 6 * Math.abs(Math.sin(Math.PI * 2 * t));
        dx = a.toTeeth.x * s;
        dy = a.toTeeth.y * s;
        break;
      }
      default:
        break;
    }
    const dir = this.handleDir(p);
    const angle = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
    this.brush.setAttribute('transform', `translate(${f(p.x + dx)} ${f(p.y + dy)}) rotate(${f(angle)})`);
  }
}
