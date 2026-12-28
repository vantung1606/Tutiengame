import * as THREE from 'three';
import { HALF, SIZE, heightRaw, splatRaw } from './layout';
import { clamp } from '../core/math';
import { U, link } from '../render/env';

const N = SIZE + 1, CH = 30;
export class Ground {
  h = new Float32Array(N * N); splat = new Uint8Array(N * N * 4); chunks: { m: THREE.Mesh; lods: THREE.BufferAttribute[]; x: number; z: number; l: number }[] = []; group = new THREE.Group();
  heightTex!: THREE.DataTexture; splatTex!: THREE.DataTexture; mat!: THREE.MeshLambertMaterial;
  generate() {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.h[j * N + i] = heightRaw(i - HALF, j - HALF);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = this.g(i + 1, j) - this.g(i - 1, j), b = this.g(i, j + 1) - this.g(i, j - 1), s = splatRaw(i - HALF, j - HALF, Math.hypot(a, b) / 2), o = (j * N + i) * 4; for (let k = 0; k < 4; k++) this.splat[o + k] = Math.round(clamp(s[k], 0, 1) * 255); }
    const hf = new Uint16Array(N * N); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(this.h[i]);
    this.heightTex = new THREE.DataTexture(hf, N, N, THREE.RedFormat, THREE.HalfFloatType); this.heightTex.minFilter = this.heightTex.magFilter = THREE.LinearFilter; this.heightTex.needsUpdate = true;
    this.splatTex = new THREE.DataTexture(this.splat, N, N, THREE.RGBAFormat); this.splatTex.minFilter = this.splatTex.magFilter = THREE.LinearFilter; this.splatTex.needsUpdate = true;
  }
  private g(i: number, j: number) { return this.h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)]; }
  at(x: number, z: number) { const u = clamp(x + HALF, 0, SIZE - 1e-3), v = clamp(z + HALF, 0, SIZE - 1e-3), i = u | 0, j = v | 0, f = u - i, g = v - j, a = this.h[j * N + i], b = this.h[j * N + i + 1], c = this.h[(j + 1) * N + i], d = this.h[(j + 1) * N + i + 1]; return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); }
  slope(x: number, z: number, out: THREE.Vector2) { return out.set((this.at(x + 0.6, z) - this.at(x - 0.6, z)) / 1.2, (this.at(x, z + 0.6) - this.at(x, z - 0.6)) / 1.2); }
  w(x: number, z: number, k: number) { const i = clamp(Math.round(x + HALF), 0, SIZE), j = clamp(Math.round(z + HALF), 0, SIZE); return this.splat[(j * N + i) * 4 + k] / 255; }

  async build(base: string, hi: boolean) {
    const load = async (u: string, s: number, srgb: boolean) => {
      const im = await createImageBitmap(await (await fetch(base + 'world/' + u)).blob()); const c = document.createElement('canvas'); c.width = s; c.height = s * 4; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, s, s * 4); im.close(); const d = g.getImageData(0, 0, s, s * 4).data;
      const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), s, s, 4); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 6; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
    };
    const [col, nor] = await Promise.all([load('ground.webp', 1024, true), hi ? load('ground_n.webp', 512, false) : null]);
    const m = (this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff })); m.name = 'ground'; if (hi) m.defines = { HI: '' };
    m.onBeforeCompile = (s) => {
      link(s);
      s.uniforms.uCol = { value: col }; s.uniforms.uNor = { value: nor }; s.uniforms.uSpl = { value: this.splatTex }; s.uniforms.uCaustic = U.uNoise; s.uniforms.uTime = U.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vWN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN; precision highp sampler2DArray; uniform sampler2DArray uCol, uNor; uniform sampler2D uSpl, uCaustic; uniform float uTime; vec4 gS; vec2 gUv;
        vec3 L( float i, vec2 p ){ return texture( uCol, vec3( p, i ) ).rgb; }`)
        .replace('#include <map_fragment>', `
          gS = texture2D( uSpl, ( vW.xz + 150.5 ) / 301.0 ); vec4 mac = texture2D( uCaustic, vW.xz * 0.011 );
          float hb = texture2D( uCaustic, vW.xz * 0.19 ).r; gS = max( gS + ( hb - 0.5 ) * 0.5 * step( 0.02, gS ) * ( 1.0 - gS ), 0.0 ); gS /= dot( gS, vec4( 1.0 ) );
          vec3 c = vec3( 0.0 );
          if ( gS.x > 0.01 ) { vec3 g = L( 0.0, vW.xz * 0.23 ); g *= mix( vec3( 0.86, 0.84, 0.92 ), vec3( 1.20, 0.92, 0.86 ), mac.b ) * ( 0.80 + 0.4 * mac.r ); c += g * gS.x; }
          if ( gS.y > 0.01 ) c += L( 1.0, vW.xz * 0.21 ) * ( 0.85 + 0.3 * mac.r ) * gS.y;
          if ( gS.z > 0.01 ) { vec3 b = pow( abs( vWN ), vec3( 4.0 ) ); b /= b.x + b.y + b.z; vec3 r = L( 2.0, vW.zy * 0.13 ) * b.x + L( 2.0, vW.xz * 0.13 ) * b.y + L( 2.0, vW.xy * 0.13 ) * b.z; r *= 0.72 + 0.6 * texture2D( uCaustic, vW.xy * 0.02 + vW.zz * 0.02 ).r; r = mix( r, vec3( 0.16, 0.24, 0.10 ), smoothstep( 0.55, 0.9, vWN.y + hb * 0.25 ) * 0.6 ); c += r * gS.z; }
          if ( gS.w > 0.01 ) c += L( 3.0, vW.xz * 0.16 ) * ( 0.84 + 0.28 * mac.r ) * gS.w;
          float wet = smoothstep( 4.55, 3.9, vW.y ) * step( 40.0, vW.x ) * step( vW.z, -20.0 ); c *= mix( vec3( 1.0 ), vec3( 0.50, 0.60, 0.62 ), wet );
          if ( vW.y < 4.0 && wet > 0.5 ) c += vec3( 0.10, 0.16, 0.15 ) * pow( texture2D( uCaustic, vW.xz * 0.16 + uTime * 0.02 ).g, 3.0 ) * 2.0;
          diffuseColor.rgb *= c;`)
        .replace('#include <normal_fragment_maps>', `
          #ifdef HI
            vec3 tn = vec3( 0.0 ); float tw = 0.001;
            if ( gS.w > 0.05 ) { tn += ( texture( uNor, vec3( vW.xz * 0.16, 3.0 ) ).xyz * 2.0 - 1.0 ) * gS.w; tw += gS.w; }
            if ( gS.y > 0.05 ) { tn += ( texture( uNor, vec3( vW.xz * 0.21, 1.0 ) ).xyz * 2.0 - 1.0 ) * gS.y; tw += gS.y; }
            if ( gS.z > 0.05 ) { tn += ( texture( uNor, vec3( ( abs( vWN.x ) > abs( vWN.z ) ? vW.zy : vW.xy ) * 0.13, 2.0 ) ).xyz * 2.0 - 1.0 ) * gS.z; tw += gS.z; }
            vec3 wn = normalize( vWN ); wn = normalize( wn + vec3( tn.x, 0.0, -tn.y ) * 0.9 ); normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz );
          #endif`);
    };
    // chunk + LOD + viền chống hở
    const ix = (st: number) => { const w = CH + 1, a: number[] = []; for (let j = 0; j < CH; j += st) for (let i = 0; i < CH; i += st) { const p = j * w + i, q = p + st, r = p + st * w, s = r + st; a.push(p, r, q, q, r, s); } let o = w * w; const edge = (f: (k: number) => number, flip: boolean) => { for (let k = 0; k < CH; k += st) { const a0 = f(k), b0 = f(k + st), a1 = o + k, b1 = o + k + st; flip ? a.push(a0, b0, a1, b0, b1, a1) : a.push(a0, a1, b0, b0, a1, b1); } o += w; }; edge((k) => k, true); edge((k) => CH * w + k, false); edge((k) => k * w, false); edge((k) => k * w + CH, true); return new THREE.BufferAttribute(new Uint16Array(a), 1); };
    const lods = [ix(1), ix(2), ix(5)], w = CH + 1;
    for (let cz = 0; cz < SIZE / CH; cz++) for (let cx = 0; cx < SIZE / CH; cx++) {
      const pos: number[] = [], nr: number[] = []; const push = (i: number, j: number, dy: number) => { const I = cx * CH + i, J = cz * CH + j; pos.push(I - HALF, this.g(I, J) + dy, J - HALF); const n = new THREE.Vector3(this.g(I - 1, J) - this.g(I + 1, J), 2, this.g(I, J - 1) - this.g(I, J + 1)).normalize(); nr.push(n.x, n.y, n.z); };
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) push(i, j, 0); for (let k = 0; k < w; k++) push(k, 0, -2.5); for (let k = 0; k < w; k++) push(k, CH, -2.5); for (let k = 0; k < w; k++) push(0, k, -2.5); for (let k = 0; k < w; k++) push(CH, k, -2.5);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setIndex(lods[0]); g.computeBoundingSphere();
      const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.matrixAutoUpdate = false; this.group.add(me); this.chunks.push({ m: me, lods, x: (cx + 0.5) * CH - HALF, z: (cz + 0.5) * CH - HALF, l: 0 });
    }
    return this.group;
  }
  updateLod(x: number, z: number, q: number) { for (const c of this.chunks) { const d = Math.hypot(c.x - x, c.z - z) - 21, l = d < 45 * q ? 0 : d < 105 * q ? 1 : 2; if (l !== c.l) { c.l = l; c.m.geometry.setIndex(c.lods[l]); } } }
}
