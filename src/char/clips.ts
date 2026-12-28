import * as THREE from 'three';

/** 22 xương thân điều khiển bằng clip; ngón tay, tóc, tà áo xử lý riêng. */
export const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'l_shoulder', 'l_upperArm', 'l_lowerArm', 'l_hand', 'l_upperLeg', 'l_lowerLeg', 'l_foot', 'l_toes',
  'r_shoulder', 'r_upperArm', 'r_lowerArm', 'r_hand', 'r_upperLeg', 'r_lowerLeg', 'r_foot', 'r_toes'] as const;
export const NB = BONES.length;
const IX: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));
/** 1 = thuộc nửa thân trên (dùng khi vừa chạy vừa thi triển) */
export const UPPER = BONES.map((b) => (/Leg|foot|toes|hips/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));

/** độ cong [cái, trỏ, giữa, áp út, út] */
export type Fingers = readonly [number, number, number, number, number];
export const HAND: Record<string, Fingers> = {
  relax: [0.25, 0.3, 0.38, 0.45, 0.5], open: [0.0, 0.03, 0.02, 0.04, 0.08], fist: [0.9, 1, 1, 1, 1],
  grip: [0.75, 0.86, 0.92, 0.95, 0.98], sword: [0.95, 0.02, 0.02, 1, 1], seal: [0.6, 0.72, 0.15, 0.2, 0.3], claw: [0.35, 0.45, 0.45, 0.5, 0.55],
};
type HandName = keyof typeof HAND & string;

export interface Clip {
  name: string; dur: number; frames: number; loop: boolean;
  q: Float32Array; hip: Float32Array; fing: Float32Array | null;
}
export const clips = new Map<string, Clip>();

const LOOPS = /Loop|^idle|^med|^hover|Sword_Idle/;
export async function loadBaked(base: string) {
  const [j, b] = await Promise.all([fetch(base + 'models/anims.json').then((r) => r.json()), fetch(base + 'models/anims.bin').then((r) => r.arrayBuffer())]);
  for (const c of j.clips as { n: string; d: number; f: number; o: number }[]) {
    const n = c.f * NB * 4, qi = new Int16Array(b, c.o, n), hi = new Int16Array(b, c.o + n * 2, c.f * 3);
    const q = new Float32Array(n), hip = new Float32Array(c.f * 3);
    for (let i = 0; i < n; i++) q[i] = qi[i] / 32767;
    for (let i = 0; i < hip.length; i++) hip[i] = hi[i] / 8192;
    clips.set(c.n, { name: c.n, dur: c.d, frames: c.f, loop: LOOPS.test(c.n), q, hip, fing: null });
  }
}

// ───────────────────────── Dựng động tác bằng IK ─────────────────────────
type V = [number, number, number];
/** tư thế tay: b = hướng lưỡi kiếm/ngón cái; hoặc p = pháp tuyến lòng bàn tay + f = hướng ngón */
interface HandDir { b?: V; p?: V; f?: V }
export interface Key {
  t: number; hip?: V; hr?: V; sp?: V; hd?: V;
  R?: V; r?: HandDir; L?: V; l?: HandDir; re?: V; le?: V;
  rf?: V; lf?: V; rfy?: number; lfy?: number; rfp?: number; lfp?: number;
  rh?: HandName; lh?: HandName; e?: 'io' | 'in' | 'out' | 'lin' | 'snap';
}
interface Full { hip: V; hr: V; sp: V; hd: V; R: V; rb: V; rF: V; rw: number; L: V; lb: V; lF: V; lw: number; re: V; le: V; rf: V; lf: V; rfy: number; lfy: number; rfp: number; lfp: number; rh: Fingers; lh: Fingers }

