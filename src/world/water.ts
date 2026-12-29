import * as THREE from 'three';
import { U } from '../render/env';
import { WATER_Y } from './layout';
import type { Ground } from './ground';
const fogU = () => ({ fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 1 }, uMist: U.uMist, uFogA: U.uFogA, uFogB: U.uFogB, uSunDir: U.uSunDir, uTime: U.uTime, uNoise: U.uNoise, uSunCol: U.uSunCol });
export class Water {
  group = new THREE.Group();
  constructor(G: Ground) {
    const n = 56, S = 48, pos: number[] = [], dep: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = 84 - S / 2 + (i / n) * S, z = -58 - S / 2 + (j / n) * S; pos.push(x, WATER_Y, z); dep.push(WATER_Y - G.at(x, z)); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (Math.max(dep[a], dep[b], dep[c], dep[d]) > -0.25) ix.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: { ...fogU(), uFall: { value: new THREE.Vector2(92, -74) } }, vertexShader: `attribute float aD; varying float vDp; varying vec3 vP;
        #include <fog_pars_vertex>
        void main(){ vDp = aD; vP = position; vec4 mvPosition = viewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`, fragmentShader: `varying float vDp; varying vec3 vP; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunCol; uniform vec2 uFall;
        #include <fog_pars_fragment>
        void main(){ vec2 p = vP.xz; float df = length( p - uFall ); vec2 fl = normalize( p - uFall ) * uTime * 0.05; float a = texture2D( uNoise, p * 0.06 + uTime * 0.008 ).b; float b = texture2D( uNoise, p * 0.13 - fl ).r; float c = texture2D( uNoise, p * 0.31 + uTime * 0.02 ).a;
          float ns = 0.55 / ( 1.0 + distance( cameraPosition, vP ) * 0.07 ); vec3 n = normalize( vec3( ( ( b - 0.5 ) * 0.5 + ( c - 0.5 ) * 0.4 ) * ns, 1.0, ( ( a - 0.5 ) * 0.5 + ( c - 0.5 ) * 0.35 ) * ns ) ); vec3 V = normalize( cameraPosition - vP ); float fr = 0.03 + 0.97 * pow( max( 0.0, 1.0 - max( dot( n, V ), 0.0 ) ), 4.0 );
          vec3 R = reflect( -V, n ); vec3 sky = mix( vec3( 0.36, 0.44, 0.44 ), vec3( 0.13, 0.30, 0.42 ), smoothstep( 0.0, 0.6, R.y ) ); vec3 deep = mix( vec3( 0.07, 0.30, 0.28 ), vec3( 0.012, 0.085, 0.105 ), smoothstep( 0.2, 2.2, vDp ) ); vec3 col = mix( deep, sky, fr );
          col += uSunCol * pow( max( dot( R, uSunDir ), 0.0 ), 180.0 ) * 2.4; float foam = smoothstep( 0.13, 0.02, vDp + ( c - 0.5 ) * 0.1 ) * 0.7 + smoothstep( 0.035, 0.0, abs( vDp - 0.24 - 0.08 * sin( uTime * 0.7 + b * 5.0 ) ) ) * smoothstep( 0.45, 0.6, a ) * 0.45 + smoothstep( 9.0, 2.0, df ) * smoothstep( 0.42, 0.75, b + c * 0.35 ); float rp = sin( df * 3.2 - uTime * 4.0 + b * 3.0 ) * exp( -df * 0.17 ); col += rp * 0.055; col = mix( col, vec3( 0.86, 0.93, 0.94 ), clamp( foam, 0.0, 1.0 ) * 0.75 );
          float al = clamp( 0.3 + smoothstep( 0.0, 1.0, vDp ) * 0.62 + fr * 0.4 + foam * 0.4, 0.0, 0.97 ) * smoothstep( -0.12, 0.06, vDp ); gl_FragColor = vec4( col, al );
          #include <fog_fragment>
        }` });
    const w = new THREE.Mesh(g, m); w.renderOrder = 1; this.group.add(w);
    // thác ba lớp
    const fg: number[] = [], uv: number[] = [], fi: number[] = []; const add = (x0: number, z0: number, w0: number, yT: number, yB: number, out: number, ry: number) => { const b = fg.length / 3, nu = 10, nv = 14, c = Math.cos(ry), s = Math.sin(ry); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu - 0.5, t = j / nv, x = u * w0 * (1 + t * 0.22), zz = out * (t < 0.12 ? t * 2.6 : 0.31 + (t - 0.12) * 0.35) + Math.cos(u * 3) * 0.3, y = yT + (yB - yT) * (t < 0.08 ? t * 0.25 : 0.02 + ((t - 0.08) / 0.92) * 0.98); fg.push(x0 + x * c + zz * s, y, z0 - x * s + zz * c); uv.push(i / nu, t); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; fi.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); } };
    add(94, -84, 9, 27.5, 3.8, 7.5, -0.18); add(95, -85.2, 5.5, 28, 4, 9.4, -0.18); 
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(fg, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.setIndex(fi);
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: fogU(), vertexShader: `varying vec2 vU;
        #include <fog_pars_vertex>
        void main(){ vU = uv; vec4 mvPosition = viewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`, fragmentShader: `varying vec2 vU; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunCol;
        #include <fog_pars_fragment>
        void main(){ float t = uTime; vec2 p = vec2( vU.x, sqrt( vU.y ) ); float a = texture2D( uNoise, vec2( p.x * 1.1, p.y * 0.55 - t * 0.42 ) ).r, b = texture2D( uNoise, vec2( p.x * 3.1, p.y * 0.8 - t * 0.66 ) ).a, c = texture2D( uNoise, vec2( p.x * 6.0, p.y * 1.0 - t * 0.9 ) ).r; float s = a * 0.5 + b * 0.32 + c * 0.25;
          float ed = smoothstep( 0.0, 0.16, vU.x + ( b - 0.5 ) * 0.14 ) * smoothstep( 1.0, 0.84, vU.x + ( c - 0.5 ) * 0.14 ); vec3 col = mix( vec3( 0.20, 0.42, 0.47 ), vec3( 0.93, 0.98, 1.0 ), smoothstep( 0.34, 0.68, s + vU.y * 0.14 ) ); col += uSunCol * 0.10; float al = ed * ( 0.52 + smoothstep( 0.35, 0.6, s ) * 0.5 ) * smoothstep( 0.0, 0.03, vU.y ); gl_FragColor = vec4( col, clamp( al, 0.0, 1.0 ) );
          #include <fog_fragment>
        }` });
    const f = new THREE.Mesh(wg, fm); f.renderOrder = 2; this.group.add(f);
  }
}
