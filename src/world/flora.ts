import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U, link } from '../render/env';
import { rng, noise2, clamp } from '../core/math';
import { P, HALF, ROADS } from './layout';
import type { Ground } from './ground';
import type { Col } from './arch';
import { loadTex } from '../char/avatar';

type V3 = THREE.Vector3; const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** gom lưới thực vật: màu đỉnh, a = 1 là lá (lấy atlas), a = 0 là thân */
class Leafy {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; ix: number[] = [];
  tube(pts: V3[], r: number[], seg: number, col: [number, number, number], ring?: (t: number) => number) {
    const base = this.p.length / 3; for (let i = 0; i < pts.length; i++) { const t = (pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)])).normalize(), a = Math.abs(t.y) > 0.95 ? v(1, 0, 0) : v(0, 1, 0), x = a.clone().cross(t).normalize(), y = t.clone().cross(x); for (let k = 0; k <= seg; k++) { const th = (k / seg) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(th)).addScaledVector(y, Math.sin(th)); this.p.push(pts[i].x + d.x * r[i], pts[i].y + d.y * r[i], pts[i].z + d.z * r[i]); this.n.push(d.x, d.y, d.z); this.u.push(k / seg, i); const q = ring ? ring(i) : 0.75 + 0.35 * (i / pts.length); this.c.push(col[0] * q, col[1] * q, col[2] * q, 0); } }
    const w = seg + 1; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * w + k; this.ix.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  }
  /** tấm lá: tâm, trục ngang, trục dọc, ô atlas, pháp tuyến cầu quanh c0 */
  card(o: V3, x: V3, y: V3, cell: number, c0: V3, tint = 1, foot = false) { const b = this.p.length / 3, cu = (cell % 2) * 0.5, cv = cell < 2 ? 0.5 : 0; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = o.clone().addScaledVector(x, i).addScaledVector(y, foot ? j + 1 : j); this.p.push(q.x, q.y, q.z); const nn = q.clone().sub(c0).normalize().addScaledVector(v(0, 1, 0), 0.45).normalize(); this.n.push(nn.x, nn.y, nn.z); this.u.push(cu + 0.004 + (i * 0.5 + 0.5) * 0.492, cv + 0.004 + (j * 0.5 + 0.5) * 0.492); const s = tint * (0.78 + 0.27 * (j * 0.5 + 0.5)); this.c.push(s, s, s, 1); } this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.ix); return g; }
}
export function foliageMaterial(map: THREE.Texture, def: Record<string, string> = {}) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, vertexColors: true }); m.name = 'foliage'; m.defines = { ...def };
  const wind = `#include <begin_vertex>
    { vec3 iw = vec3( 0.0 );
      #ifdef USE_INSTANCING
        iw = instanceMatrix[3].xyz;
      #endif
      float bend = position.y * position.y * 0.0016; float g = sin( uTime * 0.9 + iw.x * 0.07 + iw.z * 0.05 ) * 0.5 + sin( uTime * 2.1 + iw.x * 0.31 ) * 0.25 + 0.35;
      transformed.xz += vec2( 0.9, 0.45 ) * bend * g * uWind; transformed += normal * color.a * 0.045 * sin( uTime * 3.2 + position.x * 3.0 + position.z * 4.0 + iw.x ) * uWind; }`;
  m.onBeforeCompile = (s) => {
    link(s); s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace('#include <begin_vertex>', wind);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      { float lf = step( 0.5, vColor.a ); vec4 tx = texture2D( map, vMapUv ); float a = mix( 1.0, tx.a, lf ); if ( a < 0.42 ) discard; diffuseColor.rgb = mix( vColor.rgb, tx.rgb * vColor.rgb * 1.12, lf );
        #ifdef SNOWY
          diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.72, 0.86, 0.95 ), vec3( 0.82, 0.89, 0.97 ), lf * smoothstep( 0.35, 0.75, vMapUv.y * 2.0 - floor( vMapUv.y * 2.0 ) + tx.g * 0.5 ) * 0.92 + ( 1.0 - lf ) * 0.18 );
        #endif
        #ifdef WILD
          { float pk = lf * smoothstep( 1.02, 1.3, tx.r / max( tx.g, 0.01 ) ); vec3 mp = mix( vec3( 0.30, 0.022, 0.016 ), vec3( 0.80, 0.21, 0.045 ), clamp( tx.g * 1.15 - 0.22, 0.0, 1.0 ) ) * vColor.r * 0.95; diffuseColor.rgb = mix( diffuseColor.rgb * mix( vec3( 1.0 ), vec3( 0.92, 0.80, 0.70 ), lf ), mp, pk ); }
        #endif
        #ifdef CHAR
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.036, 0.034 ), 0.88 );
        #endif
      }`).replace('#include <color_fragment>', '')
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>
        void RE_Leaf( const in IncidentLight l, const in vec3 gp, const in vec3 n, const in vec3 vd, const in vec3 cn, const in LambertMaterial mt, inout ReflectedLight r ) { float w = 0.38 * step( 0.5, vColor.a ); float d = saturate( ( dot( n, l.direction ) + w ) / ( 1.0 + w ) ); float back = pow( saturate( -dot( vd, l.direction ) ), 3.0 ) * w * 2.2; r.directDiffuse += ( d + back ) * l.color * BRDF_Lambert( mt.diffuseColor ); }
        #undef RE_Direct
        #define RE_Direct RE_Leaf`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, side: THREE.DoubleSide }); depth.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; attribute vec4 color; varying float vLf;').replace('#include <begin_vertex>', wind + '\nvLf = color.a;').replace(/#include <beginnormal_vertex>|#include <begin_vertex>/, '$&'); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 normal;\nvoid main() {').replace('attribute vec3 normal;\n', s.vertexShader.includes('attribute vec3 normal;') ? '' : ''); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLf;').replace('#include <map_fragment>', 'if ( vLf > 0.5 && texture2D( map, vMapUv ).a < 0.42 ) discard;'); };
  return { m, depth };
}
// ── các loài cây ──
function bamboo(seed: number, far = false) {
  const r = rng(seed), L = new Leafy(), H = 8.5 + r() * 4, lean = 0.5 + r() * 0.9, a = r() * 6.28, n = 13; const pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; const c = lean * t * t * 1.6; pts.push(v(Math.cos(a) * c, H * t - lean * t * t * t * 0.7, Math.sin(a) * c)); rad.push(0.062 * (1 - t * 0.72)); }
  const P2: V3[] = [], R2: number[] = []; for (let i = 0; i < pts.length; i++) { if (far) { if (i % 4 === 0 || i === pts.length - 1) { P2.push(pts[i]); R2.push(rad[i] * 1.1); } continue; } P2.push(pts[i]); R2.push(rad[i] * 1.22); if (i < pts.length - 1) { P2.push(pts[i].clone().lerp(pts[i + 1], 0.06)); R2.push(rad[i]); P2.push(pts[i].clone().lerp(pts[i + 1], 0.94)); R2.push(rad[i + 1]); } }
  L.tube(P2, R2, far ? 3 : 6, [0.36, 0.52, 0.20], (i) => (far ? 0.95 : i % 3 === 0 ? 0.62 : 0.85 + (i / P2.length) * 0.35));
  for (let k = 0; k < 11; k++) { const t = 0.36 + 0.64 * (k / 10), i = Math.min(n - 1, Math.floor(t * n)), o = pts[i].clone().lerp(pts[i + 1], t * n - i), b = r() * 6.28, d = v(Math.cos(b), 0.12 - 0.35 * r(), Math.sin(b)).normalize(), s = 0.95 + r() * 0.55 - t * 0.2; const side = v(-Math.sin(b), 0.2 - r() * 0.4, Math.cos(b)).normalize(); L.card(o, side.multiplyScalar(s * 0.85), d.multiplyScalar(s * 0.8), 0, o.clone().add(v(0, -0.8, 0)), 0.62 + r() * 0.3, true); }
  return L.geo();
}
function pine(seed: number, far = false) {
  const r = rng(seed), L = new Leafy(), H = 5.5 + r() * 3; const pts: V3[] = [], rad: number[] = []; let x = 0, z = 0; const n = 9; const a = r() * 6.28;
  for (let i = 0; i <= n; i++) { const t = i / n; x += Math.sin(t * 5 + a) * 0.17; z += Math.cos(t * 4.2 + a) * 0.17; pts.push(v(x, H * t, z)); rad.push(0.26 * (1 - t) ** 0.8 + 0.035); }
  if (far) L.tube(pts.filter((_, i) => i % 3 === 0), rad.filter((_, i) => i % 3 === 0), 4, [0.33, 0.24, 0.18]); else L.tube(pts, rad, 7, [0.33, 0.24, 0.18]);
  const cloud = (o: V3, s: number) => { for (let k = 0; k < 3; k++) { const b = (k / 3) * Math.PI + r(); const X = v(Math.cos(b), 0.05, Math.sin(b)), Y = k === 2 ? v(-Math.sin(b), 0.12, Math.cos(b)) : v(Math.sin(b) * 0.25, 0.62, -Math.cos(b) * 0.25); L.card(o.clone().add(v(0, k === 2 ? 0.0 : 0.05 * s, 0)), X.multiplyScalar(s), Y.multiplyScalar(s * (k === 2 ? 0.8 : 0.62)), 1, o.clone().add(v(0, -s * 0.8, 0)), 0.95 + r() * 0.35); } };
  for (let k = 0; k < 7; k++) { const t = 0.42 + 0.5 * (k / 6), i = Math.min(n - 1, Math.floor(t * n)), o = pts[i].clone().lerp(pts[i + 1], t * n - i), b = k * 2.4 + a, l = (1.05 - t) * 3.4 + 0.5, e = o.clone().add(v(Math.cos(b) * l, 0.25 + r() * 0.5, Math.sin(b) * l)); if (!far) L.tube([o, o.clone().lerp(e, 0.5).add(v(0, -0.12, 0)), e], [0.07, 0.05, 0.02], 4, [0.33, 0.24, 0.18]); cloud(e, 1.15 + (1 - t) * 0.9); if (l > 1.6) cloud(o.clone().lerp(e, 0.55).add(v(0, 0.25, 0)), 0.85); }
  cloud(pts[n].clone().add(v(0, 0.1, 0)), 1.2); return L.geo();
}
function peach(seed: number) {
  const r = rng(seed), L = new Leafy(), tips: V3[] = []; const grow = (o: V3, d: V3, l: number, w: number, dep: number) => { const e = o.clone().addScaledVector(d, l), m = o.clone().lerp(e, 0.5).add(v((r() - 0.5) * l * 0.22, 0, (r() - 0.5) * l * 0.22)); L.tube([o, m, e], [w, w * 0.78, w * 0.56], dep > 1 ? 7 : 4, [0.30, 0.19, 0.16]); if (dep === 0) { tips.push(e); return; } const k = dep > 1 ? 4 : 3; for (let i = 0; i < k; i++) { const b = (i / k) * 6.28 + r() * 1.2, nd = d.clone().multiplyScalar(0.55).add(v(Math.cos(b) * 0.85, 0.35 + r() * 0.25, Math.sin(b) * 0.85)).normalize(); grow(e, nd, l * (0.62 + r() * 0.2), w * 0.55, dep - 1); } };
  grow(v(0, 0, 0), v(0.12, 1, 0.05).normalize(), 1.7, 0.2, 2); const c0 = v(0.2, 2.6, 0); for (const t of tips) for (let k = 0; k < 2; k++) { const b = r() * 6.28, s = 0.85 + r() * 0.45, X = v(Math.cos(b), (r() - 0.5) * 0.7, Math.sin(b)).normalize(), Y = v((r() - 0.5) * 1.1, 1, (r() - 0.5) * 1.1).normalize(); L.card(t.clone().add(v((r() - 0.5) * 0.5, r() * 0.3, (r() - 0.5) * 0.5)), X.multiplyScalar(s), Y.multiplyScalar(s), 2, c0, 0.95 + r() * 0.2); } return L.geo();
}
/** cây cháy khô: chỉ còn thân cành */
function dead(seed: number) { const r = rng(seed), L = new Leafy(); const grow = (o: V3, d: V3, l: number, w: number, dep: number) => { const e = o.clone().addScaledVector(d, l), m = o.clone().lerp(e, 0.5).add(v((r() - 0.5) * l * 0.3, 0, (r() - 0.5) * l * 0.3)); L.tube([o, m, e], [w, w * 0.75, w * 0.45], dep > 1 ? 6 : 3, [0.30, 0.24, 0.22]); if (!dep) return; const k = dep > 1 ? 3 : 2; for (let i = 0; i < k; i++) { const b = (i / k) * 6.28 + r() * 1.5, nd = d.clone().multiplyScalar(0.6).add(v(Math.cos(b) * 0.8, 0.3 + r() * 0.3, Math.sin(b) * 0.8)).normalize(); grow(e, nd, l * (0.6 + r() * 0.2), w * 0.45, dep - 1); } }; grow(v(0, 0, 0), v((r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4).normalize(), 2.2, 0.24, 3); return L.geo(); }
function bush(seed: number) { const r = rng(seed), L = new Leafy(); for (let k = 0; k < 4; k++) { const b = (k / 4) * Math.PI + r() * 0.4, s = 0.75 + r() * 0.25; L.card(v((r() - 0.5) * 0.3, 0.42, (r() - 0.5) * 0.3), v(Math.cos(b), 0, Math.sin(b)).multiplyScalar(s), v(0, 0.72, 0), 3, v(0, -0.2, 0), 0.8 + r() * 0.3); } return L.geo(); }
export function rockGeo(seed: number, detail = 2, sy = 0.75) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, c = new Float32Array(p.count * 3); const o = seed * 13.7; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = noise2(x * 1.3 + o + y * 0.7, z * 1.3 + y) * 0.62 + noise2(x * 3.1 + o, z * 3.1 + y * 2.7) * 0.24; let q = 0.68 + f; const cut = Math.max(0, x * 0.6 + y * 0.35 + z * 0.4 - 0.62); q -= cut * 0.55; p.setXYZ(i, x * q, y * q * sy, z * q); const k = 0.72 + 0.4 * clamp(y * 0.6 + 0.4, 0, 1); c.set([k, k, k * 0.98], i * 3); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
export function rockMaterial(t: THREE.Texture, def: Record<string, string> = {}) { const m = new THREE.MeshLambertMaterial({ map: t, vertexColors: true }); m.name = 'rock'; m.defines = { ...def }; m.onBeforeCompile = (s) => { link(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvRP = position; vRN = normal;\n#ifdef USE_INSTANCING\n vRP = ( instanceMatrix * vec4( position, 1.0 ) ).xyz; vRN = mat3( instanceMatrix ) * normal;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN;').replace('#include <map_fragment>', 'vec3 rn = normalize( vRN ); vec3 b = pow( abs( rn ), vec3( 4.0 ) ); b /= b.x + b.y + b.z; vec3 rc = texture2D( map, vRP.zy * 0.32 ).rgb * b.x + texture2D( map, vRP.xz * 0.32 ).rgb * b.y + texture2D( map, vRP.xy * 0.32 ).rgb * b.z; rc = rc * rc * 1.35; \n#ifdef SNOWY\n rc = mix( rc * vec3( 0.78, 0.92, 1.15 ), vec3( 0.80, 0.87, 0.96 ), smoothstep( 0.38, 0.62, rn.y + rc.g * 0.3 ) );\n#elif defined( CHAR )\n rc = vec3( dot( rc, vec3( 0.4 ) ) ) * vec3( 0.50, 0.42, 0.41 );\n#else\n rc = mix( rc, vec3( 0.17, 0.27, 0.10 ) * ( 0.6 + rc.g ), smoothstep( 0.55, 0.92, rn.y ) * 0.7 );\n#endif\n diffuseColor.rgb *= rc;'); }; return m; }

interface Cell { m: THREE.InstancedMesh; x: number; z: number; r: number; far: number; sh: boolean; g?: [THREE.BufferGeometry, THREE.BufferGeometry] }
export class Flora {
  group = new THREE.Group(); cells: Cell[] = []; cols: Col[] = []; grass: THREE.Mesh | null = null; private gmat: THREE.ShaderMaterial | null = null;
  private inst(g: THREE.BufferGeometry, m: THREE.Material, list: number[][], far: number, o: { cell?: number; depth?: THREE.Material; shadow?: boolean; lod?: THREE.BufferGeometry } = {}) {
    const cs = o.cell ?? 40, map = new Map<string, number[][]>(); for (const e of list) { const k = Math.floor(e[0] / cs) + ',' + Math.floor(e[2] / cs); (map.get(k) ?? map.set(k, []).get(k)!).push(e); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(); for (const l of map.values()) { const im = new THREE.InstancedMesh(g, m, l.length); let cx = 0, cz = 0; l.forEach((e, i) => { M.compose(v(e[0], e[1], e[2]), q.setFromEuler(e3.set(e[5] ?? 0, e[4], e[6] ?? 0)), v(e[3], e[3] * (e[7] ?? 1), e[3])); im.setMatrixAt(i, M); cx += e[0]; cz += e[2]; }); im.computeBoundingSphere(); im.castShadow = !!o.shadow; im.receiveShadow = true; im.matrixAutoUpdate = false; if (o.depth) im.customDepthMaterial = o.depth; this.group.add(im); this.cells.push({ m: im, x: cx / l.length, z: cz / l.length, r: cs * 0.7, far, sh: !!o.shadow, g: o.lod ? [g, o.lod] : undefined }); }
  }
  /** chỗ đã bày đồ thì cây và đá không mọc đè lên */
  avoid: { x: number; z: number; r: number }[] = []; private free(x: number, z: number) { for (const c of this.avoid) if (Math.hypot(c.x - x, c.z - z) < c.r + 1.5) return false; return true; }
  async build(G: Ground, dens: number) {
    const [leaf, stone] = await Promise.all([loadTex('world/leaves.webp', true, true), loadTex('world/stone.webp', true, true)]); leaf.wrapS = leaf.wrapT = THREE.ClampToEdgeWrapping; const { m, depth } = foliageMaterial(leaf), rm = rockMaterial(stone), r = rng(77);
    const nearRoad = (x: number, z: number, d: number) => ROADS.some((R) => { for (let i = 0; i < R.p.length - 1; i++) { const a = R.p[i], b = R.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R.w + d) return true; } return false; });
    const slope = new THREE.Vector2(), open = (x: number, z: number) => G.w(x, z, 3) < 0.1 && !nearRoad(x, z, 1.4) && this.free(x, z);
    const circle = (x: number, z: number, rad: number, y: number, h: number) => this.cols.push({ t: 'c', x, z, r: rad, hx: 0, hz: 0, s: 0, c: 1, y0: y - 1, y1: y + h, walk: false });
    // rừng trúc
    const bl: number[][][] = [[], [], [], []]; const put: [number, number][] = []; for (let i = 0; i < 2600 && put.length < 330 * dens + 90; i++) { const a = r() * 6.28, R = Math.sqrt(r()) * 50, x = P.bamboo[0] + Math.cos(a) * R, z = P.bamboo[1] + Math.sin(a) * R; if (!open(x, z) || noise2(x * 0.09, z * 0.09) < 0.33 || Math.hypot(x + 92, z - 14) < 7 || Math.hypot(x + 108, z - 30) < 6 || Math.abs(x) > 144) continue; if (put.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.25)) continue; put.push([x, z]); const s = 0.62 + r() * 0.62, y = G.at(x, z); bl[i % 4].push([x, y - 0.1, z, s, r() * 6.28]); circle(x, z, 0.16 * s, y, 8); }
    for (let k = 0; k < 4; k++) this.inst(bamboo(k + 3), m, bl[k], 95, { cell: 22, depth, shadow: true, lod: bamboo(k + 3, true) });
    // thông trên sườn
    const pl: number[][][] = [[], [], []]; let c = 0; const trees: [number, number][] = []; for (let i = 0; i < 5000 && c < 190 * dens + 60; i++) { const x = (r() - 0.5) * 286, z = (r() - 0.5) * 286; if (!open(x, z) || G.w(x, z, 2) > 0.55 || Math.hypot(x + 92, z - 22) < 50 || Math.hypot(x - 84, z + 57) < 24 || Math.hypot(x - 62, z + 112) < 17 || (z > 78 && Math.abs(x) < 17)) continue; G.slope(x, z, slope); if (slope.length() > 1.1) continue; if (trees.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4.2)) continue; trees.push([x, z]); const s = 0.75 + r() * 0.75, y = G.at(x, z); pl[c % 3].push([x, y - 0.25, z, s, r() * 6.28]); circle(x, z, 0.32 * s, y, 7); c++; }
    for (let k = 0; k < 3; k++) this.inst(pine(k + 11), m, pl[k], 170, { cell: 46, depth, shadow: true, lod: pine(k + 11, true) });
    // đào quanh quảng trường, điện, đài
    const ph: number[][] = [[-33.5, 50], [33.5, 50], [-34, 5], [34, 5], [-9, 63.5], [9.5, 63.5], [-26, -28], [26, -28], [-27, -52], [27, -52], [-46, -38], [-69, -56], [-50, -61], [92, 42], [92, 6], [40, 46], [-20, 66], [21, 67], [12, 92], [-12, 90], [57, -38], [63, -66], [16, -98], [-17, -99], [44, 9]]; const pp: number[][][] = [[], []]; ph.forEach(([x, z], i) => { const y = G.at(x, z), s = 1.15 + r() * 0.5; pp[i % 2].push([x, y - 0.15, z, s, r() * 6.28]); circle(x, z, 0.3, y, 5); }); pp.forEach((l, k) => this.inst(peach(k + 21), m, l, 150, { cell: 80, depth, shadow: true }));
    // bụi, đá
    const bu: number[][] = []; for (let i = 0; i < 1500 * dens + 300; i++) { const x = (r() - 0.5) * 270, z = (r() - 0.5) * 270; if (!open(x, z) || G.w(x, z, 0) < 0.45 || G.at(x, z) < 4.4) continue; if (noise2(x * 0.12 + 9, z * 0.12) < 0.5) continue; bu.push([x, G.at(x, z) - 0.08, z, 0.55 + r() * 0.7, r() * 6.28]); } this.inst(bush(5), m, bu, 62, { cell: 34 });
    const rk: number[][][] = [[], [], []]; for (let i = 0; i < 620; i++) { const x = (r() - 0.5) * 280, z = (r() - 0.5) * 280; if (!open(x, z)) continue; G.slope(x, z, slope); if (slope.length() > 0.7) continue; const y = G.at(x, z), big = r() < 0.16, s = big ? 1.1 + r() * 1.5 : 0.22 + r() * 0.5; rk[i % 3].push([x, y - s * 0.12, z, s, r() * 6.28, r() * 0.3, r() * 0.3]); if (s > 0.55) circle(x, z, s * 0.86, y, s * 0.8); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28 + r() * 0.15, R = 18.6 + Math.sin(a * 3) * 2.4 + r() * 2.4, x = 84 + Math.cos(a) * R, z = -57 + Math.sin(a) * R; if (nearRoad(x, z, 0.6)) continue; const s = 0.6 + r() * 1.1; rk[i % 3].push([x, 3.7, z, s, r() * 6.28, r() * 0.4]); if (s > 0.8) circle(x, z, s * 0.8, 3.5, s); }
    rk.forEach((l, k) => this.inst(rockGeo(k + 1), rm, l, 130, { cell: 50, shadow: true, lod: rockGeo(k + 1, 1) })); this.rockMat = rm; this.leafMat = m;
  }
  /** rải cây đá cho vùng khác: ok(x,z) quyết định chỗ được phép mọc */
  async region(G: Ground, o: { def: 'SNOWY' | 'CHAR' | 'WILD'; dens: number; trees: number; rocks: number; ok(x: number, z: number): boolean; tree(x: number, z: number): number }) {
    const [leaf, stone] = await Promise.all([loadTex('world/leaves.webp', true, true), loadTex('world/stone.webp', true, true)]); const d: Record<string, string> = { [o.def]: '' }, { m, depth } = foliageMaterial(leaf, d), rm = rockMaterial(stone, d), r = rng(o.def === 'CHAR' ? 91 : 78), slope = new THREE.Vector2(); this.rockMat = rm; this.leafMat = m;
    const circle = (x: number, z: number, rad: number, y: number, h: number) => this.cols.push({ t: 'c', x, z, r: rad, hx: 0, hz: 0, s: 0, c: 1, y0: y - 1, y1: y + h, walk: false });
    const tl: number[][][] = [[], [], []], put: [number, number][] = []; let c = 0; for (let i = 0; i < 9000 && c < o.trees * o.dens; i++) { const x = (r() - 0.5) * 280, z = (r() - 0.5) * 280; if (!o.ok(x, z) || r() > o.tree(x, z) || !this.free(x, z)) continue; G.slope(x, z, slope); if (slope.length() > 0.95) continue; if (put.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3.6)) continue; put.push([x, z]); const s = (0.75 + r() * 0.8) * (o.def === 'WILD' && c % 3 < 2 ? 1.75 : 1), y = G.at(x, z); tl[c % 3].push([x, y - 0.25, z, s, r() * 6.28]); circle(x, z, 0.32 * s, y, 7); c++; }
    for (let k = 0; k < 3; k++) if (tl[k].length) { if (o.def === 'WILD' && k < 2) this.inst(peach(k + 51), m, tl[k], 170, { cell: 46, depth, shadow: true }); else if (o.def === 'CHAR') this.inst(dead(k + 31), m, tl[k], 130, { cell: 46, depth, shadow: true }); else this.inst(pine(k + 11), m, tl[k], 170, { cell: 46, depth, shadow: true, lod: pine(k + 11, true) }); }
    const rk: number[][][] = [[], [], []]; for (let i = 0; i < o.rocks; i++) { const x = (r() - 0.5) * 280, z = (r() - 0.5) * 280; if (!o.ok(x, z) || !this.free(x, z)) continue; G.slope(x, z, slope); if (slope.length() > 0.8) continue; const y = G.at(x, z), s = r() < 0.2 ? 1.2 + r() * 1.9 : 0.25 + r() * 0.55, tall = o.def === 'CHAR' && s > 1.2 ? 1.5 + r() : 1; rk[i % 3].push([x, y - s * 0.12, z, s, r() * 6.28, r() * 0.3, r() * 0.3, tall]); if (s > 0.55) circle(x, z, s * 0.86, y, s * 0.8 * tall); } rk.forEach((l, k) => l.length && this.inst(rockGeo(k + 1), rm, l, 130, { cell: 50, shadow: true, lod: rockGeo(k + 1, 1) }));
  }
  dispose() { for (const c of this.cells) { c.m.dispose(); for (const g of c.g ?? [c.m.geometry]) g.dispose(); } this.rockMat?.dispose(); this.leafMat?.dispose(); }
  rockMat!: THREE.Material; leafMat!: THREE.Material;
  /** cỏ GPU: lưới bụi cỏ cuộn theo camera, cao độ và mặt nạ lấy từ texture địa hình */
  buildGrass(G: Ground, count: number, T: number, tone = new THREE.Vector3(1, 1, 1)) {
    if (this.grass) { this.group.remove(this.grass); this.grass.geometry.dispose(); this.gmat!.dispose(); this.grass = null; } if (!count) return; const pos: number[] = [], nx: number[] = [], ix: number[] = []; for (let b = 0; b < 3; b++) { const a = b * 2.1, dx = Math.cos(a), dz = Math.sin(a), ox = Math.cos(a + 1) * 0.09, oz = Math.sin(a + 1) * 0.09, h = [0.42, 0.33, 0.37][b], o = pos.length / 3; for (const [s, t] of [[-1, 0], [1, 0], [-0.75, 0.5], [0.75, 0.5], [0, 1]]) { pos.push(ox + dx * s * 0.026 + dz * t * t * 0.13, h * t, oz + dz * s * 0.026 - dx * t * t * 0.13); nx.push(dz * 0.4, 0.9, -dx * 0.4); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nx, 3)); g.setIndex(ix); const r = rng(9), of = new Float32Array(count * 4); for (let i = 0; i < count; i++) of.set([r() * T, r() * T, r(), r()], i * 4); g.setAttribute('aO', new THREE.InstancedBufferAttribute(of, 4)); g.instanceCount = count;
    const m = (this.gmat = new THREE.ShaderMaterial({ lights: true, fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: T }, uTn: { value: tone }, uC: { value: new THREE.Vector2() } },
      vertexShader: `#include <common>
        #include <fog_pars_vertex>
        #include <shadowmap_pars_vertex>
        attribute vec4 aO; uniform sampler2D uH, uSpl; uniform vec3 uTn; uniform float uT, uTime, uWind; uniform vec2 uC; uniform vec4 uPlayer; varying vec3 vC; varying vec3 vNN;
        void main(){ vec2 p = mod( aO.xy - uC + uT * 0.5, uT ) - uT * 0.5; float d = length( p ); p += uC; vec2 uv = ( p + 150.5 ) / 301.0; vec4 sp = texture2D( uSpl, uv ); float y = texture2D( uH, uv ).r;
          float w = smoothstep( 0.35, 0.75, sp.x ) * smoothstep( uT * 0.5, uT * 0.34, d ); float cl = sin( p.x * 0.35 ) * sin( p.y * 0.31 + 1.0 ) * 0.25 + 0.95;
          float a = aO.z * 6.2832; mat2 R = mat2( cos( a ), -sin( a ), sin( a ), cos( a ) ); float s = ( 0.65 + aO.w * 0.75 ) * w * cl; vec3 q = position; q.xz = R * q.xz * ( 0.8 + 0.2 * s ); q *= vec3( step( 0.05, w ) ); q.y *= s;
          float t = position.y * 2.4; float wv = sin( uTime * 1.6 + p.x * 0.45 + p.y * 0.3 ) * 0.5 + sin( uTime * 3.7 + p.x * 1.3 ) * 0.2 + 0.25; q.xz += vec2( 0.8, 0.4 ) * wv * t * t * 0.11 * s * uWind;
          vec2 pd = p - uPlayer.xz; float pl = length( pd ); float push = smoothstep( 0.9, 0.15, pl ) * step( abs( y - uPlayer.y ), 1.0 ); q.xz += pd / max( pl, 0.05 ) * push * 0.3 * t; q.y *= 1.0 - push * 0.55;
          vec3 wp = vec3( p.x + q.x, y + q.y - 0.02, p.y + q.z ); vec3 dark = vec3( 0.045, 0.10, 0.028 ), tip = mix( vec3( 0.17, 0.30, 0.10 ), vec3( 0.38, 0.38, 0.15 ), aO.w * smoothstep( 0.0, 1.0, sin( p.x * 0.09 ) * 0.5 + 0.5 ) ); vC = mix( dark, tip, clamp( t, 0.0, 1.0 ) ) * uTn;
          if ( aO.z > 0.965 && position.y > 0.36 ) vC = aO.w > 0.5 ? vec3( 0.95, 0.90, 0.75 ) : vec3( 0.62, 0.55, 0.95 );
          vNN = normalize( vec3( R * normal.xz * 0.5, 1.0 ).xzy ); vec4 worldPosition = vec4( wp, 1.0 ); vec3 transformedNormal = normalMatrix * vNN;
          vec4 mvPosition = viewMatrix * worldPosition; gl_Position = projectionMatrix * mvPosition;
          #include <shadowmap_vertex>
          #include <fog_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <packing>
        #include <bsdfs>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        #include <fog_pars_fragment>
        varying vec3 vC; varying vec3 vNN;
        void main(){ vec3 n = normalize( ( viewMatrix * vec4( vNN, 0.0 ) ).xyz ); vec3 li = ambientLightColor;
          #if NUM_HEMI_LIGHTS > 0
            li += getHemisphereLightIrradiance( hemisphereLights[ 0 ], n );
          #endif
          float sh = getShadowMask(); li += directionalLights[ 0 ].color * ( 0.35 + 0.65 * saturate( dot( n, directionalLights[ 0 ].direction ) ) ) * sh;
          gl_FragColor = vec4( vC * li * RECIPROCAL_PI, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` }));
    Object.assign(m.uniforms, { uH: { value: G.heightTex }, uSpl: { value: G.splatTex }, uTime: U.uTime, uWind: U.uWind, uPlayer: U.uPlayer, uMist: U.uMist, uFogA: U.uFogA, uFogB: U.uFogB, uSunDir: U.uSunDir });
    const me = (this.grass = new THREE.Mesh(g, m)); me.frustumCulled = false; me.receiveShadow = true; this.group.add(me);
  }
  update(cam: THREE.Vector3, look: THREE.Vector3, k: number) { if (this.gmat) { const c = this.gmat.uniforms.uC.value as THREE.Vector2; c.set(look.x, look.z); } for (const c of this.cells) { const d = Math.hypot(c.x - cam.x, c.z - cam.z) - c.r; c.m.visible = d < c.far * k; if (!c.m.visible) continue; if (c.g) { const w = c.g[d > (c.r > 25 ? 8 : 16) * k * k ? 1 : 0]; if (c.m.geometry !== w) c.m.geometry = w; } c.m.castShadow = c.sh && d < (k < 0.7 ? 12 : k < 0.9 ? 22 : 34); } }
}
void HALF; void mergeGeometries;
