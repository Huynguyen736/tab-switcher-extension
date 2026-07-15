# Tab Edge Switcher 1.1

Extension Chrome Manifest V3 dành cho chế độ toàn màn hình F11.

## Tính năng

- Chỉ hoạt động khi cửa sổ Chrome có trạng thái **fullscreen (F11)**; tự tắt khi thoát F11.
- Rê chuột vào vùng **2 px ở mép trên** để mở bảng tab ngay lập tức.
- Tự cuộn đến tab hiện tại và làm nổi bật bằng nền, viền và nhãn **Đang mở**.
- Chiều cao bảng được khóa sau khi mở, nên danh sách không co lại khi lọc tìm kiếm.
- Khi nhập từ khóa, mục cuối danh sách là **Tìm trên Google** và mở kết quả trong tab mới.
- Bấm vùng **3 px ở cạnh trái** để chuyển sang tab bên trái.
- Bấm vùng **3 px ở cạnh phải** để chuyển sang tab bên phải.
- Tìm kiếm theo tiêu đề hoặc địa chỉ trang.
- Click để chuyển tab; nút `×` để đóng tab.
- Dùng phím mũi tên lên/xuống, Enter và Escape.
- Có thể mở bằng biểu tượng extension hoặc `Ctrl + Shift + Space`, nhưng chỉ khi đang ở F11.

## Cài đặt hoặc cập nhật

1. Giải nén file ZIP.
2. Mở `chrome://extensions`.
3. Bật **Developer mode**.
4. Nếu đã cài bản cũ, bấm **Remove** hoặc chọn **Load unpacked** lại từ thư mục mới.
5. Chọn thư mục `tab-edge-switcher`.
6. Tải lại các website đang mở.
7. Nhấn F11, sau đó thử rê chuột sát mép trên hoặc bấm sát hai cạnh màn hình.

## Lưu ý

Chrome không cho content script chạy trên một số trang nội bộ như `chrome://...`, Chrome Web Store, trang New Tab mặc định và một số trình xem tích hợp. Các vùng kích hoạt sẽ không xuất hiện trực tiếp trên những trang này.

- Khi trang có scrollbar dọc, vùng chuyển tab bên phải tự dịch vào mép trong của scrollbar.
