import * as THREE from 'three';
/** uniform môi trường dùng chung */
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uNoise: { value: null as THREE.Texture | null },
  uSunDir: { value: new THREE.Vector3(-0.45, 0.62, 0.42).normalize() }, uSunCol: { value: new THREE.Color(1, 0.86, 0.66) },
  uMist: { value: new THREE.Vector4(0.0036, 4, 0.045, 0.0062) }, // mật độ, cao độ mù, độ dày, suy giảm
  uFogA: { value: new THREE.Color(0xa9c6cf) }, uFogB: { value: new THREE.Color(0xf3dcb4) }, uPlayer: { value: new THREE.Vector4(0, 0, 0, 1) },
};
/** Sương theo cao độ + tán xạ quanh mặt trời, thay cho fog mặc định của three */
export function installFog() {
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n { vec3 q = mvPosition.xyz - viewMatrix[3].xyz; vFogW = vec3( dot( viewMatrix[0].xyz, q ), dot( viewMatrix[1].xyz, q ), dot( viewMatrix[2].xyz, q ) ); }\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    varying vec3 vFogW; uniform vec3 fogColor; uniform float fogNear, fogFar;
    #ifndef FOG_FN
    #define FOG_FN
    uniform vec4 uMist; uniform vec3 uFogA, uFogB, uSunDir;
    vec4 mistAt( vec3 w ) { vec3 d = w - cameraPosition; float L = length( d ); vec3 v = d / max( L, 0.001 );
      float a = L * uMist.x; a = a * a * 0.9 + a * 0.22;
      float y0 = cameraPosition.y, y1 = w.y, k = 0.16; float dy = y1 - y0; float inte = abs( dy ) < 0.05 ? exp( -k * ( y0 - uMist.y ) ) : ( exp( -k * ( y0 - uMist.y ) ) - exp( -k * ( y1 - uMist.y ) ) ) / ( k * dy );
      a += clamp( inte, 0.0, 3.0 ) * uMist.w * min( L, 140.0 ) * smoothstep( 6.0, 60.0, L );
      float s = pow( max( dot( v, uSunDir ) * 0.5 + 0.5, 0.0 ), 5.0 ); return vec4( mix( uFogA, uFogB, s ), 1.0 - exp( -a ) ); }
    #endif
  #endif`;
  C.fog_fragment = '#ifdef USE_FOG\n { vec4 mf = mistAt( vFogW ); gl_FragColor.rgb = mix( gl_FragColor.rgb, mf.rgb, mf.a ); }\n#endif';
  // gắn uniform vào mọi vật liệu có sương
  const lib = THREE.UniformsLib as unknown as Record<string, Record<string, unknown>>;
  Object.assign(lib.fog, { uMist: U.uMist, uFogA: U.uFogA, uFogB: U.uFogB, uSunDir: U.uSunDir });
  const SL = THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, unknown> }>; for (const k in SL) if (SL[k].uniforms?.fogColor) Object.assign(SL[k].uniforms, { uMist: U.uMist, uFogA: U.uFogA, uFogB: U.uFogB, uSunDir: U.uSunDir });
}
/** three sao chép uniform khi biên dịch vật liệu có sẵn -> nối lại để mọi vật liệu cùng đọc một nguồn */
export const link = (s: { uniforms: Record<string, unknown> }) => { s.uniforms.uMist = U.uMist; s.uniforms.uFogA = U.uFogA; s.uniforms.uFogB = U.uFogB; s.uniforms.uSunDir = U.uSunDir; };
THREE.Material.prototype.onBeforeCompile = function (s) { link(s); };
