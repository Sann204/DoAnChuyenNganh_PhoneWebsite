import type { FormEvent } from "react";
import ProductVisual from "@/components/product/ProductVisual";
import { money } from "@/components/storefront/Storefront";

export interface CartItem {
  variantId: number;
  productId: number;
  productName: string;
  productType: "PHONE" | "ACCESSORY";
  brandName: string;
  sku: string;
  color: string;
  storageGb: number | null;
  unitPrice: number;
  quantity: number;
  maxStock: number;
  imageUrl?: string;
}

export interface ShippingFields {
  recipient_name: string;
  phone: string;
  address: string;
}

export type PaymentMethod = "COD" | "VIETQR";

export const shippingHints: Record<keyof ShippingFields, string> = {
  recipient_name: "Nhập tên người nhận từ 2 ký tự.",
  phone: "Nhập số điện thoại Việt Nam gồm 10 chữ số bắt đầu bằng 0, hoặc +84 và 9 chữ số.",
  address: "Nhập địa chỉ giao hàng đầy đủ, từ 8 ký tự.",
};

export const normalizedPhone = (phone: string) => phone.trim().replace(/[ -]/g, "");
export const validPhone = (phone: string) => /^(0\d{9}|\+84\d{9})$/.test(normalizedPhone(phone));

interface Props {
  cart: CartItem[];
  shipping: ShippingFields;
  fieldErrors: Partial<ShippingFields>;
  signedIn: boolean;
  loading: boolean;
  error: string;
  needsRefresh: boolean;
  method: PaymentMethod;
  vietqrAvailable: boolean;
  subtotal: number;
  discount: number;
  promo: string;
  appliedCode: string;
  promoError: string;
  applyingCode: boolean;
  onShipping: (field: keyof ShippingFields, value: string) => void;
  onMethod: (method: PaymentMethod) => void;
  onPromo: (value: string) => void;
  onApply: (event: FormEvent) => void;
  onRemoveCode: () => void;
  onOpenProduct: (id: number) => void;
  onQuantity: (id: number, delta: number) => void;
  onRefresh: () => void;
  onCheckout: (event: FormEvent) => void;
  onSignIn: () => void;
  onContinueShopping: () => void;
}