export const REST: Record<string, V> = {
  hips: [0, 1.008, 0.01], l_upperLeg: [0.084, 0.964, 0.006], l_lowerLeg: [0.062, 0.577, -0.001], l_foot: [0.05, 0.121, -0.032],
  spine: [0, 1.149, 0.011], chest: [0, 1.228, 0.006], upperChest: [0, 1.305, 0.002], neck: [0, 1.456, -0.008], head: [0, 1.545, 0.006],
  l_shoulder: [0.024, 1.426, -0.003], l_upperArm: [0.147, 1.405, 0.004], l_lowerArm: [0.367, 1.394, 0.006], l_hand: [0.615, 1.394, 0.026],
};
const v3 = (a: V) => new THREE.Vector3(a[0], a[1], a[2]);
const sub = (a: V, b: V) => new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mir = (a: V): V => [-a[0], a[1], a[2]];
const D = Math.PI / 180;
const DEF: Full = {
  hip: [0, 0, 0], hr: [0, 0, 0], sp: [0, 0, 0], hd: [0, 0, 0],
  R: [-0.26, 0.86, 0.06], rb: [0, 0.1, 1], rF: [0, -1, 0], rw: 0, L: [0.26, 0.86, 0.06], lb: [0, 0.1, 1], lF: [0, -1, 0], lw: 0,
  re: [-0.5, -0.4, -0.8], le: [0.5, -0.4, -0.8], rf: [-0.1, 0.121, -0.032], lf: [0.1, 0.121, -0.032], rfy: -8, lfy: 8, rfp: 0, lfp: 0, rh: HAND.relax, lh: HAND.relax,
};
function hd(h: HandDir | undefined, prevB: V, prevF: V, prevW: number): [V, V, number] {
  if (!h) return [prevB, prevF, prevW];
  if (h.p) { const f = v3(h.f ?? [0, 1, 0]).normalize(), z = f.clone().cross(v3(h.p)).normalize(); return [z.toArray() as V, f.toArray() as V, 1]; }
  return [h.b ?? prevB, h.f ?? prevF, h.f ? 1 : 0];
}
const ez: Record<string, (t: number) => number> = {
  io: (t) => t * t * (3 - 2 * t), in: (t) => t * t * t, out: (t) => 1 - Math.pow(1 - t, 3), lin: (t) => t, snap: (t) => 1 - Math.pow(1 - t, 5),
};
const Z1 = new THREE.Vector3(0, 0, 1);
function basis(x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
/** quaternion đưa (axisRest, nRest) -> (axis, n) */
function align(aR: THREE.Vector3, nR: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3) {
  const f = (p: THREE.Vector3, q: THREE.Vector3) => { const x = p.clone().normalize(), y = q.clone().addScaledVector(x, -q.dot(x)).normalize(); return basis(x, y, x.clone().cross(y)); };
  return f(a, n).multiply(f(aR, nR).invert());
}
function twoBone(s: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
  const d = t.clone().sub(s); let L = d.length(); const mx = (l1 + l2) * 0.998, mn = Math.abs(l1 - l2) + 0.03; L = Math.min(mx, Math.max(mn, L)); d.normalize();
  const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), sn = Math.sqrt(Math.max(0, 1 - c * c));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
  const mid = s.clone().addScaledVector(d, c * l1).addScaledVector(p, sn * l1), end = s.clone().addScaledVector(d, L);
  return { mid, end };
}

