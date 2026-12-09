from datetime import date
from decimal import Decimal
import re
from typing import Annotated, List, Optional, Dict, Any, Literal
import unicodedata
from urllib.parse import urlsplit
from uuid import UUID
from pydantic import AfterValidator, BaseModel, Field, StrictInt, StringConstraints, field_validator, model_validator

SessionId = Annotated[str, StringConstraints(min_length=5, max_length=100)]
DeliveryAddress = Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=500)]

EMAIL_PATTERN = re.compile(
    r"^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$"
)
VN_MOBILE_PATTERN = re.compile(r"^(?:0[35789][0-9]{8}|\+84[35789][0-9]{8})$")


def _validate_person_name(value: str) -> str:
    cleaned = " ".join(value.split())
    if len(cleaned) < 2 or len(cleaned) > 100:
        raise ValueError("Họ và tên phải từ 2 đến 100 ký tự.")
    if any(ch.isdigit() or ch.isnumeric() for ch in cleaned):
        raise ValueError("Họ và tên không được chứa chữ số.")
    letter_count = 0
    for idx, ch in enumerate(cleaned):
        cat = unicodedata.category(ch)
        if cat.startswith("L"):
            letter_count += 1
        elif ch == " ":
            continue
        elif (
            ch in ("'", "’", "-")
            and 0 < idx < len(cleaned) - 1
            and unicodedata.category(cleaned[idx - 1]).startswith("L")
            and unicodedata.category(cleaned[idx + 1]).startswith("L")
        ):
            continue
        else:
            raise ValueError("Họ và tên chỉ được chứa chữ cái và khoảng trắng.")
    if letter_count < 2:
        raise ValueError("Họ và tên phải có ít nhất 2 chữ cái.")
    return cleaned


def _validate_email(value: str) -> str:
    local, _, domain = value.partition("@")
    if not local or not domain or len(local) > 64 or len(domain) > 253 or ".." in local:
        raise ValueError("Email không đúng định dạng, ví dụ ten@gmail.com.")
    if not EMAIL_PATTERN.fullmatch(value):
        raise ValueError("Email không đúng định dạng, ví dụ ten@gmail.com.")
    return value


def _validate_new_password(value: str) -> str:
    if len(value) < 8 or len(value) > 128 or len(value.strip()) < 8:
        raise ValueError("Mật khẩu phải từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng.")
    return value


def normalize_phone(value):
    if not isinstance(value, str):
        return value
    cleaned = re.sub(r"[\s().-]", "", value.strip())
    if VN_MOBILE_PATTERN.fullmatch(cleaned) and cleaned.startswith("+84"):
        return "0" + cleaned[3:]
    return cleaned


def normalize_optional_phone(value):
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = normalize_phone(value)
        return cleaned or None
    return value


def normalize_optional_text(value):
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    return value


CustomerName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=100),
    AfterValidator(_validate_person_name),
]
VietnamPhone = Annotated[str, StringConstraints(pattern=r"^0[35789][0-9]{8}$")]
Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=150),
    AfterValidator(_validate_email),
]
NewPassword = Annotated[
    str,
    StringConstraints(min_length=8, max_length=128),
    AfterValidator(_validate_new_password),
]


class LoginRequest(BaseModel):
    email: Email
    password: str = Field(..., min_length=1, max_length=128)
    session_id: Optional[SessionId] = None


class DemoLoginRequest(BaseModel):
    session_id: Optional[SessionId] = None


class RegisterRequest(BaseModel):
    full_name: CustomerName
    email: Email
    phone: Optional[VietnamPhone] = None
    _normalize_phone = field_validator("phone", mode="before")(normalize_optional_phone)
    password: NewPassword
    session_id: Optional[SessionId] = None


class ForgotPasswordRequest(BaseModel):
    email: Email
    old_password: str = Field(..., min_length=1, max_length=128)
    new_password: NewPassword


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=1, max_length=128)
    new_password: NewPassword

class BehaviorEventCreate(BaseModel):
    user_id: Optional[str] = None
    session_id: SessionId
    product_id: Optional[int] = None
    event_type: str = Field(..., description="SEARCH, VIEW_DETAIL, DWELL_30S, COMPARE, WISHLIST, ADD_TO_CART, PURCHASE")
    event_metadata: Optional[Dict[str, Any]] = None

class SessionMergeRequest(BaseModel):
    session_id: SessionId