export default function CartCheckout(props: Props) {
  const { cart, shipping, fieldErrors, signedIn, loading } = props;
  return (
    <section className="store-shell checkout-page" aria-labelledby="checkout-title">
      <header className="checkout-heading">
        <div>
          <h1 id="checkout-title">Giỏ hàng</h1>
          <p>{cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm</p>
        </div>
        <button type="button" onClick={props.onContinueShopping} className="store-text-button">Tiếp tục mua sắm</button>
      </header>
      {cart.length === 0 ? <div className="store-empty"><p>Giỏ hàng của bạn đang trống.</p><button type="button" onClick={props.onContinueShopping}>Xem sản phẩm</button></div> : (
        <div className="checkout-grid">
          <div className="checkout-stack">
            <section className="checkout-card">
              <h2>Sản phẩm đã chọn</h2>
              {cart.map((item) => (
                <div className="checkout-item" key={item.variantId}>
                  <button type="button" className="checkout-item-thumb" aria-label={`Xem ${item.productName}`} onClick={() => props.onOpenProduct(item.productId)}>
                    <ProductVisual name={item.productName} productType={item.productType} imageUrl={item.imageUrl} size="sm" />
                  </button>
                  <div>
                    <button type="button" className="checkout-item-name" onClick={() => props.onOpenProduct(item.productId)}>{item.productName}</button>
                    <p>{item.color}{item.storageGb ? ` · ${item.storageGb} GB` : ""}</p>
                    <strong>{money(item.unitPrice)}</strong>
                  </div>
                  <div className="checkout-quantity">
                    <div>
                      <button type="button" aria-label="Giảm số lượng" disabled={loading} onClick={() => props.onQuantity(item.variantId, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label="Tăng số lượng" disabled={loading || item.quantity >= item.maxStock} onClick={() => props.onQuantity(item.variantId, 1)}>+</button>
                    </div>
                    <button type="button" className="store-text-button" disabled={loading} onClick={() => props.onQuantity(item.variantId, -item.quantity)}>Xóa</button>
                  </div>
                </div>
              ))}
            </section>
            {signedIn ? (
              <form id="checkout-form" className="checkout-stack" onSubmit={props.onCheckout} noValidate>
                <section className="checkout-card">
                  <h2>Thông tin giao hàng</h2>
                  <div className="checkout-fields">
                    {([
                      ["recipient_name", "Người nhận", "name", "text"],
                      ["phone", "Số điện thoại", "tel", "tel"],
                    ] as const).map(([field, label, autoComplete, type]) => (
                      <label key={field}>{label}
                        <input value={shipping[field]} required type={type} autoComplete={autoComplete} aria-invalid={!!fieldErrors[field]}
                          aria-describedby={fieldErrors[field] ? `checkout-${field}-error` : undefined}
                          onChange={(event) => props.onShipping(field, event.target.value)} />
                        {fieldErrors[field] && <span className="checkout-field-error" id={`checkout-${field}-error`}>{fieldErrors[field]}</span>}
                      </label>
                    ))}
                    <label className="checkout-address">Địa chỉ nhận hàng
                      <textarea rows={2} required autoComplete="street-address" value={shipping.address} maxLength={500}
                        aria-invalid={!!fieldErrors.address} aria-describedby={fieldErrors.address ? "checkout-address-error" : undefined}
                        onChange={(event) => props.onShipping("address", event.target.value)} />
                      {fieldErrors.address && <span id="checkout-address-error" className="checkout-field-error">{fieldErrors.address}</span>}
                    </label>
                  </div>
                </section>
                <section className="checkout-card">
                  <h2>Phương thức thanh toán</h2>
                  <label className="checkout-method">
                    <input type="radio" name="payment" checked={props.method === "COD"} onChange={() => props.onMethod("COD")} />
                    <span><strong>Thanh toán khi nhận hàng (COD)</strong></span>
                  </label>
                  <label className="checkout-method">
                    <input type="radio" name="payment" checked={props.method === "VIETQR"} disabled={!props.vietqrAvailable} onChange={() => props.onMethod("VIETQR")} />
                    <span><strong>Chuyển khoản qua VietQR</strong><small>{props.vietqrAvailable ? "Mã QR sẽ hiển thị sau khi đặt hàng." : "Khả dụng sau khi cửa hàng thiết lập tài khoản nhận tiền."}</small></span>
                  </label>
                </section>
              </form>
            ) : <section className="checkout-card"><h2>Thông tin giao hàng</h2><p>Đăng nhập để nhập địa chỉ và theo dõi đơn hàng.</p></section>}
          </div>
          <aside className="checkout-card checkout-summary">
            <h2>Tóm tắt đơn hàng</h2>
            <form className="checkout-promo" onSubmit={props.onApply}>
              <label htmlFor="promo-code">Mã giảm giá</label>
              <div>
                <input id="promo-code" value={props.promo} maxLength={24} placeholder="Nhập mã giảm giá" aria-invalid={!!props.promoError}
                  onChange={(event) => props.onPromo(event.target.value)} />
                <button type="submit" disabled={loading || props.applyingCode || !props.promo.trim()}>{props.applyingCode ? "Đang kiểm tra…" : "Áp dụng"}</button>
              </div>
              {props.promoError && <span role="alert" className="checkout-field-error">{props.promoError}</span>}
            </form>
            <dl>
              <div><dt>Tạm tính</dt><dd>{money(props.subtotal)}</dd></div>
              {props.appliedCode && <div><dt>Giảm giá {props.appliedCode}<button type="button" disabled={loading} className="store-text-button" onClick={props.onRemoveCode}>Bỏ mã</button></dt><dd>−{money(props.discount)}</dd></div>}
              <div className="checkout-total"><dt>Tổng thanh toán</dt><dd>{money(props.subtotal - props.discount)}</dd></div>
            </dl>
            {props.error && <div className="checkout-field-error" role="alert">
              <p>{props.error}</p>
              {props.needsRefresh && <button type="button" disabled={loading} className="store-text-button" onClick={props.onRefresh}>Cập nhật giỏ hàng</button>}
            </div>}
            {signedIn ? <button type="submit" form="checkout-form" disabled={loading || props.applyingCode} className="checkout-primary">{loading ? "Đang xử lý…" : props.method === "VIETQR" ? "Đặt hàng và nhận mã QR" : "Đặt hàng ngay"}</button>
              : <button type="button" className="checkout-primary" onClick={props.onSignIn}>Đăng nhập để đặt hàng</button>}
          </aside>
        </div>
      )}
    </section>
  );
}
