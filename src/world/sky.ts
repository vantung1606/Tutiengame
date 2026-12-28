import * as THREE from 'three';
import { U } from '../render/env';
import { fbm } from '../core/math';
export interface SkyLook { top: number; mid: number; hor: number; cloud: number; cloudAmt: number; stars: number; sun: number }
export const SKY_DAY: SkyLook = { top: 0x2f6fa8, mid: 0x7fb4cf, hor: 0xe9dcc0, cloud: 0xfff6ea, cloudAmt: 0.55, stars: 0, sun: 1 };
export const SKY_REALM: SkyLook = { top: 0x070814, mid: 0x1c1430, hor: 0x6e2430, cloud: 0x40203c, cloudAmt: 0.78, stars: 1, sun: 0.35 };
export class Sky {
  group = new THREE.Group(); dome: THREE.Mesh; mat: THREE.ShaderMaterial; far: THREE.Mesh; birds: THREE.InstancedMesh; private bt = 0;
  constructor() {
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCl: { value: new THREE.Color() }, uK: { value: new THREE.Vector3() }, uNoise: U.uNoise, uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop, uMid, uHor, uCl, uK, uSunDir, uSunCol; uniform sampler2D uNoise; uniform float uTime;
        void main(){ vec3 d = normalize( vD ); float h = max( d.y, 0.0 ); vec3 c = mix( uHor, uMid, smoothstep( 0.0, 0.22, h ) ); c = mix( c, uTop, smoothstep( 0.12, 0.75, h ) );
          float s = max( dot( d, uSunDir ), 0.0 ); c += uSunCol * ( pow( s, 6.0 ) * 0.22 + pow( s, 60.0 ) * 0.5 + smoothstep( 0.9988, 0.9994, s ) * 7.0 ) * uK.z;
          vec2 p = d.xz / ( d.y + 0.16 ); vec2 w = vec2( uTime * 0.0016, uTime * 0.0007 ); float n = texture2D( uNoise, p * 0.055 + w ).r * 0.62 + texture2D( uNoise, p * 0.17 - w * 1.6 ).r * 0.26 + texture2D( uNoise, p * 0.5 + w ).a * 0.12;
          float a = smoothstep( 1.0 - uK.x, 1.25 - uK.x, n * 1.35 ) * smoothstep( 0.015, 0.16, d.y ); float n2 = texture2D( uNoise, p * 0.055 + w + uSunDir.xz * 0.02 ).r; float lit = clamp( 0.62 + ( n - n2 ) * 3.0 + s * 0.25, 0.35, 1.25 );
          c = mix( c, uCl * lit + uSunCol * pow( s, 8.0 ) * 0.35 * uK.z, a * 0.88 );
          if ( uK.y > 0.0 ) { float st = texture2D( uNoise, p * 0.9 ).g; c += vec3( 1.0, 0.8, 0.8 ) * smoothstep( 0.045, 0.0, st ) * ( 1.0 - a ) * uK.y * 0.9 * smoothstep( 0.1, 0.5, h ); }
          gl_FragColor = vec4( c, 1.0 ); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -100; this.group.add(this.dome);
    // dãy núi thủy mặc nhiều lớp quanh chân trời
    const pos: number[] = [], col: number[] = [], ix: number[] = []; const C = [new THREE.Color(0x5e8790), new THREE.Color(0x86aab0), new THREE.Color(0xaac5c8)];
    [[270, 82, 2.2], [380, 122, 4.1], [520, 178, 7.7]].forEach(([R, H, o], k) => { const n = 220, b = pos.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); const rid = 1 - Math.abs(fbm(x * 3 + o, z * 3 + o, 5) * 2 - 1); const pk = Math.pow(fbm(x * 5.5 + o * 3, z * 5.5, 4), 1.6) * 1.9; const h = H * (0.18 + pk * 0.75 + rid * 0.28) * (k === 0 ? 0.62 + 0.38 * Math.min(1, Math.abs(a - 1.57) * 1.3) : 1); pos.push(x * R, h, z * R, x * R, h * 0.35, z * R, x * R, -30, z * R); const c = C[k]; col.push(c.r, c.g, c.b, 1, c.r * 1.12, c.g * 1.1, c.b * 1.08, 0.72, c.r * 1.3, c.g * 1.25, c.b * 1.2, 0.0); if (i < n) { const q = b + i * 3; ix.push(q, q + 1, q + 3, q + 3, q + 1, q + 4, q + 1, q + 2, q + 4, q + 4, q + 2, q + 5); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix.reverse()); this.far = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, side: THREE.DoubleSide, depthWrite: false })); this.far.renderOrder = -90; this.far.frustumCulled = false; this.group.add(this.far);
    // đàn hạc
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.55, -0.09, 0, -0.1, 0.09, 0, -0.1, 0, 0, -0.75, -0.06, 0, 0.12, -1.25, 0, -0.28, -0.05, 0, -0.18, 0.06, 0, 0.12, 0.05, 0, -0.18, 1.25, 0, -0.28], 3)); bg.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 7, 8, 9]);
    const bm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); bm.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uMist = U.uMist; s.uniforms.uFogA = U.uFogA; s.uniforms.uFogB = U.uFogB; s.uniforms.uSunDir = U.uSunDir; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs( position.x ) * sin( uTime * 5.0 + instanceMatrix[3].x * 0.4 ) * 0.55;'); }; this.birds = new THREE.InstancedMesh(bg, bm, 7); this.birds.frustumCulled = false; this.group.add(this.birds);
  }
  set(l: SkyLook, day: boolean) { const u = this.mat.uniforms; u.uTop.value.set(l.top); u.uMid.value.set(l.mid); u.uHor.value.set(l.hor); u.uCl.value.set(l.cloud); u.uK.value.set(l.cloudAmt, l.stars, l.sun); this.far.visible = this.birds.visible = day; }
  update(dt: number, cam: THREE.Vector3) { this.far.position.set(cam.x * 0.6, 0, cam.z * 0.6); if (!this.birds.visible) return; this.bt += dt * 0.055; const o = new THREE.Object3D(); for (let i = 0; i < 7; i++) { const a = this.bt - Math.abs(i - 3) * 0.045, R = 85 + (i - 3) * 3.2; o.position.set(Math.cos(a) * R, 46 + Math.sin(a * 2) * 4 + i * 0.4, -20 + Math.sin(a) * R); o.rotation.y = -a; o.scale.setScalar(1.5); o.updateMatrix(); this.birds.setMatrixAt(i, o.matrix); } this.birds.instanceMatrix.needsUpdate = true; }
}
