import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { link } from '../render/env';
import { loadTex } from '../char/avatar';

/** ô atlas kiến trúc [u0,v0,u1,v1] theo pixel 1024, v từ trên xuống */
const A = (x: number, y: number, w: number, h: number) => [(x + 3) / 1024, 1 - (y + 3) / 1024, (x + w - 3) / 1024, 1 - (y + h - 3) / 1024] as const;
export const AT = {
  red: A(0, 0, 256, 256), wood: A(256, 0, 256, 256), plaster: A(512, 0, 256, 256), gold: A(768, 0, 256, 256), window: A(0, 256, 256, 256), door: A(256, 256, 256, 512), beam: A(512, 256, 512, 128), bracket: A(512, 384, 256, 128), dred: A(768, 384, 256, 128),
  sign: A(512, 512, 512, 256), flag1: A(0, 768, 128, 256), flag2: A(128, 768, 128, 256), notice: A(256, 768, 256, 256), stele: A(512, 768, 256, 256), brass: A(768, 768, 256, 256),
};
type Rect = readonly [number, number, number, number];
export type Mat = 'stone' | 'roof' | 'arch' | 'lit';
export interface Col { t: 'c' | 'b'; x: number; z: number; r: number; hx: number; hz: number; s: number; c: number; y0: number; y1: number; walk: boolean }