class GalleryImage(BaseModel):
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2048)]
    label: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""

    @field_validator("url")
    @classmethod
    def validate_image_url(cls, value):
        if value.startswith("/") and not value.startswith(("//", "/\\")) and not any(c.isspace() for c in value):
            return value
        try:
            parts = urlsplit(value)
            if parts.scheme == "https" and parts.hostname and not (parts.username or parts.password) and not any(c.isspace() for c in value):
                return value
        except ValueError:
            pass
        raise ValueError("Ảnh phải có URL HTTPS hoặc đường dẫn nội bộ hợp lệ")


class ProductVariantCreate(BaseModel):
    sku: str = Field(..., min_length=3, max_length=100)
    color: str = Field(..., min_length=1, max_length=50)
    ram_gb: Optional[int] = Field(None, ge=1, le=64)
    storage_gb: Optional[int] = Field(None, ge=16, le=2048)
    price: float = Field(..., ge=0)
    stock_quantity: int = Field(..., ge=0)
    image_url: str = Field("", max_length=2048)
    gallery_images: List[GalleryImage] = Field(default_factory=list, max_length=6)

PhoneSeries = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]


class ProductCreate(BaseModel):
    model_series: PhoneSeries | None = None
    category_id: int
    brand_id: int
    name: str = Field(..., min_length=3, max_length=255)
    slug: str = Field(..., min_length=3, max_length=255)
    product_type: Literal["PHONE", "ACCESSORY"]
    base_price: float = Field(..., ge=0)
    specs_json: Dict[str, Any] = Field(default_factory=dict)
    description: Optional[str] = Field(None, max_length=4000)
    tfidf_soup: Optional[str] = None
    variants: List[ProductVariantCreate] = Field(..., min_length=1)

    def generate_tfidf_soup(self, brand_name: str = "", category_name: str = "") -> str:
        if self.tfidf_soup and self.tfidf_soup.strip():
            return self.tfidf_soup.strip().lower()
        price_segment = "cao cap flagship" if self.base_price >= 20000000 else (
            "tam trung" if self.base_price >= 7000000 else "gia re pho thong"
        )
        specs_str = " ".join([f"{k} {v}" for k, v in self.specs_json.items()])
        raw_soup = f"{self.product_type} {brand_name} {category_name} {self.name} {price_segment} {specs_str}"
        return raw_soup.lower()

class ProductUpdate(BaseModel):
    model_series: PhoneSeries | None = None
    category_id: Optional[int] = None
    brand_id: Optional[int] = None
    name: Optional[str] = None
    base_price: Optional[float] = Field(None, ge=0)
    specs_json: Optional[Dict[str, Any]] = None
    description: Optional[str] = Field(None, max_length=4000)
    tfidf_soup: Optional[str] = None
    is_active: Optional[bool] = None
    stock_quantity: Optional[int] = Field(None, ge=0)
    expected_stock_quantity: Optional[int] = Field(None, ge=0)
    variant_id: Optional[int] = Field(None, gt=0)
    variant_price: Optional[float] = Field(None, ge=0)
    image_url: Optional[str] = Field(None, max_length=2048)
    gallery_images: Optional[List[GalleryImage]] = Field(None, max_length=6)

class CompatibilityCreate(BaseModel):
    phone_product_id: int
    accessory_product_id: int
    compatibility_level: Literal["EXACT_FIT", "POWER_MATCH", "ECOSYSTEM"]

class OrderItemInput(BaseModel):
    variant_id: int = Field(..., gt=0)
    quantity: int = Field(..., ge=1, le=20)
    expected_unit_price: Optional[Decimal] = Field(None, ge=0, max_digits=12, decimal_places=2)

class DeliveryLocation(BaseModel):
    latitude: float = Field(ge=-90, le=90, strict=True)
    longitude: float = Field(ge=-180, le=180, strict=True)
    accuracy_m: float | None = Field(default=None, ge=0, allow_inf_nan=False, strict=True)


class ShippingAddress(BaseModel):
    recipient_name: CustomerName
    phone: VietnamPhone
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]
    email: Email | None = None
    province: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)] | None = None
    ward: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)] | None = None
    location: DeliveryLocation | None = None
    _normalize_phone = field_validator("phone", mode="before")(normalize_phone)

    @field_validator("email", mode="before")
    @classmethod
    def optional_email(cls, value):
        return None if isinstance(value, str) and not value.strip() else value

    @model_validator(mode="after")
    def validate_address_parts(self):
        if (self.province is None) != (self.ward is None):
            raise ValueError("Cần nhập cả tỉnh/thành phố và xã/phường.")
        if self.province is None and len(self.address) < 8:
            raise ValueError("Nhập địa chỉ giao hàng đầy đủ, từ 8 ký tự.")
        return self

