/**
 * Athlete Brain geometry: the particle form of a brain, in the same space as
 * the particle agent (about one unit is one head height, +y is up, +z is
 * toward the viewer), plus where each note dot sits on its surface.
 *
 * The form has three parts: one folded cerebral cortex (two crown bulges
 * parted by the midline fissure, heavy temporal lobes low on each side, a
 * frontal pole and a tapered back), a ridged cerebellum tucked under the
 * back, and the brain stem that fades into the dark below. The WebGL shader
 * only lights and moves these particles; everything about the shape is
 * decided here.
 */

export type Vec3 = [number, number, number];

/** Distance from the camera to the figure, in shape units. */
export const BRAIN_CAMERA = 5;

/** Lifts the figure so its balance point sits on the origin. */
export const BRAIN_LIFT = 0.12;

/** The view the page opens on, shared so note dots stay apart in it. */
export const BRAIN_DEFAULT_YAW = -0.82;
export const BRAIN_DEFAULT_PITCH = 0.16;

export interface BrainPositionLike {
  x: number;
  y: number;
  z: number;
}

/** A note dot's resting place on the brain: a point, its outward normal, and the note it belongs to. */
export interface BrainAnchor {
  id: string;
  pos: Vec3;
  normal: Vec3;
}

export interface BrainSurface {
  count: number;
  /** Spring targets for the dust grains. */
  pos: Float32Array;
  nor: Float32Array;
  /** 0 in a groove, 1 on a crest: lets the shader darken the folds. */
  tone: Float32Array;
  /** Three random numbers per grain for drift and grain size. */
  seed: Float32Array;
}

/* ───────────────────────────── Math ───────────────────────────── */

