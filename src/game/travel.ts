import * as THREE from 'three';
import { G } from './ctx';
import type { Game } from './game';
import { Region, REGIONS, Weather, type AreaId, type RegionDef } from '../world/region';
import { Tower } from '../world/tower';
import { SKY_DAY, SKY_TOWER, type SkyLook } from '../world/sky';
import { U } from '../render/env';
import { COL } from '../combat/vfx';
import { gearDrop } from './gear';
import { BOSS, FLOORS, ITEMS, QD, REALMS, floorPlan, floorReward } from './data';
import { sfx } from '../core/audio';
import { damp } from '../core/math';

export interface Look { sky: SkyLook; day: boolean; fogA: number; fogB: number; mist: [number, number, number, number]; sun: number; sunI: number; hemi: number; ground: number; hemiI: number }
export const DAY: Look = { sky: SKY_DAY, day: true, fogA: 0xa9c6cf, fogB: 0xf3dcb4, mist: [0.0036, 4, 0.045, 0.0062], sun: 0xffe6c4, sunI: 3.6, hemi: 0xbfdcf2, ground: 0x6b6a55, hemiI: 1.75 };
const TOWER: Look = { sky: SKY_TOWER, day: false, fogA: 0x8f96c4, fogB: 0xf2c9b0, mist: [0.002, -20, 0.045, 0.002], sun: 0xffdcc0, sunI: 3.3, hemi: 0xb4bcf0, ground: 0x7a6a80, hemiI: 1.8 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** đi lại giữa các vùng, thời tiết, địa hình nguy hiểm, và thí luyện trong Cửu Trùng Tháp */
export class Travel {
  reg: Region | null = null; tower: Tower | null = null; weather = new Weather(); busy = false; floor = 0; cleared = false; private hz = 0; private fx = 0; hemiI = DAY.hemiI;
  constructor(private g: Game) { g.scene.add(this.weather.m); }
  look(l: Look) { const g = this.g; g.sky.set(l.sky, l.day); U.uFogA.value.set(l.fogA); U.uFogB.value.set(l.fogB); U.uMist.value.set(...l.mist); g.sun.color.set(l.sun); g.sun.intensity = l.sunI; g.hemi.color.set(l.hemi); g.hemi.groundColor.set(l.ground); g.hemi.intensity = this.hemiI = l.hemiI; }
  /** lý do chưa đi được, rỗng = đi được */
  lock(id: string): string { const s = G.st.s; if (id === 'main') return ''; if (id === 'thap') return s.realm < 1 || !s.qd.includes('m5') ? `Hoàn thành ${QD.m5.name} để mở` : ''; const d = REGIONS[id]; if (s.test) return ''; if (s.realm < d.realm) return `Cần đạt ${REALMS[d.realm].name}`; if (!s.qd.includes(d.quest)) return `Hoàn thành ${QD[d.quest].name} để mở`; return ''; }
  /** đang đứng ở nơi dùng được trận pháp */
  canGo(id: string): string { const p = G.player; const l = this.lock(id); if (l) return l; if (G.realm) return 'Không thể dịch chuyển trong bí cảnh'; if (G.combatT > 0) return 'Đang giao chiến'; if (p.dead || this.busy) return 'Lúc này không được'; if (id === G.area) return 'Ngươi đang ở đây'; if (id !== 'main' && id !== 'thap' && !G.st.s.seenA.includes(id) && !this.atArray()) return 'Lần đầu phải bước lên Truyền Tống Trận'; return ''; }
  array(): THREE.Vector3 { const d = this.reg && G.area !== 'main' ? this.reg.d.array : ([13, 11] as const); return V(d[0], G.solids.ground(d[0], d[1]) + 0.2, d[1]); }
  atArray() { const a = this.array(), p = G.player.pos; return Math.hypot(p.x - a.x, p.z - a.z) < 3.6; }
  async go(id: AreaId) {
    const f = this.canGo(id); if (f) { sfx.play('uibad'); G.toast(f, 'bad'); return; } this.busy = true; const g = this.g, P = G.player; try {
      if (P.fly) P.land(); if (P.state === 'sit') P.stand(true); P.setState('talk'); P.av.play('channel', { fade: 0.2 }); const c = P.pos.clone(); sfx.play('domain'); G.vfx.sigil(c, 3, 1.4, COL.jade, { spin: 3 }); G.vfx.pillar(c, 1.6, 16, 1.3, COL.jade); await new Promise((r) => setTimeout(r, g.running ? 900 : 0));
      const nm = id === 'main' ? 'Thanh Vân Sơn' : REGIONS[id].name; await g.ui.fade(true, nm); this.leave(); if (id === 'main') this.home(); else await this.enter(REGIONS[id]);
      const sp = id === 'main' ? ([13, 11, Math.PI * 0.75] as const) : REGIONS[id].spawn; P.lock = null; P.place(sp[0], sp[1], sp[2]); P.setState('free'); P.av.locomotion(0.1); g.snapCam(P.yaw); g.zoneReset(); g.r.compile(g.scene, g.cam); G.st.save(); g.ui.areaChanged(); await g.ui.fade(false); G.vfx.pillar(P.pos, 1.4, 12, 0.9, COL.jade); sfx.play('space'); g.ui.zone(nm, id === 'main' ? 'Trở lại sơn môn' : REGIONS[id].sub);
    } catch (e) { console.error(e); this.leave(); this.home(); P.place(13, 11, 2.4); P.setState('free'); g.snapCam(P.yaw); await g.ui.fade(false); G.toast('Trận pháp trục trặc, hãy thử lại', 'bad'); } finally { this.busy = false; }
  }
  private leave() { const g = this.g; g.pick.clear(); G.tasks.clear(); G.barrier = null; for (const m of G.mobs) m.free(); G.mobs = []; for (const s of g.spawns) { s.m = null; s.t = 0; } G.vfx.lightHome = null; if (this.reg) this.reg.group.visible = false; g.world.group.visible = false; }
  home() { const g = this.g; G.area = 'main'; g.world.group.visible = true; G.solids = g.world.solids; g.spawns = g.mainSpawns; g.pick.area('main'); this.look(DAY); this.weather.set(null); }
  private async enter(d: RegionDef) {
    const g = this.g; if (this.reg?.d.id !== d.id) { const old = this.reg; this.reg = null; old?.dispose(); if (old) g.pick.drop(old.d.id); const r = new Region(d); await r.build(g.base, g.cfg.hi, g.cfg.dens, g.world.mats, G.st.set.eco ? 0 : g.cfg.grass); g.scene.add(r.group); this.reg = r; g.pick.addRegion(r); } const r = this.reg!; r.group.visible = true; G.area = d.id; G.solids = r.solids; this.look({ ...d.look, day: false }); this.weather.set(d.weather, g.q === 'low' ? 0.45 : g.q === 'med' ? 0.75 : 1); g.spawns = d.spawns.flatMap(([kind, rank, l]) => l.map(([x, z]) => ({ kind, x, z, rank, m: null, t: 0, loading: false }))); g.pick.area(d.id); if (!G.st.s.seenA.includes(d.id)) G.st.s.seenA.push(d.id);
  }
  /** gọi mỗi khung khi đang ở vùng ngoài */
  step(dt: number) {
    const g = this.g, P = G.player, p = P.pos; this.weather.update(g.cam.position, innerHeight * g.r.getPixelRatio()); const r = this.reg; if (G.area === 'main' || !r || G.realm) return; r.update(dt, g.cam.position, p, g.cfg.view); g.hemi.intensity = damp(g.hemi.intensity, this.hemiI, 2, dt);
    const L = r.d.hazard; if (L !== undefined && !P.dead && p.y < L - 0.15 && G.solids.ground(p.x, p.z) < L - 0.15) { this.hz -= dt; if (this.hz <= 0) { this.hz = 0.5; const po = r.d.id === 'van'; P.hit({ amt: P.maxHp * (po ? 0.035 : 0.09), raw: true, dir: V(), kb: 0, burn: 2 }); if (po) P.toxic(); G.vfx.explode(p.clone().add(V(0, 0.4, 0)), po ? 0.45 : 0.7, po ? [0.7, 0.3, 1.2] : COL.fire, po ? [0.3, 0.9, 0.3] : COL.ember); } } else this.hz = 0;
    this.fx += dt; if (this.fx < 0.1) return; this.fx = 0; const near = (q: THREE.Vector3, d: number) => Math.hypot(q.x - p.x, q.z - p.z) < d; let lit = false; for (const f of r.fire) if (near(f, 60)) { const k = f.y - G.solids.ground(f.x, f.z) > 3 ? 2.6 : 1; for (let i = 0; i < 2; i++) G.vfx.emit({ p: f.clone().add(V((Math.random() - 0.5) * 0.5 * k, 0, (Math.random() - 0.5) * 0.5 * k)), v: V(0, 1.5 * k, 0), life: 0.75, s0: 0.75 * k, s1: 0.1, c: COL.fire, c1: COL.ember, a: 0.75, cell: 5 + i }); if (Math.random() < 0.5) G.vfx.smoke(f.clone().add(V(0, 0.8 * k, 0)), 1, 0.3, 0.8 * k, COL.smoke, 0.25, 3); if (near(f, 18)) { lit = true; G.vfx.lightHome = { p: f.clone().add(V(0, 1, 0)), c: 0xff8a40, i: 34 + Math.random() * 10 }; } } if (!lit) G.vfx.lightHome = null; for (const s of r.steam) if (near(s, 50)) G.vfx.emit({ p: s.clone().add(V((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6)), v: V(0.3, 0.9, 0.2), life: 3, s0: 1.2, s1: 3.6, c: r.d.id === 'viem' ? [0.35, 0.28, 0.2] : r.d.id === 'van' && s.y < 5.5 ? [0.32, 0.42, 0.28] : COL.mist, a: 0.2, cell: 4 + ((Math.random() * 4) | 0), add: false, drag: 0.4 });
  }
  // ───────── Cửu Trùng Tháp ─────────
  /** tầng xuất phát: đầu của chặng năm tầng đang dở */
  start() { return Math.min(FLOORS - 4, Math.floor(G.st.s.tower / 5) * 5 + 1); }
  async enterTower() { const f = this.canGo('thap'); if (f) { sfx.play('uibad'); G.toast(f, 'bad'); return; } if (G.area !== 'main') { G.toast('Cửu Trùng Tháp chỉ mở từ Thanh Vân Sơn', 'bad'); return; } this.busy = true; const g = this.g, P = G.player; try { if (P.fly) P.land(); if (P.state === 'sit') P.stand(true); await g.ui.fade(true, 'Cửu Trùng Tháp'); if (!this.tower) { this.tower = new Tower(g.world.mats, g.world.portal.material as THREE.Material); g.scene.add(this.tower.group); } g.enterArena(this.tower, V(0, 0, 12)); this.look(TOWER); this.floor = this.start() - 1; this.cleared = true; this.doors(false); await g.ui.fade(false); sfx.play('gong'); G.tasks.after(0.8, () => this.next()); } finally { this.busy = false; } }
  private doors(on: boolean) { const T = this.tower!; T.exit.visible = on; if (T.up) T.up.visible = on && this.floor < FLOORS; }
  next() { if (!this.cleared || !G.realm || this.floor >= FLOORS) return; this.floor++; this.cleared = false; this.doors(false); const g = this.g, p = floorPlan(this.floor); g.ui.banner(`Tầng ${this.floor}`, p.boss ? `${p.title}: ${BOSS[p.mobs[0]].sub}` : p.title, 'bad'); sfx.play('gong', { p: 1 + this.floor * 0.01 }); const n = p.mobs.length; p.mobs.forEach((k, i) => { const a = (i / n) * 6.283 + this.floor, R = p.boss ? 0 : 8.5; void g.summon(k, p.rank, Math.sin(a) * R, p.boss ? -7 : Math.cos(a) * R - 1, 0.5 + i * 0.3, () => this.done(), COL.void); }); }
  private done() { if (this.cleared || !G.realm) return; this.cleared = true; const s = G.st, f = this.floor, first = f > s.s.tower, r = floorReward(f), P = G.player; G.tasks.after(1.1, () => { if (!G.realm) return; s.stone(first ? r.stone : Math.round(r.stone * 0.3)); if (first && f % 3 === 0) { const q = gearDrop(s.s.realm, (i) => !!s.count(i), 'thap'); if (q) { if (s.count(q)) s.stone(Math.round(ITEMS[q].price * 0.2)); else s.give(q); } } if (first) { s.s.tower = f; for (const [k, n] of r.items) s.give(k, n); if (f === 5 || f === 20) G.tasks.after(2.6, () => s.petGet(f === 5 ? 'huyenQuy' : 'thanhLong')); } s.progress((q) => (q.t === 'floor' && f >= q.n ? q.n : 0)); P.heal(P.maxHp * 0.35); P.mana(s.st.mp * 0.5); this.g.ui.banner(f >= FLOORS ? 'Tháp Đỉnh' : `Vượt Tầng ${f}`, first ? 'Lần đầu vượt tầng, nhận đủ thưởng' : 'Đã vượt trước đó, thưởng 30% linh thạch', 'good'); sfx.play('level'); this.doors(true); G.vfx.pillar(V(0, 0, 0), 2, 14, 1.4, COL.gold); s.save(); }); }
  target() { const p = G.player.pos, T = this.tower!; if (!this.cleared || !T.exit.visible) return null; if (Math.hypot(p.x, p.z - 17.4) < 3) return { t: 'exit', label: 'Rời tháp', f: () => void this.g.leaveRealm() }; if (this.floor < FLOORS && Math.hypot(p.x, p.z) < 4) return { t: 'portal', label: `Lên tầng ${this.floor + 1}`, f: () => this.next() }; return null; }
}
void ITEMS;
