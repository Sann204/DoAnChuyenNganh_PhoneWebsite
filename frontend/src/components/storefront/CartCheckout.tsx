import { useEffect, useRef, useState, type FormEvent } from "react";
import { configurationLabel } from "@/components/product/variantName";
import ProductVisual from "@/components/product/ProductVisual";
import { money } from "@/components/storefront/Storefront";
import VoucherPicker from "@/components/storefront/VoucherPicker";
import { deliveryProvinces, type DeliveryLocation, type ShippingDraft, type ShippingErrors, type ShippingFields } from "@/lib/shipping";

export interface CartItem {
  variantId: number;
  productId: number;
  productName: string;
  productType: "PHONE" | "ACCESSORY";
  brandName: string;
  sku: string;
  color: string;
  ramGb?: number | null;
  storageGb: number | null;
  unitPrice: number;
  quantity: number;
  maxStock: number;
  imageUrl?: string;
  isPreorder?: boolean;
}

export type PaymentMethod = "COD" | "VIETQR";

interface Props {
  mode?: "CART" | "BUY_NOW";
  cart: CartItem[];
  shipping: ShippingDraft;
  fieldErrors: ShippingErrors;
  token: string | null;
  loading: boolean;
  error: string;
  needsRefresh: boolean;
  method: PaymentMethod;
  vietqrAvailable: boolean;
  subtotal: number;
  discount: number;
  appliedCode: string;
  promoError: string;
  applyingCode: boolean;
  onShipping: (field: keyof ShippingFields, value: string) => void;
  onLocation: (location: DeliveryLocation | null) => void;
  onMethod: (method: PaymentMethod) => void;
  onApply: (code: string) => Promise<boolean>;
  onRemoveCode: () => void;
  onOpenProduct: (id: number, variantId: number) => void;
  onQuantity: (id: number, delta: number) => void;
  onRefresh: () => void;
  onCheckout: (event: FormEvent) => void;
  onSignIn: () => void;
  onContinueShopping: () => void;
}

