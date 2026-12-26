/**
 * 2D mouth picture: little germs on the surfaces being brushed, teeth turning light blue
 * as they get clean (and staying blue), a blinking orange outline on the current zone,
 * and the toothbrush, held with its handle towards the front of the mouth.
 *
 * Everything is drawn from the time brushed so far (render(t)), as in the mock-up.
 *
 * The picture is MIRRORED: the child's right side is on the right of the screen,
 * as in a bathroom mirror.
 *
 * Two views:
 *  - "open": upper and lower teeth seen from above/below, mouth wide open
 *    (chewing and inner surfaces);
 *  - "smile": teeth together seen from the front (outer surfaces, and the end).
 */

const NS = 'http://www.w3.org/2000/svg';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => {
  const v = clamp01(x);
  return v * v * (3 - 2 * v);
};
const f1 = (n) => n.toFixed(1);
const f2 = (n) => n.toFixed(2);
const norm = (v) => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};
const polyline = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'} ${f1(p.x)} ${f1(p.y)}`).join(' ');
const circle = (cx, cy, r) =>
  `M ${f1(cx - r)} ${f1(cy)} a ${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0 a ${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0 `;
const star = (R) => `M 0 ${f1(-R)} Q 0 0 ${f1(R)} 0 Q 0 0 0 ${f1(R)} Q 0 0 ${f1(-R)} 0 Q 0 0 0 ${f1(-R)} Z`;

function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
}

/** Small seeded random generator, so a session's germs can be laid out again identically. */
export function mulberry32(seed) {
  let a = seed;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Germs ---------- */

function smoothClosed(pts) {
  const n = pts.length;
  let d = `M ${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    d +=
      ` C ${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)}` +
      ` ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return `${d} Z`;
}

/** A germ of radius r: bumpy body, eyes looking somewhere, a smile (or an "oh" when brushed). */
function germShapes(r, rnd) {
  const n = [10, 12, 14][Math.floor(rnd() * 3)];
  const bump = 0.07 + rnd() * 0.09;
  const turn = rnd() * Math.PI;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + turn;
    const rr = r * (i % 2 ? 1 - bump : 1 + bump);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  const es = 0.85 + rnd() * 0.3;
  const ex = r * (0.29 + rnd() * 0.08);
  const ey = -r * (0.06 + rnd() * 0.14);
  const er = r * 0.27 * es;
  const pr = r * 0.13 * es;
  const look = (rnd() - 0.5) * pr * 1.4;
  const m = rnd();
  const smile =
    m < 0.5
      ? `M ${f1(-r * 0.3)} ${f1(r * 0.3)} Q 0 ${f1(r * 0.62)} ${f1(r * 0.3)} ${f1(r * 0.3)}`
      : m < 0.8
        ? `M ${f1(-r * 0.4)} ${f1(r * 0.26)} Q 0 ${f1(r * 0.72)} ${f1(r * 0.4)} ${f1(r * 0.26)}`
        : `M ${f1(-r * 0.28)} ${f1(r * 0.4)} Q ${f1(r * 0.05)} ${f1(r * 0.55)} ${f1(r * 0.32)} ${f1(r * 0.24)}`;
  return {
    body: smoothClosed(pts),
    eyes: circle(-ex, ey, er) + circle(ex, ey, er),
    pupils: circle(-ex + look, ey + pr * 0.5, pr) + circle(ex + look, ey + pr * 0.5, pr),
    smile,
    oh: circle(0, r * 0.45, r * 0.15),
  };
}

const GERM_COLORS = [
  ['#a5d940', '#4f8a1f'],
  ['#86cf6a', '#3f8a2c'],
  ['#c4de48', '#6f8a1a'],
  ['#97d150', '#4f8a1f'],
];

/** How many germs a surface gets, and how big: one big, two small, a big and a small, or three tiny. */
function germSet(rnd, big, small) {
  const x = rnd();
  if (x < 0.38) return [big * (0.85 + 0.2 * rnd())];
  if (x < 0.76) return [small * (0.9 + 0.25 * rnd()), small * (0.75 + 0.2 * rnd())];
  if (x < 0.9) return [big * (0.75 + 0.15 * rnd()), small * (0.6 + 0.15 * rnd())];
  return [small * 0.78, small * 0.7, small * 0.64];
}

