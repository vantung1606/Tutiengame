import { clamp, fbm, lerp, noise2, smooth } from '../core/math';
/** Bố cục Thanh Vân Sơn (mét). x: đông+, z: nam+. Mọi hệ thống đều đọc vị trí từ đây. */
export const SIZE = 300, HALF = 150;
export const P = {
  spawn: [0, 126], gate: [0, 104], plaza: [0, 28], stele: [0, 44], burner: [0, 24], board: [-15, 40], hall: [0, -46],
  training: [66, 26], stage: [76, 22], bamboo: [-92, 22], altar: [-58, -50], portal: [0, -106], lake: [84, -58], fall: [95, -84], cave: [62, -112], caveIn: [62, -88],
  medicine: [-25, 14], weapon: [25, 14], dorm1: [-40, 62], dorm2: [42, 64],
} as const satisfies Record<string, readonly [number, number]>;
export const WATER_Y = 4.0;

const box = (x: number, z: number, cx: number, cz: number, hx: number, hz: number) => { const dx = Math.abs(x - cx) - hx, dz = Math.abs(z - cz) - hz; return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); };
const circ = (x: number, z: number, cx: number, cz: number, r: number) => Math.hypot(x - cx, z - cz) - r;
/** đường: điểm [x,z,y], trả khoảng cách và cao độ nội suy */
type Road = { p: [number, number, number][]; w: number; f: number; pave?: number };
export const ROADS: Road[] = [
  { p: [[0, 150, 0], [0, 90, 0]], w: 5.5, f: 7, pave: 1 },
  { p: [[0, 89, 0], [0, 61, 7]], w: 5.2, f: 7, pave: 1 },
  { p: [[0, -3, 7], [0, -23, 12]], w: 5.2, f: 6, pave: 1 },
  { p: [[30, 26, 7], [44, 26, 7]], w: 4, f: 5, pave: 1 },
  { p: [[-30, 26, 7], [-44, 25, 6.8], [-58, 20, 6.4], [-76, 24, 6], [-92, 14, 6], [-108, 30, 6.4]], w: 2.4, f: 6 },
  { p: [[68, 6, 7], [70, -10, 6.4], [72, -26, 5.2], [64, -40, 5], [58, -58, 5], [61, -76, 5], [62, -90, 5]], w: 2.6, f: 6 },
  { p: [[-22, -42, 12], [-34, -43, 13.6], [-47, -48, 17]], w: 2.6, f: 5, pave: 1 },
  { p: [[0, -62, 12], [3, -74, 14.4], [0, -92, 18]], w: 3.2, f: 5, pave: 1 },
  { p: [[-20, -56, 12], [-9, -64, 12.2], [0, -66, 12.6]], w: 2.4, f: 4, pave: 1 },
];
function road(r: Road, x: number, z: number): [number, number] {
  let bd = 1e9, bh = 0; for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; bh = lerp(a[2], b[2], t); } } return [bd, bh];
}
export function heightRaw(x: number, z: number): number {
  const n = fbm(x * 0.018 + 40, z * 0.018 + 12, 4), n2 = fbm(x * 0.07, z * 0.07 + 90, 3);
  let h = 5 + (n - 0.42) * 26 + (n2 - 0.5) * 2.2; h = Math.max(h, 1.5);
  // núi vành đai
  const south = smooth(26, 60, Math.abs(x)) + (z < 60 ? 1 : 0), d = Math.max(Math.abs(x), Math.abs(z) + (z > 0 ? -4 : 0));
  const ridge = 1 - Math.abs(fbm(x * 0.03 + 5, z * 0.03, 4) * 2 - 1); h += smooth(108, 150, d) * (22 + ridge * 40) * clamp(south, 0, 1);
  // vách bắc và đông bắc
  h += smooth(-84, -104, z) * (13 + ridge * 16) * (1 - smooth(20, 6, Math.abs(x)) * 0.3); h += smooth(40, 24, Math.hypot(x - 96, (z + 100) * 1.0)) * 16;
  const put = (sd: number, y: number, f: number) => { const w = 1 - smooth(0, f, sd); h = lerp(h, y, w); };
  put(circ(x, z, -92, 22, 38), 6 + (n2 - 0.5) * 2.6, 18);
  put(box(x, z, 0, 112, 15, 24), 0, 13);
  put(box(x, z, 0, 28, 31, 32), 7, 9); put(box(x, z, 66, 26, 24, 21), 7, 8); put(box(x, z, 0, -42, 23, 19), 12, 8);
  put(circ(x, z, -58, -50, 11), 17, 9); put(circ(x, z, 0, -106, 14), 18, 6);
  // hồ + bờ
  put(circ(x, z, 80, -54, 27), 5 + (n2 - 0.5), 9); { const s = circ(x, z, 84, -57, 17 + Math.sin(Math.atan2(z + 57, x - 84) * 3) * 2.5); h = lerp(h, 1.6, 1 - smooth(-5, 2.2, s)); }
  for (const r of ROADS) { const [dd, y] = road(r, x, z); put(dd - r.w, y, r.f); }
  put(circ(x, z, 40, 62, 9), 6.8, 6); put(circ(x, z, -40, 60, 9), 6.8, 6);
  // hang: rãnh cắt vào vách
  put(box(x, z, 62, -90, 3.6, 8), 5, 2.4); put(circ(x, z, 62, -112, 14), 5 + (n2 - 0.5) * 0.8, 3);
  return h;
}
/** trọng số nền: [cỏ, đất, đá, sân lát] */
export function splatRaw(x: number, z: number, slope: number): [number, number, number, number] {
  let pave = 0, dirt = 0; const e = (noise2(x * 0.7, z * 0.7) - 0.5) * 1.6;
  const mx = (sd: number) => { pave = Math.max(pave, 1 - smooth(-0.3, 0.7, sd + e * 0.35)); };
  mx(box(x, z, 0, 28, 30, 31)); mx(box(x, z, 66, 26, 22, 19)); mx(box(x, z, 0, -42, 22, 18)); mx(circ(x, z, -58, -50, 10)); mx(circ(x, z, 0, -106, 12)); mx(box(x, z, 0, 106, 9, 9));
  for (const r of ROADS) { const [d] = road(r, x, z); if (r.pave) mx(d - r.w + 0.8); else dirt = Math.max(dirt, 1 - smooth(-1, 1.6, d - r.w + 0.6 + e)); }
  dirt = Math.max(dirt, 1 - smooth(-3, 2, circ(x, z, 62, -112, 14)), (1 - smooth(16, 21, Math.hypot(x - 84, z + 57))) * 0.95, smooth(0.62, 0.78, fbm(x * 0.05 + 3, z * 0.05, 3)) * 0.7);
  if (Math.hypot(x + 92, z - 22) < 46) dirt = Math.max(dirt, 0.35 + e * 0.3);
  const rock = smooth(0.62, 0.95, slope + e * 0.08) * (1 - pave * 0.6); pave *= 1 - rock; dirt *= (1 - pave) * (1 - rock); return [Math.max(0, 1 - pave - rock - dirt), dirt, rock, pave];
}
export const ZONES: { id: string; name: string; sub: string; test: (x: number, z: number) => boolean; qi: number }[] = [
  { id: 'altar', name: 'Tụ Linh Đài', sub: 'Linh khí nồng đậm', test: (x, z) => circ(x, z, -58, -50, 14) < 0, qi: 2.2 },
  { id: 'portal', name: 'Bí Cảnh Môn', sub: 'Không gian bất ổn', test: (x, z) => circ(x, z, 0, -106, 18) < 0, qi: 1.3 },
  { id: 'cave', name: 'Hàn Linh Động', sub: 'U hồn lảng vảng', test: (x, z) => z < -86 && x > 42 && x < 84, qi: 1.8 },
  { id: 'lake', name: 'Lạc Vân Bộc', sub: 'Thủy linh hội tụ', test: (x, z) => circ(x, z, 80, -56, 32) < 0, qi: 1.5 },
  { id: 'hall', name: 'Thanh Vân Điện', sub: 'Trưởng lão tọa trấn', test: (x, z) => box(x, z, 0, -42, 26, 21) < 0, qi: 1.2 },
  { id: 'training', name: 'Diễn Võ Trường', sub: 'Nơi đệ tử luyện công', test: (x, z) => box(x, z, 66, 26, 26, 22) < 0, qi: 1 },
  { id: 'bamboo', name: 'U Trúc Lâm', sub: 'Yêu lang ẩn hiện', test: (x, z) => circ(x, z, -92, 22, 48) < 0, qi: 1.1 },
  { id: 'plaza', name: 'Ngoại Môn Quảng Trường', sub: 'Thanh Vân Tông', test: (x, z) => box(x, z, 0, 28, 33, 34) < 0, qi: 1 },
  { id: 'gate', name: 'Sơn Môn', sub: 'Thanh Vân Sơn', test: (x, z) => z > 88 && Math.abs(x) < 24, qi: 0.8 },
];
