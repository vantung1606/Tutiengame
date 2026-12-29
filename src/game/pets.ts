import type { Stats } from './data';
type C3 = readonly [number, number, number];
/** Linh thú: mỗi con một model, một chỉ số cộng thêm và một chiêu riêng */
export interface PetDef { id: string; name: string; sub: string; rare: 0 | 1 | 2 | 3 | 4; desc: string; how: string; st: Stats; skill: string; cd: number; air: number; food: [string, number]; c: C3 }
export const PETS: Record<string, PetDef> = {
  bachLang: { id: 'bachLang', name: 'Tiểu Bạch Lang', sub: 'Sói con lạc bầy', rare: 1, desc: 'Nhặt được ở bìa U Trúc Lâm, chân trước còn dính bẫy. Nó không sủa, chỉ đi theo.', how: 'Nhiệm vụ Sói Con Lạc Bầy của Bạch Linh', st: { atk: 8, crit: 2 }, skill: 'Vồ mục tiêu gần nhất, gây 90% công kích', cd: 5, air: 0, food: ['langNha', 2], c: [0.6, 0.9, 1.1] },
  linhHo: { id: 'linhHo', name: 'Tam Vĩ Linh Hồ', sub: 'Hồ ly ba đuôi', rare: 2, desc: 'Thích đậu phụ và người biết giữ lời. Đuôi thứ tư sắp mọc.', how: 'Mua ở chỗ Bạch Linh', st: { mp: 60, qi: 12 }, skill: 'Hồ hỏa mê hoặc, làm chậm và gây 70% công kích quanh mục tiêu', cd: 7, air: 0, food: ['lanhThao', 4], c: [2.0, 0.7, 0.2] },
  huyenQuy: { id: 'huyenQuy', name: 'Huyền Thủy Quy', sub: 'Rùa đội mai ngọc', rare: 2, desc: 'Đã sống qua bốn đời tông chủ. Hỏi gì cũng gật.', how: 'Vượt tầng 5 Cửu Trùng Tháp', st: { hp: 220, def: 20 }, skill: 'Dựng khiên nước, giảm 30% sát thương trong 4 giây khi chủ nhân dưới 70% máu', cd: 16, air: 0.35, food: ['hanTinh', 2], c: [0.2, 0.9, 0.8] },
  tienHac: { id: 'tienHac', name: 'Tuyết Vũ Tiên Hạc', sub: 'Hạc của Hàn Nguyệt Cung', rare: 3, desc: 'Con hạc cuối cùng của Hàn Nguyệt Cung. Đêm nào cũng quay đầu về phương bắc.', how: 'Nhiệm vụ Hàn Nguyệt Cung Chủ', st: { regen: 6, spd: 6, mp: 120 }, skill: 'Vỗ cánh thả linh vũ, hồi 7% sinh lực và linh lực', cd: 14, air: 1.5, food: ['tuyetLien', 1], c: [0.7, 1.1, 1.3] },
  hoaTuoc: { id: 'hoaTuoc', name: 'Xích Linh Hỏa Tước', sub: 'Chim lửa nở từ lò cũ', rare: 3, desc: 'Nở ra từ đống tro ngày Phần Thiên Lô đỏ lửa trở lại.', how: 'Nhiệm vụ Viêm Ma Tỉnh Giấc', st: { atk: 55, crit: 6 }, skill: 'Lao xuống như sao băng, nổ 180% công kích và thiêu đốt', cd: 8, air: 1.6, food: ['diemHoa', 1], c: [2.2, 0.6, 0.08] },
  thanhLong: { id: 'thanhLong', name: 'Thanh Long', sub: 'Rồng xanh trấn tháp', rare: 4, desc: 'Nằm cuộn trên tầng hai mươi suốt tám trăm năm. Nó không nhận chủ, nó chỉ đồng ý đi cùng.', how: 'Vượt tầng 20 Cửu Trùng Tháp', st: { atk: 80, hp: 500, qi: 20 }, skill: 'Gọi ba tia sét xuống kẻ địch, mỗi tia 110% công kích', cd: 9, air: 1.9, food: ['hoaTinh', 2], c: [0.3, 1.1, 1.4] },
};
export const petK = (lv: number) => 1 + (lv - 1) * 0.15; export const PET_MAX = 10;
export const petFood = (id: string, lv: number): [string, number] => [PETS[id].food[0], PETS[id].food[1] + Math.floor(lv * 0.8)];