/** Seeded random source, so every visit builds the same form. */
export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Smoothstep; works with the edges in either order. */
function smooth(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** A max() that rounds the crease where two profiles meet. */
function smoothMax(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** A soft bump on the sphere of directions, centred on the direction (tx, ty, tz). */
function bump(d: Vec3, tx: number, ty: number, tz: number, width: number) {
  const l = Math.hypot(tx, ty, tz) || 1;
  const c = (d[0] * tx + d[1] * ty + d[2] * tz) / l;
  return smooth(1 - width, 1, c);
}

/* ───────────────────────────── Form ───────────────────────────── */

/** The cerebral cortex, before folds and details. */
const CEREBRUM = { cy: 0.08, rx: 0.74, ry: 0.55, rz: 0.88 };
/** One half of the cerebellum. */
const CEREBELLUM = { cx: 0.235, cy: -0.4, cz: -0.5, rx: 0.25, ry: 0.185, rz: 0.31 };
const STEM_TOP = -0.3;
const STEM_BOTTOM = -1.08;
/** Where the stem starts and finishes fading into the dark, in shape units. */
export const BRAIN_STEM_FADE_BOTTOM = STEM_BOTTOM + BRAIN_LIFT;
export const BRAIN_STEM_FADE_TOP = BRAIN_STEM_FADE_BOTTOM + 0.3;

/**
 * Folds on the cortex. Four warped waves cross the surface and add into one
 * field; its zero crossings form the winding sulci and the peaks between them
 * become gyri. Built from sines of the direction, so the pattern wraps the
 * whole cortex without seams. Returns roughly -1..1.
 */
function folds(d: Vec3, phase: number): number {
  const [x, y, z] = d;
  const warp1 = 1.1 * Math.sin(y * 5.3 + phase) + 0.7 * Math.sin(z * 4.6 - phase);
  const warp2 = 0.9 * Math.sin(x * 5.9 - phase) + 0.6 * Math.cos(y * 4.1 + phase);
  const a = Math.sin(x * 8.1 + z * 2.6 + warp1 + phase);
  const b = Math.cos(z * 8.6 + y * 3.4 - warp1 * 0.8);
  const c = Math.sin(y * 12.8 + x * 4.7 + warp2);
  const e = Math.cos(x * 13.4 - z * 6.9 + y * 5.2 + warp2 * 0.7);
  return (0.78 * a + 0.48 * b + 0.5 * c + 0.34 * e) / 1.72;
}

/** Ridged fold height: 0 in a sulcus, 1 on top of a gyrus. */
function foldRidge(d: Vec3, phase: number) {
  return Math.min(1, Math.abs(folds(d, phase))) ** 0.8;
}

/** The two hemispheres fold a little differently on each side of the cleft. */
const foldPhase = (d: Vec3) => 0.4 + 0.9 * smooth(-0.6, 0.6, d[0]);

/** How deep the midline cleft sits for a direction: 0..1, strongest on the crown. */
function grooveAt(d: Vec3) {
  return smooth(0.24, 0.02, Math.abs(d[0])) * smooth(-0.4, 0.1, d[1]);
}

/**
 * A direction on the unit sphere → a point on the cortex. One continuous
 * shell, like the particle agent's bust: two hemisphere crowns divided by the
 * longitudinal fissure, heavy temporal lobes low on each side, a frontal
 * pole, a tapered occipital end, a flattened base and ridged gyri folds.
 */
function cerebrumPoint(d: Vec3): Vec3 {
  const [dx, dy, dz] = d;
  const shape =
    0.13 * bump(d, 0.62, 0.72, 0.12, 0.5) +
    0.13 * bump(d, -0.62, 0.72, 0.12, 0.5) +
    0.26 * bump(d, 0.96, -0.48, 0.22, 0.24) +
    0.26 * bump(d, -0.96, -0.48, 0.22, 0.24) +
    0.07 * bump(d, 0, 0.1, 1, 0.3) -
    0.07 * bump(d, 0, 0, -1, 0.34);
  const r =
    1 + shape + 0.08 * (foldRidge(d, foldPhase(d)) - 0.42);
  // Narrow the front and back a little, so the top view is egg-shaped.
  const taper =
    1 - 0.12 * smooth(0.25, 0.98, dz) - 0.12 * smooth(0.3, 0.98, -dz);
  const x = dx * CEREBRUM.rx * r * taper;
  // The underside flattens smoothly toward the base.
  const y =
    CEREBRUM.cy +
    dy * CEREBRUM.ry * r * (1 - 0.24 * smooth(0, -0.8, dy)) +
    BRAIN_LIFT;
  const z = dz * CEREBRUM.rz * r;
  // A cleft down the crown where the hemispheres meet, in shade as well as shape.
  return [x, y - grooveAt(d) * 0.12, z];
}

/** Ridges across one half of the cerebellum; the folia read as thin stripes. */
function cerebellumRidge(side: number, d: Vec3) {
  return Math.sin(
    d[1] * 30 + side * 0.7 + 1.3 * Math.sin(d[0] * 2.6 + d[2] * 1.8),
  );
}

function cerebellumPoint(side: number, d: Vec3): Vec3 {
  const ridge = Math.min(1, Math.abs(cerebellumRidge(side, d)));
  const r = 1 + 0.085 * (ridge - 0.42);
  const [dx, dy, dz] = d;
  const y = CEREBELLUM.cy + dy * CEREBELLUM.ry * r + BRAIN_LIFT;
  const z = CEREBELLUM.cz + dz * CEREBELLUM.rz * r;
  const x =
    smoothMax((side * CEREBELLUM.cx + dx * CEREBELLUM.rx * r) * side, 0.03, 0.035) *
    side;
  return [x, y, z];
}

/** The stem: a tapered column that leans back under the brain, with a pons bulge. */
function stemPoint(t: number, theta: number): Vec3 {
  const y = STEM_TOP + (STEM_BOTTOM - STEM_TOP) * t + BRAIN_LIFT;
  const z = -0.14 - 0.16 * t;
  const pons = 0.05 * Math.exp(-(((t - 0.1) / 0.16) ** 2));
  const radius = 0.14 * (1 - t) + 0.078 * t + pons;
  return [radius * Math.cos(theta), y, z + radius * 0.82 * Math.sin(theta)];
}

/**
 * Outward normal of a parametric surface at direction d, from two forward
 * tangent steps. Oriented away from the part's centre so a folded surface
 * never turns inside out.
 */
function surfaceNormal(
  point: (d: Vec3) => Vec3,
  d: Vec3,
  center: Vec3,
): Vec3 {
  const eps = 0.02;
  const up: Vec3 = Math.abs(d[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0];
  const t1 = normalize(cross(up, d));
  const t2 = cross(d, t1);
  const p = point(d);
  const a = point(
    normalize([
      d[0] + t1[0] * eps,
      d[1] + t1[1] * eps,
      d[2] + t1[2] * eps,
    ]),
  );
  const b = point(
    normalize([
      d[0] + t2[0] * eps,
      d[1] + t2[1] * eps,
      d[2] + t2[2] * eps,
    ]),
  );
  let n = normalize(cross(sub(a, p), sub(b, p)));
  if (dot(n, sub(p, center)) < 0) n = [-n[0], -n[1], -n[2]];
  return n;
}

function stemNormal(t: number, theta: number): Vec3 {
  const epsT = 0.01;
  const epsA = 0.05;
  const top = stemPoint(Math.min(1, t + epsT), theta);
  const low = stemPoint(Math.max(0, t - epsT), theta);
  const left = stemPoint(t, theta + epsA);
  const right = stemPoint(t, theta - epsA);
  let n = normalize(cross(sub(left, right), sub(top, low)));
  if (dot(n, [Math.cos(theta), 0, Math.sin(theta)]) < 0) {
    n = [-n[0], -n[1], -n[2]];
  }
  return n;
}

/* ───────────────────────────── Sampling ───────────────────────────── */

/**
 * Build the brain's dust: `lobes` grains on the cortex, `cerebellum` on the
 * cerebellum and `stem` on the brain stem, with normals and fold shading.
 * Deterministic for a given seed, so the figure is the same on every visit.
 */
export function buildBrainSurface({
  lobes,
  cerebellum,
  stem,
  seed = 11,
}: {
  lobes: number;
  cerebellum: number;
  stem: number;
  seed?: number;
}): BrainSurface {
  const count = lobes + cerebellum + stem;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const tone = new Float32Array(count);
  const rand = mulberry32(seed);
  let i = 0;

  const push = (p: Vec3, n: Vec3, t: number) => {
    pos.set(p, i * 3);
    nor.set(n, i * 3);
    tone[i] = t;
    i += 1;
  };
  const randomDir = (): Vec3 => {
    const y = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return [r * Math.cos(a), y, r * Math.sin(a)];
  };

  // Cortex. Reject some directions in proportion to the ellipsoid's area
  // stretch there, so grains spread evenly by surface area instead of
  // bunching on the flat crown and base.
  const cortexPoint = (d: Vec3) => cerebrumPoint(d);
  const cortexCenter: Vec3 = [0, CEREBRUM.cy + BRAIN_LIFT, 0];
  const maxWeight = 1 / CEREBRUM.ry;
  for (let k = 0; k < lobes; k += 1) {
    let d = randomDir();
    for (let tries = 0; tries < 8; tries += 1) {
      const w =
        Math.sqrt(
          (d[0] / CEREBRUM.rx) ** 2 +
            (d[1] / CEREBRUM.ry) ** 2 +
            (d[2] / CEREBRUM.rz) ** 2,
        ) / maxWeight;
      if (rand() <= w) break;
      d = randomDir();
    }
    const p = cortexPoint(d);
    const ridge = foldRidge(d, foldPhase(d));
    // The fissure sits in shade, so the two crowns read as separate folds on
    // top while the cortex below stays one connected mass.
    const tone = (0.16 + 0.84 * ridge) * (1 - 0.55 * grooveAt(d));
    push(p, surfaceNormal(cortexPoint, d, cortexCenter), clamp01(tone));
  }

  const cbLeft = Math.floor(cerebellum / 2);
  const cbSides: [number, number][] = [
    [1, cerebellum - cbLeft],
    [-1, cbLeft],
  ];
  for (const [side, n] of cbSides) {
    const point = (d: Vec3) => cerebellumPoint(side, d);
    const center: Vec3 = [side * CEREBELLUM.cx, CEREBELLUM.cy + BRAIN_LIFT, CEREBELLUM.cz];
    for (let k = 0; k < n; k += 1) {
      let d = randomDir();
      let p = point(d);
      for (let tries = 0; tries < 24 && side * p[0] <= 0.034; tries += 1) {
        d = randomDir();
        p = point(d);
      }
      const ridge = Math.min(1, Math.abs(cerebellumRidge(side, d)));
      push(p, surfaceNormal(point, d, center), clamp01(0.2 + 0.8 * ridge));
    }
  }

  for (let k = 0; k < stem; k += 1) {
    const t = (k + rand()) / stem;
    const theta = rand() * Math.PI * 2;
    push(stemPoint(t, theta), stemNormal(t, theta), 1);
  }

  const grainSeed = mulberry32(seed + 101);
  const seeds = new Float32Array(count * 3);
  for (let s = 0; s < seeds.length; s += 1) seeds[s] = grainSeed();

  return { count, pos, nor, tone, seed: seeds };
}

/* ───────────────────────────── Note dots ───────────────────────────── */

interface AnchorCandidate {
  pos: Vec3;
  normal: Vec3;
}

let anchorCandidates: AnchorCandidate[] | null = null;

/** An even scatter of points over the cortex, used to seat note dots on the surface. */
function getAnchorCandidates(): AnchorCandidate[] {
  if (anchorCandidates) return anchorCandidates;
  const rand = mulberry32(421);
  const list: AnchorCandidate[] = [];
  const total = 4400;
  for (let k = 0; k < total; k += 1) {
    // Fibonacci sphere with a little jitter: even coverage from pole to pole.
    const y = 1 - ((k + 0.5) / total) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = k * Math.PI * (3 - Math.sqrt(5)) + (rand() - 0.5) * 0.05;
    const d: Vec3 = [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    // Keep dots off the deepest part of the fissure floor.
    if (grooveAt(d) > 0.6) continue;
    list.push({
      pos: cerebrumPoint(d),
      normal: surfaceNormal(cerebrumPoint, d, [0, CEREBRUM.cy + BRAIN_LIFT, 0]),
    });
  }
  anchorCandidates = list;
  return list;
}

const DOT_LIFT = 0.028;
/** Closest two note dots may sit on the cortex, in shape units. */
const DOT_MIN_SEP = 0.2;
/** Closest two dots may sit on screen in the opening view, in shape units. */
const DOT_MIN_VIEW_SEP = 0.2;

/** Where a point lands on screen in the opening view, in shape units. */
function viewPoint(p: Vec3): [number, number] {
  const cosYaw = Math.cos(BRAIN_DEFAULT_YAW);
  const sinYaw = Math.sin(BRAIN_DEFAULT_YAW);
  const x1 = p[0] * cosYaw + p[2] * sinYaw;
  const z1 = -p[0] * sinYaw + p[2] * cosYaw;
  const cosPitch = Math.cos(BRAIN_DEFAULT_PITCH);
  const sinPitch = Math.sin(BRAIN_DEFAULT_PITCH);
  const y2 = p[1] * cosPitch - z1 * sinPitch;
  const z2 = p[1] * sinPitch + z1 * cosPitch;
  const persp = BRAIN_CAMERA / Math.max(0.6, BRAIN_CAMERA - z2);
  return [x1 * persp, y2 * persp];
}

/**
 * Seat each note on the brain. The note's stored 3D position picks the
 * nearest spot on the cortex, so positions saved from the old canvas still
 * land where they did. Dots are kept apart in 3D, and also apart on screen
 * in the opening view, so no dot hides another and every dot has its own
 * hover target. The anchor sits just proud of the surface.
 */
export function computeBrainAnchors(
  nodes: readonly { id: string; position: BrainPositionLike }[],
): BrainAnchor[] {
  const candidates = getAnchorCandidates();
  const chosen: Vec3[] = [];
  const chosenView: [number, number][] = [];
  const anchors: BrainAnchor[] = [];
  const minSep2 = DOT_MIN_SEP * DOT_MIN_SEP;
  const minView2 = DOT_MIN_VIEW_SEP * DOT_MIN_VIEW_SEP;

  for (const node of nodes) {
    const tx = node.position.x;
    const ty = node.position.y + BRAIN_LIFT;
    const tz = node.position.z;

    const dist2 = (index: number) => {
      const p = candidates[index]!.pos;
      const dx = p[0] - tx;
      const dy = p[1] - ty;
      const dz = p[2] - tz;
      return dx * dx + dy * dy + dz * dz;
    };

    const isClear = (index: number) => {
      const p = candidates[index]!.pos;
      for (const q of chosen) {
        const dx = p[0] - q[0];
        const dy = p[1] - q[1];
        const dz = p[2] - q[2];
        if (dx * dx + dy * dy + dz * dz < minSep2) return false;
      }
      const [u, v] = viewPoint(p);
      for (const q of chosenView) {
        const du = u - q[0];
        const dv = v - q[1];
        if (du * du + dv * dv < minView2) return false;
      }
      return true;
    };

    let bestIndex = 0;
    let bestDist = Infinity;
    for (let i = 0; i < candidates.length; i += 1) {
      const d = dist2(i);
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    }

    if (!isClear(bestIndex)) {
      let clearIndex = -1;
      let clearDist = Infinity;
      for (let i = 0; i < candidates.length; i += 1) {
        const d = dist2(i);
        if (d >= clearDist) continue;
        if (!isClear(i)) continue;
        clearDist = d;
        clearIndex = i;
      }
      if (clearIndex >= 0) bestIndex = clearIndex;
    }

    const seat = candidates[bestIndex]!;
    chosen.push(seat.pos);
    chosenView.push(viewPoint(seat.pos));
    anchors.push({
      id: node.id,
      pos: [
        seat.pos[0] + seat.normal[0] * DOT_LIFT,
        seat.pos[1] + seat.normal[1] * DOT_LIFT,
        seat.pos[2] + seat.normal[2] * DOT_LIFT,
      ],
      normal: seat.normal,
    });
  }

  return anchors;
}
