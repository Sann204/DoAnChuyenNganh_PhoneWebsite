#!/usr/bin/env bash
set -euo pipefail

python3 - <<'PY'
import base64
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from decimal import Decimal
from io import BytesIO
from threading import Barrier
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4
from xml.etree import ElementTree
from zipfile import ZipFile
from zoneinfo import ZoneInfo

API = os.environ.get("API_URL", "http://127.0.0.1:8000").rstrip("/") + "/api/v1"


def request(method, path, expected=200, *, token=None, data=None, key=None, authorization=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if authorization:
        headers["Authorization"] = authorization
    if data is not None:
        headers["Content-Type"] = "application/json"
    if key:
        headers["Idempotency-Key"] = key
    req = Request(API + path, json.dumps(data).encode() if data is not None else None, headers, method=method)
    try:
        response = urlopen(req, timeout=20)
    except HTTPError as error:
        response = error
    with response:
        payload = response.read()
        valid_statuses = expected if isinstance(expected, tuple) else (expected,)
        assert response.status in valid_statuses, (method, path, response.status, expected, payload.decode()[:300])
        return json.loads(payload)


def login(email, password):
    return request("POST", "/auth/login", data={"email": email, "password": password})["access_token"]


def stock(product_id, variant_id):
    variants = request("GET", f"/products/{product_id}")["variants"]
    return next(variant["stock_quantity"] for variant in variants if variant["id"] == variant_id)


admin = login(os.environ.get("ADMIN_EMAIL", "admin@phonestore.vn"), os.environ.get("ADMIN_PASSWORD", "123456"))
ios = login("khachhang_iphone@gmail.com", "123456")
request("POST", "/auth/login", 422, data={"email": "khachhang@gmailcom", "password": "123456"})
demo_email = request("GET", "/auth/options")["demo_customer_email"]
assert demo_email == "khachhang_iphone@gmail.com"
demo_user = request("POST", "/auth/demo", data={})
assert demo_user["user"]["email"] == demo_email and demo_user["user"]["role"] == "USER"
assert request("GET", "/auth/me", token=demo_user["access_token"])["id"] == demo_user["user"]["id"]
request("GET", "/admin/dashboard/metrics", 403, token=ios)
request("GET", "/admin/dashboard/metrics", token=admin)
request("GET", "/orders/me", 401)
print("PASS · Đăng nhập và phân quyền")

listing = request("GET", "/products?product_type=PHONE&limit=1&min_price=10000000")
assert listing["count"] == 1 and listing["total"] >= 1
page_two = request("GET", "/products?product_type=PHONE&limit=1&offset=1&min_price=10000000")
assert listing["items"][0]["id"] != page_two["items"][0]["id"]
iphone = request("GET", "/products/1")
compat = {item["id"] for item in iphone["compatible_accessories"]}
assert compat and all(item["default_variant_id"] for item in iphone["compatible_accessories"])
rec = request("GET", "/recommendations/me?top_k=5&refresh=true", token=ios)
assert rec["shopping_context"] == "CROSS_SELL_ACCESSORY", rec
assert rec["recommendations"] and all(item["product_id"] in compat for item in rec["recommendations"])
assert request("GET", "/recommendations/me?top_k=1", token=ios)["recommendations"] == rec["recommendations"][:1]
print("PASS · Bộ lọc, phân trang và gợi ý phụ kiện tương thích")

featured_products = request("GET", "/catalog/featured")["items"]
assert len(featured_products) == 6
assert featured_products[0]["name"] == "iPhone 18 Pro Max"
assert all(item["image_url"].startswith("https://") and item["featured_summary"] for item in featured_products)
assert all(item["stock_quantity"] == 0 and item["reference_listing"] for item in featured_products)
featured_detail = request("GET", f"/products/{featured_products[0]['id']}")
assert len(featured_detail["variants"][0]["gallery_images"]) >= 5
assert len(featured_detail["product"]["spec_groups"]) >= 4
assert request("GET", "/products?limit=1")["total"] >= 112
print("PASS · Danh mục 2026, banner và giá tham khảo")

session = f"test_{uuid4().hex}"
event = {"session_id": session, "product_id": 1, "event_type": "VIEW_DETAIL"}
request("POST", "/events/track", data=event)

customer_password = uuid4().hex
new_customer = request("POST", "/auth/register", 201, data={
    "email": f"{session}@example.test",
    "password": customer_password,
    "full_name": "Khách kiểm thử",
    "session_id": session,
})
token = new_customer["access_token"]
assert new_customer["merged_guest_events"] == 1
profile = {"full_name": "Khách đã cập nhật", "phone": "09" + str(uuid4().int % 100_000_000).zfill(8),
           "address": "Địa chỉ kiểm thử tại Hà Nội"}
request("PATCH", "/auth/me", 422, token=token, data={**profile, "phone": "1231231231"})
assert request("PATCH", "/auth/me", token=token, data=profile)["address"] == profile["address"]
saved_profile = request("GET", "/auth/me", token=token)
assert all(saved_profile[field] == value for field, value in profile.items())
assert login(f"  {session.upper()}@EXAMPLE.TEST  ", customer_password)
fresh_token = login(new_customer["user"]["email"], customer_password)
new_session_profile = request("GET", "/auth/me", token=fresh_token)
assert new_session_profile["id"] == new_customer["user"]["id"]
assert all(new_session_profile[field] == value for field, value in profile.items())
print("PASS · Đăng nhập lại và đọc hồ sơ, địa chỉ đã lưu từ PostgreSQL")
assert request("GET", "/recommendations/me?refresh=true", token=token)["shopping_context"] == "EXPLORING_PHONE"
request("POST", "/events/track", 400, token=token, data={**event, "event_type": "PURCHASE"})
print("PASS · Hợp nhất hành vi khách và tách sự kiện mua hàng")

variant = iphone["variants"][0]
variant_id = variant["id"]
starting_stock = stock(1, variant_id)
assert starting_stock > 0
key = str(uuid4())
checkout = {
    "session_id": session,
    "shipping_address": {"recipient_name": "Khách kiểm thử", "phone": "0912111111", "address": "12 Nguyễn Du, Hà Nội"},
    "payment_method": "COD",
    "items": [{"variant_id": variant_id, "quantity": 1, "expected_unit_price": variant["price"]}],
}
request("POST", "/orders", 422, token=token, data={**checkout, "payment_method": "MOMO"})
request("POST", "/orders", 422, token=token, data={**checkout, "shipping_address": {}})
invalid_phone = request("POST", "/orders", 422, token=token, data={
    **checkout, "shipping_address": {**checkout["shipping_address"], "phone": "1231231231"},
})
assert invalid_phone["detail"][0]["loc"] == ["body", "shipping_address", "phone"]
delivery = {
    **checkout["shipping_address"], "province": "Hà Nội", "ward": "Phường Cửa Nam",
    "address": "Số 12 Nguyễn Du", "email": "giao-hang@example.com",
    "location": {"latitude": 21.0245, "longitude": 105.8481, "accuracy_m": 12},
}
for invalid in (
    {"email": "gmailcom"},
    {"ward": None},
    {"location": {"latitude": 91, "longitude": 105}},
    {"location": {"latitude": 21, "longitude": 181}},
):
    request("POST", "/orders", 422, token=token,
            data={**checkout, "shipping_address": {**delivery, **invalid}})
recipient_id = new_customer["user"]["id"]
grant = {"user_id": recipient_id, "percent": 5, "min_subtotal": 1000000, "max_discount": 300000, "valid_days": 30}
request("GET", "/vouchers/me", 401)
request("POST", "/admin/vouchers", 403, token=token, data=grant)
code = request("POST", "/admin/vouchers", 201, token=admin, data=grant)["code"]
quote_input = {"items": checkout["items"], "promo_code": code.lower()}
request("POST", "/orders/quote", 401, data=quote_input)
request("POST", "/orders/quote", 422, token=ios, data=quote_input)
request("POST", "/orders/quote", 422, token=token, data={**quote_input, "promo_code": "PHONE5"})
request("POST", "/orders/quote", 422, token=token, data={**quote_input, "items": [{"variant_id": 7, "quantity": 1}]})
quote = request("POST", "/orders/quote", token=token, data=quote_input)
assert quote["promo_code"] == code and int(quote["discount_amount"]) == 300000
assert [row["code"] for row in request("GET", "/vouchers/me", token=token)["vouchers"]] == [code]
assert code not in {row["code"] for row in request("GET", "/vouchers/me", token=ios)["vouchers"]}
request("POST", "/orders", 409, token=token, data={**checkout, "promo_code": code, "expected_total": 1})
discounted_checkout = {**checkout, "shipping_address": delivery, "promo_code": code, "expected_total": quote["total_amount"]}
request("POST", "/orders", 409, token=token, data={**checkout, "items": [{
    "variant_id": variant_id, "quantity": 1, "expected_unit_price": 0,
}]})
assert stock(1, variant_id) == starting_stock
with ThreadPoolExecutor(2) as workers:
    receipts = list(workers.map(lambda _: request("POST", "/orders", 201, token=token, data=discounted_checkout, key=key), range(2)))
receipt, retry = receipts
assert retry["order_id"] == receipt["order_id"] and receipt["status"] == "PENDING"
assert int(receipt["total_amount"]) == int(variant["price"]) - 300000
assert receipt["promo_code"] == code and int(receipt["discount_amount"]) == 300000
assert stock(1, variant_id) == starting_stock - 1
saved = request("GET", "/orders/me", token=token)["orders"][0]
assert saved["id"] == receipt["order_id"] and saved["shipping_address"] == delivery
assert not any(order["id"] == receipt["order_id"] for order in request("GET", "/orders/me", token=ios)["orders"])
admin_saved = next(order for order in request("GET", "/admin/orders", token=admin)["orders"] if order["id"] == receipt["order_id"])
assert admin_saved["shipping_address"] == delivery
request("POST", "/orders", 409, token=token, data={
    **discounted_checkout, "shipping_address": {**delivery, "location": None},
}, key=key)
print("PASS · Địa chỉ chi tiết, email, tọa độ và phân quyền đọc thông tin giao hàng")
request("POST", "/orders", 409, token=token, data={**checkout, "items": [{"variant_id": variant_id, "quantity": 2}]}, key=key)
oid = receipt["order_id"]
request("POST", f"/orders/{oid}/cancel", 404, token=ios)
request("PATCH", f"/admin/orders/{oid}/status", 409, token=admin, data={"status": "COMPLETED"})
for _ in range(2):
    request("POST", f"/orders/{oid}/cancel", token=token)
assert stock(1, variant_id) == starting_stock
assert not request("GET", "/vouchers/me", token=token)["vouchers"]
request("POST", "/orders/quote", 422, token=token, data=quote_input)
history_path = f"/admin/vouchers?user_id={recipient_id}"
history = request("GET", history_path, token=admin)["vouchers"]
assert any(row["code"] == code and row["status"] == "REDEEMED" and row["order_code"] == receipt["order_code"] for row in history)
print("PASS · COD, khóa chống đặt trùng, quyền hủy đơn và hoàn tồn đúng một lần")
legacy_key = str(uuid4())
purchase = request("POST", "/orders", 201, token=token, data=checkout, key=legacy_key)
oid = purchase["order_id"]
assert request("POST", "/orders", 201, token=token, key=legacy_key, data={
    **checkout, "shipping_address": {**checkout["shipping_address"], "email": "", "location": None},
})["order_id"] == oid
assert request("GET", "/orders/me", token=token)["orders"][0]["shipping_address"] == checkout["shipping_address"]
email = new_customer["user"]["email"]


def purchase_events():
    metrics = request("GET", "/admin/dashboard/metrics", token=admin)
    return [
        event for event in metrics["recent_logs"]
        if event["event_type"] == "PURCHASE" and event["user_email"] == email
    ]


assert purchase_events() == []
for state in ("CONFIRMED", "SHIPPING", "COMPLETED", "COMPLETED"):
    updated = request("PATCH", f"/admin/orders/{oid}/status", token=admin, data={"status": state})
    assert updated["new_status"] == state
assert len(purchase_events()) == 1
assert request("GET", "/auth/me", token=token)["current_device_id"] == 1
request("POST", f"/orders/{oid}/cancel", 409, token=token)
assert stock(1, variant_id) == starting_stock - 1
print("PASS · Vòng đời đơn và ghi nhận mua hàng đúng một lần khi hoàn tất")

wallet = request("GET", "/vouchers/me", token=token)
assert wallet["completed_spending"] == purchase["total_amount"]
assert {v["spending_threshold"] for v in wallet["vouchers"]} == {5_000_000, 15_000_000, 30_000_000}
assert len(wallet["vouchers"]) == 3 and wallet["next_threshold"] is None
voucher_race = request("POST", "/admin/vouchers", 201, token=admin, data=grant)["code"]
variants = [item["id"] for item in iphone["variants"]]
before = sum(stock(1, vid) for vid in variants)
voucher_barrier = Barrier(2)


def redeem_once(vid):
    voucher_barrier.wait(timeout=8)
    payload = {**checkout, "promo_code": voucher_race, "items": [{"variant_id": vid, "quantity": 1}]}
    return request("POST", "/orders", (201, 422), token=token, data=payload, key=str(uuid4()))


with ThreadPoolExecutor(2) as workers:
    attempts = list(workers.map(redeem_once, variants))
winners = [attempt for attempt in attempts if "order_id" in attempt]
assert len(winners) == 1 and sum(stock(1, vid) for vid in variants) == before - 1
request("POST", f"/orders/{winners[0]['order_id']}/cancel", token=token)
assert voucher_race not in {v["code"] for v in request("GET", "/vouchers/me", token=token)["vouchers"]}
print("PASS · Mã riêng, thưởng theo chi tiêu, lịch sử và hai yêu cầu dùng một mã chỉ tạo một đơn")

options = request("GET", "/orders/payment-options")
loyalty_code = wallet["vouchers"][0]["code"]
qr_quote = request("POST", "/orders/quote", token=token, data={"items": checkout["items"], "promo_code": loyalty_code})
qr_checkout = {**checkout, "payment_method": "VIETQR", "promo_code": loyalty_code, "expected_total": qr_quote["total_amount"]}
if options["vietqr_available"]:
    qr_order = request("POST", "/orders", 201, token=token, data=qr_checkout, key=str(uuid4()))
    qid = qr_order["order_id"]
    qr = request("GET", f"/orders/{qid}/payment", token=token)
    assert qr["payment_status"] == "UNPAID" and qr["reference"] == qr_order["order_code"]
    assert qr["amount"] == qr_order["total_amount"]
    status_path = f"/orders/{qid}/payment?status_only=true"
    assert request("GET", status_path, token=token) == {
        "payment_status": "UNPAID", "order_status": "PENDING", "paid_at": None,
    }
    mime, encoded = qr["qr_image"].split(",", 1)
    assert mime == "data:image/svg+xml;base64" and b"<svg" in base64.b64decode(encoded)
    request("GET", f"/orders/{qid}/payment", 404, token=ios)
    request("PATCH", f"/admin/orders/{qid}/status", 409, token=admin, data={"status": "CONFIRMED"})
    reference = f"test-{uuid4()}"
    request("PATCH", f"/admin/orders/{qid}/payment", 403, token=token, data={"reference": reference})
    assert request("PATCH", f"/admin/orders/{qid}/payment", token=admin, data={"reference": reference})["payment_status"] == "PAID"
    assert request("GET", f"/orders/{qid}/payment", token=token)["payment_status"] == "PAID"
    status = request("GET", status_path, token=token)
    assert status["paid_at"] and status["payment_status"] == "PAID" and status["order_status"] == "PENDING"
    paid_orders = request("GET", "/admin/orders?vietqr_paid=true", token=admin)["orders"]
    assert all(order["payment_status"] == "PAID" and order["payment_method"] == "VIETQR" for order in paid_orders)
    assert any(order["id"] == qid and order["paid_at"] == status["paid_at"] for order in paid_orders)
    request("POST", f"/orders/{qid}/cancel", 409, token=token)
    request("PATCH", f"/admin/orders/{qid}/status", token=admin, data={"status": "CONFIRMED"})
    print("PASS · VietQR theo số tiền đã giảm, phân quyền và đối soát")
    sepay_key = os.environ.get("SEPAY_WEBHOOK_API_KEY")
    if sepay_key:
        auto_orders = [request("POST", "/orders", 201, token=token, key=str(uuid4()),
                               data={**checkout, "payment_method": "VIETQR"}) for _ in range(2)]
        first, duplicate = auto_orders
        webhook = "/payments/sepay/webhook"
        auth = f"Apikey {sepay_key}"
        transfer = {
            "id": 54826721, "gateway": "BIDV", "accountNumber": qr["account_number"],
            "transferType": "in", "referenceCode": f"test-bank-{uuid4()}",
            "content": f"Chuyen khoan {first['order_code']}", "transferAmount": int(first["total_amount"]),
        }
        payment_path = f"/orders/{first['order_id']}/payment?status_only=true"
        request("POST", webhook, 401, authorization="Apikey invalid-qa-key", data=transfer)
        for invalid in (
            {"transferAmount": transfer["transferAmount"] - 1},
            {"accountNumber": "9900000000"},
            {"transferType": "out"},
            {"gateway": "ACB"},
            {"code": duplicate["order_code"]},
        ):
            request("POST", webhook, authorization=auth, data={**transfer, **invalid})
            assert request("GET", payment_path, token=token)["payment_status"] == "UNPAID"
        for _ in range(2):
            assert request("POST", webhook, authorization=auth, data=transfer) == {"success": True}
        assert request("GET", payment_path, token=token)["payment_status"] == "PAID"
        request("POST", webhook, authorization=auth, data={**transfer,
                "content": duplicate["order_code"], "referenceCode": f"other-{uuid4()}"})
        duplicate_path = f"/orders/{duplicate['order_id']}/payment?status_only=true"
        assert request("GET", duplicate_path, token=token)["payment_status"] == "UNPAID"
        request("POST", f"/orders/{duplicate['order_id']}/cancel", token=token)
        request("POST", webhook, authorization=auth, data={**transfer, "id": transfer["id"] + 1,
                "content": duplicate["order_code"], "referenceCode": f"late-{uuid4()}"})
        assert request("GET", duplicate_path, token=token)["order_status"] == "CANCELLED"
        print("PASS · Webhook có xác thực, đối chiếu đúng số tiền và tài khoản, chống ghi nhận trùng")
else:
    request("POST", "/orders", 503, token=token, data=qr_checkout)
    assert loyalty_code in {v["code"] for v in request("GET", "/vouchers/me", token=token)["vouchers"]}
    print("PASS · VietQR chỉ nhận đơn khi có cấu hình nhận tiền")

if os.environ.get("CHECK_MOCK_CHAT") == "true":
    assert request("GET", "/chat/status") == {"enabled": True, "cloud": False}
    reply = request("POST", "/chat/message", data={"message": "So sánh iPhone 16 128GB", "history": []})
    assert "iPhone 16 128GB" in reply["answer"]
    assert reply["products"][0]["id"] == 2
    print("PASS · Hộp chat lấy dữ liệu danh mục và xác thực máy chủ mô phỏng")

assert len(iphone["product"]["spec_groups"]) >= 5 and "## " in iphone["product"]["description"]
assert all(len(edition["gallery_images"]) == 6 for edition in iphone["variants"])
assert set(image["url"] for image in iphone["variants"][0]["gallery_images"]).isdisjoint(
    image["url"] for image in iphone["variants"][1]["gallery_images"]
)
test_code = uuid4().hex[:12]
item = request("POST", "/admin/products", 201, token=admin, data={
    "category_id": iphone["product"]["category_id"], "brand_id": iphone["product"]["brand_id"], "name": "Mẫu kiểm thử tồn kho",
    "slug": f"stock-test-{test_code}", "product_type": "PHONE", "base_price": 1000000,
    "variants": [{"sku": f"TEST-{test_code}", "color": "Đen", "price": 1000000, "stock_quantity": 1}],
})
test_product_id = item["product_id"]
test_variant_id = request("GET", f"/products/{test_product_id}")["variants"][0]["id"]
gallery = [{"url": "/photos/side.jpg", "label": "Cạnh máy"}, {"url": "/photos/front.jpg", "label": "Mặt trước"}]
edit = {"variant_id": test_variant_id, "gallery_images": gallery}
request("PUT", f"/admin/products/{test_product_id}", 403, token=ios, data=edit)
request("PUT", f"/admin/products/{test_product_id}", token=admin, data=edit)
edited = request("GET", f"/products/{test_product_id}")["variants"][0]
assert edited["gallery_images"] == gallery and edited["image_url"] == gallery[0]["url"]
print("PASS · Ảnh và cấu hình mẫu, sửa bộ ảnh theo phiên bản từ quản trị")

barrier = Barrier(2)
customers = (ios, token)
sessions = [f"race_{uuid4().hex}" for _ in customers]


def buy_last_item(index):
    payload = {
        "session_id": sessions[index], "shipping_address": checkout["shipping_address"], "payment_method": "COD",
        "items": [{"variant_id": test_variant_id, "quantity": 1}],
    }
    barrier.wait(timeout=10)
    return request("POST", "/orders", (201, 409), token=customers[index], data=payload, key=str(uuid4()))


with ThreadPoolExecutor(2) as workers:
    race = list(workers.map(buy_last_item, range(len(customers))))
winners = [(customer, result) for customer, result in zip(customers, race) if "order_id" in result]
assert len(winners) == 1 and stock(test_product_id, test_variant_id) == 0
history_url = f"/admin/inventory/history?variant_id={test_variant_id}"
request("GET", history_url, 403, token=token)
history = request("GET", history_url, token=admin)
assert {(attempt["outcome"], attempt["http_status"]) for attempt in history["attempts"]} == {
    ("ORDERED", 201), ("OUT_OF_STOCK", 409),
}
assert {attempt["session_id"] for attempt in history["attempts"]} == set(sessions)
assert next(attempt for attempt in history["attempts"] if attempt["outcome"] == "OUT_OF_STOCK")["available_quantity"] == 0
assert [(move["previous_quantity"], move["new_quantity"]) for move in history["movements"]] == [(1, 0)]
request("PUT", f"/admin/products/{test_product_id}", 409, token=admin, data={
    "variant_id": test_variant_id, "stock_quantity": 8, "expected_stock_quantity": 1,
})
request("PUT", f"/admin/products/{test_product_id}", token=admin, data={**edit, "gallery_images": gallery[::-1]})
assert stock(test_product_id, test_variant_id) == 0
buyer, winning_order = winners[0]
for _ in range(2):
    request("POST", f"/orders/{winning_order['order_id']}/cancel", token=buyer)
assert stock(test_product_id, test_variant_id) == 1
history = request("GET", history_url, token=admin)
assert [(move["previous_quantity"], move["new_quantity"]) for move in history["movements"]] == [(0, 1), (1, 0)]
print("PASS · Hai khách cùng đặt SKU cuối, lưu hai phiên và chỉ trừ/hoàn tồn một lần")

today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
days = f"?start={today - timedelta(days=1)}&end={today}"
summary_url = f"/admin/business/summary{days}"
request("GET", summary_url, 403, token=token)
before = request("GET", summary_url, token=admin)
assert len(before["daily"]) == 2 and before["summary"]["completed_orders"] >= 1
assert before["summary"]["revenue"] >= int(purchase["total_amount"]) and before["summary"]["units"] >= 1
expense = {"expense_date": str(today), "category": "SHIPPING", "title": "Chi phí thử nghiệm", "amount": 62000}
expense_url = "/admin/business/expenses"
request("POST", expense_url, 403, token=token, data=expense)
saved = request("POST", expense_url, 201, token=admin, data=expense)
request("PATCH", f"{expense_url}/{saved['id']}", token=admin, data={**expense, "amount": 72000})
after = request("GET", summary_url, token=admin)
assert after["summary"]["expenses"] - before["summary"]["expenses"] == 72000
assert after["summary"]["revenue"] == before["summary"]["revenue"]
assert any(expense["id"] == saved["id"] and expense["amount"] == 72000 for expense in after["recent_expenses"])
print("PASS · Dashboard lấy doanh thu từ đơn hoàn tất và tổng hợp chi phí đã nhập theo ngày")

export_url = "/admin/business/export"
request("GET", export_url + days, 401)
request("GET", export_url + days, 403, token=token)
request("GET", export_url + "?start=2025-02-02&end=2025-02-01", 422, token=admin)
request("GET", export_url + "?start=2024-01-01&end=2025-01-01", 422, token=admin)


def read_export(query, report):
    req = Request(API + export_url + query, headers={"Authorization": f"Bearer {admin}"})
    with urlopen(req, timeout=20) as response:
        assert response.headers.get_content_type() == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        assert response.headers["Content-Disposition"] == f'attachment; filename="bao-cao-doanh-thu_{report["start"]}_{report["end"]}.xlsx"'
        assert response.headers["Cache-Control"] == "no-store"
        content = response.read()
    with ZipFile(BytesIO(content)) as file:
        book = ElementTree.fromstring(file.read("xl/workbook.xml"))
        assert [entry.attrib["name"] for entry in book.findall(".//{*}sheet")] == ["Tổng quan", "Theo ngày"]
        overview = ElementTree.fromstring(file.read("xl/worksheets/sheet1.xml"))
        daily = ElementTree.fromstring(file.read("xl/worksheets/sheet2.xml"))
    return overview, daily


def cell_value(sheet, address):
    cell = sheet.find(f'.//{{*}}c[@r="{address}"]/{{*}}v')
    assert cell is not None and cell.text is not None, address
    return Decimal(cell.text)


overview, daily = read_export(days, after)
fields = ("placed_orders", "completed_orders", "units", "discounts", "revenue", "expenses")
for row, entry in enumerate(after["daily"], 6):
    assert cell_value(daily, f"A{row}") == (date.fromisoformat(entry["day"]) - date(1899, 12, 30)).days
    for column, field in zip("BCDEFG", fields):
        assert cell_value(daily, f"{column}{row}") == Decimal(str(entry[field]))
assert overview.find('.//{*}c[@r="B11"]/{*}f') is not None
for row, field in enumerate(fields, 7):
    assert cell_value(overview, f"B{row}") == Decimal(str(after["summary"][field]))
assert cell_value(overview, "B13") == Decimal(str(after["summary"]["revenue"] - after["summary"]["expenses"]))
empty_query = "?start=2000-01-01&end=2000-01-01"
empty_overview, empty_daily = read_export(empty_query, request("GET", "/admin/business/summary" + empty_query, token=admin))
assert cell_value(empty_overview, "B11") == cell_value(empty_daily, "F6") == 0
print("PASS · Excel theo kỳ, số liệu khớp báo cáo, kỳ trống và phân quyền tải")

bulk_url = "/admin/vouchers/bulk"
bulk_terms = {name: value for name, value in grant.items() if name != "user_id"}
bulk_key = str(uuid4())
request("POST", bulk_url, 403, token=token, data=bulk_terms, key=bulk_key)
accounts = request("GET", "/admin/dashboard/users", token=admin)["users"]
eligible = {account["id"] for account in accounts if account["role_name"] == "USER" and account["is_active"]}
bulk_barrier = Barrier(2)


def send_bulk(_):
    bulk_barrier.wait(timeout=8)
    return request("POST", bulk_url, 201, token=admin, data=bulk_terms, key=bulk_key)


with ThreadPoolExecutor(2) as workers:
    assert list(workers.map(send_bulk, range(2))) == [
        {"batch_id": bulk_key, "recipient_count": len(eligible)},
        {"batch_id": bulk_key, "recipient_count": len(eligible)},
    ]
request("POST", bulk_url, 409, token=admin, data={**bulk_terms, "valid_days": 15}, key=bulk_key)
codes = {}
for account in accounts:
    user_id = account["id"]
    rows = request("GET", f"/admin/vouchers?user_id={user_id}", token=admin)["vouchers"]
    issued = [row for row in rows if row["batch_id"] == bulk_key]
    assert len(issued) == (1 if user_id in eligible else 0)
    if issued:
        assert issued[0]["status"] == "AVAILABLE" and issued[0]["percent"] == bulk_terms["percent"]
        codes[user_id] = issued[0]["code"]
assert len(set(codes.values())) == len(eligible)
customer_goodies = {row["code"] for row in request("GET", "/vouchers/me", token=token)["vouchers"]}
assert set(codes.values()) & customer_goodies == {codes[recipient_id]}
print("PASS · Cấp hàng loạt mỗi khách một mã riêng và gửi lại yêu cầu không tạo thêm mã")

PY
