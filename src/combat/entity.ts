import * as THREE from 'three';
export interface Dmg { amt: number; dir: THREE.Vector3; kb?: number; crit?: boolean; stun?: number; launch?: number; burn?: number; slow?: number; heavy?: boolean; at?: THREE.Vector3; src?: Entity | null; ranged?: boolean; root?: number; raw?: boolean }
export interface Entity { id: number; kind: string; boss?: boolean; name: string; pos: THREE.Vector3; r: number; h: number; hp: number; maxHp: number; dead: boolean; rank: number; hit(d: Dmg): number; mark: number; targetable: boolean }
let ids = 1; export const newId = () => ids++;
/** hẹn giờ theo thời gian game (đứng hình thì cũng dừng) */
export class Tasks { private l: { t: number; f: () => void; own: object | null }[] = []; private k: { t: number; d: number; f: (t: number, dt: number) => boolean | void; end?: () => void; own: object | null }[] = [];
  after(t: number, f: () => void, own: object | null = null) { this.l.push({ t, f, own }); }
  during(d: number, f: (t: number, dt: number) => boolean | void, end?: () => void, own: object | null = null) { this.k.push({ t: 0, d, f, end, own }); }
  cancel(own: object) { this.l = this.l.filter((x) => x.own !== own); this.k = this.k.filter((x) => { if (x.own === own) { x.end?.(); return false; } return true; }); }
  clear() { const k = this.k; this.l = []; this.k = []; for (const x of k) x.end?.(); this.l = []; this.k = []; }
  update(dt: number) { for (const x of [...this.l]) { x.t -= dt; if (x.t <= 0) { const i = this.l.indexOf(x); if (i >= 0) { this.l.splice(i, 1); x.f(); } } } for (const x of [...this.k]) { if (!this.k.includes(x)) continue; x.t += dt; const stop = x.f(Math.min(1, x.t / x.d), dt); if (stop || x.t >= x.d) { const i = this.k.indexOf(x); if (i >= 0) this.k.splice(i, 1); x.end?.(); } } } }
