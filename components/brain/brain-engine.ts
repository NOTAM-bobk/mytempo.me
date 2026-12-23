/**
 * WebGL particle engine for the Athlete Brain.
 *
 * THE BRAIN IS ALWAYS THE BRAIN. What changes is what happens on it: the dust
 * drifts, parts around the pointer, lights up around a hovered note dot, and
 * sends a ripple out when a new note arrives.
 *
 * TWO HALVES, like the particle agent:
 *
 *   - THE CPU HOLDS THE FORM. Every surface grain is a point on a spring,
 *     pulled to its place on the cortex. That assembles the figure out of
 *     loose dust on arrival.
 *
 *   - THE GPU DOES EVERYTHING YOU SEE. Rotation, note dots, neural links,
 *     lighting and the hover glow are computed per particle in the vertex
 *     shader, in one draw call.
 *
 * Note anchors are passed in from the page: it also uses them to place the
 * real, focusable dot buttons over the canvas, so hover and keyboard focus
 * both work without hit-testing the pixels.
 */

import type { BrainLink } from "@/lib/brain";
import {
  BRAIN_CAMERA,
  BRAIN_STEM_FADE_BOTTOM,
  BRAIN_STEM_FADE_TOP,
  buildBrainSurface,
  mulberry32,
  type BrainAnchor,
  type Vec3,
} from "@/components/brain/brain-shape";

export interface BrainEngineAnchor extends BrainAnchor {
  color: [number, number, number];
}

/** The pointer in viewport pixels, and whether it is over the stage at all. */
export interface BrainPointer {
  x: number;
  y: number;
  on: boolean;
}

export interface BrainEngine {
  /** Replace the note dots and the links between them. */
  setData(
    anchors: readonly BrainEngineAnchor[],
    links: readonly BrainLink[],
  ): void;
  /** Light a note dot and the cortex around it while it is hovered or focused. */
  setHover(anchor: BrainEngineAnchor | null): void;
  /** Light the note dot that is open in the dialog. */
  setSelected(anchor: BrainEngineAnchor | null): void;
  /** Send a ring of light out from a newly added note. */
  ripple(origin: Vec3): void;
  /** Yaw and pitch of the whole brain, in radians. */
  setOrientation(yaw: number, pitch: number): void;
  /**
   * Where to draw, in CSS pixels of the canvas: its size, the point the
   * figure is centred on, and how many pixels one shape unit spans.
   */
  setFrame(
    width: number,
    height: number,
    cx: number,
    cy: number,
    unit: number,
  ): void;
  destroy(): void;
}

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;    // surface and dots: the normal. links: the second endpoint.
attribute vec3 aSeed;
attribute float aKind;  // 0: surface. 1: note dot. 2: neural link.
attribute float aTone;  // surface: crest 0..1. dot: 0 core, 1 halo, 2 ring. link: t along the strand.
attribute vec3 aColor;  // dot and link colour.

uniform vec2 uCenter;
uniform vec2 uScale;
uniform float uSize;
uniform float uTime;
uniform vec2 uBody;          // yaw, pitch of the whole brain
uniform vec3 uPointer;       // xy: pointer in shape units; z: presence 0..1
uniform float uReveal;       // 0..1: note dots and links fade in after arrival
uniform float uHover;        // 0..1
uniform vec3 uHoverPos;      // anchor of the hovered note, in shape units
uniform vec3 uHoverColor;
uniform float uSelected;
uniform vec3 uSelectedPos;
uniform vec3 uSelectedColor;
uniform vec4 uRipple;        // xyz: origin of a ripple, w: seconds since it started
uniform float uDensity;      // light per grain; less when the figure is drawn small

varying float vAlpha;
varying vec3 vColor;

const float CAMERA = ${BRAIN_CAMERA.toFixed(1)};

// Yaw about y, then pitch about x.
vec3 turn(vec3 v, vec2 by) {
  float cy = cos(by.x);
  float sy = sin(by.x);
  float cp = cos(by.y);
  float sp = sin(by.y);
  vec3 a = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  return vec3(a.x, cp * a.y - sp * a.z, sp * a.y + cp * a.z);
}