class ProfileUpdate(BaseModel):
    full_name: CustomerName
    phone: Optional[VietnamPhone] = None
    address: Optional[DeliveryAddress] = None
    _normalize_phone = field_validator("phone", mode="before")(normalize_optional_phone)
    _normalize_address = field_validator("address", mode="before")(normalize_optional_text)

class CheckoutItems(BaseModel):
    items: List[OrderItemInput] = Field(..., min_length=1, max_length=50)
    promo_code: Optional[Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z0-9-]{1,24}$")]] = None
    is_preorder: bool = False


class VoucherTerms(BaseModel):
    percent: int = Field(ge=1, le=100)
    min_subtotal: int = Field(ge=0, le=9_999_999_999)
    max_discount: int = Field(gt=0, le=9_999_999_999)
    valid_days: int = Field(ge=1, le=365)


class VoucherGrant(VoucherTerms):
    user_id: UUID


class ShoppingChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class ShoppingChatRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=700)]
    history: List[ShoppingChatTurn] = Field(default_factory=list, max_length=6)

class OrderCreate(CheckoutItems):
    session_id: SessionId
    shipping_address: ShippingAddress
    payment_method: Literal["COD", "VIETQR"]
    expected_total: Optional[Decimal] = Field(None, ge=0, max_digits=12, decimal_places=2)

class PaymentConfirmation(BaseModel):
    reference: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=100)]

class SepayTransfer(BaseModel):
    id: int = Field(gt=0, le=9223372036854775807)
    gateway: str = Field(max_length=40)
    accountNumber: str = Field(max_length=40)
    subAccount: str | None = Field(default=None, max_length=40)
    transferType: Literal["in", "out"]
    transferAmount: Decimal = Field(gt=0, max_digits=12)
    referenceCode: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    code: str | None = Field(default=None, max_length=255)
    content: str = Field(max_length=1024)


class CancellationReview(BaseModel):
    request_id: UUID
    decision: Literal["APPROVED", "REJECTED"]


ReturnNote = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class OrderReturnRequest(BaseModel):
    reason: ReturnNote


class ApproveReturn(BaseModel):
    status: Literal["APPROVED"]


class RejectReturn(BaseModel):
    status: Literal["REJECTED"]
    note: ReturnNote


class ReceiveReturn(BaseModel):
    status: Literal["RECEIVED"]
    restock: bool


class RecordRefund(BaseModel):
    status: Literal["REFUNDED"]
    reference: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=100)]
    # VietQR only reconciles the deposit on a preorder. The balance may have been collected on delivery.
    balance_collected: bool = False


class OrderStatusUpdate(BaseModel):
    status: Literal["PENDING", "CONFIRMED", "SHIPPING", "COMPLETED", "CANCELLED"]


class OperatingExpenseInput(BaseModel):
    expense_date: date
    category: Literal["COGS", "PAYROLL", "RENT", "SHIPPING", "MARKETING", "UTILITIES", "PLATFORM", "OTHER"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)


def _clean_optional_comment(value):
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Nội dung bình luận không hợp lệ")
    cleaned = value.strip()
    return cleaned or None


class ReviewCreate(BaseModel):
    rating: StrictInt = Field(..., ge=1, le=5)
    comment: Optional[str] = Field(None, max_length=1500)
    variant_id: Optional[int] = Field(None, gt=0)
    _normalize_comment = field_validator("comment", mode="before")(_clean_optional_comment)


class ReviewUpdate(BaseModel):
    rating: StrictInt = Field(..., ge=1, le=5)
    comment: Optional[str] = Field(None, max_length=1500)
    variant_id: Optional[int] = Field(None, gt=0)
    _normalize_comment = field_validator("comment", mode="before")(_clean_optional_comment)


class ProductCommentCreate(BaseModel):
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=1500)]
    parent_id: Optional[int] = Field(None, gt=0)
    review_id: Optional[int] = Field(None, gt=0)

    @model_validator(mode="after")
    def validate_target(self):
        if self.parent_id is not None and self.review_id is not None:
            raise ValueError("Chỉ được phản hồi một đánh giá hoặc một bình luận.")
        return self


class ProductCommentUpdate(BaseModel):
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=1500)]
