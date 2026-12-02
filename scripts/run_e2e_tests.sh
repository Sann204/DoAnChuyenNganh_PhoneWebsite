#!/usr/bin/env bash
set -euo pipefail

python3 - <<'PY'
import base64
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4
from zoneinfo import ZoneInfo

API = os.environ.get("API_URL", "http://127.0.0.1:8000").rstrip("/") + "/api/v1"


def request(method, path, expected=200, *, token=None, data=None, key=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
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
quote = request("POST", "/orders/quote", data={"items": checkout["items"], "promo_code": "phone5"})
assert quote["promo_code"] == "PHONE5" and int(quote["discount_amount"]) == 300000
request("POST", "/orders/quote", 422, data={"items": checkout["items"], "promo_code": "BAD"})
request("POST", "/orders/quote", 422, data={"items": [{"variant_id": 7, "quantity": 1}], "promo_code": "PHONE5"})
request("POST", "/orders", 409, token=token, data={**checkout, "promo_code": "PHONE5", "expected_total": 1})
checkout.update(promo_code="PHONE5", expected_total=quote["total_amount"])
request("POST", "/orders", 409, token=token, data={**checkout, "items": [{
    "variant_id": variant_id, "quantity": 1, "expected_unit_price": 0,
}]})
assert stock(1, variant_id) == starting_stock
with ThreadPoolExecutor(2) as workers:
    receipts = list(workers.map(lambda _: request("POST", "/orders", 201, token=token, data=checkout, key=key), range(2)))
receipt, retry = receipts
assert retry["order_id"] == receipt["order_id"] and receipt["status"] == "PENDING"
assert int(receipt["total_amount"]) == int(variant["price"]) - 300000
assert receipt["promo_code"] == "PHONE5" and int(receipt["discount_amount"]) == 300000
assert stock(1, variant_id) == starting_stock - 1
assert request("GET", "/orders/me", token=token)["orders"][0]["id"] == receipt["order_id"]
request("POST", "/orders", 409, token=token, data={**checkout, "items": [{"variant_id": variant_id, "quantity": 2}]}, key=key)
oid = receipt["order_id"]
request("POST", f"/orders/{oid}/cancel", 404, token=ios)
request("PATCH", f"/admin/orders/{oid}/status", 409, token=admin, data={"status": "COMPLETED"})
for _ in range(2):
    request("POST", f"/orders/{oid}/cancel", token=token)
assert stock(1, variant_id) == starting_stock
print("PASS · COD, khóa chống đặt trùng, quyền hủy đơn và hoàn tồn đúng một lần")
purchase = request("POST", "/orders", 201, token=token, data=checkout, key=str(uuid4()))
oid = purchase["order_id"]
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

options = request("GET", "/orders/payment-options")
qr_checkout = {**checkout, "payment_method": "VIETQR"}
if options["vietqr_available"]:
    qr_order = request("POST", "/orders", 201, token=token, data=qr_checkout, key=str(uuid4()))
    qid = qr_order["order_id"]
    qr = request("GET", f"/orders/{qid}/payment", token=token)
    assert qr["payment_status"] == "UNPAID" and qr["reference"] == qr_order["order_code"]
    assert qr["amount"] == qr_order["total_amount"]
    mime, encoded = qr["qr_image"].split(",", 1)
    assert mime == "data:image/svg+xml;base64" and b"<svg" in base64.b64decode(encoded)
    request("GET", f"/orders/{qid}/payment", 404, token=ios)
    request("PATCH", f"/admin/orders/{qid}/status", 409, token=admin, data={"status": "CONFIRMED"})
    reference = f"test-{uuid4()}"
    request("PATCH", f"/admin/orders/{qid}/payment", 403, token=token, data={"reference": reference})
    assert request("PATCH", f"/admin/orders/{qid}/payment", token=admin, data={"reference": reference})["payment_status"] == "PAID"
    assert request("GET", f"/orders/{qid}/payment", token=token)["payment_status"] == "PAID"
    request("POST", f"/orders/{qid}/cancel", 409, token=token)
    request("PATCH", f"/admin/orders/{qid}/status", token=admin, data={"status": "CONFIRMED"})
    print("PASS · VietQR theo số tiền đã giảm, phân quyền và đối soát")
else:
    request("POST", "/orders", 503, token=token, data=qr_checkout)
    print("PASS · VietQR chỉ nhận đơn khi có cấu hình nhận tiền")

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

PY