void main() {
  float isDot = step(0.5, aKind) * (1.0 - step(1.5, aKind));
  float isLink = step(1.5, aKind);
  float isSurf = 1.0 - clamp(isDot + isLink, 0.0, 1.0);

  vec3 nrm = normalize(aNor + 0.0001);
  vec3 home = aPos;
  vec3 col = vec3(1.0);
  float lum = 0.0;
  float sizeMul = 1.0;
  float active = 0.0;
  // Note dots are round from every angle: their grains are spread in the
  // plane that faces the camera, then lifted off the cortex along its normal.
  float dotRadial = 0.0;
  float dotAngle = 0.0;
  vec3 dotNormal = vec3(0.0, 0.0, 1.0);

  if (isDot > 0.5) {
    // A note is a small knot of grains on the cortex: a bright core, a soft
    // halo, and a ring that only shows while its note is hovered or open.
    vec3 anchor = aPos;
    float hot = step(length(anchor - uHoverPos), 0.002) * uHover;
    float open = step(length(anchor - uSelectedPos), 0.002) * uSelected;
    active = max(hot, open);

    float phase = dot(anchor, vec3(9.0, 6.0, 4.0));
    float pulse = 0.5 + 0.5 * sin(uTime * 2.1 + phase);
    if (aTone < 0.5) {
      dotRadial = 0.045 * sqrt(aSeed.x) * (1.0 + 0.08 * pulse + 0.28 * active);
      lum = (1.0 - 0.5 * aSeed.x) * (0.95 + 0.25 * pulse) * mix(1.0, 1.85, active);
      sizeMul = 1.45;
    } else if (aTone < 1.5) {
      dotRadial = (0.07 + 0.085 * aSeed.x) * (1.0 + 0.22 * active);
      lum = 0.42 * (1.0 - 0.78 * aSeed.x) * (0.85 + 0.3 * pulse) * mix(1.0, 1.45, active);
      sizeMul = 1.15;
    } else {
      dotRadial = 0.175 + 0.012 * sin(aSeed.y * 6.283 + uTime * 1.6);
      lum = 1.05 * active * (0.55 + 0.45 * sin(aSeed.y * 18.85 + uTime * 2.4));
      sizeMul = 1.15;
    }
    dotAngle = aSeed.y * 6.283 + (aTone > 1.5 ? uTime * 0.65 : 0.0);
    dotNormal = normalize(aNor + 0.0001);
    col = aColor;
    sizeMul *= mix(1.0, 1.15, active);
  } else if (isLink > 0.5) {
    // A link is a faint strand of grains between two notes, with a slow
    // pulse running along it. It brightens while either end is hovered.
    vec3 a = aPos;
    vec3 b = aNor;
    float t = aTone;
    vec3 delta = b - a;
    vec3 axis = delta / max(length(delta), 0.0001);
    vec3 sidev = normalize(cross(axis, vec3(0.0, 1.0, 0.0)) + vec3(0.0001));
    vec3 upv = cross(sidev, axis);
    float span = sin(t * 3.1416);
    float wave = sin(t * 9.0 + aSeed.x * 6.283 + uTime * 0.8) * 0.022 * span;
    float wave2 = cos(t * 7.0 + aSeed.z * 6.283 + uTime * 0.6) * 0.018 * span;
    home = mix(a, b, t) + sidev * wave + upv * wave2;
    float ends = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.88, t);
    float hot = step(length(a - uHoverPos), 0.002) + step(length(b - uHoverPos), 0.002);
    hot *= uHover;
    hot += (step(length(a - uSelectedPos), 0.002) + step(length(b - uSelectedPos), 0.002)) * uSelected;
    hot = clamp(hot, 0.0, 1.0);
    float flow = 0.55 + 0.45 * sin(t * 12.0 - uTime * 2.0 + aSeed.x * 6.283);
    lum = (0.10 + 0.05 * flow + 0.52 * hot * flow + 0.2 * hot) * ends;
    col = mix(vec3(1.0), aColor, 0.7);
    sizeMul = mix(1.0, 1.15, hot);
  }

  // Turn the whole figure (note dots are placed in view space instead, so
  // their knots stay round).
  vec3 p;
  vec3 n;
  if (isDot > 0.5) {
    vec2 dotDir = vec2(cos(dotAngle), sin(dotAngle));
    vec3 normalRot = turn(dotNormal, uBody);
    p = turn(aPos, uBody) + vec3(dotDir * dotRadial, 0.0) + normalRot * 0.012;
    n = normalRot;
  } else {
    p = turn(home, uBody);
    n = turn(nrm, uBody);
  }

  float persp = CAMERA / (CAMERA - p.z);
  vec2 screen = p.xy * persp;

  vec3 toCamera = normalize(vec3(-p.xy, CAMERA - p.z));
  float facing = dot(n, toCamera);

  // POINTER. Dust on the surface parts around the cursor and lights near it.
  vec2 away = screen - uPointer.xy;
  float near = exp(-dot(away, away) * 14.0) * uPointer.z * isSurf;
  screen += normalize(away + 0.0001) * near * 0.07;

  float outLum;
  vec3 outCol;
  if (isDot > 0.5) {
    // A dot on the far side of the brain dims, but stays visible so notes on
    // the back are never lost; a hovered or open dot is always at full light.
    float depthVis = mix(0.5, 1.0, smoothstep(-0.5, 0.15, facing));
    outLum = lum * mix(depthVis, 1.0, active) * uReveal;
    outCol = col;
  } else if (isLink > 0.5) {
    outLum = lum * uReveal;
    outCol = col;
  } else {
    // LIGHTING. A black, glossy solid: nearly dark where the cortex faces the
    // viewer, bright along the rim where it turns away, with a soft key light
    // from above-left and a bounce from below that separates the underside.
    float rim = pow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.4);
    float key = max(dot(n, normalize(vec3(-0.5, 0.8, 0.55))), 0.0);
    float fill = max(dot(n, normalize(vec3(0.55, 0.25, 0.8))), 0.0);
    float bounce = max(dot(n, normalize(vec3(0.0, -0.85, 0.5))), 0.0);
    float surf = 0.1 + 0.9 * key * key + 0.4 * fill * fill + 0.9 * rim + 0.5 * pow(bounce, 3.0);
    // Grooves between the folds sit in shade; crests catch a little more light.
    surf *= mix(0.42, 1.2, aTone);

    // A slow wave of activity crosses the cortex, so the brain reads as alive.
    float wave = pow(0.5 + 0.5 * sin(aPos.x * 2.4 + aPos.y * 3.1 - uTime * 0.7 + sin(aPos.z * 3.0 + uTime * 0.35) * 1.5), 7.0);
    surf += wave * 0.10;

    // A ring spreading out from a newly added note.
    float reach = distance(home, uRipple.xyz);
    surf += exp(-pow((reach - uRipple.w * 1.5) * 7.0, 2.0)) * exp(-uRipple.w * 2.2) * 0.9;

    // The cortex lights around the hovered or open note, in its colour.
    float hov = exp(-dot(home - uHoverPos, home - uHoverPos) * 14.0) * uHover;
    float sel = exp(-dot(home - uSelectedPos, home - uSelectedPos) * 14.0) * uSelected;
    surf += (hov + sel) * 0.6 + near * 0.4;

    // Surfaces facing away from the camera are almost culled, which is what
    // makes a cloud of points read as a solid.
    surf *= mix(0.08, 1.0, smoothstep(-0.25, 0.12, facing));
    // The stem fades into the dark at the bottom instead of ending flat.
    surf *= smoothstep(${BRAIN_STEM_FADE_BOTTOM.toFixed(3)}, ${BRAIN_STEM_FADE_TOP.toFixed(3)}, home.y);
    surf *= 0.93 + 0.07 * sin(uTime * 0.9 + aSeed.x * 30.0);
    surf *= uDensity;

    float selMix = clamp(sel / (hov + sel + 0.0001), 0.0, 1.0);
    vec3 tint = mix(uHoverColor, uSelectedColor, selMix);
    outLum = surf;
    outCol = mix(vec3(1.0), tint, clamp(hov * 1.8 + sel * 1.4 + near * 0.5, 0.0, 1.0));
  }

  // Grains carry light through how opaque they are and how many overlap.
  float baseSize = max(1.0, uSize * (0.8 + 0.7 * clamp(outLum, 0.0, 1.0)) * persp * (0.75 + 0.5 * aSeed.y));
  float dotSize = max(1.0, uSize * 1.35 * persp * (0.75 + 0.5 * aSeed.y));
  float linkSize = max(1.0, uSize * 0.8 * persp * (0.6 + 0.6 * aSeed.y));
  float size = mix(baseSize, linkSize, isLink);
  size = mix(size, dotSize, isDot);
  gl_PointSize = size * sizeMul;

  gl_Position = vec4(uCenter + screen * uScale, 0.0, 1.0);
  vColor = outCol;
  vAlpha = clamp(outLum, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
varying float vAlpha;
varying vec3 vColor;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.25, d) * vAlpha;
  // Premultiplied: white dust, or the note dot's colour.
  gl_FragColor = vec4(vColor * a, a);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