export class Builder {
  g: Record<Mat, THREE.BufferGeometry[]> = { stone: [], roof: [], arch: [], lit: [] }; cols: Col[] = []; /** không phủ tuyết, tro lên khối này */ raw = false; private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = [];
  /** gốc đặt công trình */
  at(x: number, y: number, z: number, ry = 0) { this.m.makeRotationY(ry).setPosition(x, y, z); return this; }
  push(x: number, y: number, z: number, ry = 0) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return this; }
  pop() { this.m = this.stack.pop()!; return this; }
  add(mat: Mat, g: THREE.BufferGeometry, tint = 1) {
    const n = g.attributes.position.count; if (!g.attributes.color) { const c = new Float32Array(n * 3).fill(tint); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    for (const k in g.attributes) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(this.m); this.g[mat].push(g.index ? g.toNonIndexed() : g);
  }
  box(mat: Mat, x: number, y: number, z: number, sx: number, sy: number, sz: number, uv?: Rect, ry = 0, tint = 1, tile = 0.4) {
    const g = new THREE.BoxGeometry(sx, sy, sz); const u = g.attributes.uv, p = g.attributes.position, nn = g.attributes.normal, c = new Float32Array(p.count * 3);
    for (let i = 0; i < u.count; i++) { if (uv) u.setXY(i, uv[0] + (uv[2] - uv[0]) * u.getX(i), uv[3] + (uv[1] - uv[3]) * u.getY(i)); else { const nx = Math.abs(nn.getX(i)), ny = Math.abs(nn.getY(i)); u.setXY(i, (nx > 0.5 ? p.getZ(i) : p.getX(i)) * tile + x * 0.13, (ny > 0.5 ? p.getZ(i) : p.getY(i)) * tile); } const ao = tint * (p.getY(i) < 0 ? 0.72 : 1) * (nn.getY(i) < -0.5 ? 0.6 : 1); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = ao; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (ry) g.rotateY(ry); g.translate(x, y, z); this.add(mat, g);
  }
  cyl(mat: Mat, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 10, uv?: Rect, tint = 1) { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1); const u = g.attributes.uv; if (uv) for (let i = 0; i < u.count; i++) u.setXY(i, uv[0] + (uv[2] - uv[0]) * u.getX(i), uv[3] + (uv[1] - uv[3]) * u.getY(i)); else { const p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < u.count; i++) Math.abs(nn.getY(i)) > 0.9 ? u.setXY(i, p.getX(i) * 0.4, p.getZ(i) * 0.4) : u.setXY(i, u.getX(i) * Math.max(1, Math.round(r0 * 2.5)), u.getY(i) * h * 0.4); } g.translate(x, y + h / 2, z); this.add(mat, g, tint); }
  lathe(mat: Mat, x: number, y: number, z: number, pts: [number, number][], seg = 14, uv?: Rect, tint = 1) { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg); const u = g.attributes.uv; if (uv) for (let i = 0; i < u.count; i++) u.setXY(i, uv[0] + (uv[2] - uv[0]) * u.getX(i), uv[3] + (uv[1] - uv[3]) * u.getY(i)); g.translate(x, y, z); this.add(mat, g, tint); }
  quad(mat: Mat, x: number, y: number, z: number, w: number, h: number, uv: Rect, ry = 0, tint = 1) { const g = new THREE.PlaneGeometry(w, h); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, uv[0] + (uv[2] - uv[0]) * u.getX(i), uv[3] + (uv[1] - uv[3]) * u.getY(i)); g.rotateY(ry); g.translate(x, y, z); this.add(mat, g, tint); }
  tube(mat: Mat, pts: THREE.Vector3[], r: number, uv?: Rect, seg = 5, tint = 1) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(3, pts.length * 2 - 2), r, seg); const u = g.attributes.uv; if (uv) for (let i = 0; i < u.count; i++) u.setXY(i, uv[0] + (uv[2] - uv[0]) * u.getY(i), uv[3] + (uv[1] - uv[3]) * u.getX(i)); this.add(mat, g, tint); }

  /** mái cong lợp ngói: ex,ez = nửa mái hiên; rx = nửa nóc; lift = đầu đao vểnh */
  roof(y: number, ex: number, ez: number, rx: number, H: number, lift = 0.9, rz = 0) {
    const nu = ex > 2.5 ? 16 : ex > 1 ? 8 : 4, nv = ex > 2.5 ? 7 : ex > 1 ? 4 : 2, NJ = ex > 1 ? 6 : 2, prof = (v: number) => 0.45 * v + 0.55 * v * v; const P = (side: number, a: number, v: number) => { // side 0: trước(+z) 1: sau 2: phải(+x) 3: trái
      const k = Math.pow(Math.abs(a), 3.2) * Math.pow(1 - v, 2.2), Y = y + H * prof(v) + lift * k, o = 1 + 0.05 * k; if (side < 2) { const s = side ? -1 : 1; return new THREE.Vector3((a * ex * o) * (1 - v) + a * rx * v, Y, s * (ez * o * (1 - v) + rz * v)); } const s = side === 2 ? 1 : -1; return new THREE.Vector3(s * (ex * o * (1 - v) + rx * v), Y, a * ez * o * (1 - v) + a * rz * v); };
    for (let sd = 0; sd < 4; sd++) {
      const pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = []; const w = nu + 1, L = Math.hypot(sd < 2 ? ez : ex - rx, H), hw = sd < 2 ? ex : ez;
      for (let layer = 0; layer < 2; layer++) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * 2 - 1, v = j / nv, p = P(sd, a, v); if (layer) p.y -= 0.16; pos.push(p.x, p.y, p.z); uv.push((sd < 2 ? p.x : p.z) * 0.36, v * L * 0.34); const c = layer ? 0.28 : 0.82 + 0.25 * v; col.push(c, c, c); void hw; }
      const fl = sd === 0 || sd === 3; for (let l = 0; l < 2; l++) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = l * w * (nv + 1) + j * w + i, b = a + 1, c = a + w, d = c + 1; (l === 0) === fl ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
      const o = w * (nv + 1); for (let i = 0; i < nu; i++) { fl ? ix.push(i, o + i, i + 1, i + 1, o + i, o + i + 1) : ix.push(i, i + 1, o + i, i + 1, o + i + 1, o + i); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); this.add('roof', g);
    }
    for (const sx of [1, -1]) for (const s of [0, 1]) { const pts: THREE.Vector3[] = []; for (let j = 0; j <= NJ; j++) { const p = P(s, sx, j / NJ); p.y += 0.07; pts.push(p); } const e = pts[0].clone().sub(pts[1]); pts.unshift(pts[0].clone().addScaledVector(e, 0.35).add(new THREE.Vector3(0, 0.28 * lift, 0))); this.tube('roof', pts, Math.min(0.12, ex * 0.09), undefined, ex > 1 ? 6 : 3, 0.75); if (ex > 1.2) this.lathe('arch', pts[0].x, pts[0].y - 0.06, pts[0].z, [[0, 0], [0.09, 0.03], [0.05, 0.12], [0, 0.26]], 6, AT.brass); }
    if (rx > 0.05) { const top = y + H; this.box('roof', 0, top + 0.16, 0, rx * 2 + 0.3, 0.42, 0.26, undefined, 0, 0.8); for (const s of [1, -1]) { this.tube('roof', [new THREE.Vector3(s * (rx + 0.1), top + 0.1, 0), new THREE.Vector3(s * (rx + 0.38), top + 0.45, 0), new THREE.Vector3(s * (rx + 0.25), top + 0.95, 0), new THREE.Vector3(s * (rx - 0.08), top + 1.02, 0)], 0.15, undefined, 6, 0.8); } this.lathe('arch', 0, top + 0.36, 0, [[0, 0], [0.26, 0.02], [0.14, 0.16], [0.24, 0.34], [0.08, 0.56], [0, 0.86]], 10, AT.brass); }
    else this.lathe('arch', 0, y + H - 0.1, 0, ([[0, 0], [0.34, 0.0], [0.2, 0.18], [0.32, 0.42], [0.1, 0.7], [0.12, 0.8], [0, 1.25]] as [number, number][]).map(([a, c]) => [a * Math.min(1, ex / 3), c * Math.min(1, ex / 3)] as [number, number]), ex > 1 ? 10 : 5, AT.brass);
  }
  /** hàng đấu củng dưới mái */
  brackets(y: number, hx: number, hz: number, step = 1.6) { const row = (n: number, f: (t: number) => [number, number, number]) => { for (let i = 0; i <= n; i++) { const [x, z, r] = f(i / n); this.push(x, y, z, r); this.box('arch', 0, 0.1, 0, 0.3, 0.2, 0.3, AT.bracket); this.box('arch', 0, 0.27, 0.1, 0.8, 0.16, 0.24, AT.bracket); this.box('arch', 0, 0.42, 0.22, 0.24, 0.16, 0.8, AT.bracket, 0, 0.9); this.pop(); } }; const a = Math.round((hx * 2) / step), b = Math.round((hz * 2) / step); row(a, (t) => [-hx + t * hx * 2, hz, 0]); row(a, (t) => [-hx + t * hx * 2, -hz, Math.PI]); row(b, (t) => [hx, -hz + t * hz * 2, Math.PI / 2]); row(b, (t) => [-hx, -hz + t * hz * 2, -Math.PI / 2]); }
  pillar(x: number, z: number, y: number, h: number, r = 0.26, col = true) { this.lathe('stone', x, y, z, [[r * 1.9, 0], [r * 1.9, 0.12], [r * 1.5, 0.2], [r * 1.65, 0.32], [r * 1.05, 0.42]], 12); this.cyl('arch', x, y + 0.4, z, r, r * 0.92, h - 0.4, 12, AT.red); this.cyl('arch', x, y + h - 0.55, z, r * 1.06, r * 1.04, 0.3, 12, AT.brass); if (col) this.circle(x, z, r * 1.5, y, y + h); }
  world(x: number, z: number) { return new THREE.Vector3(x, 0, z).applyMatrix4(this.m); }
  circle(x: number, z: number, r: number, y0: number, y1: number) { const p = this.world(x, z); this.cols.push({ t: 'c', x: p.x, z: p.z, r, hx: 0, hz: 0, s: 0, c: 1, y0: p.y + y0, y1: p.y + y1, walk: false }); }
  /** hộp va chạm; walk = đứng lên được */
  solid(x: number, z: number, hx: number, hz: number, y0: number, y1: number, walk = false, ry = 0) { const p = this.world(x, z), e = new THREE.Euler().setFromRotationMatrix(this.m, 'YXZ').y + ry; this.cols.push({ t: 'b', x: p.x, z: p.z, r: Math.hypot(hx, hz), hx, hz, s: Math.sin(e), c: Math.cos(e), y0: p.y + y0, y1: p.y + y1, walk }); }
  flush(M: Record<Mat, THREE.Material>, shadow = true) { const out = new THREE.Group(); for (const k in this.g) { const l = this.g[k as Mat]; if (!l.length) continue; const g = mergeGeometries(l)!; g.computeBoundingSphere(); const m = new THREE.Mesh(g, M[k as Mat]); m.castShadow = shadow && k !== 'lit'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'arch-' + k; out.add(m); this.g[k as Mat] = []; } return out; }
}
export async function archMaterials(hi: boolean): Promise<Record<Mat, THREE.Material>> {
  const [st, rf, rn, ar] = await Promise.all([loadTex('world/stone.webp', true, true), loadTex('world/roof.webp', true, true), loadTex('world/roof_n.webp', false, true), loadTex('world/arch.webp', true, true)]);
  const L = (n: string, p: THREE.MeshLambertMaterialParameters) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...p }); m.name = n; return m; };
  const arch = L('arch', { map: ar, side: THREE.DoubleSide });
  arch.onBeforeCompile = (s) => { link(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float g = step( 0.62, diffuseColor.r ) * step( diffuseColor.b, diffuseColor.r * 0.55 ); vec3 R = reflect( -normalize( vViewPosition ), normal ); outgoingLight += diffuseColor.rgb * g * smoothstep( 0.3, 0.95, R.y ) * 0.55; }\n#include <opaque_fragment>'); };
  return { stone: L('stone', { map: st }), roof: L('roof', { map: rf, normalMap: hi ? rn : null }), arch, lit: new THREE.MeshBasicMaterial({ map: ar, vertexColors: true, color: new THREE.Color(1.7, 1.25, 0.8) }) };
}

