# Thanh Vân Tiên Lộ

Game tu tiên 3D góc nhìn thứ ba, chạy thẳng trên trình duyệt điện thoại và PC. Three.js, TypeScript, Vite. Không có máy chủ: tiến độ lưu trong trình duyệt của từng máy.

## Chạy

    npm ci
    npm run dev        # mở trên máy; điện thoại cùng Wi-Fi dùng địa chỉ mạng Vite in ra
    npm run build      # kiểm tra kiểu rồi xuất ra dist/

## Điều khiển

| | Điện thoại | PC |
|---|---|---|
| Di chuyển | Cần trái | WASD |
| Xoay camera, thu phóng | Vuốt màn hình, chụm hai ngón | Chuột, con lăn |
| Đánh, kỹ năng | Cụm nút phải | Chuột trái, 1–5 |
| Né, nhảy | Nút quanh nút đánh | Shift, Space |
| Khóa mục tiêu, tọa thiền | Nút trên HUD | Tab, X |
| Tương tác | Nút hiện khi lại gần | F |
| Đan dược | Nút bình | Q, R |
| Bay và đánh trên không (Trúc Cơ đạp kiếm, Kết Đan tự bay, Nguyên Anh thuấn di) | Nút kiếm bay; nhảy để lên, né để xuống | Z |
| Truyền tống | Menu hoặc trận pháp | T |
| Menu | Nút menu | G, B, C, K, M, J, V |

Tay cầm chuẩn cũng dùng được.

## Mã nguồn

- `src/render`: shader nhân vật, sương mù, ánh sáng, hậu kỳ
- `src/char`: nhân vật, hoạt ảnh, vải và tóc, kiếm
- `src/world`: địa hình, kiến trúc, cây cỏ, nước, trời, bí cảnh; `region.ts` mô tả các vùng ngoài tông môn, `tower.ts` là Cửu Trùng Tháp
- `src/combat`: thực thể, hiệu ứng, từng kỹ năng, đòn nguyên tố của quái (`elements.ts`)
- `src/game`: dữ liệu cân bằng (`data.ts`), lưu trữ, người chơi, quái, NPC, vòng lặp
- `src/ui`: HUD và cửa sổ
- `tools`: script dựng nhân vật và texture từ nguồn gốc

Thêm cảnh giới, kỹ năng, vật phẩm, nhiệm vụ: bắt đầu từ `src/game/data.ts`. Thêm vùng đất: thêm một mục vào `REGIONS` trong `src/world/region.ts` (địa hình, bầu trời, quái, điểm thu thập, công trình). Vùng chỉ được dựng khi người chơi bước tới và được giải phóng khi sang vùng khác.

Nguyên tắc giao diện: [DESIGN.md](DESIGN.md). Nguồn tài nguyên: [CREDITS.md](CREDITS.md).

## Kiểm tra

    npx vite --port 5199 --host 127.0.0.1
    npm test                 # hoặc: node tests/run.mjs skills touch

Cần Google Chrome (đổi đường dẫn bằng biến `CHROME`). `skills` thử từng kỹ năng, `touch` thử đa điểm và xoay máy, `ui` soát bố cục 9 cỡ màn hình, `flow` chơi từ nhiệm vụ đầu tới Trúc Cơ, `world` chơi hết chương hai (hai vùng đất, hai trùm, mười tầng tháp, luyện chế, sao lưu), `perf` đếm lệnh vẽ và tam giác. Các bộ này chạy bằng kết xuất phần mềm nên **không đo được FPS thật**; bật "Hiện FPS" trong Cài đặt để đo trên máy của bạn.

## Đưa lên mạng

`.github/workflows/deploy.yml` tự build và đẩy lên GitHub Pages mỗi khi có commit vào `main`. Bật một lần tại Settings → Pages → Source: **GitHub Actions**.

## Vật phẩm, linh thú, cốt truyện

- `src/items/models.ts`: model 3D của từng món. Ảnh trong túi (`public/items.webp`) được chụp từ chính các model này. Thêm món mới thì thêm model rồi chạy `node tools/items/bake.mjs` (cần `npx vite --port 5199 --host 127.0.0.1`).
- `src/game/pets.ts`, `src/game/pet.ts`: sáu linh thú, chỉ số, model và chiêu.
- `src/game/story.ts`: dẫn truyện, sáu chương, vĩ thanh, cẩm nang.
- `src/game/folk.ts`: NPC của ba vùng.
- `node tests/items.mjs`: kiểm tra model, linh thú, truyện, nhiệm vụ phụ mới.
- `node tests/life.mjs`: đồ bày trên map không chặn NPC, lối đi, nhiệm vụ; đọc đủ 18 dấu tích; chim đậu rồi bay. `node tests/gallery.mjs main` chụp gần từng góc cảnh.
- `node tests/gear.mjs`: tạo hình, trang bị, chế tạo, thần thông pháp bảo. `node tests/film.mjs hongLien` quay từng khung một chiêu.