export default function CartCheckout(props: Props) {
  const { cart, shipping, fieldErrors, token, loading } = props;
  const isBuyNow = props.mode === "BUY_NOW";
  const isPreorderCheckout = isBuyNow && cart.some((item) => item.isPreorder);
  const signedIn = !!token;
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const locationRequest = useRef(0);
  useEffect(() => () => { locationRequest.current += 1; }, []);

  const captureLocation = () => {
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationError("Trình duyệt không hỗ trợ lấy vị trí ở đây. Bạn có thể nhập địa chỉ.");
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== locationRequest.current) return;
      props.onLocation({
        latitude: Number(coords.latitude.toFixed(6)),
        longitude: Number(coords.longitude.toFixed(6)),
        accuracy_m: Math.ceil(coords.accuracy),
      });
      setLocating(false);
    }, (error) => {
      if (request !== locationRequest.current) return;
      setLocating(false);
      setLocationError(error.code === 1
        ? "Trình duyệt chưa được cấp quyền vị trí. Bạn vẫn có thể nhập địa chỉ."
        : "Chưa lấy được vị trí. Thử lại hoặc tiếp tục với địa chỉ đã nhập.");
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  };

  const fieldState = (field: keyof ShippingFields) => ({
    "aria-invalid": !!fieldErrors[field],
    "aria-describedby": fieldErrors[field] ? `checkout-${field}-error` : undefined,
  });
  const fieldError = (field: keyof ShippingFields) => fieldErrors[field] &&
    <span className="checkout-field-error" id={`checkout-${field}-error`}>{fieldErrors[field]}</span>;

  const fullTotal = Math.max(0, props.subtotal - props.discount);
  const depositAmount = isPreorderCheckout ? Math.round(fullTotal * 0.1) : 0;
  const payableAmount = isPreorderCheckout ? depositAmount : fullTotal;
  const remainingAmount = Math.max(0, fullTotal - payableAmount);

  return (
    <section className="store-shell checkout-page" aria-labelledby="checkout-title">
      <header className="checkout-heading">
        <div>
          <h1 id="checkout-title">{isPreorderCheckout ? "Đặt trước sản phẩm" : isBuyNow ? "Thanh toán" : "Giỏ hàng"}</h1>
          <p>{isPreorderCheckout ? "Đặt trước chỉ cần thanh toán 10% giá trị · Không thêm vào giỏ hàng" : isBuyNow ? "Mua ngay · Không thêm vào giỏ hàng" : `${cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm`}</p>
        </div>
        <button type="button" onClick={props.onContinueShopping} className="store-text-button">{isPreorderCheckout ? "Hủy đặt trước" : isBuyNow ? "Hủy thanh toán" : "Tiếp tục mua sắm"}</button>
      </header>
      {cart.length === 0 ? <div className="store-glass store-empty"><p>{isBuyNow ? "Chưa có sản phẩm nào được chọn để thanh toán." : "Giỏ hàng của bạn đang trống."}</p><button type="button" onClick={props.onContinueShopping}>Xem sản phẩm</button></div> : (
        <div className="checkout-grid">
          <div className="checkout-stack">
            <section className="store-glass checkout-card">
              <h2>{isPreorderCheckout ? "Sản phẩm đặt trước" : isBuyNow ? "Sản phẩm đặt mua" : "Sản phẩm đã chọn"}</h2>
              {cart.map((item) => (
                <div className="checkout-item" key={item.variantId}>
                  <button type="button" className="checkout-item-thumb" aria-label={`Xem ${item.productName}`} onClick={() => props.onOpenProduct(item.productId, item.variantId)}>
                    <ProductVisual name={item.productName} productType={item.productType} imageUrl={item.imageUrl} size="sm" />
                  </button>
                  <div>
                    <button type="button" className="checkout-item-name" onClick={() => props.onOpenProduct(item.productId, item.variantId)}>{item.productName}</button>
                    <p>
                      {item.color}{(item.ramGb || item.storageGb) ? ` · ${configurationLabel(item.ramGb, item.storageGb)}` : ""}
                      {item.isPreorder && <span className="ml-2 inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Đặt trước</span>}
                    </p>
                    <strong>{money(item.unitPrice)}</strong>
                  </div>
                  <div className="checkout-quantity">
                    <div>
                      <button type="button" aria-label="Giảm số lượng" disabled={loading || (isBuyNow && item.quantity <= 1)} onClick={() => props.onQuantity(item.variantId, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label="Tăng số lượng" disabled={loading || item.quantity >= item.maxStock} onClick={() => props.onQuantity(item.variantId, 1)}>+</button>
                    </div>
                    {!isBuyNow && <button type="button" className="store-text-button" disabled={loading} onClick={() => props.onQuantity(item.variantId, -item.quantity)}>Xóa</button>}
                  </div>
                </div>
              ))}
            </section>
            {signedIn ? (
              <form id="checkout-form" className="checkout-stack" onSubmit={props.onCheckout} noValidate>
                <section className="store-glass checkout-card">
                  <h2>Thông tin giao hàng</h2>
                  <fieldset className="checkout-fields" disabled={loading}>
                    {([
                      ["recipient_name", "Người nhận", "name", "text", 100, ""],
                      ["phone", "Số điện thoại", "tel", "tel", 24, ""],
                      ["email", "Email liên hệ", "email", "email", 150, "Ví dụ ten@gmail.com"],
                    ] as const).map(([field, label, autoComplete, type, maxLength, placeholder]) => (
                      <label key={field} className={field === "email" ? "checkout-address" : undefined}>
                        {label}{field === "email" && <span className="checkout-optional"> (tùy chọn)</span>}
                        <input value={shipping[field]} required={field !== "email"} type={type} autoComplete={`section-shipping shipping ${autoComplete}`}
                          placeholder={placeholder} maxLength={maxLength} {...fieldState(field)}
                          onChange={(event) => props.onShipping(field, event.target.value)} />
                        {fieldError(field)}
                      </label>
                    ))}
                    <label>Tỉnh / Thành phố
                      <select required autoComplete="section-shipping shipping address-level1" value={shipping.province}
                        {...fieldState("province")} onChange={(event) => props.onShipping("province", event.target.value)}>
                        <option value="">Chọn tỉnh / thành phố</option>
                        {deliveryProvinces.map((province) => <option key={province}>{province}</option>)}
                      </select>
                      {fieldError("province")}
                    </label>
                    <label>Xã / Phường / Đặc khu
                      <input required autoComplete="section-shipping shipping address-level2" value={shipping.ward}
                        maxLength={100} placeholder="Ví dụ Phường Cửa Nam" {...fieldState("ward")}
                        onChange={(event) => props.onShipping("ward", event.target.value)} />
                      {fieldError("ward")}
                    </label>
                    <label className="checkout-address">Địa chỉ chi tiết
                      <textarea rows={2} required autoComplete="section-shipping shipping street-address" value={shipping.address} maxLength={500}
                        placeholder="Số nhà, tên đường, thôn/xóm, tòa nhà hoặc số căn hộ" {...fieldState("address")}
                        onChange={(event) => props.onShipping("address", event.target.value)} />
                      {fieldError("address")}
                    </label>
                    <div className="checkout-address checkout-location">
                      <div className="checkout-location-actions">
                        <button type="button" className="checkout-location-button" onClick={captureLocation} disabled={locating}>
                          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" />
                          </svg>
                          {locating ? "Đang lấy vị trí…" : shipping.location ? "Cập nhật vị trí hiện tại" : "Dùng vị trí hiện tại"}
                        </button>
                        {locating ? <button type="button" className="store-text-button" onClick={() => {
                          locationRequest.current += 1;
                          setLocating(false);
                        }}>Hủy lấy vị trí</button> : shipping.location &&
                          <button type="button" className="store-text-button" onClick={() => {
                            props.onLocation(null);
                            setLocationError("");
                          }}>Xóa vị trí</button>}
                      </div>
                      {shipping.location ? <p role="status">Đã gắn vị trí giao hàng{shipping.location.accuracy_m != null ? ` · Sai số khoảng ${shipping.location.accuracy_m} m` : ""}.</p>
                        : <p>Vị trí là tùy chọn và được lưu cùng đơn để hỗ trợ giao hàng.</p>}
                      {(locationError || fieldErrors.location) && <span className="checkout-field-error" role="alert">{locationError || fieldErrors.location}</span>}
                    </div>
                  </fieldset>
                </section>
                <section className="store-glass checkout-card">
                  <h2>Phương thức thanh toán</h2>
                  <label className="checkout-method">
                    <input type="radio" name="payment" checked={props.method === "COD"} onChange={() => props.onMethod("COD")} />
                    <span>
                      <strong>{isPreorderCheckout ? "Thanh toán khi xác nhận / nhận hàng (COD)" : "Thanh toán khi nhận hàng (COD)"}</strong>
                      {isPreorderCheckout && <small>Thanh toán cọc 10% ({money(payableAmount)}); phần còn lại {money(remainingAmount)} thanh toán khi nhận hàng.</small>}
                    </span>
                  </label>
                  <label className="checkout-method">
                    <input type="radio" name="payment" checked={props.method === "VIETQR"} disabled={!props.vietqrAvailable} onChange={() => props.onMethod("VIETQR")} />
                    <span><strong>{isPreorderCheckout ? "Chuyển khoản đặt cọc 10% qua VietQR" : "Chuyển khoản qua VietQR"}</strong><small>{props.vietqrAvailable ? (isPreorderCheckout ? `Quét mã QR chuyển khoản trước 10% (${money(payableAmount)}); phần còn lại ${money(remainingAmount)} thanh toán khi nhận hàng.` : "Sau khi đặt hàng, quét mã QR có sẵn số tiền và nội dung chuyển khoản.") : "Khả dụng sau khi cửa hàng thiết lập tài khoản nhận tiền."}</small></span>
                  </label>
                </section>
              </form>
            ) : <section className="store-glass checkout-card"><h2>Thông tin giao hàng</h2><p>Đăng nhập để nhập địa chỉ và theo dõi đơn hàng.</p></section>}
          </div>
          <aside className="store-glass checkout-card checkout-summary">
            <h2>Tóm tắt đơn hàng</h2>
            <VoucherPicker key={token ?? "guest"} token={token} subtotal={props.subtotal} applied={props.appliedCode}
              error={props.promoError} busy={loading || props.applyingCode} onSelect={props.onApply} onSignIn={props.onSignIn} />
            <dl>
              <div><dt>{isPreorderCheckout ? "Giá trị sản phẩm" : "Tạm tính"}</dt><dd>{money(props.subtotal)}</dd></div>
              {props.appliedCode && <div><dt>Giảm giá {props.appliedCode}<button type="button" disabled={loading} className="store-text-button" onClick={props.onRemoveCode}>Bỏ mã</button></dt><dd>−{money(props.discount)}</dd></div>}
              {isPreorderCheckout ? <>
                {props.discount > 0 && <div><dt>Tổng giá trị sau giảm</dt><dd>{money(fullTotal)}</dd></div>}
                <div className="checkout-total"><dt>Thanh toán đặt trước (10%)</dt><dd>{money(payableAmount)}</dd></div>
                <div><dt>Còn lại khi nhận hàng (90%)</dt><dd>{money(remainingAmount)}</dd></div>
              </> : (
                <div className="checkout-total"><dt>Tổng thanh toán</dt><dd>{money(fullTotal)}</dd></div>
              )}
            </dl>
            {props.error && <div className="checkout-field-error" role="alert">
              <p>{props.error}</p>
              {props.needsRefresh && <button type="button" disabled={loading} className="store-text-button" onClick={props.onRefresh}>{isBuyNow ? "Cập nhật giá & tồn kho" : "Cập nhật giỏ hàng"}</button>}
            </div>}
            {signedIn ? <button type="submit" form="checkout-form" disabled={loading || props.applyingCode || locating} className="checkout-primary">{loading ? "Đang xử lý…" : isPreorderCheckout ? (props.method === "VIETQR" ? "Xác nhận đặt trước & nhận mã QR" : "Xác nhận đặt trước") : (props.method === "VIETQR" ? "Đặt hàng và nhận mã QR" : "Đặt hàng ngay")}</button>
              : <button type="button" className="checkout-primary" onClick={props.onSignIn}>{isPreorderCheckout ? "Đăng nhập để đặt trước" : "Đăng nhập để đặt hàng"}</button>}
          </aside>
        </div>
      )}
    </section>
  );
}
