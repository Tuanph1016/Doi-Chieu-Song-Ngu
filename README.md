# Đối chiếu song ngữ cho MiniMax

Web app tĩnh để đọc hai bản văn, ghép chú thích và chèn sound tag theo cặp. Văn bản và dữ liệu phiên được xử lý trong trình duyệt. Mã nguồn gồm HTML, CSS và JavaScript thuần.

## Mở và chạy thử

Mở `index.html` bằng trình duyệt. Để dùng bộ nhớ và clipboard theo địa chỉ web ổn định, mở terminal tại thư mục này rồi chạy lệnh sau với Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Mở [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Để kiểm tra đường dẫn con, chạy lệnh ở thư mục cha và mở `http://127.0.0.1:8000/doi-chieu-minimax/`.

## Sử dụng

- **Đối chiếu hai bản.** Biểu tượng tím đánh dấu **Ngôn ngữ gốc**, biểu tượng xanh ngọc đánh dấu **Bản dịch**. Với văn bản dài, bạn có thể cuộn từng bảng độc lập. Rê chuột hoặc dùng phím `Tab` để chọn một thẻ note hay một đoạn tô vàng. Các đoạn tương ứng đang hiện trên màn hình sẽ sáng lên cùng nhau.
- **Đọc ở chế độ Full.** Bấm **Full** để tập trung vào hai bảng văn bản và mở rộng chiều ngang tối đa 1,5 lần. Bấm **Thoát Full** hoặc nhấn `Esc` để quay lại bố cục thường.
- **Dự án.** Bấm tiêu đề **Dự án** để mở hoặc thu gọn danh sách. Trên màn hình hẹp danh sách được thu gọn sẵn. Nhập tên, bấm **Tạo**, rồi bấm tên dự án để chuyển qua lại. Mỗi dự án lưu riêng văn bản, note, tag, chế độ hiển thị và chú thích đang soạn. Mở lại cùng liên kết GitHub Pages trong cùng trình duyệt để tiếp tục từ dự án mở gần nhất. Dữ liệu của phiên cũ được đưa vào **Dự án hiện tại** khi nâng cấp trên cùng địa chỉ.
- **Nhập văn bản.** Chọn **Dán** hoặc nhấn `Ctrl+V` trong bảng. Văn bản được chèn tại con trỏ, thay phần bôi đen hoặc nối vào cuối khi chưa đặt con trỏ. Nếu trình duyệt yêu cầu dán thủ công, dùng `Ctrl+V` ngay trong bảng đang sửa. Bạn cũng có thể kéo một tệp `.txt` UTF-8 vào từng bảng, bấm **Mở .txt** hoặc bấm **Văn bản mẫu** để thử.
- **Sửa trực tiếp.** Chọn **Sửa** để gõ và **Xong** để trở lại chế độ đọc. Thay đổi được tự lưu. Biểu tượng cục tẩy xóa hết nội dung trong bảng đó và hiển thị nút **Hoàn tác**.
- **Chọn hoặc xóa văn bản.** Bôi đen bằng chuột hoặc `Shift` cùng phím mũi tên. Dùng `Delete` hoặc `Backspace` để xóa đoạn đã chọn. Nút **Hoàn tác** khôi phục đoạn vừa xóa.
- **Ghép chú thích.** Bấm **Tạo chú thích**, rồi bôi đen đoạn cần ghép trong mỗi bảng. Đoạn bôi đen tự điền vào ô đang trống. Bấm **Xóa** trong một ô để chọn lại đoạn đó. Khi đủ hai đoạn, bấm **Thêm** cạnh **Hủy** để đưa cặp vào **Danh sách note**. Với note đã tạo, chọn **Sửa cặp đoạn** rồi bấm **Lưu** khi xong.
- **Gắn sound tag.** Bấm **Sound tag** để hiện con trỏ nhấp nháy và danh sách tag. Có thể đặt vị trí trong bảng **Ngôn ngữ gốc** trước hoặc sau khi mở danh sách. Chọn một mục để chèn ngay tại con trỏ hoặc sau đoạn đang bôi đen. Bấm tag trong văn bản để sửa hoặc xóa.
- **Xem nguyên văn.** Nút **Hiện văn bản gốc** trong từng bảng đưa bản đó về nguyên văn, kể cả khi sao chép. Bấm lại để xem chú thích và trở về cài đặt **Hiện sound tag** trước đó của bảng.
- **Quản lý note.** Số bên cạnh tiêu đề là tổng số thẻ trong **Danh sách note**. Chọn **Cuộn** để xem trong khung có thanh cuộn, hoặc **Phân trang** để xem 5 note mỗi trang. Menu **Cỡ thẻ** có **Rất nhỏ**, **Nhỏ**, **Vừa** và **Mặc định**. Chế độ hiển thị, cỡ thẻ và vị trí đang xem được lưu riêng cho từng dự án. Chọn **Sắp xếp** để đổi vị trí hoặc **Sửa cặp đoạn** để chọn lại. Mục **Chú thích đã bỏ khỏi danh sách** xuất hiện bên dưới các thẻ khi cần mở lại mục từng bị bỏ. Nút **Xóa chú thích** nằm trong chi tiết chú thích.
- **Sao lưu.** **Xuất JSON** lưu tất cả dự án, kể cả các dự án trong Thùng rác. **Nhập JSON** kiểm tra tệp và hỏi xác nhận trước khi thay thế cả danh sách dự án và Thùng rác. Bản sao lưu cũ chỉ chứa một phiên làm việc sẽ được nhập vào dự án đang mở hoặc tạo thành dự án mới nếu danh sách trống. Dùng JSON để chuyển dữ liệu khi đổi trình duyệt, thiết bị hoặc địa chỉ trang.

## Đổi tên, xóa và khôi phục dự án

- Bấm **bút chì** cạnh tên dự án để sửa ngay trên dòng đó. Bấm **Lưu** hoặc `Enter` để lưu, **Hủy** hoặc `Esc` để bỏ qua. Tên dự án dài tối đa 80 ký tự và không được trùng với dự án đang có.
- Bấm **biểu tượng thùng rác** để chuyển cả dự án vào **Thùng rác**. Bạn có thể bấm **Hoàn tác** ngay trên thông báo. Nếu xóa dự án đang mở, công cụ sẽ chuyển sang dự án bên cạnh. Khi không còn dự án nào, bạn có thể tạo mới hoặc khôi phục từ Thùng rác.
- Mở **Dự án → Thùng rác** và chọn **Khôi phục** để mở lại dự án cùng hai bản văn, note, sound tag và chú thích đang soạn. Nếu tên đã được dùng lại, công cụ thêm số vào cuối tên dự án được khôi phục.
- Thùng rác được lưu trong trình duyệt và không tự dọn theo thời gian. **Xóa vĩnh viễn** một mục hoặc **Dọn sạch thùng rác** đều cần xác nhận và không thể hoàn tác trong ứng dụng. Các tệp JSON đã xuất trước đó vẫn giữ nội dung tại thời điểm sao lưu.

## Bật GitHub Pages

1. Tạo hoặc mở repo GitHub có quyền cấu hình Pages. Đưa `index.html`, `styles.css`, `model.js`, `app.js` và `README.md` vào **thư mục gốc** của nhánh `main`. Nếu tải gói ZIP, giải nén và đưa các tệp lên repo.
2. Trong repo, vào **Settings → Pages**. Dưới **Build and deployment**, đặt **Source** thành **Deploy from a branch**.
3. Chọn **main** và **/(root)**, rồi bấm **Save**. Mở địa chỉ Pages hiện trong **Settings → Pages** sau khi lần triển khai đầu tiên hoàn tất.

[Hướng dẫn thiết lập nguồn xuất bản của GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