/** Random spots for germs inside a box (half sizes hw, hh), some reaching over its edge, not piled up. */
function scatter(rnd, rs, hw, hh) {
  const out = [];
  for (const r of rs) {
    let best = null;
    const m = r * 0.55;
    for (let k = 0; k < 40; k += 1) {
      const u = (rnd() * 2 - 1) * Math.max(0, hw - m);
      const v = (rnd() * 2 - 1) * Math.max(0, hh - m);
      const gap = out.reduce((acc, o) => Math.min(acc, Math.hypot(o.u - u, o.v - v) - (o.r + r) * 0.9), Infinity);
      if (!best || gap > best.gap) best = { u, v, r, gap };
      if (gap > 0) break;
    }
    out.push(best);
  }
  return out;
}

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
    for (let i = 0; i <= 400; i += 1) {
      const t = (i / 400) * (Math.PI / 2);
      const p = this.point(t);
      length += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
      this.table.push([t, length]);
    }
    this.teeth = [];
    for (const side of ['right', 'left']) {
      const sign = side === 'right' ? 1 : -1;
      let len = GAP / 2;
      QUADRANT.forEach((spec, index) => {
        const w = spec.w * this.scale;
        const d = spec.d * this.scale;
        this.teeth.push({ kind: spec.kind, w, d, side, index, t: sign * this.paramAt(len + w / 2) });
        len += w + GAP;
      });
      this.endLength = len;
    }
    this.endT = this.paramAt(this.endLength);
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
    const tb = this.table;
    if (length <= 0) return 0;
    let lo = 0;
    let hi = tb.length - 1;
    if (length >= tb[hi][1]) return tb[hi][0];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (tb[mid][1] < length) lo = mid;
      else hi = mid;
    }
    return lerp(tb[lo][0], tb[hi][0], (length - tb[lo][1]) / (tb[hi][1] - tb[lo][1]));
  }

  sideTeeth(side) {
    return this.teeth.filter((x) => x.side === side);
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

  /** Points along the outer or inner edge of one side, from the back to the middle. */
  edge(side, which, count, extra) {
    const sign = side === 'right' ? 1 : -1;
    const out = which === 'outer' ? 1 : -1;
    const pts = [];
    for (let i = 0; i <= count; i += 1) {
      const t = sign * lerp(this.endT * 0.97, 0.02, i / count);
      const p = this.point(t);
      const n = this.outward(t);
      const off = this.depthAt(side, t) / 2 + extra;
      pts.push({ x: p.x + n.x * off * out, y: p.y + n.y * off * out, tx: -n.x * out, ty: -n.y * out });
    }
    return pts;
  }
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
const SMILE_OPENING = { cx: 200, cy: 212, rx: 172, ry: 92 };
const biteY = (x) => 214 - 0.0011 * (x - 200) ** 2;

function smileHeightAt(teeth, x, row) {
  const side = teeth.filter((t) => t.side === (x >= 200 ? 'right' : 'left'));
  const dx = Math.abs(x - 200);
  const c = side.map((t) => ({ dx: Math.abs(t.xc - 200), h: t[row] }));
  if (dx <= c[0].dx) return c[0].h;
  for (let i = 1; i < c.length; i += 1) {
    if (dx <= c[i].dx) return lerp(c[i - 1].h, c[i].h, (dx - c[i - 1].dx) / (c[i].dx - c[i - 1].dx));
  }
  return c[c.length - 1].h;
}

/* ---------- Layout of one session: teeth, germs, when each part turns clean ---------- */

/** The zones as this picture needs them (from session.js flattenZones). */
function zonesForPicture(zones) {
  return zones.map((z) => ({
    kind: z.phase.surface,
    arch: z.arch,
    side: z.side,
    start: z.start,
    dur: z.seconds,
    move: z.phase.movement,
    phase: z.phaseIndex,
  }));
}

export function buildLayout(zones, seed) {
  const ZONES = zonesForPicture(zones);
  const last = ZONES[ZONES.length - 1];
  const total = last.start + last.dur;
  const findZone = (kind, arch, side) =>
    ZONES.find((z) => z.kind === kind && z.side === side && (kind === 'outer' || z.arch === arch));
  const rnd = mulberry32(seed);
  const arches = {
    upper: new Arch({ cx: 200, cy: 206, a: 134, b: 150, upper: true, scale: 1.2 }),
    lower: new Arch({ cx: 200, cy: 218, a: 126, b: 138, upper: false, scale: 1.1 }),
  };
  const g = {
    zones: ZONES,
    total,
    arches,
    gums: [],
    openTeeth: [],
    rims: [],
    items: [],
    tings: [],
    smileTeeth: [],
    smileGums: [],
    brushRims: {},
    innerFront: {},
    molars: {},
    cols: {},
  };
  const addGerm = (it) => {
    const [fill, stroke] = GERM_COLORS[Math.floor(rnd() * GERM_COLORS.length)];
    g.items.push(
      Object.assign(it, {
        shape: germShapes(it.r, rnd),
        germFill: fill,
        germStroke: stroke,
        wob: rnd() * 6,
        rot: (rnd() - 0.5) * 40,
        sparks: [{ dx: 0, dy: 0, R: Math.max(6, it.r * 0.95), delay: 0 }],
      }),
    );
  };
  const sparkleAt = (view, x, y, t1, sparks) => g.items.push({ view, x, y, t1, noDirt: true, sparks });

  for (const name of ['upper', 'lower']) {
    const arch = arches[name];
    const pts = [];
    for (let i = 0; i <= 60; i += 1) pts.push(arch.point(lerp(-arch.endT * 1.02, arch.endT * 1.02, i / 60)));
    g.gums.push({ d: polyline(pts), w: f1(46 * arch.scale) });

    for (const side of ['right', 'left']) {
      const rim = arch.edge(side, 'inner', 60, 7);
      let along = 0;
      rim.forEach((pt, i) => {
        if (i) along += Math.hypot(pt.x - rim[i - 1].x, pt.y - rim[i - 1].y);
        pt.s = along; // distance along the rim, for the side view of the brush
      });
      g.brushRims[`${name}-${side}`] = rim;
      const teeth = arch.sideTeeth(side);
      const canine = teeth.find((x) => x.kind === 'canine');
      const firstMolar = teeth.find((x) => x.kind === 'molar');
      // Between the canine and the first back tooth (t as used by arch.edge).
      g.innerFront[`${name}-${side}`] = { endT: arch.endT, from: (Math.abs(canine.t) + Math.abs(firstMolar.t)) / 2 };
      g.molars[`${name}-${side}`] = arch
        .sideTeeth(side)
        .filter((x) => x.kind === 'molar')
        .reverse();
      for (const which of ['outer', 'inner']) {
        const edge = arch.edge(side, which, 40, 1);
        const zone = which === 'inner' ? findZone('inner', name, side) : findZone('outer', name, side);
        g.rims.push({ d: polyline(edge), zone, which });
        // Germs only on the inner edges: the outer sides are shown, and cleaned, in the front view.
        if (which === 'inner') {
          const place = (uu, r, shift) => {
            const pos = clamp01(uu) * 40;
            const i = Math.min(39, Math.floor(pos));
            const a = edge[i];
            const b = edge[i + 1];
            const k = pos - i;
            const t1 = zone.start + clamp01(uu) * zone.dur + 0.3;
            addGerm({
              view: 'open',
              phase: zone.phase,
              x: lerp(a.x, b.x, k) + a.tx * shift,
              y: lerp(a.y, b.y, k) + a.ty * shift,
              r,
              t0: t1 - 1.6,
              t1,
            });
          };
          const n = 6 + Math.floor(rnd() * 3);
          for (let k = 0; k < n; k += 1) {
            const u = (k + 0.1 + rnd() * 0.8) / n;
            place(u, 4.5 + rnd() * 4.5, -2 + rnd() * 9);
            if (rnd() < 0.25) place(u + 0.035, 3.8 + rnd() * 1.5, -2 + rnd() * 9);
          }
        }
      }
    }

    for (const tooth of arch.teeth) {
      const p = arch.point(tooth.t);
      const tg = arch.tangent(tooth.t);
      const angle = (Math.atan2(tg.y, tg.x) * 180) / Math.PI;
      const { w, d } = tooth;
      const radius = tooth.kind === 'incisor' ? d * 0.45 : tooth.kind === 'canine' ? Math.min(w, d) * 0.48 : w * 0.3;
      let cleanAt;
      if (tooth.kind === 'molar') {
        const z = findZone('chewing', name, tooth.side);
        cleanAt = z.start + (z.dur / 3) * (6 - tooth.index);
        const nrm = arch.outward(tooth.t);
        for (const o of scatter(rnd, germSet(rnd, 11.5, 7.5), w / 2, d / 2)) {
          const t1 = cleanAt - 0.3 - rnd() * 1.6;
          addGerm({
            view: 'open',
            phase: z.phase,
            x: p.x + tg.x * o.u + nrm.x * o.v,
            y: p.y + tg.y * o.u + nrm.y * o.v,
            r: o.r,
            t0: Math.max(cleanAt - 4.8, t1 - 2.4 - rnd()),
            t1,
          });
        }
        sparkleAt('open', p.x, p.y, cleanAt, [
          { dx: 0, dy: 0, R: 17, delay: 0 },
          { dx: 15, dy: -13, R: 8, delay: 0.15 },
          { dx: -14, dy: 11, R: 7, delay: 0.3 },
        ]);
        g.tings.push(cleanAt);
      } else {
        const z = findZone('inner', name, tooth.side);
        const u = clamp01((arch.endT * 0.97 - Math.abs(tooth.t)) / (arch.endT * 0.97 - 0.02));
        cleanAt = z.start + u * z.dur + 0.4;
        sparkleAt('open', p.x, p.y, cleanAt, [{ dx: 0, dy: 0, R: 12, delay: 0 }]);
      }
      g.openTeeth.push({
        transform: `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(angle)})`,
        x: f1(-w / 2),
        y: f1(-d / 2),
        w: f1(w),
        h: f1(d),
        rx: f1(radius),
        groove: tooth.kind === 'molar' ? `M ${f1(-w * 0.22)} 0 L ${f1(w * 0.22)} 0 M 0 ${f1(-d * 0.2)} L 0 ${f1(d * 0.2)}` : '',
        cleanAt,
        arch: name,
        side: tooth.side,
        kind: tooth.kind,
      });
    }
  }

  const smile = [];
  for (const side of ['right', 'left']) {
    const sign = side === 'right' ? 1 : -1;
    let x = 200 + sign * 1.5;
    SMILE.forEach((spec, index) => {
      const x0 = sign > 0 ? x : x - spec.w;
      smile.push({ ...spec, side, index, x0, xc: x0 + spec.w / 2 });
      x += sign * (spec.w + 2.5);
    });
  }
  const upperEdge = [];
  const lowerEdge = [];
  for (let x = 380; x >= 20; x -= 6) {
    upperEdge.push({ x, y: biteY(x) - 0.55 * smileHeightAt(smile, x, 'upper') });
    lowerEdge.push({ x, y: biteY(x) + 0.55 * smileHeightAt(smile, x, 'lower') });
  }
  g.smileGums = [
    `M 20 90 L 380 90 ${polyline(upperEdge).replace('M', 'L')} Z`,
    `M 20 330 L 380 330 ${polyline(lowerEdge).replace('M', 'L')} Z`,
  ];
  g.smile = smile;
  for (const side of ['right', 'left']) g.cols[side] = smile.filter((s) => s.side === side).reverse();
  for (const tooth of smile) {
    const z = findZone('outer', 'both', tooth.side);
    const cleanAt = z.start + (z.dur / 6) * (6 - tooth.index);
    const yb = biteY(tooth.xc);
    const big = Math.min(9.5, tooth.w * 0.4);
    const small = Math.min(6.5, tooth.w * 0.27);
    const faces = ['upper', 'lower'].map((row) => ({ row, h: tooth[row], set: rnd() < 0.15 ? [] : germSet(rnd, big, small) }));
    if (faces.every((fc) => fc.set.length === 0)) faces[0].set = [big];
    for (const fc of faces) {
      const y = fc.row === 'upper' ? yb - fc.h : yb + 1.5;
      g.smileTeeth.push({
        x: f1(tooth.x0),
        y: f1(y),
        w: f1(tooth.w),
        h: f1(fc.h),
        cleanAt,
        side: tooth.side,
        // At the end they turn shiny white, in a wave from the middle outwards.
        shinyAt: total + 0.5 + (Math.abs(tooth.xc - 200) / 180) * 0.6, // after the switch to this view
      });
      const hh = 0.275 * fc.h;
      const cy = fc.row === 'upper' ? yb - hh : yb + 1.5 + hh;
      for (const o of scatter(rnd, fc.set, tooth.w / 2, hh)) {
        const t1 = cleanAt - 0.3 - rnd() * 1.6;
        addGerm({
          view: 'smile',
          phase: z.phase,
          x: tooth.xc + o.u,
          y: cy + o.v,
          r: o.r,
          t0: Math.max(cleanAt - 4.8, t1 - 2.4 - rnd()),
          t1,
        });
      }
    }
    sparkleAt('smile', tooth.xc, yb - 0.25 * tooth.upper, cleanAt, [{ dx: 0, dy: 0, R: 14, delay: 0 }]);
    sparkleAt('smile', tooth.xc, yb + 0.25 * tooth.lower, cleanAt, [{ dx: 0, dy: 0, R: 9, delay: 0.15 }]);
    g.tings.push(cleanAt);
  }
  g.endTwinkles = smile.map((tooth, i) => ({ x: tooth.xc, y: biteY(tooth.xc) + (i % 2 ? 14 : -16), R: 7 + rnd() * 7, ph: rnd() }));
  for (const z of ZONES) {
    if (z.kind !== 'inner') continue;
    for (const k of [1, 2, 3]) if (z.start + (k * z.dur) / 3 < total) g.tings.push(z.start + (k * z.dur) / 3);
  }
  g.tings.sort((a, b) => a - b);
  for (const it of g.items) for (const s of it.sparks || []) s.d = star(s.R);
  const bristles = [];
  for (let i = 0; i < 6; i += 1) for (let j = 0; j < 3; j += 1) bristles.push(circle(-20 + i * 8, -7 + j * 7, 2.6));
  g.bristles = bristles.join('');
  return g;
}

/** Index along a row of teeth: rests on each tooth, then glides to the next one. */
function dwell(u, n) {
  const k = Math.min(n - 1, Math.floor(u * n));
  const v = u * n - k;
  return k + (k < n - 1 ? smooth((v - 0.8) / 0.2) : 0);
}

/** Where the brush is at time t (seconds brushed), and how it moves (wall = seconds of real time). */
/** The point at a distance along a rim (clamped to its ends). */
function rimAt(rim, dist) {
  if (dist <= 0) return rim[0];
  for (let i = 1; i < rim.length; i += 1) {
    if (rim[i].s >= dist) {
      const k = (dist - rim[i - 1].s) / (rim[i].s - rim[i - 1].s);
      return { x: lerp(rim[i - 1].x, rim[i].x, k), y: lerp(rim[i - 1].y, rim[i].y, k) };
    }
  }
  return rim[rim.length - 1];
}

export function brushPose(G, t, wall, still) {
  const z = G.zones.find((zz) => t >= zz.start && t < zz.start + zz.dur);
  if (!z) return null;
  const u = clamp01((t - z.start) / z.dur);
  const amp = still ? 0 : 1;
  let p;
  let dir;
  let dx = 0;
  let dy = 0;
  let profile = null;
  if (z.kind === 'chewing') {
    const arch = G.arches[z.arch];
    const molars = G.molars[`${z.arch}-${z.side}`];
    const s = dwell(u, 3);
    const i = Math.min(Math.floor(s), 1);
    const tt = lerp(molars[i].t, molars[i + 1].t, s - i);
    p = arch.point(tt);
    const tg = arch.tangent(tt);
    const w = 9 * Math.sin(2 * Math.PI * 2.2 * wall) * amp;
    dx = tg.x * w;
    dy = tg.y * w;
    dir = norm({ x: 200 - p.x, y: (z.arch === 'upper' ? -10 : 430) - p.y });
  } else if (z.kind === 'outer') {
    const cols = G.cols[z.side];
    const s = dwell(u, 6);
    const i = Math.min(Math.floor(s), 4);
    const x = lerp(cols[i].xc, cols[i + 1].xc, s - i);
    // The brush stays horizontal along the teeth, front teeth included: it gets a little flatter
    // towards the front, never upright (upright is only for the inner side of the front teeth).
    const ang = (lerp(35, 20, s / 5) * Math.PI) / 180;
    dir = { x: -(z.side === 'right' ? 1 : -1) * Math.cos(ang), y: Math.sin(ang) };
    // Circles from gum to gum: at the top and the bottom of each circle the bristles go
    // GUM_REACH onto the gum above and below. The front teeth are drawn bigger, so the circles
    // grow towards the front. About two circles a second.
    const gumTop = biteY(x) - 0.55 * smileHeightAt(G.smile, x, 'upper');
    const gumBottom = biteY(x) + 0.55 * smileHeightAt(G.smile, x, 'lower');
    const bristles = FACE_BRISTLES / Math.cos(ang); // the bristles above and below the head's middle
    const ry = Math.max(8, (gumBottom - gumTop) / 2 + GUM_REACH - bristles);
    p = { x, y: (gumTop + gumBottom) / 2 };
    dx = 0.8 * ry * Math.cos(2 * Math.PI * 2 * wall) * amp;
    dy = ry * Math.sin(2 * Math.PI * 2 * wall) * amp;
  } else {
    const rim = G.brushRims[`${z.arch}-${z.side}`];
    const pos = u * (rim.length - 1);
    const i = Math.min(Math.floor(pos), rim.length - 2);
    const a = rim[i];
    const b = rim[i + 1];
    const k = pos - i;
    p = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
    const front = G.innerFront[`${z.arch}-${z.side}`];
    if (lerp(front.endT * 0.97, 0.02, pos / (rim.length - 1)) > front.from) {
      // Back teeth: the bristles face the inner side of the teeth, so the head is seen from the
      // side, lying along the teeth, handle towards the front. Each stroke sweeps the bristle
      // tips from the gum to the tooth (« du rouge vers le blanc »), then lifts back.
      // The bristle tips lie along the chord between the rim points half a head before and after,
      // so on a curve both ends touch the teeth and none of the bristles cut into them.
      const here = lerp(a.s, b.s, k);
      const p1 = rimAt(rim, here - 27);
      const p2 = rimAt(rim, here + 27);
      dir = norm({ x: p2.x - p1.x, y: p2.y - p1.y });
      const n = { x: -dir.y, y: dir.x };
      const out = n.x * a.tx + n.y * a.ty >= 0 ? n : { x: -n.x, y: -n.y }; // towards the teeth
      p = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      // Two strokes a second: in towards the tooth, a short moment against it, back to the gum.
      const ph = (wall * 2) % 1;
      const sweep = amp * (ph < 0.5 ? smooth(ph / 0.5) : ph < 0.7 ? 1 : 1 - smooth((ph - 0.7) / 0.3));
      // The rim runs 7 inside the teeth: tips from GUM_REST inside the teeth to touching them.
      const off = 7 - GUM_REST - SIDE_HEAD - SIDE_BRISTLE + sweep * (GUM_REST - 0.5);
      dx = out.x * off;
      dy = out.y * off;
      const rad = Math.atan2(dir.y, dir.x);
      profile = { flip: -Math.sin(rad) * out.x + Math.cos(rad) * out.y < 0 };
    } else {
      // Front teeth: as before (brush upright, as the voice says).
      const st = 7 * Math.abs(Math.sin(Math.PI * 2 * wall)) * amp;
      dx = a.tx * st;
      dy = a.ty * st;
      dir = norm({ x: 200 - p.x, y: (z.arch === 'upper' ? -10 : 430) - p.y });
    }
  }
  const angle = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
  return { x: p.x + dx, y: p.y + dy, angle, move: z.move, profile };
}

/** Brush head seen from the side: half its thickness, and the bristles' length (like a real brush, about twice the head). */
const SIDE_HEAD = 4;
const SIDE_BRISTLE = 17;
/** Head seen from the bristles: they reach this far from its middle line (dots at ±7, radius 2.6). */
const FACE_BRISTLES = 9.6;
/** Outer sides: how far the bristles go onto the gums at the top and bottom of each circle. */
const GUM_REACH = 5;
/** Where the bristle tips rest before each stroke: this far inside the teeth, on the gum. */
const GUM_REST = 7;

/* ---------- The picture ---------- */

export class MouthView {
  constructor(svg) {
    this.svg = svg;
    svg.setAttribute('viewBox', '0 0 400 420');
    this.layout = null;
  }

  /** Lays out a new session: same teeth, newly placed germs (seed). */
  setup(zones, seed = Math.floor(Math.random() * 2 ** 31)) {
    const G = buildLayout(zones, seed);
    this.layout = G;
    const svg = this.svg;
    svg.innerHTML = '';

    // Open view
    const open = el('g', { class: 'view view-open' }, svg);
    el('ellipse', { class: 'mouth-inside', cx: 200, cy: 210, rx: 188, ry: 198 }, open);
    el('ellipse', { class: 'palate', cx: 200, cy: 145, rx: 86, ry: 64 }, open);
    el('ellipse', { class: 'tongue', cx: 200, cy: 290, rx: 80, ry: 52 }, open);
    el('path', { class: 'tongue-line', d: 'M 200 262 L 200 318' }, open);
    for (const gum of G.gums) el('path', { class: 'gum-band', d: gum.d, 'stroke-width': gum.w }, open);
    this.openTeeth = G.openTeeth.map((o) => {
      const group = el('g', { class: 'tooth', transform: o.transform }, open);
      el('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.rx }, group);
      if (o.groove) el('path', { class: 'groove', d: o.groove }, group);
      return { ...o, node: group, clean: false };
    });
    this.rimHl = G.rims.map((r) =>
      r.which === 'inner'
        ? { ...r, node: el('path', { class: 'hl hl-rim', d: r.d, pathLength: 1, 'stroke-dasharray': '1 1', display: 'none' }, open) }
        : null,
    );
    this.rimBands = G.rims.map((r) => ({
      ...r,
      node: el('path', { class: 'rim-band', d: r.d, pathLength: 1, 'stroke-dasharray': '0 1', opacity: 0 }, open),
    }));
    this.openOutlines = this.openTeeth
      .filter((o) => o.kind === 'molar')
      .map((o) => {
        const group = el('g', { transform: o.transform, display: 'none' }, open);
        el('rect', { class: 'hl outline', x: o.x, y: o.y, width: o.w, height: o.h, rx: o.rx }, group);
        return { ...o, node: group, shown: false };
      });
    this.openView = open;

    // Smile view
    const smile = el('g', { class: 'view view-smile' }, svg);
    const { cx, cy, rx, ry } = SMILE_OPENING;
    const clip = el('clipPath', { id: 'smile-clip' }, el('defs', {}, smile));
    el('ellipse', { cx, cy, rx, ry }, clip);
    el('ellipse', { class: 'mouth-inside', cx, cy, rx, ry }, smile);
    const inside = el('g', { 'clip-path': 'url(#smile-clip)' }, smile);
    for (const d of G.smileGums) el('path', { class: 'gum', d }, inside);
    const defs = el('defs', {}, smile);
    const grad = el('linearGradient', { id: 'shiny-tooth', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    // White in the middle, the clean light blue as a shade at the sides: still "clean", now shiny.
    el('stop', { offset: 0, 'stop-color': '#b9eefa' }, grad);
    el('stop', { offset: 0.3, 'stop-color': '#f4fdff' }, grad);
    el('stop', { offset: 0.5, 'stop-color': '#ffffff' }, grad);
    el('stop', { offset: 0.75, 'stop-color': '#e2f8fe' }, grad);
    el('stop', { offset: 1, 'stop-color': '#9fe9f8' }, grad);
    const teethClip = el('clipPath', { id: 'teeth-clip' }, defs);
    this.smileTeeth = G.smileTeeth.map((o) => {
      el('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: 7 }, teethClip);
      return {
        ...o,
        node: el('rect', { class: 'tooth-front', x: o.x, y: o.y, width: o.w, height: o.h, rx: 7 }, inside),
        gloss: el('rect', {
          class: 'tooth-gloss',
          x: f1(+o.x + o.w * 0.66),
          y: f1(+o.y + o.h * 0.18),
          width: f1(Math.max(2.5, o.w * 0.12)),
          height: f1(o.h * 0.4),
          rx: f1(Math.max(1.2, o.w * 0.06)),
          display: 'none',
        }, inside),
        clean: false,
        shiny: false,
      };
    });
    const shine = el('g', { 'clip-path': 'url(#teeth-clip)' }, inside);
    this.shineBand = el('g', { display: 'none' }, shine);
    el('rect', { class: 'shine-band', x: -16, y: 100, width: 32, height: 240 }, this.shineBand);
    el('rect', { class: 'shine-edge', x: 18, y: 100, width: 5, height: 240 }, this.shineBand);
    this.smileOutlines = G.smileTeeth.map((o) => ({
      ...o,
      node: el('rect', { class: 'hl outline outline-front', x: o.x, y: o.y, width: o.w, height: o.h, rx: 7, display: 'none' }, inside),
      shown: false,
    }));
    el('ellipse', { class: 'lips', cx, cy, rx: rx + 4, ry: ry + 4 }, smile);
    this.smileView = smile;

    // Germs, sparkles, brush
    const germLayer = el('g', { class: 'germs' }, svg);
    this.germs = G.items
      .filter((it) => !it.noDirt)
      .map((it) => {
        const node = el('g', { display: 'none' }, germLayer);
        el('path', { d: it.shape.body, fill: it.germFill, stroke: it.germStroke, 'stroke-width': 1.4 }, node);
        el('path', { d: it.shape.eyes, class: 'germ-eye' }, node);
        el('path', { d: it.shape.pupils, class: 'germ-pupil' }, node);
        const smileNode = el('path', { d: it.shape.smile, class: 'germ-mouth' }, node);
        const ohNode = el('path', { d: it.shape.oh, class: 'germ-mouth', display: 'none' }, node);
        return { it, node, smileNode, ohNode, shown: false, oh: false };
      });
    this.sparkleLayer = el('g', { class: 'sparkles' }, svg);
    this.sparkleNodes = [];

    const brush = el('g', { class: 'brush', display: 'none' }, svg);
    const shadow = el('g', { class: 'brush-shadow' }, brush);
    el('rect', { x: 22, y: -7.5, width: 168, height: 15, rx: 7.5 }, shadow);
    this.shadowFace = el('rect', { x: -27, y: -13.5, width: 54, height: 27, rx: 11 }, shadow);
    this.shadowSide = el('rect', {
      x: -27,
      y: -SIDE_HEAD,
      width: 54,
      height: 2 * SIDE_HEAD + SIDE_BRISTLE,
      rx: 4,
      display: 'none',
    }, shadow);
    const body = el('g', {}, brush);
    el('rect', { class: 'brush-handle', x: 22, y: -7.5, width: 168, height: 15, rx: 7.5 }, body);
    el('rect', { class: 'brush-grip', x: 118, y: -3.5, width: 58, height: 7, rx: 3.5 }, body);
    // Head seen from the bristle side…
    this.headFace = el('g', {}, body);
    el('rect', { class: 'brush-halo', x: -27, y: -13.5, width: 54, height: 27, rx: 11 }, this.headFace);
    el('rect', { class: 'brush-head', x: -27, y: -13.5, width: 54, height: 27, rx: 11 }, this.headFace);
    el('path', { class: 'brush-bristles', d: G.bristles }, this.headFace);
    // …or from the side, the bristles as tufts (towards local +y, flipped as needed)
    this.headSide = el('g', { display: 'none' }, body);
    el('rect', { class: 'brush-halo', x: -27, y: -SIDE_HEAD, width: 54, height: 2 * SIDE_HEAD, rx: SIDE_HEAD }, this.headSide);
    const tip = SIDE_HEAD + SIDE_BRISTLE;
    el('rect', { class: 'brush-tuft', x: -25, y: SIDE_HEAD - 2, width: 50, height: tip - SIDE_HEAD + 2.5, rx: 2.5 }, this.headSide);
    const filaments = [];
    for (let i = 0; i <= 22; i += 1) {
      const x = -23.5 + i * (47 / 22);
      const end = tip + 0.6 * Math.sin(i * 2.3); // tips not perfectly even, like real bristles
      filaments.push(`M ${f1(x)} ${SIDE_HEAD} L ${f1(x)} ${f1(end)}`);
    }
    el('path', { class: 'brush-filament', d: filaments.join(' ') }, this.headSide);
    el('rect', { class: 'brush-head', x: -27, y: -SIDE_HEAD, width: 54, height: 2 * SIDE_HEAD, rx: SIDE_HEAD }, this.headSide);
    this.brush = brush;
    this.brushShadow = shadow;
    this.brushBody = body;
    this.view = null;
    this.render(0, 0, { still: true });
  }

  setPaused(paused) {
    this.svg.classList.toggle('paused', paused);
  }

  /** How many teeth turned clean between two moments (one "ting" each). */
  tingsBetween(from, to) {
    if (!this.layout) return 0;
    return this.layout.tings.filter((x) => x > from && x <= to).length;
  }

  _setView(name) {
    if (name === this.view) return;
    this.view = name;
    this.openView.classList.toggle('active', name === 'open');
    this.smileView.classList.toggle('active', name === 'smile');
  }

  /** Draws the picture at t seconds brushed; wall (real seconds) drives the wiggles. */
  render(t, wall, { still = false, brush = true } = {}) {
    const G = this.layout;
    if (!G) return;
    const z = G.zones.find((zz) => t >= zz.start && t < zz.start + zz.dur) || null;
    const view = !z || z.kind === 'outer' ? 'smile' : 'open';
    const phase = z ? z.phase : G.zones.length;
    this._setView(view);

    for (const o of this.openTeeth) {
      const clean = t >= o.cleanAt;
      if (clean !== o.clean) {
        o.clean = clean;
        o.node.classList.toggle('clean', clean);
      }
    }
    for (const o of this.smileTeeth) {
      const clean = t >= o.cleanAt;
      if (clean !== o.clean) {
        o.clean = clean;
        o.node.classList.toggle('clean', clean);
      }
      const shiny = t >= o.shinyAt;
      if (shiny !== o.shiny) {
        o.shiny = shiny;
        o.node.classList.toggle('shiny', shiny);
        o.gloss.setAttribute('display', shiny ? 'inline' : 'none');
      }
    }
    // A gleam of light glides across the clean teeth, now and then.
    const sweep = t - G.total - 1.3;
    const a = sweep >= 0 && !still ? (sweep % 2.6) / 0.9 : 1;
    this.shineBand.setAttribute('display', a < 1 ? 'inline' : 'none');
    if (a < 1) this.shineBand.setAttribute('transform', `translate(${f1(lerp(-10, 420, smooth(a)))} 0) skewX(-18)`);
    for (const o of this.openOutlines) {
      const shown = !!z && z.kind === 'chewing' && o.arch === z.arch && o.side === z.side && t < o.cleanAt;
      if (shown !== o.shown) {
        o.shown = shown;
        o.node.setAttribute('display', shown ? 'inline' : 'none');
      }
    }
    for (const o of this.smileOutlines) {
      const shown = !!z && z.kind === 'outer' && o.side === z.side && t < o.cleanAt;
      if (shown !== o.shown) {
        o.shown = shown;
        o.node.setAttribute('display', shown ? 'inline' : 'none');
      }
    }
    for (const r of this.rimBands) {
      const frac = clamp01((t - r.zone.start) / r.zone.dur);
      r.node.setAttribute('stroke-dasharray', `${f2(frac)} 1`);
      r.node.setAttribute('opacity', frac > 0 ? 1 : 0);
    }
    for (const r of this.rimHl) {
      if (!r) continue;
      const shown = !!z && z.kind === 'inner' && r.zone === z;
      r.node.setAttribute('display', shown ? 'inline' : 'none');
      if (shown) r.node.setAttribute('stroke-dashoffset', f2(-clamp01((t - z.start) / z.dur)));
    }

    for (const germ of this.germs) {
      const { it } = germ;
      const p = clamp01((t - it.t0) / (it.t1 - it.t0));
      const shown = it.view === view && it.phase === phase && p < 1;
      if (shown !== germ.shown) {
        germ.shown = shown;
        germ.node.setAttribute('display', shown ? 'inline' : 'none');
      }
      if (!shown) continue;
      const wob = p > 0 && !still ? 14 * Math.sin(wall * 13 + it.wob) : 0;
      germ.node.setAttribute(
        'transform',
        `translate(${f1(it.x)} ${f1(it.y)}) rotate(${f1(it.rot + wob)}) scale(${f2(1 - 0.5 * p)})`,
      );
      germ.node.setAttribute('opacity', f2(1 - 0.9 * p));
      const oh = p > 0;
      if (oh !== germ.oh) {
        germ.oh = oh;
        germ.smileNode.setAttribute('display', oh ? 'none' : 'inline');
        germ.ohNode.setAttribute('display', oh ? 'inline' : 'none');
      }
    }

    const sparkles = [];
    for (const it of G.items) {
      if (it.view !== view) continue;
      for (const sp of it.sparks || []) {
        const a = (t - it.t1 - sp.delay) / 1.1;
        if (a >= 0 && a < 1) {
          const sc = Math.sin(Math.PI * a) * 1.15 + 0.05;
          sparkles.push({ d: sp.d, transform: `translate(${f1(it.x + sp.dx)} ${f1(it.y + sp.dy)}) rotate(${f1(a * 70)}) scale(${f2(sc)})` });
        }
      }
    }
    if (!z && t >= G.total) {
      for (const tw of G.endTwinkles) {
        const a = (((t - G.total) * 0.7 + tw.ph) % 1 + 1) % 1;
        if (a < 0.45) {
          sparkles.push({
            d: star(tw.R * 1.35),
            cls: 'sparkle twinkle',
            transform: `translate(${f1(tw.x)} ${f1(tw.y)}) rotate(${f1(a * 90)}) scale(${f2(Math.sin((Math.PI * a) / 0.45))})`,
          });
        }
      }
    }
    while (this.sparkleNodes.length < sparkles.length) {
      this.sparkleNodes.push(el('path', { class: 'sparkle' }, this.sparkleLayer));
    }
    this.sparkleNodes.forEach((node, i) => {
      const s = sparkles[i];
      if (!s) {
        node.setAttribute('display', 'none');
        return;
      }
      node.setAttribute('display', 'inline');
      node.setAttribute('class', s.cls || 'sparkle');
      node.setAttribute('d', s.d);
      node.setAttribute('transform', s.transform);
    });

    const pose = brush ? brushPose(G, t, wall, still) : null;
    this.brush.setAttribute('display', pose ? 'inline' : 'none');
    if (pose) {
      const side = !!pose.profile;
      this.headFace.setAttribute('display', side ? 'none' : 'inline');
      this.headSide.setAttribute('display', side ? 'inline' : 'none');
      this.shadowFace.setAttribute('display', side ? 'none' : 'inline');
      this.shadowSide.setAttribute('display', side ? 'inline' : 'none');
      const flip = side && pose.profile.flip ? -1 : 1;
      this.headSide.setAttribute('transform', `scale(1 ${flip})`);
      this.shadowSide.setAttribute('transform', `scale(1 ${flip})`);
      this.brushShadow.setAttribute('transform', `translate(${f1(pose.x + 3)} ${f1(pose.y + 5)}) rotate(${f1(pose.angle)})`);
      this.brushBody.setAttribute('transform', `translate(${f1(pose.x)} ${f1(pose.y)}) rotate(${f1(pose.angle)})`);
    }
  }
}
