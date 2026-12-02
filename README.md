# PhoneStore

Cửa hàng điện thoại và phụ kiện dùng Next.js, FastAPI và PostgreSQL. Khách có thể lọc theo hãng, danh mục và giá, so sánh thông số, lưu yêu thích, chọn đúng SKU, áp mã giảm giá, thanh toán COD hoặc VietQR và theo dõi đơn hàng. Ma trận tương thích chọn phụ kiện còn hàng cho từng thiết bị. Bộ gợi ý cá nhân hóa dùng Time-Decay, TF-IDF và TruncatedSVD.

## Chạy trên máy

```sh
docker compose up --build -d
```

- Cửa hàng ở [http://localhost:3000](http://localhost:3000).
- Giỏ hàng ở [http://localhost:3000/gio-hang](http://localhost:3000/gio-hang).
- Quản trị ở [http://localhost:3000/admin](http://localhost:3000/admin).
- Tổng quan kinh doanh ở [http://localhost:3000/admin/kinh-doanh](http://localhost:3000/admin/kinh-doanh).
- Tài liệu API ở [http://localhost:8000/docs](http://localhost:8000/docs).

Compose mặc định phục vụ trên loopback. Khi PostgreSQL khởi tạo volume mới, các file trong `database/` tạo schema và nạp danh mục mẫu. Giỏ hàng và danh sách yêu thích được lưu trong trình duyệt. Tài khoản, đơn hàng, tồn kho và ma trận tương thích được lưu trong PostgreSQL.

### Tài khoản mẫu tại máy

Khi `ENABLE_DEMO_ACCOUNTS=true`, cơ sở dữ liệu mẫu có tài khoản quản trị `admin@phonestore.vn` và tài khoản khách `khachhang_iphone@gmail.com`. Mật khẩu mẫu là `123456`. Tài khoản quản trị mẫu của bản cài đặt này nằm trong `matkhau.txt` ở thư mục dự án. Khách cũng có thể tự đăng ký bằng mật khẩu từ 8 ký tự. JWT có hạn 8 giờ, và khi `JWT_SECRET` trống, backend tạo khóa tạm lúc khởi động.

Nút **Dùng tài khoản khách mẫu** trong hộp đăng nhập chỉ xuất hiện khi tài khoản mẫu được bật và còn hoạt động. Với tài khoản riêng, dùng đúng địa chỉ email đã đăng ký, gồm cả dấu chấm trong tên miền. Họ tên, điện thoại và địa chỉ nhận hàng mặc định được đọc lại từ PostgreSQL khi đăng nhập.

Đơn COD đi qua **Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn tất**. Khách có thể hủy khi đang chờ xác nhận. Quản trị có thể hủy đơn đang xử lý. Hủy thành công hoàn lại tồn kho. Khi đơn hoàn tất, hệ thống ghi nhận sự kiện mua và đồng bộ thiết bị của khách nếu đơn có điện thoại.

### Giảm giá và thanh toán VietQR

Mã `PHONE5` giảm 5% cho đơn từ 1.000.000 ₫, tối đa 300.000 ₫. Máy chủ tính lại giá, số lượng và mức giảm trước khi lưu đơn. Hồ sơ khách lưu họ tên, số điện thoại và địa chỉ nhận hàng mặc định trong PostgreSQL.

Để nhận tiền qua VietQR, điền ba giá trị sau vào `.env` của máy chủ rồi chạy `docker compose up -d backend`:

- `VIETQR_BANK_BIN` là mã BIN sáu chữ số của ngân hàng nhận.
- `VIETQR_ACCOUNT_NUMBER` là số tài khoản nhận tiền của cửa hàng.
- `VIETQR_ACCOUNT_NAME` là tên người nhận hiển thị cho khách kiểm tra.

Mã QR được tạo tại máy chủ từ số tiền của đơn sau giảm giá và mã đơn. Trong trang quản trị, mở **Đơn hàng → Đối soát VietQR** và đối chiếu người nhận, số tiền, mã đơn với sao kê, rồi nhập mã giao dịch ngân hàng để xác nhận. Luồng hiện dùng đối soát thủ công. [Dịch vụ VietQR của NAPAS](https://napas.com.vn/dich-vu-chuyen-tien-nhanh-napas-247)

### Nội dung sản phẩm

Vào **Quản trị → Quản lý Sản phẩm & Kho → Sửa** và chọn SKU cần chỉnh. Trong **Thư viện ảnh phiên bản**, thêm URL HTTPS và chú thích cho tối đa 6 ảnh. Dùng các nút mũi tên để đổi thứ tự. Ảnh đầu tiên là ảnh bìa. Lưu thay đổi trước khi chỉnh phiên bản khác.

Mỗi mô tả hỗ trợ phụ đề bằng dòng bắt đầu với `## `. Các mẫu có bảng cấu hình theo nhóm và liên kết nguồn thông số. Ảnh sử dụng liên kết trực tiếp của các hãng và nhà bán lẻ. Số ảnh phụ thuộc vào tư liệu của từng phiên bản.

Migration danh mục tháng 12/2026 thêm 58 điện thoại và 42 phụ kiện, bao gồm các mẫu mới xuất hiện trên banner. Giá nhập ban đầu là giá tham khảo, tồn kho khởi tạo bằng 0. Vào **Quản lý Sản phẩm & Kho → Sửa** để xác nhận giá và nhập số lượng thực tế trước khi mở bán. Sản phẩm, giá, tồn và ảnh đã có được giữ nguyên khi cập nhật.

### Kinh doanh và tồn kho

Trong **Tổng quan kinh doanh**, chọn khoảng ngày để xem số đơn đặt, số đơn hoàn tất, số sản phẩm đã bán và doanh thu sau giảm giá. Doanh thu được tính theo ngày hoàn tất ở múi giờ Việt Nam. Với đơn cũ thiếu ngày hoàn tất, báo cáo dùng thời điểm ghi nhận tiền COD nếu có, sau đó dùng ngày tạo đơn.

Dùng **Ghi khoản chi vận hành** để nhập ngày, nội dung, nhóm chi và số tiền như giá vốn, vận chuyển, nhân sự, mặt bằng, marketing và phí nền tảng. Chênh lệch thu–chi sử dụng các khoản chi đã nhập.

PostgreSQL khóa các SKU trong giao dịch đặt hàng, kiểm tra lại số lượng, rồi lưu đơn và trừ tồn cùng lúc. Với SKU cuối cùng, một yêu cầu thành công và yêu cầu còn lại nhận thông báo hết hàng. Hủy đơn đủ điều kiện hoàn tồn một lần. Mở **Sản phẩm & Kho → Lịch sử kho và phiên đặt hàng** để xem số lượng trước/sau và kết quả các yêu cầu đã gửi kể từ khi cập nhật.

### Kiểm thử

Chạy với dữ liệu mẫu trong cơ sở dữ liệu kiểm thử riêng. Script tạo tài khoản, đơn hàng, SKU và khoản chi kiểm thử.

```sh
API_URL=http://127.0.0.1:8000 ./scripts/run_e2e_tests.sh
```

Các ca bao phủ phân quyền, hồ sơ, bộ lọc và phụ kiện, quản lý bộ ảnh, tính giá và đặt đơn, hai khách tranh SKU cuối cùng, nhật ký kho, hoàn tồn, và tổng hợp doanh thu cùng chi phí. Khi có cấu hình thử, script kiểm tra cả đối soát VietQR. Lệnh `python3 scripts/generate_tokens.py EMAIL` lấy token kiểm thử qua API đăng nhập và nhắc nhập mật khẩu.

### Vận hành ngoài máy phát triển

Đặt `ENABLE_DEMO_ACCOUNTS=false` và `JWT_SECRET` đủ mạnh, cấp tài khoản quản trị riêng, cấu hình HTTPS và bảo vệ kết nối PostgreSQL. Nạp danh mục, giá, tồn kho và ảnh sản phẩm của cửa hàng. Tiến độ giao hàng được quản trị cập nhật theo trạng thái đơn.
