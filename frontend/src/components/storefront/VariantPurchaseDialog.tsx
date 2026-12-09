import { useEffect, useRef, useState } from "react";
import type { VariantInfo } from "@/components/product/ProductDetailClient";
import ProductVisual from "@/components/product/ProductVisual";
import VariantSelector, { preferredVariant } from "@/components/product/VariantSelector";
import { money, type ProductItem } from "./Storefront";

export type PurchaseAction = "cart" | "buy";

interface Props {
  product: ProductItem;
  variants: VariantInfo[];
  action: PurchaseAction;
  onDismiss: () => void;
  onConfirm: (variant: VariantInfo) => void;
}

export default function VariantPurchaseDialog({ product, variants, action, onDismiss, onConfirm }: Props) {
  const [variant, setVariant] = useState(() => preferredVariant(variants));
  const dialog = useRef<HTMLDialogElement>(null);
  const available = variant.stock_quantity > 0;
  const unavailableMessage = action === "cart" ? "Chọn phiên bản còn hàng để thêm vào giỏ." : "Chưa có hàng · Có thể đặt trước";
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  return (
    <dialog ref={dialog} className="variant-dialog store-glass-dialog" aria-labelledby="variant-dialog-title"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}>
      <header>
        <h2 id="variant-dialog-title">Chọn phiên bản</h2>
        <button type="button" aria-label="Đóng cửa sổ chọn phiên bản" onClick={onDismiss}>✕</button>
      </header>
      <div className="variant-summary">
        <ProductVisual name={product.name} productType={product.product_type} specs={product.specs_json} imageUrl={variant.image_url} size="sm" />
        <div aria-live="polite">
          <h3>{product.name}</h3>
          <strong>{money(Number(variant.price))}</strong>
          <p>{available ? `Còn ${variant.stock_quantity} sản phẩm` : unavailableMessage}</p>
        </div>
      </div>
      <VariantSelector variants={variants} value={variant} onChange={setVariant} />
      <button type="button" className="checkout-primary" disabled={action === "cart" && !available} onClick={() => onConfirm(variant)}>
        {action === "cart" ? "Thêm vào giỏ" : available ? "Mua ngay" : "Đặt trước"}
      </button>
    </dialog>
  );
}
