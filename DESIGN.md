# Nguyên tắc giao diện

Hướng chung: đêm huyền ảo. Nền mực đen `--ink`, vàng `--gold` cho hành động chính và tiêu đề, ngọc `--jade` cho tu luyện, xanh cho linh lực, đỏ cho sinh lực và sát khí. Tiêu đề Cormorant Garamond, chữ thường Be Vietnam Pro.

## Điện thoại trước

- Bốn bố cục riêng qua `body[data-lay]`: portrait, landscape, tablet, desktop. Không thu nhỏ bản PC.
- Nút chạm tối thiểu 44 px; nút chiến đấu nằm trong tầm ngón cái, nút đánh lớn nhất.
- Mỗi ngón có `pointerId` riêng: đi, xoay camera và tung chiêu cùng lúc.
- Mọi mép HUD cộng `safe-area-inset`; người chơi chỉnh được vị trí và cỡ HUD, lưu riêng dọc và ngang.
- Chiều dọc: menu chiếm toàn màn hình. Chiều ngang: có cột mục bên trái.

## HUD

- Giữa màn hình để trống cho trận đấu. Thông báo tối đa 3 dòng, tự tan.
- Màu không phải tín hiệu duy nhất: hồi chiêu có số, độ hiếm có tên, đòn sắp tới có vòng cảnh báo.
- Nút không dùng được phải nói lý do.

## Hiệu năng

- Chỉ ghi DOM khi giá trị đổi; hoạt ảnh bằng `transform` và `opacity`; không `backdrop-filter`.
- Menu phủ kín thì ngừng vẽ thế giới.
- Chi tiết 3D: giảm phần không ai thấy (mái đèn nhỏ, mặt khuất, vật ở xa) trước khi giảm phần thấy được.