export function author(name: string, keys: Key[], loop = false) {
  // điền kế thừa
  const F: Full[] = []; let p = DEF;
  for (const k of keys) {
    const [rb, rF, rw] = hd(k.r, p.rb, p.rF, p.rw), [lb, lF, lw] = hd(k.l, p.lb, p.lF, p.lw);
    p = { hip: k.hip ?? p.hip, hr: k.hr ?? p.hr, sp: k.sp ?? p.sp, hd: k.hd ?? p.hd, R: k.R ?? p.R, L: k.L ?? p.L, rb, rF, rw, lb, lF, lw, re: k.re ?? p.re, le: k.le ?? p.le,
      rf: k.rf ?? p.rf, lf: k.lf ?? p.lf, rfy: k.rfy ?? p.rfy, lfy: k.lfy ?? p.lfy, rfp: k.rfp ?? p.rfp, lfp: k.lfp ?? p.lfp, rh: k.rh ? HAND[k.rh] : p.rh, lh: k.lh ? HAND[k.lh] : p.lh };
    F.push(p);
  }
  const dur = keys[keys.length - 1].t, n = Math.max(2, Math.round(dur * 30) + 1);
  const q = new Float32Array(n * NB * 4), hip = new Float32Array(n * 3), fing = new Float32Array(n * 10);
  const G: THREE.Quaternion[] = BONES.map(() => new THREE.Quaternion());
  const eul = (d: ArrayLike<number>, k = 1) => new THREE.Quaternion().setFromEuler(new THREE.Euler(d[0] * D * k, d[1] * D * k, d[2] * D * k, 'YXZ'));
  const PAR: Record<string, string> = { spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck', l_shoulder: 'upperChest', r_shoulder: 'upperChest', l_upperArm: 'l_shoulder', r_upperArm: 'r_shoulder', l_lowerArm: 'l_upperArm', r_lowerArm: 'r_upperArm', l_hand: 'l_lowerArm', r_hand: 'r_lowerArm', l_upperLeg: 'hips', r_upperLeg: 'hips', l_lowerLeg: 'l_upperLeg', r_lowerLeg: 'r_upperLeg', l_foot: 'l_lowerLeg', r_foot: 'r_lowerLeg', l_toes: 'l_foot', r_toes: 'r_foot' };
  for (let f = 0; f < n; f++) {
    const t = (f / (n - 1)) * dur; let i = 0; while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
    const a = F[i], b = F[i + 1] ?? a, ka = keys[i], kb = keys[i + 1] ?? ka, u0 = kb.t > ka.t ? Math.min(1, (t - ka.t) / (kb.t - ka.t)) : 1, u = ez[kb.e ?? 'io'](u0);
    const mx = (x: ArrayLike<number>, y: ArrayLike<number>) => Array.from({ length: x.length }, (_, k) => x[k] + (y[k] - x[k]) * u) as V; const m1 = (x: number, y: number) => x + (y - x) * u;
    const hv = mx(a.hip, b.hip);
    G[0].copy(eul(mx(a.hr, b.hr))); const sp = mx(a.sp, b.sp);
    G[1].copy(G[0]).multiply(eul(sp, 0.3)); G[2].copy(G[1]).multiply(eul(sp, 0.35)); G[3].copy(G[2]).multiply(eul(sp, 0.35));
    const hdv = mx(a.hd, b.hd); G[4].copy(G[3]).multiply(eul(hdv, 0.4)); G[5].copy(G[4]).multiply(eul(hdv, 0.6));
    const hipP = v3(REST.hips).add(v3(hv)), P = (from: THREE.Vector3, g: THREE.Quaternion, r0: V, r1: V) => sub(r1, r0).applyQuaternion(g).add(from);
    const pSp = P(hipP, G[0], REST.hips, REST.spine), pCh = P(pSp, G[1], REST.spine, REST.chest), pUc = P(pCh, G[2], REST.chest, REST.upperChest);
    for (const s of [1, -1]) {
      const S = s > 0 ? 'l' : 'r', m = (r: V) => (s > 0 ? r : mir(r)), o = s > 0 ? 6 : 14;
      const tgt = v3(s > 0 ? mx(a.L, b.L) : mx(a.R, b.R)), pole = v3(s > 0 ? mx(a.le, b.le) : mx(a.re, b.re));
      // vai nhấc theo hướng tay
      const sh0 = P(pUc, G[3], REST.upperChest, m(REST.l_shoulder)); const up = THREE.MathUtils.clamp((tgt.y - sh0.y) * 0.6, -0.1, 0.45), fw = THREE.MathUtils.clamp((tgt.z - sh0.z) * 0.35, -0.15, 0.2);
      G[o].copy(G[3]).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -fw * s, up * s)));
      const sh = P(sh0, G[o], m(REST.l_shoulder), m(REST.l_upperArm));
      const l1 = sub(REST.l_lowerArm, REST.l_upperArm).length(), l2 = sub(REST.l_hand, REST.l_lowerArm).length(), r = twoBone(sh, tgt, l1, l2, pole);
      const uD = r.mid.clone().sub(sh), lD = r.end.clone().sub(r.mid), nn = uD.clone().cross(lD); if (nn.lengthSq() < 1e-7) nn.copy(uD).cross(pole).negate();
      const aR = new THREE.Vector3(s, 0, 0), nR = new THREE.Vector3(0, -s, 0);
      G[o + 1].copy(align(aR, nR, uD, nn)); const fore = align(aR, nR, lD, nn);
      const lw = s > 0 ? m1(a.lw, b.lw) : m1(a.rw, b.rw), bd = v3(s > 0 ? mx(a.lb, b.lb) : mx(a.rb, b.rb)).normalize();
      const fd = lD.clone().normalize().lerp(v3(s > 0 ? mx(a.lF, b.lF) : mx(a.rF, b.rF)).normalize(), lw); fd.addScaledVector(bd, -fd.dot(bd)); if (fd.lengthSq() < 1e-4) fd.set(0, -1, 0).addScaledVector(bd, bd.y); fd.normalize();
      const X = fd.clone().multiplyScalar(s), Y = bd.clone().cross(X); const hq = basis(X, Y, bd);
      // cẳng tay xoay theo nửa phần vặn cổ tay
      const rel = fore.clone().invert().multiply(hq), tw = new THREE.Quaternion(rel.x, 0, 0, rel.w); if (tw.lengthSq() < 1e-6) tw.identity(); tw.normalize(); const half = new THREE.Quaternion().slerp(tw, 0.6);
      G[o + 2].copy(fore).multiply(half); G[o + 3].copy(hq);
      // chân
      const hj = P(hipP, G[0], REST.hips, m(REST.l_upperLeg)), ft = v3(s > 0 ? mx(a.lf, b.lf) : mx(a.rf, b.rf)), yaw = (s > 0 ? m1(a.lfy, b.lfy) : m1(a.rfy, b.rfy)) * D, pit = (s > 0 ? m1(a.lfp, b.lfp) : m1(a.rfp, b.rfp)) * D;
      const L1 = sub(REST.l_lowerLeg, REST.l_upperLeg).length(), L2 = sub(REST.l_foot, REST.l_lowerLeg).length();
      const kp = new THREE.Vector3(Math.sin(yaw), 0.12, Math.cos(yaw)), g = twoBone(hj, ft, L1, L2, kp), ud = g.mid.clone().sub(hj), ld = g.end.clone().sub(g.mid);
      const nl = ud.clone().cross(ld); if (nl.lengthSq() < 1e-7) nl.set(1, 0, 0); const dn = new THREE.Vector3(0, -1, 0), nx = new THREE.Vector3(1, 0, 0); if (nl.lengthSq() > 1e-7 && nl.dot(kp.clone().cross(dn).negate()) < 0) nl.negate();
      G[o + 4].copy(align(dn, nx, ud, nl)); G[o + 5].copy(align(dn, nx, ld, nl)); G[o + 6].setFromEuler(new THREE.Euler(pit, yaw, 0, 'YXZ')); G[o + 7].copy(G[o + 6]); if (pit > 0.05) G[o + 7].multiply(new THREE.Quaternion().setFromAxisAngle(nx, -pit * 0.8));
    }
    for (let k = 0; k < NB; k++) {
      const bn = BONES[k], l = k === 0 ? G[0].clone() : G[IX[PAR[bn]]].clone().invert().multiply(G[k]); const o = (f * NB + k) * 4;
      if (f > 0 && l.x * q[o - NB * 4] + l.y * q[o - NB * 4 + 1] + l.z * q[o - NB * 4 + 2] + l.w * q[o - NB * 4 + 3] < 0) l.set(-l.x, -l.y, -l.z, -l.w);
      q[o] = l.x; q[o + 1] = l.y; q[o + 2] = l.z; q[o + 3] = l.w;
    }
    hip.set(hv, f * 3); const lh = mx(a.lh, b.lh), rh = mx(a.rh, b.rh); for (let k = 0; k < 5; k++) { fing[f * 10 + k] = lh[k]; fing[f * 10 + 5 + k] = rh[k]; }
  }
  void Z1; clips.set(name, { name, dur, frames: n, loop, q, hip, fing });
}
