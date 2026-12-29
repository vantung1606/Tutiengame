import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BONES, NB, UPPER, HAND, REST, clips, type Clip, type Fingers } from './clips';
import { toon, outlineMaterial, type ToonMaterial } from '../render/toon';
import { HAIRC, IRIS, SKINS, hairGeo, hasPaint, loadHair, noPaint, paintTex, shapeGeo, type Face } from './face';
import { SWORDS, swordGeometry, swordMaterial } from './sword';

const loader = new GLTFLoader(), tl = new THREE.TextureLoader();
const texCache = new Map<string, Promise<THREE.Texture>>();
let BASE = '/';
export const setBase = (b: string) => { BASE = b; };
export function loadTex(u: string, srgb = true, flip = false) {
  let p = texCache.get(u);
  if (!p) { p = tl.loadAsync(BASE + u).then((t) => { t.flipY = flip; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }); texCache.set(u, p); }
  return p;
}
interface Model { scene: THREE.Group; lod: Record<string, THREE.BufferAttribute[]> }
const models = new Map<string, Promise<Model>>();
function loadModel(n: string): Promise<Model> {
  let p = models.get(n);
  if (!p) {
    p = (async () => {
      const [g, meta, bin] = await Promise.all([loader.loadAsync(`${BASE}models/${n}.glb`), fetch(`${BASE}models/${n}.lod.json`).then((r) => r.json()), fetch(`${BASE}models/${n}.lod.bin`).then((r) => r.arrayBuffer())]);
      const lod: Record<string, THREE.BufferAttribute[]> = {};
      g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { const k = (m.material as THREE.Material).name; lod[k] = [m.geometry.index!, ...(meta[k] as [number, number][]).map(([a, c]) => new THREE.BufferAttribute(new Uint16Array(bin, a * 2, c), 1))]; } });
      return { scene: g.scene, lod };
    })(); models.set(n, p);
  }
  return p;
}
export interface Look { model: 'hero' | 'lady' | 'elder' | 'guard' | 'boss'; cloth: string; hair: number; tip?: number; iris?: number; sword?: string; scale?: number; outline?: boolean; shadow?: boolean; skin?: number; face?: Face; /** giữ màu tóc, mắt, da khai báo sẵn (NPC) */ keep?: boolean }

const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();
const _q = Q(), _q2 = Q(), _v = V(), _v2 = V();
const clamp = THREE.MathUtils.clamp;

/** chuỗi vải/tóc mô phỏng theo góc: không bao giờ đâm vào chân vì góc luôn được đẩy ra ngoài chân */
class Chain {
  phi = [0, 0, 0, 0]; vel = [0, 0, 0, 0]; sway = 0; swayV = 0; rest: number[] = []; len: number[] = [];
  constructor(public bones: THREE.Bone[], public d0: THREE.Vector2, public kind: 'skirt' | 'hair' | 'ribbon', public n: number) {
    for (let k = 0; k < n; k++) { const t = bones[k + 1]?.position; const L = t ? t.length() : this.len[k - 1] ?? 0.2; this.len.push(L); this.rest.push(t ? Math.atan2(t.x * d0.x + t.z * d0.y, -t.y) : this.rest[k - 1] ?? 0); this.phi[k] = this.rest[k]; }
  }
}
export interface PlayOpts { fade?: number; speed?: number; from?: number; hold?: boolean; loop?: boolean }
interface Track { c: Clip; t: number; speed: number; hold: boolean; done: boolean; loop: boolean }

export class Avatar {
  root = new THREE.Group(); body!: THREE.Group; bone: Record<string, THREE.Bone> = {}; private bl: THREE.Bone[] = [];
  mats: ToonMaterial[] = []; meshes: THREE.SkinnedMesh[] = []; private outlines: THREE.SkinnedMesh[] = []; private faces: THREE.SkinnedMesh[] = [];
  private cur: Track | null = null; private upper: Track | null = null; private upW = 0; private upTarget = 0;
  private pose = new Float32Array(NB * 4); private snap = new Float32Array(NB * 4); private hip = new Float32Array(3); private hipS = new Float32Array(3); private fade = 0; private fadeD = 0.15; private tmp = new Float32Array(NB * 4); private tmpH = new Float32Array(3);
  private fing: number[] = [...HAND.relax, ...HAND.relax]; fingerPreset: [Fingers, Fingers] = [HAND.relax, HAND.relax];
  loco = { speed: 0, phase: 0, back: false }; private inLoco = false; idleClip = 'Idle_Loop';
  private chains: Chain[] = []; private G: THREE.Quaternion[] = BONES.map(Q); private hipRestY = 1; private legL = 0.4; private neckRest = V();
  vel = V(); private pVel = V(); private acc = V(); private yawPrev = 0; private yawRate = 0; private time = Math.random() * 9;
  private blinkT = 2; mood: 'calm' | 'angry' | 'joy' | 'sad' = 'calm'; private moodW = 0; talk = 0; eyesClosed = 0;
  sword: THREE.Mesh | null = null; scabbard: THREE.Mesh | null = null; swordDrawn = false; swordId = ''; lookYaw = 0; lookPitch = 0; private lkY = 0; private lkP = 0;
  private lod: Record<string, THREE.BufferAttribute[]> = {}; private curLod = 0; ready = false; look!: Look; simLevel = 2; private sleeve: { b: THREE.Bone[]; dir: THREE.Vector3[]; v: THREE.Vector3[]; s: number }[] = [];

