// Sinh chỉ mục LOD1/LOD2 cho từng mesh nhân vật: node lod.mjs <thư mục models>
import fs from 'node:fs'; import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready;
const dir = process.argv[2];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.glb'))) {
  const b = fs.readFileSync(dir + '/' + f), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), out = [], meta = {}; let o = 0;
  const acc = (i, T) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]; const s = new Uint8Array(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)); return new T(s.buffer, 0, a.count * c); };
  if (!j.skins) continue;
  for (const m of j.meshes) {
    const p = m.primitives[0], ix = new Uint32Array(acc(p.indices, j.accessors[p.indices].componentType === 5125 ? Uint32Array : Uint16Array)), P = new Float32Array(acc(p.attributes.POSITION, Float32Array)), U = acc(p.attributes.TEXCOORD_0, Float32Array), N = acc(p.attributes.NORMAL, Float32Array);
    const at = new Float32Array(P.length / 3 * 5); for (let i = 0; i < P.length / 3; i++) at.set([U[i * 2], U[i * 2 + 1], N[i * 3] * .3, N[i * 3 + 1] * .3, N[i * 3 + 2] * .3], i * 5);
    meta[m.name] = [];
    for (const [r, e] of m.name === 'eyes' ? [[.6, .01], [.3, .03]] : [[.42, .02], [.14, .08]]) {
      const [q] = S.simplifyWithAttributes(ix, P, 3, at, 5, [.5, .5, .5, .5, .5], null, Math.floor(ix.length * r / 3) * 3, e, ['Permissive', 'Prune'].filter((x) => x !== 'Permissive'));
      const u = new Uint16Array(q); meta[m.name].push([o, u.length]); out.push(Buffer.from(u.buffer)); o += u.length;
    }
  }
  fs.writeFileSync(dir + '/' + f.replace('.glb', '.lod.json'), JSON.stringify(meta)); fs.writeFileSync(dir + '/' + f.replace('.glb', '.lod.bin'), Buffer.concat(out));
  console.log(f, Object.entries(meta).map(([k, v]) => k + ':' + v.map((x) => x[1] / 3).join('/')).join(' '));
}
