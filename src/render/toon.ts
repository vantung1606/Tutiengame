import * as THREE from 'three';
import { link } from './env';

/** Uniform dùng chung cho mọi vật liệu nhân vật: đổi 1 chỗ, toàn cảnh đổi theo. */
export const toonShared = {
  uRim: { value: new THREE.Color(0xbfe6ff) },
  uRimPower: { value: 0.55 },
};

export type ToonKind = 'cloth' | 'hair' | 'skin' | 'face' | 'eyes' | 'beast' | 'stone';
export interface ToonOpts {
  kind: ToonKind;
  map?: THREE.Texture | null;
  color?: THREE.ColorRepresentation;
  /** màu ngọn tóc */
  tip?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
}

export interface ToonMaterial extends THREE.MeshLambertMaterial {
  setTip(c: THREE.ColorRepresentation): void;
  fx: { uFlash: { value: number }; uFlashColor: { value: THREE.Color }; uDissolve: { value: number }; uGlow: { value: THREE.Color }; uGhost: { value: number }; uIris: { value: THREE.Color }; uPaint: { value: THREE.Texture | null }; uHead: { value: THREE.Vector3 }; uBrow: { value: THREE.Vector3 } };
}

const DIRECT = /* glsl */ `
float gToonNL; float gToonLit;
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  #if defined(K_FACE)
    float r = smoothstep( -0.55, 0.15, nl ) * 0.45 + 0.55;
  #elif defined(K_SKIN)
    float r = smoothstep( -0.25, 0.22, nl );
  #elif defined(K_HAIR)
    float r = smoothstep( -0.22, 0.18, nl ) * 0.86 + 0.14 * smoothstep( 0.3, 0.6, nl );
  #elif defined(K_STONE)
    float r = max( nl, 0.0 );
  #else
    float r = smoothstep( -0.10, 0.16, nl ) * 0.80 + 0.20 * smoothstep( 0.35, 0.75, nl );
  #endif
  reflectedLight.directDiffuse += r * directLight.color * BRDF_Lambert( material.diffuseColor );
  vec3 h = normalize( directLight.direction + geometryViewDir );
  #if defined(K_HAIR)
    vec3 t = normalize( cross( geometryNormal, vec3( viewMatrix[1].z, 0.0, -viewMatrix[1].x ) ) + vec3( viewMatrix[1] ) * 1.2 );
    float th = dot( t, h ); float s = sqrt( max( 0.0, 1.0 - th * th ) );
    float sp = pow( s, 60.0 ) * smoothstep( -0.3, 0.4, nl );
    reflectedLight.directSpecular += directLight.color * ( material.diffuseColor * 2.2 + 0.05 ) * smoothstep( 0.2, 0.7, sp ) * 0.8;
  #elif defined(K_CLOTH)
    float sp = pow( max( dot( geometryNormal, h ), 0.0 ), mix( 14.0, 60.0, gMetal ) );
    reflectedLight.directSpecular += directLight.color * mix( vec3( 0.02 ), material.diffuseColor * 1.5, gMetal ) * smoothstep( 0.15, 0.75, sp );
  #endif
}
`;

