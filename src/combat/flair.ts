import * as THREE from 'three';
import { G } from '../game/ctx';
import { COL, type C3 } from './vfx';
import type { Entity } from './entity';
import { SK, type School } from '../game/data';
import { SWORDS } from '../char/sword';
/** Lớp hiệu ứng phủ lên mọi chiêu: tụ khí theo hệ, vết đánh theo nguyên tố, linh quang trên binh khí. Không đụng tới sát thương */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (k = 1) => (Math.random() - 0.5) * k; export const ICE: C3 = [0.4, 1.25, 2.3], EARTH: C3 = [1.0, 0.62, 0.25], WATER: C3 = [0.15, 0.75, 1.7];
const SC: Record<School, C3> = { kiem: COL.sword, hoa: COL.fire, loi: COL.bolt, phong: COL.wind, thu: COL.gold, than: COL.jade, y: COL.gold, thong: COL.void, bang: ICE, tho: EARTH };
export const schoolCol = (id: string): C3 => (id === 'satLuc' ? COL.blood : id === 'khongGian' ? COL.void : id === 'ketGioi' ? COL.jade : SC[SK[id].school]);
const mid = (o = V()) => { const p = G.player.pos; return o.set(p.x, p.y + 1, p.z); }, foot = () => { const p = G.player.pos.clone(); p.y = G.player.fly ? p.y - 0.1 : G.solids.floor(p.x, p.z, p.y + 0.6, 1.4); return p; };
const HEAVY = new Set(['loiDinh', 'hoaLong', 'kiemTran', 'satLuc', 'kiemY', 'thanThuc', 'ketGioi', 'khongGian', 'vanKiem', 'hongLien', 'thuyLong', 'bangPhong', 'loiVong', 'diaLiet']);
/** lúc vận chiêu */
export function castFlair(id: string) {
  const d = SK[id], c = schoolCol(id), big = HEAVY.has(id), x = G.vfx, P = G.player, T = Math.min(1.2, d.free * 0.85), f = foot(); x.sigil(f, big ? 2.2 : 1.4, T + 0.3, dim(c, 0.5), { spin: big ? 1.8 : 3, inn: 0.18, out: 0.35 }); if (big) { x.ring(f.clone().add(V(0, 0.1, 0)), 3.6, 0.4, T * 0.8, c, 0.12); }
  const s = d.school, gather = big ? 1 : 0.6; let arc = 0; const zap = s === 'loi' ? x.arcs(() => mid(), 0.75, 0.12, c, G.cam.position, big ? 0.05 : 0.08) : null;
  G.tasks.during(T, (u, dt) => { arc += dt; const g = foot(); if (Math.random() < gather * x.density) { const a = Math.random() * 6.28, r = 2.4 + Math.random() * 1.4, q = mid().add(V(Math.cos(a) * r, rnd(2), Math.sin(a) * r)); x.emit({ p: q, v: mid().sub(q).multiplyScalar(2.4), life: 0.38, s0: 0.09, s1: 0.02, c, cell: 1, stretch: 0.09 }); } zap?.(dt);
    if (Math.random() < 0.55 * x.density) { const a = Math.random() * 6.28, r = 0.5 + Math.random() * 1.1, q = g.clone().add(V(Math.cos(a) * r, 0.05, Math.sin(a) * r));
      if (s === 'hoa') x.emit({ p: q, v: V(-Math.sin(a) * 1.2, 1.9, Math.cos(a) * 1.2), life: 0.6, s0: 0.42, s1: 0.06, c: COL.fire, c1: COL.ember, a: 0.8, cell: 10 }); else if (s === 'phong') x.emit({ p: q, v: V(-Math.sin(a) * 4, 1.6, Math.cos(a) * 4), life: 0.8, s0: 0.16, s1: 0.08, c: COL.wind, cell: 13, spin: 9, rot: a }); else if (s === 'bang') x.emit({ p: q.add(V(0, 1.6, 0)), v: V(rnd(), -0.8, rnd()), life: 0.9, s0: 0.12, s1: 0.04, c: ICE, cell: 3, spin: 2 }); else if (s === 'tho') x.emit({ p: q, v: V(0, 2.4, 0), life: 0.6, s0: 0.14, s1: 0.05, c: EARTH, cell: 11, g: 5 }); else if (s === 'thu') x.emit({ p: q, v: V(0, 1.5, 0), life: 0.8, s0: 0.22, s1: 0.1, c, cell: 8, spin: 2 }); else if (s === 'kiem' || id === 'kiemY') x.emit({ p: q, v: V(0, 3.2, 0), life: 0.5, s0: 0.34, s1: 0.1, c, cell: 12 }); else x.emit({ p: q, v: V(0, 1.7, 0), life: 0.7, s0: 0.4, s1: 0.1, c, a: 0.5, cell: 14, spin: 6 }); }
    if (big) P.av.setGlow(_c.setRGB(c[0], c[1], c[2]).multiplyScalar(0.06 * Math.sin(u * Math.PI))); }, () => { if (big) P.av.setGlow(_c.setRGB(0, 0, 0)); });
  // lúc phóng: bùng sáng
  G.tasks.after(Math.min(T, d.dur * 0.55), () => { if (P.dead) return; const p = mid(); x.ring(foot().add(V(0, 0.08, 0)), 0.4, big ? 3.4 : 2.0, 0.4, c, 0.14); if (big) { if (!P.fly) { x.decal(foot(), 1.5, 2, dim(c, 0.6), s === 'hoa' ? 'burn' : s === 'bang' ? 'ice' : 'swirl'); x.smoke(foot(), 4, 3, 1.1, COL.dust, 0.3, 0.8); } } x.burst(p, big ? 18 : 9, big ? 7 : 4.5, { life: 0.45, s0: 0.07, s1: 0.01, c, cell: 1, drag: 3, stretch: 0.06 }); });
}
const dim = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];
const _c = new THREE.Color(); let budget = 0, bt = 0;
/** dấu vết riêng từng nguyên tố lúc trúng đòn. Có hạn mức mỗi giây để đánh đông không nghẽn máy */
export function hitFlair(e: Entity, at: THREE.Vector3, c: C3, crit: boolean, big: boolean) {
  if (G.time - bt > 0.25 || G.time < bt) { bt = G.time; budget = Math.round(7 * G.vfx.density) + 2; } if (budget-- <= 0) return; const x = G.vfx, y = G.solids.floor(e.pos.x, e.pos.z, e.pos.y + 0.6, 1.4), low = e.pos.y - y < 0.8, g = V(e.pos.x, y, e.pos.z), k = big || crit; if (k) x.rays(at, 1.1 + e.r, 0.25, c, G.cam.position);
  if (c === COL.fire) { for (let i = 0; i < 4 * x.density + 1; i++) x.emit({ p: at.clone().add(V(rnd(0.6), rnd(0.8), rnd(0.6))), v: V(rnd(2.5), 1.5 + Math.random() * 2.5, rnd(2.5)), life: 0.5 + Math.random() * 0.3, s0: 0.5, s1: 0.06, c: COL.fire, c1: COL.ember, a: 0.85, cell: 10 }); if (k && low) x.decal(g, 0.9 + e.r, 2.6, COL.fire, 'burn'); }
  else if (c === COL.bolt) { const f = x.arcs(() => V(e.pos.x, e.pos.y + e.h * 0.5, e.pos.z), e.r + 0.35, 0.1, c, G.cam.position, 0.06); G.tasks.during(0.35, (_u, dt) => { if (e.dead) return true; f(dt); }); if (k && low) x.decal(g, 1.1 + e.r, 2.2, c, 'crack'); }
  else if (c === COL.wind) { x.emit({ p: at, life: 0.4, s0: 0.6, s1: 2.2, c, a: 0.5, cell: 14, spin: 14 }); x.petals(at, 4, 5, c, 0.9, 0.13); }
  else if (c === ICE || c === WATER) { x.burst(at, 7, 4.5, { life: 0.6, s0: 0.13, s1: 0.03, c, cell: 3, g: 6, spin: 5 }); x.emit({ p: at, life: 0.5, s0: 0.5, s1: 1.7, c: [0.5, 0.75, 0.95], a: 0.25, cell: 5 }); if (k && low) x.decal(g, 1.0 + e.r, 2.8, ICE, 'ice'); }
  else if (c === EARTH) { x.debris(at, 5, 4); x.smoke(at, 3, 2, 0.9, COL.dust, 0.45, 0.7); if (k && low) x.decal(g, 1.2 + e.r, 3, EARTH, 'crack'); }
  else if (c === COL.blood) { x.burst(at, 8, 5, { life: 0.5, s0: 0.16, s1: 0.03, c, cell: 11, g: 9 }); }
  else if (c === COL.gold) { x.emit({ p: at, life: 0.35, s0: 0.3, s1: 1.5, c, a: 0.8, cell: 8 }); x.burst(at, 5, 3, { life: 0.6, s0: 0.12, s1: 0.03, c, cell: 3, spin: 4 }); }
  else if (c === COL.void) { for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, q = at.clone().add(V(Math.cos(a), rnd(), Math.sin(a))); x.emit({ p: q, v: at.clone().sub(q).multiplyScalar(3), life: 0.32, s0: 0.3, s1: 0.03, c, cell: 5 }); } }
  else { const a = Math.random() * 3.14; for (const q of crit ? [a, a + 1.57] : [a]) x.emit({ p: at, v: V(Math.cos(q), Math.sin(q), 0).multiplyScalar(0.01), life: 0.2, s0: 0.5, s1: 3.4 + (crit ? 1.2 : 0), c, cell: 2, rot: q }); x.burst(at, 4, 6, { life: 0.35, s0: 0.05, s1: 0.01, c, cell: 1, drag: 2, stretch: 0.1 }); }
}
/** màu chém theo binh khí đang cầm */
const wc = new Map<string, C3>(); export function weaponCol(): C3 { const id = G.player.av.swordId, h = wc.get(id); if (h) return h; const s = SWORDS[id]; let c: C3 = COL.sword; if (s?.glow && id !== 'thanhphong') { _c.set(s.glow); const l = Math.max(_c.r, _c.g, _c.b, 0.001); const q = [_c.r / l, _c.g / l, _c.b / l]; c = [q[0] * 1.45 + 0.12, q[1] * 1.45 + 0.1, q[2] * 1.45 + 0.12]; } wc.set(id, c); return c; }
/** đòn thường: thêm vệt chém phụ, tàn quang và vết chém trên đất */
export function slashFlair(p: THREE.Vector3, yaw: number, r: number, tilt: number, last: boolean, c: C3) { const x = G.vfx, f = V(Math.sin(yaw), 0, Math.cos(yaw)); x.slash(p, yaw, { r: r * 1.16, tilt: tilt + 0.12, c: [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45], d: 0.4 }); for (let i = 0; i < 7 * x.density; i++) { const a = yaw + rnd(2.2), q = p.clone().add(V(Math.sin(a) * r * 0.8, Math.sin(tilt) * rnd(1.6), Math.cos(a) * r * 0.8)); x.emit({ p: q, v: V(Math.cos(yaw) * 3 * (tilt > 0 ? 1 : -1) + f.x * 2, 0.6, -Math.sin(yaw) * 3 * (tilt > 0 ? 1 : -1) + f.z * 2), life: 0.32, s0: 0.07, s1: 0.01, c, cell: 1, stretch: 0.07 }); } if (last && G.player.grounded) { const g = G.player.pos.clone().addScaledVector(f, 1.9); g.y = G.solids.floor(g.x, g.z, G.player.pos.y + 0.5, 1.4); x.decal(g, 1.5, 2.4, c, 'cut', yaw + tilt * 0.3); } }
let wt = 0; const _p = V();
/** linh quang chạy dọc lưỡi binh khí quý khi tuốt ra */
export function weaponAura(dt: number) { const P = G.player, a = P.av, s = SWORDS[a.swordId]; if (!a.sword?.visible || !a.swordDrawn || !s?.glow || P.dead || !a.root.visible) return; wt -= dt; if (wt > 0) return; wt = 0.09 / G.vfx.density; const c = weaponCol(), t = 0.15 + Math.random() * 0.8; a.sword.localToWorld(_p.set(0, 0, 0.085 + s.len * t)); const id = a.swordId; if (/Lien|xichviem|Ma/i.test(id)) G.vfx.emit({ p: _p, v: V(rnd(0.3), 0.9, rnd(0.3)), life: 0.45, s0: 0.2, s1: 0.03, c, a: 0.75, cell: 10 }); else if (/Loi|TuDien/.test(id)) { if (Math.random() < 0.5) G.vfx.bolt(_p.clone(), a.sword.localToWorld(V(0, 0, 0.085 + s.len * Math.random())), 0.012, 0.09, c, G.cam.position, 0.35, 0); } else G.vfx.emit({ p: _p, v: V(rnd(0.3), 0.35, rnd(0.3)), life: 0.7, s0: 0.09, s1: 0.02, c, cell: /ThanhNgoc|Truc|VuLinh/.test(id) ? 13 : 1, spin: 3 }); }
