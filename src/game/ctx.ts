import type * as THREE from 'three';
import type { Entity } from '../combat/entity';
import type { Tasks } from '../combat/entity';
import type { Vfx } from '../combat/vfx';
import type { State } from './state';
import type { Solids } from '../world/map';
import type { Player } from './player';
import type { Mob } from './mobs';
import type { Post } from '../render/post';
/** bối cảnh dùng chung, điền dần khi khởi động */
export interface Ctx { scene: THREE.Scene; cam: THREE.PerspectiveCamera; vfx: Vfx; st: State; solids: Solids; player: Player; mobs: Mob[]; tasks: Tasks; post: Post; time: number; realm: boolean; area: string; hitstop(t: number): void; slowmo(k: number, t: number): void; shake(a: number): void; num(p: THREE.Vector3, t: string, k: 'dmg' | 'crit' | 'hurt' | 'heal' | 'xp' | 'miss'): void; toast(t: string, k?: 'info' | 'good' | 'bad' | 'item'): void; enemies(): Entity[]; barrier: { p: THREE.Vector3; r: number; t: number } | null; shots: EnemyShot[]; onKill(m: Mob): void; onPlayerDeath(): void; vibrate(ms: number): void; paused: boolean; uiBlock: boolean; lodK: number; combatT: number; banner(a: string, b: string, k?: string): void; warpAt?(p: THREE.Vector3, k: number): void; noise: THREE.Texture }
export interface EnemyShot { p: THREE.Vector3; v: THREE.Vector3; r: number; t: number; hit(): void; end(blocked: boolean): void; tick?(dt: number): void }
export const G = {} as Ctx;