export function toon(o: ToonOpts): ToonMaterial {
  const m = new THREE.MeshLambertMaterial({ map: o.map ?? null, color: o.color ?? 0xffffff }) as ToonMaterial;
  if (o.emissive) m.emissive.set(o.emissive);
  m.name = 'toon-' + o.kind;
  m.fx = {
    uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) }, uDissolve: { value: 0 },
    uGlow: { value: new THREE.Color(0, 0, 0) }, uGhost: { value: 0 }, uIris: { value: new THREE.Color(1, 1, 1) }, uPaint: { value: null }, uHead: { value: new THREE.Vector3() }, uBrow: { value: new THREE.Vector3(-1, 0, 0) },
  };
  const tip = { value: new THREE.Color(o.tip ?? o.color ?? 0xffffff) };
  if (o.kind === 'eyes') { m.transparent = true; m.alphaTest = 0.02; m.depthWrite = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }
  m.setTip = (c) => { tip.value.set(c); };
  const K = o.kind.toUpperCase();
  m.onBeforeCompile = (sh) => {
    link(sh);
    Object.assign(sh.uniforms, m.fx, toonShared, { uTip: tip });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${o.kind === 'beast' || o.kind === 'stone' ? '' : 'attribute vec4 color;'}
        varying float vMat; varying vec3 vObj;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; ${o.kind === 'cloth' ? 'vMat = color.g;' : o.kind === 'eyes' ? 'vMat = color.r;' : 'vMat = 0.0;'}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        #define K_${K}
        uniform float uFlash, uDissolve, uGhost, uRimPower; uniform vec3 uFlashColor, uGlow, uRim, uTip, uIris, uBrow;
        varying float vMat; varying vec3 vObj; float gMetal = 0.0;
        #ifdef K_FACE
        uniform sampler2D uPaint; uniform vec3 uHead;
        #endif
        float h31( vec3 p ){ p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
        float n3( vec3 p ){ vec3 i = floor( p ), f = fract( p ); f = f*f*(3.0-2.0*f);
          return mix( mix( mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y ), mix( mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y ), f.z ); }`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 tx = texture2D( map, vMapUv );
          #if defined(K_CLOTH)
            gMetal = max( vMat, tx.a > 0.02 ? tx.a : 0.0 ); tx.a = 1.0;
          #elif defined(K_HAIR)
            tx.rgb = vec3( dot( tx.rgb, vec3( 0.333 ) ) ); tx.a = 1.0;
            tx.rgb = tx.rgb * 0.75 + 0.32;
            diffuseColor.rgb = mix( diffuseColor.rgb, uTip, smoothstep( 0.45, 1.0, vMapUv.y ) );
          #elif defined(K_EYES)
            if ( uBrow.x >= 0.0 && vMapUv.x > 0.5 && vMapUv.y > 0.75 && vMapUv.y < 0.875 ) tx.rgb = uBrow;
            tx.rgb *= mix( vec3( 1.0 ), uIris, step( vMapUv.y, 0.75 ) * step( 0.5, vMat ) * step( vMapUv.x, 0.5 ) );
          #else
            tx.a = 1.0;
          #endif
          diffuseColor *= tx;
          #if defined(K_FACE)
            { vec3 q = vObj - uHead; vec2 pu = vec2( q.x / 0.18 + 0.5, ( q.y + 0.06 ) / 0.19 ); if ( q.z > 0.02 && pu.x > 0.0 && pu.x < 1.0 && pu.y > 0.0 && pu.y < 1.0 ) { vec4 pt = texture2D( uPaint, pu ); diffuseColor.rgb = mix( diffuseColor.rgb, pt.rgb, pt.a ); } }
          #endif
        #endif
        if ( uDissolve > 0.0 ) { float dn = n3( vObj * 14.0 ) * 0.7 + n3( vObj * 37.0 ) * 0.3; if ( dn < uDissolve ) discard; }
        if ( uGhost > 0.0 && h31( vec3( floor( gl_FragCoord.xy ), 1.0 ) ) > smoothstep( 0.1, 0.95, vObj.y ) * 0.9 + 1.0 - uGhost ) discard;`)
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>
        ${DIRECT}
        #undef RE_Direct
        #define RE_Direct RE_Direct_Toon`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 V = normalize( vViewPosition ); float fr = 1.0 - saturate( dot( normal, V ) );
          #if defined(K_SKIN) || defined(K_FACE)
            outgoingLight += diffuseColor.rgb * vec3( 0.16, 0.05, 0.035 ) * fr;           // ửng da
          #endif
          #if !defined(K_EYES) && !defined(K_FACE)
            float up = saturate( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).y * normal.y * 0.5 + 0.6 );
            outgoingLight += uRim * uRimPower * smoothstep( 0.62, 0.92, fr ) * up * ( 0.16 + diffuseColor.rgb * 0.55 );
          #endif
          #if defined(K_CLOTH)
            vec3 R = reflect( -V, normal ); float env = smoothstep( -0.25, 0.55, R.y ) * 0.75 + 0.35 * smoothstep( 0.55, 0.7, R.y );
            outgoingLight = mix( outgoingLight, outgoingLight * 0.55 + diffuseColor.rgb * env * 0.9, gMetal * 0.8 );
          #endif
          outgoingLight += uGlow * ( 0.25 + 1.2 * pow( fr, 2.0 ) );
          if ( uGhost > 0.0 ) { float gl = dot( outgoingLight, vec3( 0.3, 0.6, 0.1 ) ); outgoingLight = mix( outgoingLight, vec3( 0.16, 0.42, 0.62 ) * ( gl * 1.4 + 0.12 ) + vec3( 0.25, 0.75, 1.0 ) * pow( fr, 2.0 ) * 0.9, uGhost ); }
          if ( uDissolve > 0.0 ) { float dn = n3( vObj * 14.0 ) * 0.7 + n3( vObj * 37.0 ) * 0.3; outgoingLight += uFlashColor * 3.0 * smoothstep( 0.09, 0.0, dn - uDissolve ); }
          outgoingLight = mix( outgoingLight, uFlashColor * ( 0.65 + 0.8 * fr ), uFlash );
          #ifdef K_EYES
            outgoingLight *= 1.0 + 0.12;
          #endif
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toon-' + o.kind;
  return m;
}

/** Viền mực kiểu anime: lật mặt trong, nới theo pháp tuyến, độ dày gần như không đổi theo khoảng cách. */
export function outlineMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0x1a1420, side: THREE.BackSide, fog: true });
  m.onBeforeCompile = (sh) => {
    link(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 color;')
      .replace('#include <project_vertex>', `
        vec3 on = normal;
        #ifdef USE_SKINNING
          mat4 sm = bindMatrixInverse * ( skinWeight.x * getBoneMatrix( skinIndex.x ) + skinWeight.y * getBoneMatrix( skinIndex.y ) + skinWeight.z * getBoneMatrix( skinIndex.z ) + skinWeight.w * getBoneMatrix( skinIndex.w ) ) * bindMatrix;
          on = ( sm * vec4( normal, 0.0 ) ).xyz;
        #endif
        #include <project_vertex>
        vec3 vn = normalize( normalMatrix * on );
        float ow = clamp( -mvPosition.z, 1.0, 9.0 ) * 0.0007 * step( 0.1, abs( color.r - 0.5 ) );
        mvPosition.xyz += vn * ow; mvPosition.z -= 0.002; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'toon-outline';
  return m;
}
