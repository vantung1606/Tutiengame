import * as THREE from 'three';
import { AT, Builder, type Mat } from './arch';
import { Solids } from './map';
import { arrayRing } from './region';
import { U } from '../render/env';
/** Cửu Trùng Tháp: đài mây tròn, tháp chín tầng sừng sững phía sau */
export class Tower {
  group = new THREE.Group(); solids = new Solids(); exit!: THREE.Mesh; up!: THREE.Mesh; private sea: THREE.Mesh; R = 20;
  constructor(M: Record<Mat, THREE.Material>, portal: THREE.Material) {
    this.solids.ground = (x, z) => (Math.hypot(x, z) < this.R + 0.6 ? 0 : -60); this.solids.round = this.R; this.solids.bound = 21; this.solids.slopeLimit = false; const b = new Builder(); b.at(0, 0, 0);
    b.cyl('stone', 0, -1.2, 0, this.R + 0.9, this.R + 0.8, 1.2, 72, undefined, 1.08); b.cyl('stone', 0, -3.4, 0, this.R - 3, this.R + 0.4, 2.2, 48, undefined, 0.7); b.cyl('stone', 0, -12, 0, 2, this.R - 4, 8.6, 32, undefined, 0.5); b.cyl('stone', 0, 0, 0, 7.6, 7.5, 0.03, 48, undefined, 0.86); b.cyl('stone', 0, 0, 0, 7.0, 7.0, 0.05, 48, undefined, 1.14);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.392, x = Math.cos(a) * 19, z = Math.sin(a) * 19; b.push(x, 0, z, -a); b.pillar(0, 0, 0, 6.2, 0.36); b.box('arch', 0, 6.3, 0, 1.3, 0.4, 1.3, AT.beam); b.roof(6.5, 1.5, 1.5, 0, 0.9, 0.5); b.pop(); }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; b.push(Math.cos(a) * 20.2, 0, Math.sin(a) * 20.2, -a + 1.571); b.box('stone', 0, 0.5, 0, 0.24, 1.0, 0.24, undefined, 0, 1.1); b.box('stone', 1.55, 0.82, 0, 2.9, 0.12, 0.16, undefined, 0, 1.1); b.box('stone', 1.55, 0.42, 0, 2.9, 0.4, 0.09, undefined, 0, 0.95); b.pop(); }
    // tháp
    b.push(0, -14, -74); let y = 0, r = 15; b.cyl('stone', 0, -10, 0, 20, 18.5, 11, 8, undefined, 0.9); for (let i = 0; i < 9; i++) { const h = 6.6 - i * 0.3; b.box('arch', 0, y + h / 2, 0, r * 1.36, h, r * 1.36, i % 2 ? AT.window : AT.door); for (const sx of [1, -1]) for (const sz of [1, -1]) b.cyl('arch', sx * r * 0.7, y, sz * r * 0.7, 0.5, 0.45, h, 8, AT.red); for (const [s, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.box('lit', s * r * 0.69, y + h * 0.5, q * r * 0.69, s ? 0.1 : r * 0.7, h * 0.34, s ? r * 0.7 : 0.1, AT.window, 0, 0.9); b.box('arch', 0, y + h - 0.3, 0, r * 1.5, 0.6, r * 1.5, AT.beam); b.roof(y + h, r * 1.12, r * 1.12, i === 8 ? 0 : r * 0.55, i === 8 ? 6 : 2.1, 1.1, i === 8 ? 0 : r * 0.55); y += h + 1.7; r *= 0.885; } b.lathe('arch', 0, y + 3.6, 0, [[0, 0], [0.9, 0.2], [0.4, 1.4], [0.8, 2.2], [0.25, 3.4], [0.35, 4.2], [0, 7]], 12, AT.brass); b.pop();
    this.group.add(b.flush(M)); this.solids.add(b.cols);
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNoise: U.uNoise, uTime: U.uTime }, vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 vP; uniform sampler2D uNoise; uniform float uTime; void main(){ vec2 p = vP.xz * 0.006; float n = texture2D( uNoise, p + uTime * 0.0016 ).r * 0.6 + texture2D( uNoise, p * 2.7 - uTime * 0.002 ).r * 0.3 + texture2D( uNoise, p * 7.0 + uTime * 0.003 ).a * 0.15; float d = length( vP.xz ); vec3 c = mix( vec3( 0.36, 0.40, 0.66 ), vec3( 1.0, 0.86, 0.82 ), smoothstep( 0.35, 0.72, n ) ); c = mix( c, vec3( 0.90, 0.72, 0.70 ), smoothstep( 140.0, 420.0, d ) ); gl_FragColor = vec4( c, smoothstep( 0.26, 0.5, n ) * smoothstep( 520.0, 260.0, d ) ); }' }); this.sea = new THREE.Mesh(new THREE.CircleGeometry(520, 48).rotateX(-Math.PI / 2), sm); this.sea.position.y = -17; this.sea.renderOrder = -50; this.group.add(this.sea); const s2 = new THREE.Mesh(this.sea.geometry, sm); s2.position.y = -24; s2.rotation.y = 2; s2.renderOrder = -51; this.group.add(s2);
    this.exit = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), portal); this.exit.position.set(0, 1.8, 17.4); this.exit.visible = false; this.group.add(this.exit); void arrayRing(0xffc060, 5).then((m) => { this.up = m; m.position.y = 0.07; m.visible = false; this.group.add(m); }); this.group.visible = false;
  }
  update(t: number) { if (this.up) this.up.rotation.y = t * 0.4; }
}