  static async create(look: Look) { const a = new Avatar(); await a.init(look); return a; }
  private async init(look: Look) {
    this.look = look;
    const [m, skin, cloth, hair] = await Promise.all([loadModel(look.model), loadTex(`models/skin_${look.model === 'lady' ? 'f' : 'm'}.webp`), loadTex(`models/cloth_${look.cloth}.webp`), loadTex('models/hair.webp')]);
    this.lod = m.lod; this.body = SkeletonUtils.clone(m.scene) as THREE.Group; this.root.add(this.body); this.body.scale.setScalar(look.scale ?? 1);
    const M: Record<string, ToonMaterial> = { skin: toon({ kind: 'skin', map: skin, color: look.skin ?? 0xffffff }), face: toon({ kind: 'face', map: skin, color: look.skin ?? 0xffffff }), eyes: toon({ kind: 'eyes', map: skin }), hair: toon({ kind: 'hair', map: hair, color: look.hair, tip: look.tip }), cloth: toon({ kind: 'cloth', map: cloth }) };
    if (look.iris !== undefined) M.eyes.fx.uIris.value.set(look.iris).multiplyScalar(2.2);
    this.mats = Object.values(M);
    this.body.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bone[o.name] = o as THREE.Bone;
      const s = o as THREE.SkinnedMesh;
      if (s.isSkinnedMesh) { const k = (s.material as THREE.Material).name; s.userData.k = k; s.material = M[k]; s.castShadow = look.shadow !== false && k !== 'eyes'; s.receiveShadow = k !== 'eyes' && k !== 'face'; s.frustumCulled = false; if (k === 'eyes') s.renderOrder = 2; const g = s.geometry; const ng = new THREE.BufferGeometry(); for (const a in g.attributes) ng.setAttribute(a, g.attributes[a]); ng.index = g.index; ng.morphAttributes = g.morphAttributes; ng.morphTargetsRelative = g.morphTargetsRelative; ng.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2); s.geometry = ng; this.meshes.push(s); if (k === 'eyes' || k === 'face') this.faces.push(s); }
    });
    M.face.fx.uPaint.value = noPaint(); const sk = this.meshes[0].skeleton, hi = sk.bones.findIndex((b) => b.name === 'head'); this.headP.setFromMatrixPosition(_m4.copy(sk.boneInverses[hi]).invert()); M.face.fx.uHead.value.copy(this.headP);
    for (const s of this.meshes) if (s.userData.k !== 'skin') { const g = new THREE.BufferGeometry(); for (const a in s.geometry.attributes) g.setAttribute(a, s.geometry.attributes[a]); g.morphAttributes = s.geometry.morphAttributes; s.userData.src = g; }
    if (look.outline) this.setOutline(true); if (look.face) await this.setFace(look.face);
    this.bl = BONES.map((b) => this.bone[b]); this.hipRestY = this.bone.hips.position.y; this.legL = this.hipRestY / 1.008;
    const hipP = this.bone.hips.position;
    const chain = (pre: string, n: number, kind: Chain['kind'], cz: number) => { const bs: THREE.Bone[] = []; for (let k = 0; this.bone[pre + k]; k++) bs.push(this.bone[pre + k]); if (!bs.length) return; const p = bs[0].position, d = new THREE.Vector2(p.x, p.z + (kind === 'hair' ? 0.05 : cz)); if (kind === 'ribbon') d.set(p.x * 3, 1); d.normalize(); this.chains.push(new Chain(bs, d, kind, Math.min(n, bs.length))); };
    for (let c = 0; c < 12; c++) chain(`sk${c}_`, 3, 'skirt', hipP.z * 0);
    for (let c = 0; c < 5; c++) chain(`hr${c}_`, 4, 'hair', 0);
    chain('rb0_', 4, 'ribbon', 0); chain('rb1_', 4, 'ribbon', 0);
    for (const s of ['l', 'r']) { const b = [0, 1].map((k) => this.bone[`${s}_sleeve${k}`]); this.sleeve.push({ b, dir: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)], v: [V(), V()], s: s === 'l' ? 1 : -1 }); }
    if (look.sword) this.setSword(look.sword);
    for (let i = 0; i < NB; i++) this.pose[i * 4 + 3] = 1;
    this.play(this.idleClip, { fade: 0, from: Math.random() * 2 }); this.ready = true; this.update(0.016);
  }
  /** bộ xương người dùng chung clip nhưng thân ghép từ hình khối riêng (Thạch Linh...) */
  static createRig(k: number, make: (bone: (n: string) => number, rest: Record<string, THREE.Vector3>) => THREE.BufferGeometry, mat: THREE.Material) {
    const a = new Avatar(); a.look = { model: 'guard', cloth: '', hair: 0 }; const PAR: Record<string, string> = { spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck' }; for (const s of ['l', 'r']) Object.assign(PAR, { [s + '_shoulder']: 'upperChest', [s + '_upperArm']: s + '_shoulder', [s + '_lowerArm']: s + '_upperArm', [s + '_hand']: s + '_lowerArm', [s + '_upperLeg']: 'hips', [s + '_lowerLeg']: s + '_upperLeg', [s + '_foot']: s + '_lowerLeg', [s + '_toes']: s + '_foot' });
    const rest: Record<string, THREE.Vector3> = {}; for (const b of BONES) { const m = b.startsWith('r_') ? 'l_' + b.slice(2) : b; const r = REST[m] ?? [0.05, 0.044, 0.104]; rest[b] = new THREE.Vector3(b.startsWith('r_') ? -r[0] : r[0], r[1], r[2]).multiplyScalar(k); }
    const bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = b; a.bone[b] = o; return o; }); BONES.forEach((b, i) => { const p = PAR[b]; bones[i].position.copy(rest[b]); if (p) { bones[i].position.sub(rest[p]); a.bone[p].add(bones[i]); } }); a.body = new THREE.Group(); a.body.add(bones[0]); a.root.add(a.body); a.body.updateMatrixWorld(true); const g = make((n) => BONES.indexOf(n as (typeof BONES)[number]), rest); const m = new THREE.SkinnedMesh(g, mat); m.bind(new THREE.Skeleton(bones)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; a.body.add(m); a.bl = bones; a.hipRestY = rest.hips.y; a.legL = k; a.curLod = 2; a.simLevel = 0; for (let i = 0; i < NB; i++) a.pose[i * 4 + 3] = 1; a.play(a.idleClip, { fade: 0 }); a.ready = true; return a;
  }
  private headP = V(); private hairNow = ''; private hairSeq = 0;
  /** đổi dung mạo ngay trên nhân vật đang đứng; thân hình (nam, nữ) thì phải dựng lại */
  async setFace(f: Face) {
    this.look.face = f; const M = Object.fromEntries(this.mats.map((m) => [m.name.slice(5), m])), md = this.look.model; const K = this.look.keep ? this.look : null, sc = K ? K.skin ?? 0xffffff : SKINS[f.skin] ?? 0xffffff, hc = K ? K.hair : HAIRC[f.hairC]; M.skin.color.set(sc); M.face.color.set(sc); M.hair.color.set(hc); M.hair.setTip(K ? K.tip ?? hc : HAIRC[f.tip >= 0 ? f.tip : f.hairC]); { const c = _c3.set(hc).multiplyScalar(0.42); M.eyes.fx.uBrow.value.set(c.r + 0.01, c.g + 0.008, c.b + 0.008); } M.eyes.fx.uIris.value.set(K ? K.iris ?? 0x6a5a48 : IRIS[f.iris]).multiplyScalar(2.2); for (const s of this.faces) shapeGeo(s.geometry, s.userData.src, f.v, md, this.headP, s.userData.k === 'eyes');
    this.setPaint(f, K ? 256 : 512); if (K) void this.setHair(f.hair).catch(() => { /* thiếu tệp thì giữ tóc cũ */ }); else await this.setHair(f.hair).catch(() => { /* như trên */ });
  }
  setPaint(f: Face, size = 512) { const u = this.mats.find((m) => m.name === 'toon-face')!.fx.uPaint; if (u.value !== noPaint()) u.value?.dispose(); u.value = hasPaint(f) ? paintTex(f, this.look.model, size) : noPaint(); }
  async setHair(id: string) {
    const md = this.look.model, nat = (md === 'lady' ? 'shino' : 'bui') === id, m = this.meshes.find((s) => s.userData.k === 'hair')!, q = ++this.hairSeq; if (this.hairNow === id || (nat && !this.hairNow)) return; const set = (g: THREE.BufferGeometry, l: THREE.BufferAttribute[]) => { if (m.geometry.userData.own) m.geometry.dispose(); this.lod = { ...this.lod, hair: l }; g.index = l[this.curLod]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2); m.geometry = g; for (const o of this.outlines) if (o.userData.k === 'hair') o.geometry = g; };
    this.natLod ??= this.lod.hair; if (nat) { const g = new THREE.BufferGeometry(), s = m.userData.src as THREE.BufferGeometry; for (const a in s.attributes) g.setAttribute(a, s.attributes[a]); set(g, this.natLod); this.crown(true); } else { const d = await loadHair(BASE, id); if (q !== this.hairSeq) return; const { g, lod } = hairGeo(d, (n) => m.skeleton.bones.findIndex((b) => b.name === n), this.headP, md === 'lady' ? { s: id === 'bui' || id === 'duoi' || id === 'xoa' || id === 'ngan' ? 0.985 : 1, ...FIT_F[id] ?? FIT_F._ } : { s: 1, ...FIT_M[id] ?? FIT_M._ }); g.userData.own = true; set(g, lod); this.crown(false); } this.hairNow = id;
  }
  private natLod: THREE.BufferAttribute[] | null = null; private clothLod: THREE.BufferAttribute[] | null = null;
  /** mão cài búi tóc dính liền y phục: kiểu tóc khác thì giấu đi */
  crownOff(off: boolean) { if (this.noCrown === off) return; this.noCrown = off; if (this.look.model !== 'lady') this.crown((this.hairNow || 'bui') === 'bui'); } private noCrown = false;
  private crown(on: boolean) { if (this.noCrown) on = false; const m = this.meshes.find((s) => s.userData.k === 'cloth')!; this.clothLod ??= this.lod.cloth; const P = m.geometry.attributes.position, y = this.headP.y + 0.14; this.lod = { ...this.lod, cloth: on ? this.clothLod : this.clothLod.map((ix) => { const o: number[] = []; for (let i = 0; i < ix.count; i += 3) if (P.getY(ix.getX(i)) < y) o.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); return new THREE.BufferAttribute(new Uint16Array(o), 1); }) }; m.geometry.index = this.lod.cloth[this.curLod]; }
  setOutline(on: boolean) {
    if (on && !this.outlines.length) for (const s of this.meshes) { if (s.userData.k === 'eyes') continue; const c = new THREE.SkinnedMesh(s.geometry, outlineMaterial()); c.bind(s.skeleton, s.bindMatrix); c.frustumCulled = false; c.userData.k = s.userData.k; if (s.morphTargetInfluences) c.morphTargetInfluences = s.morphTargetInfluences; s.parent!.add(c); this.outlines.push(c); }
    for (const o of this.outlines) o.visible = on;
  }
  async setCloth(c: string) { const t = await loadTex(`models/cloth_${c}.webp`); const m = this.mats.find((x) => x.name === 'toon-cloth')!; m.map = t; m.needsUpdate = true; }
  setSword(id: string) {
    this.swordId = id; if (!this.sword) { this.sword = new THREE.Mesh(swordGeometry(id), swordMaterial(id)); this.sword.castShadow = true; this.scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.012, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0x2a2320 })); this.scabbard.geometry.rotateX(-Math.PI / 2); this.scabbard.geometry.scale(0.55, 1.45, 1); this.scabbard.geometry.translate(0, 0, 0.49); this.scabbard.position.set(0.175, 0.06, 0.10); this.scabbard.rotation.set(-0.62, Math.PI - 0.10, 0); this.bone.hips.add(this.scabbard); }
    else { this.sword.geometry = swordGeometry(id); (this.sword.material as THREE.Material).dispose(); this.sword.material = swordMaterial(id); }
    this.wide = (SWORDS[id]?.wide ?? 1) > 1.9; if (this.wide) this.scabbard!.scale.setScalar(0.001); else { this.scabbard!.scale.set(1, Math.max(1, Math.min(1.8, SWORDS[id]?.wide ?? 1)), Math.max(1, (SWORDS[id]?.len ?? 0.86) / 0.86)); (this.scabbard!.material as THREE.MeshLambertMaterial).color.set(SWORDS[id]?.gd ? SWORDS[id].grip : 0x2a2320); }
    if (id === 'ma') this.scabbard!.visible = false; this.drawSword(this.swordDrawn);
  }
  private wide = false;
  drawSword(on: boolean) {
    this.swordDrawn = on; if (!this.sword) return;
    if (on) { this.bone.r_hand.add(this.sword); this.sword.position.set(-0.078, -0.032, 0.012); this.sword.rotation.set(0, 0, 0); }
    else if (this.wide && this.look.model !== 'boss') { this.bone.upperChest.add(this.sword); this.sword.position.set(-0.17, 0.27, -0.155); this.sword.rotation.set(0, 0, 0); this.sword.quaternion.setFromUnitVectors(_v.set(0, 0, 1), _v2.set(0.5, -0.86, -0.02).normalize()).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), Math.PI / 2)); }
    else { this.bone.hips.add(this.sword); this.sword.position.copy(this.scabbard!.position); this.sword.rotation.copy(this.scabbard!.rotation); }
    this.fingerPreset[1] = on ? HAND.grip : HAND.relax;
  }
  lodIndex(k: string, l: number) { return this.lod[k][l]; }
  setLod(l: number) { if (l === this.curLod || !this.meshes.length) return; this.curLod = l; for (const m of this.meshes) m.geometry.index = this.lod[m.userData.k][l]; }

  // ───────── hoạt ảnh ─────────
  private startFade(d: number) { this.snap.set(this.pose); this.hipS.set(this.hip); this.fadeD = Math.max(d, 1e-3); this.fade = d > 0 ? 1 : 0; }
  play(name: string, o: PlayOpts = {}) {
    const c = clips.get(name); if (!c) { console.warn('thiếu clip', name); return 0; }
    this.startFade(o.fade ?? 0.15); this.inLoco = false; const loop = o.loop ?? c.loop; this.cur = { c, t: o.from ?? 0, speed: o.speed ?? 1, hold: o.hold ?? !loop, done: false, loop }; return c.dur / (o.speed ?? 1);
  }
  playUpper(name: string, o: PlayOpts = {}) { const c = clips.get(name); if (!c) return 0; this.upper = { c, t: o.from ?? 0, speed: o.speed ?? 1, hold: false, done: false, loop: false }; this.upTarget = 1; return c.dur / (o.speed ?? 1); }
  stopUpper() { this.upTarget = 0; }
  locomotion(fade = 0.18) { if (this.inLoco) return; this.startFade(fade); this.inLoco = true; this.cur = null; }
  get playing() { return this.cur?.c.name ?? (this.inLoco ? 'loco' : ''); }
  get clipTime() { return this.cur ? this.cur.t / this.cur.speed : 0; }
  get finished() { return !this.cur || this.cur.done; }
  private sample(c: Clip, t: number, out: Float32Array, hip: Float32Array, w = 1, first = true) {
    const f = clamp(t / c.dur, 0, 1) * (c.frames - 1), i = Math.min(c.frames - 2, Math.floor(f)), u = f - i, a = i * NB * 4, b = a + NB * 4, q = c.q;
    for (let k = 0; k < NB * 4; k += 4) {
      let d = q[a + k] * q[b + k] + q[a + k + 1] * q[b + k + 1] + q[a + k + 2] * q[b + k + 2] + q[a + k + 3] * q[b + k + 3]; const s = d < 0 ? -1 : 1, u0 = 1 - u, u1 = u * s;
      let x = q[a + k] * u0 + q[b + k] * u1, y = q[a + k + 1] * u0 + q[b + k + 1] * u1, z = q[a + k + 2] * u0 + q[b + k + 2] * u1, v = q[a + k + 3] * u0 + q[b + k + 3] * u1; const l = 1 / Math.hypot(x, y, z, v); x *= l; y *= l; z *= l; v *= l;
      if (first) { out[k] = x; out[k + 1] = y; out[k + 2] = z; out[k + 3] = v; }
      else blend4(out, k, x, y, z, v, w);
    }
    const h = c.hip, g = i * 3; for (let k = 0; k < 3; k++) { const v = h[g + k] + (h[g + 3 + k] - h[g + k]) * u; hip[k] = first ? v : hip[k] + (v - hip[k]) * w; }
  }
  private stepTrack(t: Track, dt: number) { t.t += dt * t.speed; if (t.t >= t.c.dur) { if (t.loop) t.t %= t.c.dur; else { t.t = t.c.dur; t.done = true; } } }
  private evalLoco(dt: number) {
    const s = this.loco.speed / this.legL, idle = clips.get(this.idleClip)!, W = clips.get('Walk_Loop')!, J = clips.get('Jog_Fwd_Loop')!, R = clips.get('Sprint_Loop')!;
    const refs: [Clip, number][] = [[W, 1.45], [J, 4.0], [R, 6.6]]; let a = refs[0], b = refs[1], u = 0;
    if (s > 4.0) { a = refs[1]; b = refs[2]; u = clamp((s - 4.0) / 2.6, 0, 1); } else if (s > 1.45) u = clamp((s - 1.45) / 2.55, 0, 1);
    const cad = (s < 1.45 ? Math.max(0.55, s / 1.45) : 1) * (s > 6.6 ? s / 6.6 : 1), dur = a[0].dur + (b[0].dur - a[0].dur) * u; this.loco.phase = (this.loco.phase + (this.loco.back ? -1 : 1) * dt * cad / dur + 1) % 1; this.time += 0;
    this.sample(a[0], this.loco.phase * a[0].dur, this.pose, this.hip); if (u > 0.01) this.sample(b[0], this.loco.phase * b[0].dur, this.pose, this.hip, u, false);
    const iw = 1 - clamp(s / 1.0, 0, 1); if (iw > 0.01) this.sample(idle, this.time % idle.dur, this.pose, this.hip, iw, false);
  }
  update(dt: number) {
    if (!this.ready) return; dt = Math.min(dt, 0.05); this.time += dt;
    if (this.cur) { this.stepTrack(this.cur, dt); this.sample(this.cur.c, this.cur.t, this.pose, this.hip); } else this.evalLoco(dt);
    if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt / this.fadeD); const w = this.fade * this.fade * (3 - 2 * this.fade); for (let k = 0; k < NB * 4; k += 4) blend4(this.pose, k, this.snap[k], this.snap[k + 1], this.snap[k + 2], this.snap[k + 3], w); for (let k = 0; k < 3; k++) this.hip[k] += (this.hipS[k] - this.hip[k]) * w; }
    this.upW += clamp(this.upTarget - this.upW, -dt * 6, dt * 9);
    if (this.upper && this.upW > 0.001) { this.stepTrack(this.upper, dt); if (this.upper.t > this.upper.c.dur - 0.2 * this.upper.speed) this.upTarget = 0; this.sample(this.upper.c, this.upper.t, this.tmp, this.tmpH); for (let k = 0; k < NB; k++) { const w = UPPER[k] * this.upW; if (w > 0) blend4(this.pose, k * 4, this.tmp[k * 4], this.tmp[k * 4 + 1], this.tmp[k * 4 + 2], this.tmp[k * 4 + 3], w); } } else if (this.upW <= 0.001) this.upper = null;
    for (let k = 0; k < NB; k++) this.bl[k].quaternion.fromArray(this.pose, k * 4);
    // nhìn theo mục tiêu
    this.lkY += (clamp(this.lookYaw, -1, 1) - this.lkY) * Math.min(1, dt * 6); this.lkP += (clamp(this.lookPitch, -0.5, 0.5) - this.lkP) * Math.min(1, dt * 6);
    if (Math.abs(this.lkY) + Math.abs(this.lkP) > 0.01) { _q.setFromEuler(_e.set(-this.lkP * 0.5, this.lkY * 0.45, 0, 'YXZ')); this.bone.neck.quaternion.multiply(_q); this.bone.head.quaternion.multiply(_q); }
    this.bone.hips.position.set(this.hip[0] * this.legL, this.hipRestY + this.hip[1] * this.legL, this.bone.hips.position.z * 0 + 0.01 + this.hip[2] * this.legL);
    if (this.curLod < 2) this.fingers(dt);
    if (this.simLevel > 0) this.simulate(dt);
    this.expression(dt);
  }
  private fingers(dt: number) {
    const act = this.upper && this.upW > 0.5 ? this.upper : this.cur, fc = act?.c.fing; const f = fc ? Math.round((act!.t / act!.c.dur) * (act!.c.frames - 1)) * 10 : 0, k = Math.min(1, dt * 16);
    const grip = this.swordDrawn && this.sword?.parent === this.bone.r_hand;
    for (let i = 0; i < 10; i++) { const tg = i >= 5 && grip ? HAND.grip[i - 5] : fc ? fc[f + i] : this.fingerPreset[i < 5 ? 0 : 1][i % 5]; this.fing[i] += (tg - this.fing[i]) * k; }
    for (let h = 0; h < 2; h++) { const s = h === 0 ? 1 : -1, p = h === 0 ? 'l_' : 'r_'; for (let i = 0; i < 5; i++) { const c = this.fing[h * 5 + i]; for (let j = 1; j <= 3; j++) { const b = this.bone[p + FN[i] + j]; if (i === 0) b.quaternion.setFromEuler(_e.set(0.25 * c, -s * c * (j === 1 ? 0.35 : 0.75), -s * c * 0.35, 'XYZ')); else b.quaternion.setFromEuler(_e.set(0, j === 1 ? s * (i - 2.5) * -0.05 * (1 - c) : 0, -s * c * (j === 1 ? 1.25 : j === 2 ? 1.55 : 1.0), 'XYZ')); } } }
  }
  private fk(i: number, parent: number) { return parent < 0 ? this.G[i].copy(this.bl[i].quaternion) : this.G[i].copy(this.G[parent]).multiply(this.bl[i].quaternion); }
  private simulate(dt: number) {
    const G = this.G; this.fk(0, -1); this.fk(1, 0); this.fk(2, 1); this.fk(3, 2); this.fk(4, 3); this.fk(5, 4);
    this.fk(10, 0); this.fk(11, 10); this.fk(18, 0); this.fk(19, 18);
    const yaw = this.root.rotation.y; let dy = yaw - this.yawPrev; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yawPrev = yaw; this.yawRate += ((dt > 0 ? dy / dt : 0) - this.yawRate) * Math.min(1, dt * 12); const yr = clamp(this.yawRate, -9, 9);
    // vận tốc trong hệ nhân vật
    _v.copy(this.vel).applyAxisAngle(UP, -yaw); this.acc.copy(_v).sub(this.pVel).divideScalar(Math.max(dt, 1e-3)); this.pVel.copy(_v); const vx = clamp(_v.x, -14, 14), vy = clamp(_v.y, -10, 10), vz = clamp(_v.z, -14, 14);
    const hipY = this.bone.hips.position.y; const yq = yawOf(G[0], _q2);
    // hướng đùi, cẳng chân (hệ gốc)
    for (let s = 0; s < 2; s++) { TH[s].set(0, -1, 0).applyQuaternion(G[s ? 18 : 10]); SH[s].set(0, -1, 0).applyQuaternion(G[s ? 19 : 11]); }
    const back = _v2.set(0, -1, 0).applyQuaternion(G[3]); const yh = yawOf(G[3], YH);
    for (const c of this.chains) {
      const hair = c.kind === 'hair'; if (this.simLevel < 2 && c.kind === 'ribbon') continue;
      const yq_ = hair ? yh : yq; _v.set(c.d0.x, 0, c.d0.y).applyQuaternion(yq_); const dx = _v.x, dz = _v.z; let y = hair ? hipY + 0.55 : hipY + 0.03;
      const vd = vx * dx + vz * dz, wind = Math.sin(this.time * 1.7 + dx * 2 + dz) * 0.035 + Math.sin(this.time * 3.1 + dx * 5) * 0.02;
      const K = hair ? 70 : 110, C = hair ? 7.5 : 11;
      for (let k = 0; k < c.n; k++) {
        let tg = c.rest[k] * (hair ? 0.75 : 1) + wind * (k + 1) * (hair ? 1 : 0.6) - vd * (hair ? 0.055 : 0.028) * (1 + k * 0.35) - vy * (hair ? 0.07 : 0.03) * (k + 1) * 0.6 + Math.abs(yr) * 0.035 * (k + 0.5), lo = -1.2;
        if (!hair) {
          lo = -0.25;
          for (let s = 0; s < 2; s++) { const side = smooth(-0.75, -0.1, dx * (s ? -1 : 1)); if (side <= 0) continue; const u = k === 0 ? TH[s] : SH[s]; const ud = u.x * dx + u.z * dz; let a = Math.atan2(ud, Math.max(0.02, -u.y)); if (k === 0) a += 0.05; a = clamp(a, -0.3, k === 0 ? 1.5 : 1.25) * side + (k === 0 ? 0.03 : 0); if (a > lo) lo = a; }
          if (c.kind === 'ribbon') lo += 0.06; else if (k > 0) lo = Math.min(lo, 1.2);
          lo = Math.max(lo, c.rest[k] * 0.35);
        } else { const bd = back.x * dx + back.z * dz; lo = Math.atan2(bd, Math.max(0.05, -back.y)) + (k < 2 ? 0.10 : 0.02); }
        tg = Math.max(tg, lo); const L = c.len[k]; // không xuyên đất
        const drop = Math.max(0.0, y - 0.07); if (drop < L) { const fl = Math.acos(clamp(drop / L, 0, 1)); lo = Math.max(lo, fl); tg = Math.max(tg, fl); }
        c.vel[k] += ((tg - c.phi[k]) * K - c.vel[k] * C) * dt; c.phi[k] += c.vel[k] * dt; if (c.phi[k] < lo) { c.phi[k] = lo; if (c.vel[k] < 0) c.vel[k] = 0; } if (c.phi[k] > 1.9) { c.phi[k] = 1.9; c.vel[k] = 0; }
        y -= Math.cos(c.phi[k]) * L;
      }
      const lat = -(vx * dz - vz * dx) * (hair ? 0.04 : 0.018) + yr * (hair ? 0.05 : 0.035); c.swayV += ((lat - c.sway) * K * 0.7 - c.swayV * C) * dt; c.sway = clamp(c.sway + c.swayV * dt, -0.7, 0.7);
      AX.set(-dz, 0, dx); DX.set(dx, 0, dz); PG.copy(G[hair ? 5 : 0]);
      for (let k = 0; k < c.n; k++) { TG.setFromAxisAngle(DX, c.sway * (0.4 + k * 0.3)).multiply(_q.setFromAxisAngle(AX, c.phi[k] - c.rest[k])).multiply(yq_); c.bones[k].quaternion.copy(PG.invert()).multiply(TG); PG.copy(TG); }
    }
    // tay áo rủ theo trọng lực
    if (this.sleeve[0].b[0]) for (let i = 0; i < 2; i++) {
      const o = i ? 14 : 6, s = this.sleeve[i]; this.fk(o, 3); this.fk(o + 1, o); this.fk(o + 2, o + 1); const F = G[o + 2]; const f = _v.set(s.s, 0, 0).applyQuaternion(F), rd = _v2.set(0, -1, 0).applyQuaternion(F); const df = -f.y; PG.copy(F);
      for (let k = 0; k < 2; k++) {
        const t = AX.set(0, -1, 0).addScaledVector(f, k ? 0 : -df * 0.45).addScaledVector(rd, k ? 0.1 : 0.35); t.x -= vx * 0.05; t.y -= vy * 0.05; t.z -= vz * 0.05; t.normalize();
        s.v[k].addScaledVector(DX.copy(t).sub(s.dir[k]), 120 * dt).multiplyScalar(Math.max(0, 1 - 11 * dt)); s.dir[k].addScaledVector(s.v[k], dt).normalize();
        const cs = clamp(s.dir[k].dot(k ? s.dir[0] : rd), -1, 1), mxA = k ? 0.8 : 1.45, an = Math.acos(cs); if (an > mxA) s.dir[k].lerp(k ? s.dir[0] : rd, 1 - mxA / an).normalize();
        TG.setFromUnitVectors(DX.set(0, -1, 0).applyQuaternion(PG), s.dir[k]).multiply(PG); s.b[k].quaternion.copy(PG.invert()).multiply(TG); PG.copy(TG);
      }
    }
  }
  private expression(dt: number) {
    this.blinkT -= dt; if (this.blinkT < -0.14) this.blinkT = 1.8 + Math.random() * 3.5; const bl = Math.max(this.eyesClosed, this.blinkT < 0 ? Math.sin((-this.blinkT / 0.14) * Math.PI) : 0);
    this.moodW += ((this.mood === 'calm' ? 0 : 1) - this.moodW) * Math.min(1, dt * 7); this.talk = Math.max(0, this.talk - dt); const a = this.talk > 0 ? 0.25 + 0.25 * Math.sin(this.time * 17) * Math.sin(this.time * 6.3) : 0;
    for (const f of this.faces) { const m = f.morphTargetInfluences; if (!m) continue; m[0] = bl * (1 - this.moodW * (this.mood === 'joy' ? 1 : 0)); m[1] = a; m[2] = this.mood === 'angry' ? this.moodW * 0.85 : 0; m[3] = this.mood === 'joy' ? this.moodW * 0.8 : 0; m[4] = this.mood === 'sad' ? this.moodW : 0; }
  }
  /** vị trí thế giới của một xương */
  at(b: string, out = new THREE.Vector3()) { return this.bone[b].getWorldPosition(out); }
  flash(c: number, v: number) { for (const m of this.mats) { m.fx.uFlashColor.value.set(c); m.fx.uFlash.value = v; } }
  setGlow(c: THREE.Color) { for (const m of this.mats) if (m.name !== 'toon-eyes') m.fx.uGlow.value.copy(c); }
  dissolve(v: number, c = 0xff7a3a) { for (const m of this.mats) { m.fx.uDissolve.value = v; m.fx.uFlashColor.value.set(c); } for (const o of this.outlines) o.visible = v <= 0; }
  dispose() { this.root.removeFromParent(); const u = this.mats.find((m) => m.name === 'toon-face')?.fx.uPaint; if (u && u.value !== noPaint()) u.value?.dispose(); for (const m of this.mats) m.dispose(); for (const m of this.meshes) m.skeleton.dispose(); }
}
const _m4 = new THREE.Matrix4(), _c3 = new THREE.Color(); type Fit = { y: number; z: number }; const FIT_M: Record<string, Fit> = { _: { y: 0, z: 0 } }, FIT_F: Record<string, Fit> = { _: { y: 0, z: 0 } };
const FN = ['thumb', 'index', 'middle', 'ring', 'little'], _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), TH = [V(), V()], SH = [V(), V()], YH = Q(), AX = V(), DX = V(), PG = Q(), TG = Q();
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function yawOf(q: THREE.Quaternion, out: THREE.Quaternion) { out.set(0, q.y, 0, q.w); const l = out.length(); return l < 1e-4 ? out.identity() : out.normalize(); }
function blend4(o: Float32Array, k: number, x: number, y: number, z: number, w: number, t: number) {
  const d = o[k] * x + o[k + 1] * y + o[k + 2] * z + o[k + 3] * w, s = d < 0 ? -t : t, u = 1 - t; let a = o[k] * u + x * s, b = o[k + 1] * u + y * s, c = o[k + 2] * u + z * s, e = o[k + 3] * u + w * s; const l = 1 / (Math.hypot(a, b, c, e) || 1); o[k] = a * l; o[k + 1] = b * l; o[k + 2] = c * l; o[k + 3] = e * l;
}