interface Options {
  /** \`prefers-reduced-motion\`: draw settled frames only, no loop. */
  reduced: boolean;
  pointer: { readonly current: BrainPointer };
}

/** Returns null where WebGL is unavailable; the page stands without it. */
export function createBrain(
  canvas: HTMLCanvasElement,
  { reduced, pointer }: Options,
): BrainEngine | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });
  if (!gl) return null;

  const vert = compile(gl, gl.VERTEX_SHADER, VERT);
  const frag = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  if (!vert || !frag || !program) return null;
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // FINE GRAIN. A brain has more surface than the bust, so it gets more
  // grains; fewer on small screens, where the figure is drawn smaller.
  const compact = window.innerWidth < 640;
  const surfaceCount = compact ? 30000 : 72000;
  const lobeCount = Math.round(surfaceCount * 0.84);
  const cerebellumCount = Math.round(surfaceCount * 0.085);
  const surface = buildBrainSurface({
    lobes: lobeCount,
    cerebellum: cerebellumCount,
    stem: surfaceCount - lobeCount - cerebellumCount,
    seed: 11,
  });

  // Spring state for the surface dust.
  const pos = new Float32Array(surfaceCount * 3);
  const vel = new Float32Array(surfaceCount * 3);
  const stiff = new Float32Array(surfaceCount);
  const grainRand = mulberry32(97);
  for (let i = 0; i < surfaceCount; i += 1) {
    stiff[i] = 14 + grainRand() * 26;
  }
  if (reduced) {
    pos.set(surface.pos);
  } else {
    // ARRIVAL. Start as loose dust filling the space and let the springs
    // assemble the brain — the page's one unprompted moment.
    const scatter = mulberry32(3);
    for (let i = 0; i < pos.length; i += 1) pos[i] = (scatter() - 0.5) * 5.5;
  }

  // Combined buffers: surface first, then note dots, then links.
  let totalCount = surfaceCount;
  let gPos = new Float32Array(totalCount * 3);
  let gNor = new Float32Array(totalCount * 3);
  let gSeed = new Float32Array(totalCount * 3);
  let gKind = new Float32Array(totalCount);
  let gTone = new Float32Array(totalCount);
  let gColor = new Float32Array(totalCount * 3);
  const fillSurface = () => {
    gPos.set(pos, 0);
    gNor.set(surface.nor, 0);
    gSeed.set(surface.seed, 0);
    gTone.set(surface.tone, 0);
    gKind.fill(0, 0, surfaceCount);
    gColor.fill(0, 0, surfaceCount * 3);
  };
  fillSurface();

  const attribute = (
    name: string,
    data: Float32Array,
    usage: number,
    size = 3,
  ) => {
    const buffer = gl.createBuffer();
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    return buffer;
  };
  const posBuffer = attribute("aPos", gPos, gl.DYNAMIC_DRAW);
  const norBuffer = attribute("aNor", gNor, gl.STATIC_DRAW);
  const seedBuffer = attribute("aSeed", gSeed, gl.STATIC_DRAW);
  const kindBuffer = attribute("aKind", gKind, gl.STATIC_DRAW, 1);
  const toneBuffer = attribute("aTone", gTone, gl.STATIC_DRAW, 1);
  const colorBuffer = attribute("aColor", gColor, gl.STATIC_DRAW);

  const uploadAll = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gPos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, norBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gNor, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, seedBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gSeed, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, kindBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gKind, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, toneBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gTone, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, gColor, gl.STATIC_DRAW);
  };

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uCenter = uniform("uCenter");
  const uScale = uniform("uScale");
  const uSize = uniform("uSize");
  const uTime = uniform("uTime");
  const uBody = uniform("uBody");
  const uPointer = uniform("uPointer");
  const uReveal = uniform("uReveal");
  const uHover = uniform("uHover");
  const uHoverPos = uniform("uHoverPos");
  const uHoverColor = uniform("uHoverColor");
  const uSelected = uniform("uSelected");
  const uSelectedPos = uniform("uSelectedPos");
  const uSelectedColor = uniform("uSelectedColor");
  const uRipple = uniform("uRipple");
  const uDensity = uniform("uDensity");

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let frame = { width: 0, height: 0, cx: 0, cy: 0, unit: 100 };
  let dpr = 1;
  let time = 0;
  let reveal = reduced ? 1 : 0;
  let yaw = 0;
  let pitch = 0;
  let hoverAnchor: BrainEngineAnchor | null = null;
  let selectedAnchor: BrainEngineAnchor | null = null;
  let hoverW = 0;
  let selectedW = 0;
  let rippleOrigin: Vec3 = [0, 1, 0];
  let rippleAge = 100;
  let presence = 0;
  let pointerX = 0;
  let pointerY = 0;

  const step = (dt: number) => {
    // Springs.
    const damp = Math.exp(-dt * 7);
    const tp = surface.pos;
    for (let i = 0; i < surfaceCount; i += 1) {
      const k = stiff[i]! * dt;
      const j = i * 3;
      for (let c = 0; c < 3; c += 1) {
        const v = (vel[j + c]! + (tp[j + c]! - pos[j + c]!) * k) * damp;
        vel[j + c] = v;
        pos[j + c] = pos[j + c]! + v * dt;
      }
    }

    const ease = Math.min(1, dt * 9);
    hoverW += ((hoverAnchor ? 1 : 0) - hoverW) * ease;
    selectedW += ((selectedAnchor ? 1 : 0) - selectedW) * ease;
    reveal += ((time > 0.45 ? 1 : 0) - reveal) * Math.min(1, dt * 2);

    // The pointer, converted from viewport pixels to shape units around the
    // figure's centre. Read the rect every frame: the page can scroll.
    const { x, y, on } = pointer.current;
    const rect = canvas.getBoundingClientRect();
    presence += ((on ? 1 : 0) - presence) * Math.min(1, dt * 5);
    if (on && frame.unit > 0) {
      const ux = (x - rect.left - frame.cx) / frame.unit;
      const uy = -(y - rect.top - frame.cy) / frame.unit;
      const quick = Math.min(1, dt * 12);
      pointerX += (ux - pointerX) * quick;
      pointerY += (uy - pointerY) * quick;
    }

    rippleAge += dt;
  };

  const draw = () => {
    if (!frame.width || !frame.height) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    const { width, height, cx, cy, unit } = frame;
    gl.uniform2f(uCenter, (cx / width) * 2 - 1, 1 - (cy / height) * 2);
    gl.uniform2f(uScale, (unit * 2) / width, (unit * 2) / height);
    gl.uniform1f(uSize, Math.max(1, unit * 0.0052) * dpr);
    gl.uniform1f(uDensity, clamp((unit / 150) ** 0.9, 0.16, 1));
    gl.uniform1f(uTime, time);
    gl.uniform2f(uBody, yaw, pitch);
    gl.uniform3f(uPointer, pointerX, pointerY, presence);
    gl.uniform1f(uReveal, reveal);
    gl.uniform1f(uHover, hoverW);
    const h = hoverAnchor;
    gl.uniform3f(uHoverPos, h?.pos[0] ?? 0, h?.pos[1] ?? 0, h?.pos[2] ?? 0);
    gl.uniform3f(
      uHoverColor,
      h?.color[0] ?? 1,
      h?.color[1] ?? 1,
      h?.color[2] ?? 1,
    );
    gl.uniform1f(uSelected, selectedW);
    const s = selectedAnchor;
    gl.uniform3f(uSelectedPos, s?.pos[0] ?? 0, s?.pos[1] ?? 0, s?.pos[2] ?? 0);
    gl.uniform3f(
      uSelectedColor,
      s?.color[0] ?? 1,
      s?.color[1] ?? 1,
      s?.color[2] ?? 1,
    );
    gl.uniform4f(uRipple, rippleOrigin[0], rippleOrigin[1], rippleOrigin[2], rippleAge);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
    gl.drawArrays(gl.POINTS, 0, totalCount);
  };

  // The loop runs only while the canvas is on screen.
  let raf = 0;
  let last = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    time += dt;
    step(dt);
    draw();
    raf = requestAnimationFrame(tick);
  };
  const start = () => {
    if (raf || reduced) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const watcher = new IntersectionObserver(([entry]) =>
    entry?.isIntersecting ? start() : stop(),
  );
  watcher.observe(canvas);

  const paintIfStill = () => {
    if (reduced) draw();
  };

  return {
    setData(nextAnchors, nextLinks) {
      const byId = new Map(nextAnchors.map((anchor) => [anchor.id, anchor]));
      const dotGrains = nextAnchors.length
        ? clamp(Math.floor(12000 / nextAnchors.length), 48, 150)
        : 0;
      const links = nextLinks
        .map((link) => ({ a: byId.get(link.a), b: byId.get(link.b) }))
        .filter(
          (link): link is { a: BrainEngineAnchor; b: BrainEngineAnchor } =>
            Boolean(link.a && link.b),
        )
        .slice(0, 80);
      const linkGrains = links.length
        ? clamp(Math.floor(9000 / links.length), 24, 96)
        : 0;
      const dotCount = nextAnchors.length * dotGrains;
      const linkCount = links.length * linkGrains;

      totalCount = surfaceCount + dotCount + linkCount;
      gPos = new Float32Array(totalCount * 3);
      gNor = new Float32Array(totalCount * 3);
      gSeed = new Float32Array(totalCount * 3);
      gKind = new Float32Array(totalCount);
      gTone = new Float32Array(totalCount);
      gColor = new Float32Array(totalCount * 3);
      fillSurface();

      const rand = mulberry32(2027);
      let cursor = surfaceCount;
      for (const anchor of nextAnchors) {
        for (let i = 0; i < dotGrains; i += 1) {
          const at = cursor + i;
          gPos.set(anchor.pos, at * 3);
          gNor.set(anchor.normal, at * 3);
          gColor.set(anchor.color, at * 3);
          gKind[at] = 1;
          // Even shares of core, halo and ring grains.
          const share = i / dotGrains;
          gTone[at] = share < 0.58 ? 0 : share < 0.85 ? 1 : 2;
          gSeed[at * 3] = rand();
          gSeed[at * 3 + 1] = (i + rand()) / dotGrains;
          gSeed[at * 3 + 2] = rand();
        }
        cursor += dotGrains;
      }

      for (const link of links) {
        const ca = link.a.color;
        const cb = link.b.color;
        const cr = (ca[0] + cb[0]) * 0.5;
        const cg = (ca[1] + cb[1]) * 0.5;
        const cbv = (ca[2] + cb[2]) * 0.5;
        for (let i = 0; i < linkGrains; i += 1) {
          const at = cursor + i;
          gPos.set(link.a.pos, at * 3);
          gNor.set(link.b.pos, at * 3);
          gColor[at * 3] = cr;
          gColor[at * 3 + 1] = cg;
          gColor[at * 3 + 2] = cbv;
          gKind[at] = 2;
          gTone[at] = (i + rand() * 0.8) / linkGrains;
          gSeed[at * 3] = rand();
          gSeed[at * 3 + 1] = rand();
          gSeed[at * 3 + 2] = rand();
        }
        cursor += linkGrains;
      }

      uploadAll();
      paintIfStill();
    },

    setHover(anchor) {
      hoverAnchor = anchor;
      if (reduced) {
        hoverW = anchor ? 1 : 0;
        draw();
      }
    },

    setSelected(anchor) {
      selectedAnchor = anchor;
      if (reduced) {
        selectedW = anchor ? 1 : 0;
        draw();
      }
    },

    ripple(origin) {
      if (reduced) return;
      rippleOrigin = origin;
      rippleAge = 0;
    },

    setOrientation(nextYaw, nextPitch) {
      yaw = nextYaw;
      pitch = nextPitch;
      if (reduced) draw();
    },

    setFrame(width, height, cx, cy, unit) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      frame = { width, height, cx, cy, unit };
      // Resizing clears the canvas; without a loop, redraw by hand.
      if (reduced) draw();
    },

    destroy() {
      stop();
      watcher.disconnect();
    },
  };
}