// ───────────── công trình ─────────────
export function buildGate(b: Builder) { // tam quan 3 gian
  for (const [x, h] of [[-7.6, 6.2], [-3.4, 8.4], [3.4, 8.4], [7.6, 6.2]] as const) { b.box('stone', x, 0.6, 0, 1.5, 1.2, 2.6, undefined, 0, 1.05); b.cyl('stone', x, 1.2, 0, 0.42, 0.38, h - 1.2, 14, undefined, 1.12); b.box('stone', x, 1.5, 0, 1.0, 0.6, 1.7); for (const s of [1, -1]) b.box('stone', x, 2.1, s * 0.75, 0.42, 1.5, 0.5, undefined, 0, 0.95); b.solid(x, 0, 0.85, 1.35, 0, 9); }
  b.box('arch', 0, 6.3, 0, 7.4, 0.7, 0.5, AT.beam); b.box('arch', 0, 8.2, 0, 8.4, 0.6, 0.6, AT.beam); for (const s of [1, -1]) { b.box('arch', s * 5.5, 4.9, 0, 4.6, 0.55, 0.45, AT.beam); b.box('arch', s * 5.6, 6.1, 0, 5.2, 0.5, 0.5, AT.beam); b.box('arch', s * 5.5, 5.5, 0, 4.0, 0.7, 0.2, AT.window); }
  b.box('arch', 0, 7.25, 0, 4.4, 1.5, 0.3, AT.dred); b.quad('arch', 0, 7.25, 0.17, 4.1, 1.35, AT.sign); b.quad('arch', 0, 7.25, -0.17, 4.1, 1.35, AT.sign, Math.PI);
  b.brackets(8.45, 4.0, 0.35, 1.15); b.roof(9.0, 5.7, 2.2, 3.7, 1.7, 0.9); for (const s of [1, -1]) { b.push(s * 6.1, 0, 0); b.brackets(6.3, 2.2, 0.3, 1.1); b.roof(6.85, 3.5, 1.8, 2.0, 1.3, 0.75); b.pop(); }
}
export function buildHall(b: Builder, sign = true) { // Thanh Vân Điện, mái hai tầng
  b.box('stone', 0, 0.35, 0, 30, 0.7, 19); b.box('stone', 0, 0.95, 0, 27.4, 0.6, 16.4, undefined, 0, 1.08); b.solid(0, 0, 15, 9.5, -1, 0.7, true); b.solid(0, 0, 13.7, 8.2, -1, 1.25, true);
  for (let i = 0; i < 4; i++) { b.box('stone', 0, 0.155 + i * 0.31, 9.5 + 1.4 - i * 0.42, 7, 0.31, 0.9, undefined, 0, 1.05); b.solid(0, 9.5 + 1.4 - i * 0.42, 3.5, 0.45, -1, 0.31 * (i + 1), true); }
  const Y = 1.25, H = 5.4; for (let i = 0; i < 6; i++) { const x = -11.5 + i * 4.6; b.pillar(x, 7.0, Y, H, 0.34); b.pillar(x, -7.0, Y, H, 0.34); if (i === 0 || i === 5) { b.pillar(x, 2.3, Y, H, 0.34); b.pillar(x, -2.3, Y, H, 0.34); } }
  for (let i = 0; i < 5; i++) { const x = -9.2 + i * 4.6; const c = i === 2; b.box('arch', x, Y + 2.0, 4.6, 4.5, 4.0, 0.18, c ? AT.door : i % 2 ? AT.door : AT.window); b.box('arch', x, Y + 2.0, -5.2, 4.5, 4.0, 0.18, AT.plaster, 0, 0.8); } for (const s of [1, -1]) b.box('arch', s * 11.5, Y + 2, -0.3, 0.18, 4, 9.8, AT.plaster, 0, 0.8); b.box('arch', 0, Y + 4.4, 4.6, 23, 0.9, 0.3, AT.beam); b.solid(0, -0.3, 11.6, 5.0, 0, 9);
  for (const z of [7, -7]) b.box('arch', 0, Y + H - 0.2, z, 24.4, 0.7, 0.42, AT.beam); for (const x of [11.5, -11.5]) b.box('arch', x, Y + H - 0.2, 0, 0.42, 0.7, 14, AT.beam);
  b.brackets(Y + H + 0.1, 11.7, 7.2, 1.55); b.roof(Y + H + 0.62, 15.2, 10.4, 10.4, 2.3, 1.3, 5.6);
  b.box('arch', 0, 9.9, 0, 20.4, 1.6, 10.6, AT.window, 0, 0.9); b.box('arch', 0, 10.75, 0, 21, 0.5, 11.2, AT.beam); b.brackets(11.0, 10.4, 5.5, 1.5); b.roof(11.55, 13.2, 8.2, 8.4, 4.2, 1.5);
  b.box('arch', 0, 9.85, 5.7, 4.8, 1.7, 0.3, AT.dred); if (sign) b.quad('arch', 0, 9.85, 5.87, 4.5, 1.5, AT.sign);
}
export function buildPavilion(b: Builder, r = 3.4, H = 3.6, base = 0.5) { b.box('stone', 0, base / 2, 0, r * 2 + 1.6, base, r * 2 + 1.6, undefined, 0, 1.05); b.solid(0, 0, r + 0.8, r + 0.8, -1, base, true); for (const x of [-r, r]) for (const z of [-r, r]) b.pillar(x, z, base, H, 0.2); for (const s of [1, -1]) { b.box('arch', 0, base + H - 0.2, s * r, r * 2 + 0.4, 0.45, 0.26, AT.beam); b.box('arch', s * r, base + H - 0.2, 0, 0.26, 0.45, r * 2 + 0.4, AT.beam); } b.brackets(base + H, r, r, 1.4); b.roof(base + H + 0.5, r + 1.7, r + 1.7, 0.0, 2.6, 1.0); }
export function buildShop(b: Builder, kind: 'dan' | 'kiem') {
  b.box('stone', 0, 0.2, 0, 8, 0.4, 5.6); b.solid(0, 0, 4, 2.8, -1, 0.4, true); for (const x of [-3.3, 3.3]) { b.pillar(x, 2.2, 0.4, 3.2, 0.17); b.pillar(x, -2.2, 0.4, 3.6, 0.17); }
  b.box('arch', 0, 2.1, -2.2, 6.6, 3.4, 0.16, AT.plaster, 0, 0.9); b.solid(0, -2.2, 3.4, 0.25, 0, 5); for (const s of [1, -1]) { b.box('arch', s * 3.3, 1.9, -1.1, 0.14, 3.0, 2.2, AT.window); b.solid(s * 3.3, -1.1, 0.2, 1.1, 0, 4); }
  b.box('arch', 0, 0.95, 1.1, 5.0, 0.16, 1.1, AT.wood, 0, 1.3); b.box('arch', 0, 0.62, 1.1, 4.7, 0.6, 0.9, AT.dred); b.solid(0, 1.1, 2.5, 0.6, 0, 1.4); b.box('arch', 0, 3.65, 2.3, 7, 0.4, 0.24, AT.beam); b.brackets(3.85, 3.4, 2.3, 1.7); b.roof(4.35, 5.2, 4.1, 2.9, 1.9, 0.8);
  if (kind === 'dan') { for (let i = 0; i < 9; i++) { const x = -2.1 + (i % 9) * 0.52; b.lathe('arch', x, 1.03, 1.05 + (i % 2) * 0.28, [[0, 0], [0.1, 0.01], [0.13, 0.12], [0.06, 0.22], [0.075, 0.27], [0, 0.29]], 8, i % 3 ? AT.bracket : AT.plaster); } for (let r = 0; r < 3; r++) { b.box('arch', 0, 1.3 + r * 0.75, -1.95, 5.8, 0.08, 0.4, AT.wood); for (let i = 0; i < 9; i++) b.lathe('arch', -2.6 + i * 0.65, 1.34 + r * 0.75, -1.95, [[0, 0], [0.12, 0.02], [0.15, 0.16], [0.07, 0.3], [0, 0.34]], 7, (i + r) % 3 ? AT.brass : AT.flag1); } b.lathe('arch', 4.6, 0.0, 2.4, [[0.0, 0.25], [0.42, 0.3], [0.55, 0.6], [0.5, 0.95], [0.34, 1.05], [0.42, 1.15], [0, 1.45]], 14, AT.brass); b.circle(4.6, 2.4, 0.6, 0, 1.5); }
  else { for (let i = 0; i < 6; i++) { const x = -2.2 + i * 0.88; b.box('arch', x, 2.1, -2.06, 0.07, 1.6, 0.05, AT.plaster, 0, 1.15); b.box('arch', x, 1.32, -2.05, 0.26, 0.06, 0.09, AT.brass); b.box('arch', x, 1.15, -2.05, 0.06, 0.3, 0.06, AT.dred); } b.box('stone', 4.7, 0.4, 2.0, 0.8, 0.8, 0.6, undefined, 0, 0.6); b.box('stone', 4.7, 0.95, 2.0, 1.0, 0.32, 0.45, undefined, 0, 0.42); b.solid(4.7, 2, 0.5, 0.35, 0, 1.2); for (let i = 0; i < 4; i++) b.box('arch', -1.6 + i * 1.05, 1.08, 1.1, 0.9, 0.05, 0.09, AT.plaster, 0.3 - i * 0.2, 1.1); }
}
export function buildHouse(b: Builder) { b.box('stone', 0, 0.25, 0, 11, 0.5, 8); b.solid(0, 0, 5.5, 4, -1, 0.5, true); for (const x of [-4.5, -1.5, 1.5, 4.5]) b.pillar(x, 3.1, 0.5, 3.3, 0.18); b.box('arch', 0, 2.2, -0.4, 9.2, 3.4, 5.6, AT.plaster, 0, 0.92); b.solid(0, -0.4, 4.7, 2.9, 0, 6); b.quad('arch', 0, 1.95, 2.43, 2.2, 2.9, AT.door); for (const s of [1, -1]) b.quad('arch', s * 3.1, 2.3, 2.43, 1.9, 1.8, AT.window); b.box('arch', 0, 3.7, 3.1, 9.6, 0.4, 0.26, AT.beam); b.brackets(3.95, 4.7, 3.2, 1.9); b.roof(4.5, 7, 5.4, 4.4, 2.5, 0.9); }
export function buildRealmGate(b: Builder) {
  for (let i = 0; i < 3; i++) { b.cyl('stone', 0, i * 0.3, 0, 5.4 - i * 0.7, 5.3 - i * 0.7, 0.3, 24, undefined, 0.9 + i * 0.08); } b.cols.push({ t: 'c', x: b.world(0, 0).x, z: b.world(0, 0).z, r: 5.3, hx: 0, hz: 0, s: 0, c: 1, y0: b.world(0, 0).y - 1, y1: b.world(0, 0).y + 0.3, walk: true }, { t: 'c', x: b.world(0, 0).x, z: b.world(0, 0).z, r: 4.6, hx: 0, hz: 0, s: 0, c: 1, y0: b.world(0, 0).y - 1, y1: b.world(0, 0).y + 0.6, walk: true }, { t: 'c', x: b.world(0, 0).x, z: b.world(0, 0).z, r: 3.9, hx: 0, hz: 0, s: 0, c: 1, y0: b.world(0, 0).y - 1, y1: b.world(0, 0).y + 0.9, walk: true });
  // vòng đá ghép
  const n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 2.75; const g = new THREE.BoxGeometry(1.02, 0.72, 0.9 + (i % 3) * 0.12); g.rotateZ(a + Math.PI / 2); g.translate(Math.cos(a) * r, Math.sin(a) * r + 3.5, 0); b.add('stone', g, 0.8 + (i % 2) * 0.14); if (i % 3 === 0) { const s = new THREE.OctahedronGeometry(0.2); s.scale(1, 1.4, 1); s.translate(Math.cos(a) * r, Math.sin(a) * r + 3.5, 0.56); const uv = s.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.6, 0.6); b.add('arch', s, 1.6); } }
  for (const s of [1, -1]) { b.box('stone', s * 2.4, 1.3, 0, 1.3, 1.0, 1.5); b.solid(s * 2.7, 0, 0.7, 0.8, 0, 7); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 8.6, z = Math.sin(a) * 8.6; b.push(x, 0, z, -a); b.cyl('stone', 0, 0, 0, 0.6, 0.42, 4.6 - (i % 3) * 0.9, 6, undefined, 0.8); b.box('stone', 0, 0.2, 0, 1.5, 0.4, 1.5); b.circle(0, 0, 0.75, 0, 5); b.pop(); }
}

