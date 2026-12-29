import * as THREE from 'three';
import { link } from '../render/env';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface SwordLook { blade: number; guard: number; grip: number; glow: number; len: number; wide: number }
export const SWORDS: Record<string, SwordLook> = {
  sat: { blade: 0xb9c0c8, guard: 0x6b5a44, grip: 0x3a2a20, glow: 0x000000, len: 0.86, wide: 1 },
  thanhphong: { blade: 0xdff4ff, guard: 0xd9b25a, grip: 0x1f4a58, glow: 0x123a4c, len: 0.94, wide: 1 },
  hanbang: { blade: 0xbfefff, guard: 0xcfe6f2, grip: 0x24406a, glow: 0x2a7fb0, len: 0.98, wide: 1.05 },
  huyetsat: { blade: 0xd8b6b6, guard: 0x7a1c1c, grip: 0x1a0c0e, glow: 0xa01818, len: 1.02, wide: 1.2 },
  hannguyet: { blade: 0xe6f6ff, guard: 0xb9d4f0, grip: 0x1d3566, glow: 0x4fb4ff, len: 1.04, wide: 1.1 },
  xichviem: { blade: 0xffc890, guard: 0xf0b24c, grip: 0x3a0f0a, glow: 0xff5a14, len: 1.08, wide: 1.35 },
  ma: { blade: 0x5a4a50, guard: 0x8c2018, grip: 0x120a0c, glow: 0xff2a18, len: 1.5, wide: 2.3 },
};
const geoCache = new Map<string, THREE.BufferGeometry>();

function tint(g: THREE.BufferGeometry, c: number, metal: number) {
  const n = g.attributes.position.count, a = new Float32Array(n * 4), k = new THREE.Color(c);
  for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b, metal], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(a, 4)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
}
/** kiếm hai lưỡi: tiết diện thoi, thon dần, mũi nhọn; lưỡi theo +Z, gốc ở chuôi */
export function swordGeometry(id: string): THREE.BufferGeometry {
  const hit = geoCache.get(id); if (hit) return hit;
  const s = SWORDS[id] ?? SWORDS.sat, P: number[] = [], z0 = 0.085, L = s.len;
  const ring = (t: number) => { const w = 0.0175 * s.wide * (1 - 0.32 * t) * (t > 0.93 ? Math.max(0, (1 - t) / 0.07) ** 0.7 : 1), h = 0.0042 * (1 - 0.4 * t) * (t > 0.97 ? 0.4 : 1), z = z0 + L * t; return [[0, w, z], [h, w * 0.3, z], [h, -w * 0.3, z], [0, -w, z], [-h, -w * 0.3, z], [-h, w * 0.3, z]]; };
  const ts = [0, 0.3, 0.6, 0.85, 0.93, 0.965, 0.985, 1];
  for (let i = 0; i < ts.length - 1; i++) { const a = ring(ts[i]), b = ring(ts[i + 1]); for (let k = 0; k < 6; k++) { const m = (k + 1) % 6; P.push(...a[k], ...b[m], ...a[m], ...a[k], ...b[k], ...b[m]); } }
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blade.computeVertexNormals();
  const parts = [tint(blade, s.blade, 1)];
  const add = (g: THREE.BufferGeometry, c: number, m: number, z: number, rx = Math.PI / 2, y = 0) => { g.rotateX(rx); g.translate(0, y, z); parts.push(tint(g, c, m)); };
  add(new THREE.CylinderGeometry(0.0125, 0.0135, 0.17, 10), s.grip, 0, -0.005);
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.0132, 0.0022, 5, 12), s.guard, 0.7, -0.07 + i * 0.032, 0);
  // chắn tay hình mây
  const sh = new THREE.Shape(); const w = 0.055 * Math.sqrt(s.wide); sh.moveTo(0, 0.022); sh.bezierCurveTo(w * 0.5, 0.03, w * 0.8, 0.05, w, 0.028); sh.bezierCurveTo(w * 1.15, 0.0, w * 0.8, -0.01, w * 0.6, 0.002); sh.lineTo(0, -0.012); sh.lineTo(-w * 0.6, 0.002); sh.bezierCurveTo(-w * 0.8, -0.01, -w * 1.15, 0.0, -w, 0.028); sh.bezierCurveTo(-w * 0.8, 0.05, -w * 0.5, 0.03, 0, 0.022);
  const gd = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 6 }); gd.translate(0, 0, -0.008); gd.rotateZ(0); gd.rotateY(Math.PI / 2); gd.rotateX(Math.PI / 2); gd.translate(0, 0, 0.088);
  parts.push(tint(gd, s.guard, 1)); add(new THREE.SphereGeometry(0.017, 10, 8), s.guard, 1, -0.098); add(new THREE.SphereGeometry(0.0085, 8, 6), 0x5fd6b0, 0.8, 0.092, 0, 0); 
  const g = mergeGeometries(parts)!; geoCache.set(id, g); return g;
}
export function swordMaterial(id: string) {
  const s = SWORDS[id] ?? SWORDS.sat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.32, emissive: s.glow, emissiveIntensity: 0.7 }); m.name = 'sword';
  m.onBeforeCompile = (sh) => { link(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;').replace('#include <opaque_fragment>', 'outgoingLight += vColor.rgb * vColor.a * ( 0.22 + 0.5 * smoothstep( 0.2, 0.9, reflect( -normalize( vViewPosition ), normal ).y ) );\n#include <opaque_fragment>'); };
  return m;
}
