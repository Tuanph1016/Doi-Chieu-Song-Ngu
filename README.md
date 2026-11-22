# Đối chiếu song ngữ cho MiniMax

Web app tĩnh để đọc hai bản văn, ghép chú thích và chèn sound tag theo cặp. Văn bản và dữ liệu phiên được xử lý trong trình duyệt. Mã nguồn gồm HTML, CSS và JavaScript thuần.

## Mở và chạy thử

Mở `index.html` bằng trình duyệt. Để dùng bộ nhớ và clipboard theo địa chỉ web ổn định, mở terminal tại thư mục này rồi chạy lệnh sau với Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Mở [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Để kiểm tra đường dẫn con, chạy lệnh ở thư mục cha và mở `http://127.0.0.1:8000/doi-chieu-minimax/`.

## Sử dụng

- **Đọc ở chế độ Full.** Bấm **Full** để tập trung vào hai bảng văn bản và mở rộng chiều ngang tối đa 1,5 lần. Bấm **Thoát Full** hoặc nhấn `Esc` để quay lại bố cục thường.
- **Dự án.** Nhập tên trong bảng **Dự án**, bấm **Tạo**, rồi bấm tên dự án để chuyển qua lại. Mỗi dự án lưu riêng văn bản, note, tag, chế độ hiển thị và chú thích đang soạn. Mở lại cùng liên kết GitHub Pages trong cùng trình duyệt để tiếp tục từ dự án mở gần nhất. Dữ liệu của phiên cũ được đưa vào **Dự án hiện tại** khi nâng cấp trên cùng địa chỉ.
- **Nhập và sửa hai bản.** Chọn **Dán** hoặc nhấn `Ctrl+V` trong bảng. Văn bản được chèn tại con trỏ, thay phần bôi đen hoặc nối vào cuối khi chưa đặt con trỏ. Nếu trình duyệt yêu cầu dán thủ công, dùng `Ctrl+V` ngay trong bảng đang sửa. Chọn **Sửa** để gõ trực tiếp và **Xong** để trở lại chế độ đọc. Thay đổi được tự lưu. Biểu tượng cục tẩy xóa hết nội dung trong bảng đó và hiển thị nút **Hoàn tác**. Dùng **Mở .txt** để đọc tệp UTF-8 hoặc **Dùng văn bản mẫu** để thử.
- **Chọn hoặc xóa văn bản.** Bôi đen bằng chuột hoặc `Shift` cùng phím mũi tên. Dùng `Delete` hoặc `Backspace` để xóa đoạn đã chọn. Nút **Hoàn tác** khôi phục đoạn vừa xóa.
- **Ghép chú thích.** Bấm **Tạo chú thích**, rồi bôi đen đoạn cần ghép trong mỗi bảng. Đoạn bôi đen tự điền vào ô đang trống. Bấm **Xóa** trong một ô để chọn lại đoạn đó. Khi đủ hai đoạn, bấm **Thêm** cạnh **Hủy** để đưa cặp vào **Danh sách note**. Với note đã tạo, chọn **Sửa cặp đoạn** rồi bấm **Lưu** khi xong.
- **Gắn sound tag.** Bấm **Sound tag** để hiện con trỏ nhấp nháy và danh sách tag. Có thể đặt vị trí trong bảng **Ngôn ngữ gốc** trước hoặc sau khi mở danh sách. Chọn một mục để chèn ngay tại con trỏ hoặc sau đoạn đang bôi đen. Bấm tag trong văn bản để sửa hoặc xóa.
- **Xem nguyên văn.** Nút **Hiện văn bản gốc** trong từng bảng đưa bản đó về nguyên văn, kể cả khi sao chép. Bấm lại để xem chú thích và trở về cài đặt **Hiện sound tag** trước đó của bảng.
- **Quản lý note.** Số bên cạnh tiêu đề là tổng số thẻ trong **Danh sách note**. Chọn **Cuộn** để xem trong khung có thanh cuộn, hoặc **Phân trang** để xem 5 note mỗi trang. Menu **Cỡ thẻ** có **Rất nhỏ**, **Nhỏ**, **Vừa** và **Mặc định**. Chế độ hiển thị, cỡ thẻ và vị trí đang xem được lưu riêng cho từng dự án. Chọn **Sắp xếp** để đổi vị trí hoặc **Sửa cặp đoạn** để chọn lại. Mục **Chú thích đã bỏ khỏi danh sách** xuất hiện bên dưới các thẻ khi cần mở lại mục từng bị bỏ. Nút **Xóa chú thích** nằm trong chi tiết chú thích.
- **Sao lưu.** **Xuất JSON** lưu toàn bộ dự án. **Nhập JSON** kiểm tra bản sao lưu trước khi khôi phục. Tệp JSON của bản cũ được nhập vào dự án đang mở. Dùng JSON để chuyển dữ liệu khi đổi trình duyệt, thiết bị hoặc địa chỉ trang.

## Bật GitHub Pages

1. Tạo hoặc mở repo GitHub có quyền cấu hình Pages. Đưa `index.html`, `styles.css`, `model.js`, `app.js` và `README.md` vào **thư mục gốc** của nhánh `main`. Nếu tải gói ZIP, giải nén và đưa các tệp lên repo.
2. Trong repo, vào **Settings → Pages**. Dưới **Build and deployment**, đặt **Source** thành **Deploy from a branch**.
3. Chọn **main** và **/(root)**, rồi bấm **Save**. Mở địa chỉ Pages hiện trong **Settings → Pages** sau khi lần triển khai đầu tiên hoàn tất.

[Hướng dẫn thiết lập nguồn xuất bản của GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