/** Truyền Tống Trận: bệ tròn thấp, sáu trụ khắc phù */
export function buildArray(b: Builder) { b.cyl('stone', 0, 0, 0, 3.5, 3.4, 0.14, 36, undefined, 1.1); b.cyl('stone', 0, 0.14, 0, 2.9, 2.8, 0.1, 36, undefined, 0.92); const p = b.world(0, 0); b.cols.push({ t: 'c', x: p.x, z: p.z, r: 3.4, hx: 0, hz: 0, s: 0, c: 1, y0: p.y - 1, y1: p.y + 0.24, walk: true }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.52, x = Math.cos(a) * 3.15, z = Math.sin(a) * 3.15; b.lathe('stone', x, 0.1, z, [[0.3, 0], [0.3, 0.18], [0.17, 0.28], [0.14, 1.35], [0.26, 1.5], [0.26, 1.62], [0, 1.95]], 6, undefined, 1.05); b.box('lit', x * 0.955, 0.95, z * 0.955, 0.07, 0.5, 0.07, AT.window, -a); b.circle(x, z, 0.24, 0, 1.9); } }
/** vật liệu kiến trúc phủ tuyết hoặc ám khói, dùng chung texture gốc */
export function weather(M: Record<Mat, THREE.Material>, k: 'snow' | 'ash'): Record<Mat, THREE.Material> { const out = { ...M }; for (const n of ['stone', 'roof', 'arch'] as Mat[]) { const src = M[n] as THREE.MeshLambertMaterial, m = src.clone(); m.name = n + '-' + k; m.defines = { ...m.defines, ['W_' + k.toUpperCase()]: '' }; const f = src.onBeforeCompile; m.onBeforeCompile = (s, r) => { f.call(src, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '{ float up = inverseTransformDirection( normal, viewMatrix ).y; float g = dot( diffuseColor.rgb, vec3( 0.35, 0.5, 0.15 ) );\n#ifdef W_SNOW\n diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.84, 0.94, 1.06 ), vec3( 0.82, 0.88, 0.96 ), smoothstep( 0.42, 0.78, up + g * 0.18 ) );\n#else\n diffuseColor.rgb = mix( diffuseColor.rgb, vec3( g ) * vec3( 0.62, 0.50, 0.46 ), 0.62 );\n#endif\n}\n#include <emissivemap_fragment>'); }; out[n] = m; } return out; }
