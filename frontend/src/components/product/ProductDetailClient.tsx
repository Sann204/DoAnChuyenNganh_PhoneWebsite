"use client";

import React, { useState } from "react";
import {
  useProductDwellTracker,
} from "@/hooks/useBehaviorTracker";
import ProductVisual from "@/components/product/ProductVisual";
import ProductGallery from "@/components/product/ProductGallery";
import ProductReviewsSection, { type ReviewSectionTab } from "@/components/product/ProductReviewsSection";
import { variantGallery, type GalleryImage } from "@/components/product/gallery";
import VariantSelector, { preferredVariant } from "./VariantSelector";
import { storageLabel, variantName } from "@/components/product/variantName";

export interface VariantInfo {
  id: number;
  sku: string;
  color: string;
  ram_gb: number | null;
  storage_gb: number | null;
  price: number;
  stock_quantity: number;
  image_url: string;
  gallery_images?: GalleryImage[];
}

export interface SpecGroup {
  title: string;
  rows: { label: string; value: string }[];
}

export interface CompatibleItem {
  id: number;
  name: string;
  slug: string;
  base_price: number;
  avg_rating?: number;
  brand_name?: string;
  compatibility_level: "EXACT_FIT" | "POWER_MATCH" | "ECOSYSTEM";
  default_variant_id?: number;
  available_price?: number;
  image_url?: string;
}

interface ProductDetailProps {
  product: {
    id: number;
    name: string;
    product_type: "PHONE" | "ACCESSORY";
    base_price: number;
    specs_json: Record<string, any>;
    description?: string | null;
    spec_groups?: SpecGroup[];
    specs_source_url?: string | null;
    catalog_source_url?: string | null;
    brand_name?: string;
    category_name?: string;
    avg_rating?: number;
    review_count?: number;
    variants?: VariantInfo[];
  };
  compatibleItems: CompatibleItem[];
  jwtToken?: string | null;
  onAddToCart?: (
    productId: number,
    variant?: VariantInfo,
    quantity?: number,
    openDrawer?: boolean
  ) => Promise<boolean>;
  onBuyNow?: (
    productId: number,
    variant?: VariantInfo,
    quantity?: number
  ) => Promise<boolean>;
  onSelectProduct?: (productId: number) => void;
  initialVariantId?: number;
  onVariantChange?: (variant: VariantInfo) => void;
  onToggleCompare?: (product: any) => void;
  onToggleWishlist?: (productId: number) => void;
  isWishlisted?: boolean;
  onRequireAuth?: () => void;
  onRatingUpdated?: (productId: number, avgRating: number, reviewCount: number) => void;
}

const SPEC_LABELS: Record<string, string> = {
  chip: "Vi xử lý (Chipset)",
  ram_gb: "Dung lượng RAM",
  screen: "Màn hình hiển thị",
  battery_mah: "Dung lượng Pin (mAh)",
  charging_watt: "Công suất sạc nhanh (W)",
  os: "Hệ điều hành",
  camera: "Hệ thống Camera",
  type: "Loại phụ kiện",
  compatible_model: "Thiết bị tương thích",
  magsafe: "Hỗ trợ MagSafe",
  material: "Chất liệu chế tác",
  hardness: "Độ cứng bề mặt",
  wattage: "Công suất đầu ra (W)",
  port: "Cổng giao tiếp",
  tech: "Công nghệ bán dẫn",
  anc: "Chống ồn chủ động (ANC)",
  ecosystem: "Hệ sinh thái tối ưu",
};

const WARRANTY_POLICIES: Record<"PHONE" | "ACCESSORY", Array<{ title: string; detail: string }>> = {
  PHONE: [
    {
      title: "Bảo hành chính hãng 12 tháng",
      detail: "Tiếp nhận theo mã đơn hàng và số IMEI tại trung tâm bảo hành ủy quyền.",
    },
    {
      title: "Lỗi 1 đổi 1 trong 30 ngày đầu",
      detail: "Đổi máy mới cùng phiên bản nếu phát sinh lỗi phần cứng từ nhà sản xuất.",
    },
    {
      title: "Kiểm tra máy khi nhận hàng",
      detail: "Mở kiểm tra ngoại quan và phụ kiện trước khi thanh toán COD hoặc đối soát VietQR.",
    },
    {
      title: "Hộp và phụ kiện chuẩn hãng",
      detail: "Sản phẩm nguyên seal, đầy đủ phụ kiện theo tiêu chuẩn công bố của nhà sản xuất.",
    },
  ],
  ACCESSORY: [
    {
      title: "Bảo hành chính hãng 12 tháng",
      detail: "Áp dụng theo mã đơn hàng đối với lỗi kỹ thuật từ nhà sản xuất.",
    },
    {
      title: "1 đổi 1 trong 30 ngày đầu",
      detail: "Hỗ trợ đổi mới nhanh nếu phụ kiện gặp lỗi hoặc không đúng thông số tương thích.",
    },
    {
      title: "Kiểm tra hàng trước khi nhận",
      detail: "Được kiểm tra tem, mẫu mã và tình trạng nguyên vẹn khi giao nhận.",
    },
    {
      title: "Tư vấn đúng chuẩn tương thích",
      detail: "Đối chiếu chuẩn kết nối, công suất sạc và kích thước máy trước khi giao.",
    },
  ],
};

function specValue(value: unknown) {
  return typeof value === "boolean" ? (value ? "Có hỗ trợ" : "Không") : String(value);
}

function readDescription(description: string) {
  const sections: { title?: string; paragraphs: string[] }[] = [];
  for (const line of description.split("\n")) {
    const value = line.trim();
    if (!value) continue;
    if (value.startsWith("## ")) {
      sections.push({ title: value.slice(3).trim(), paragraphs: [] });
    } else {
      if (!sections.length) sections.push({ paragraphs: [] });
      sections[sections.length - 1].paragraphs.push(value);
    }
  }
  return sections.filter((section) => section.paragraphs.length > 0);
}

export default function ProductDetailClient({
  product,
  jwtToken,
  compatibleItems,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onToggleCompare,
  onToggleWishlist,
  isWishlisted = false,
  initialVariantId,
  onVariantChange,
  onRequireAuth,
  onRatingUpdated,
}: ProductDetailProps) {
  const variants = product.variants ?? [];
  const [selectedVariant, setSelectedVariant] = useState(() => variants.find((variant) => variant.id === initialVariantId) ?? preferredVariant(variants));
  const [quantity, setQuantity] = useState(1);
  const [reviewTab, setReviewTab] = useState<ReviewSectionTab>("reviews");
  const selectedStock = selectedVariant?.stock_quantity ?? 0;
  const isPreorder = !!selectedVariant && selectedStock === 0;
  const maxQuantity = selectedVariant ? (selectedStock > 0 ? Math.min(20, selectedStock) : 20) : 0;
  const displayName = variantName(product.name, selectedVariant?.storage_gb);

  const variantSpec = (label: string, value: unknown) => {
    if (selectedVariant?.ram_gb && ["ram_gb", "RAM", "Dung lượng RAM"].includes(label)) return `${selectedVariant.ram_gb} GB`;
    if (selectedVariant?.storage_gb && ["storage_gb", "Bộ nhớ trong", "Dung lượng lưu trữ"].includes(label)) return storageLabel(selectedVariant.storage_gb);
    return specValue(value);
  };

  useProductDwellTracker(product.id, jwtToken);

  const formatVND = (p: number) =>
    new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(p);

  const displayPrice = selectedVariant
    ? Number(selectedVariant.price)
    : Number(product.base_price);

  const handleAdd = (openDrawer: boolean) => {
    if (onAddToCart && selectedVariant && selectedStock > 0) {
      void onAddToCart(product.id, selectedVariant, quantity, openDrawer);
    }
  };

  const handleBuyNow = () => {
    if (selectedVariant && maxQuantity > 0) {
      if (onBuyNow) {
        void onBuyNow(product.id, selectedVariant, quantity);
      } else if (onAddToCart && selectedStock > 0) {
        void onAddToCart(product.id, selectedVariant, quantity, true);
      }
    }
  };

  return (
    <div className="product-detail mx-auto max-w-7xl px-4 py-6 space-y-8">
      {/* Main Product Showcase Card */}
      <div className="store-glass rounded-3xl border p-4 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Studio Visual & Retail Commitments */}
          <div className="lg:col-span-5 flex flex-col space-y-4">
            <div className="group relative">
              <ProductGallery key={selectedVariant?.id ?? product.id} images={variantGallery(selectedVariant)}
                name={displayName} productType={product.product_type} brandName={product.brand_name}
                specs={product.specs_json} />
              {Number(product.avg_rating) > 0 && (
                <div className="pointer-events-none absolute right-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-amber-800 shadow-sm backdrop-blur">
                  ★ {Number(product.avg_rating).toFixed(1)} / 5.0
                </div>
              )}
            </div>

            <section
              aria-labelledby="warranty-policy-title"
              className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="warranty-policy-title" className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-700">
                    <path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Zm-3-10 2 2 4-4" />
                  </svg>
                  Chính sách bảo hành &amp; Cam kết
                </h2>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  Chính hãng
                </span>
              </div>
              <ul className="space-y-2">
                {WARRANTY_POLICIES[product.product_type].map((policy) => (
                  <li key={policy.title} className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                    <span aria-hidden="true" className="mt-0.5 font-bold text-emerald-700">✓</span>
                    <div>
                      <strong className="font-bold text-slate-900">{policy.title}:</strong>{" "}
                      <span>{policy.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Right Column: Pricing, Variants, Specs & Actions */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 border border-indigo-200">
                  {product.product_type === "PHONE"
                    ? "ĐIỆN THOẠI CHÍNH HÃNG"
                    : "PHỤ KIỆN CHÍNH HÃNG"}
                </span>
                {product.category_name && (
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                    {product.category_name}
                  </span>
                )}
                {selectedVariant && (
                  <span className="text-xs font-mono text-slate-600">
                    Mã SP: {selectedVariant.sku}
                  </span>
                )}
              </div>

              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {displayName}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <a
                  href="#danh-gia"
                  onClick={() => setReviewTab("reviews")}
                  className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-emerald-800"
                >
                  <span className="text-amber-500" aria-hidden="true">★</span>
                  <span>
                    {(product.review_count ?? 0) > 0
                      ? `${Number(product.avg_rating ?? 0).toFixed(1)} / 5.0`
                      : "Chưa có đánh giá"}
                  </span>
                  {(product.review_count ?? 0) > 0 && (
                    <span className="font-normal text-slate-500">
                      ({product.review_count} đánh giá)
                    </span>
                  )}
                </a>
                <span className="text-slate-300" aria-hidden="true">•</span>
                <a
                  href="#binh-luan"
                  onClick={(event) => {
                    event.preventDefault();
                    setReviewTab("comments");
                    document.getElementById("danh-gia")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="font-semibold text-emerald-800 hover:underline"
                >
                  Bình luận &amp; Hỏi đáp
                </a>
              </div>

              {/* Price Box */}
              <div className="mt-4 flex flex-wrap items-baseline gap-3 rounded-2xl bg-gradient-to-r from-rose-50 via-orange-50/40 to-transparent p-4 border border-rose-100">
                <span className="text-3xl font-black text-rose-600">
                  {product.catalog_source_url && selectedVariant?.stock_quantity === 0 && <span className="block text-xs font-bold text-slate-600">Giá tham khảo</span>}
                  {formatVND(displayPrice)}
                </span>
                {selectedVariant && (
                  <span
                    className={`ml-auto text-xs font-bold px-2.5 py-1 rounded-full ${
                      selectedVariant.stock_quantity > 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {selectedVariant.stock_quantity > 0
                      ? `Còn hàng (${selectedVariant.stock_quantity})`
                      : product.catalog_source_url ? "Chưa có hàng" : "Tạm hết hàng"}
                  </span>
                )}
              </div>

              {selectedVariant && (
                <div className="mt-5">
                  <VariantSelector variants={variants} value={selectedVariant} onChange={(variant) => {
                    setSelectedVariant(variant);
                    setQuantity(1);
                    onVariantChange?.(variant);
                  }} />
                </div>
              )}

              {Object.keys(product.specs_json || {}).length > 0 && <div className="mt-6">
                <p className="mb-2 text-sm font-bold text-slate-800">Cấu hình nổi bật</p>
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Object.entries(product.specs_json).slice(0, 6).map(([key, value]) => (
                    <div key={key} className="min-w-0 rounded-xl border border-emerald-900/10 bg-white/45 p-3">
                      <dt className="text-sm text-slate-600">{SPEC_LABELS[key] || key}</dt>
                      <dd className="mt-1 text-sm font-bold">{variantSpec(key, value)}</dd>
                    </div>
                  ))}
                </dl>
                <a href="#thong-so" className="mt-2 inline-block text-sm font-bold text-emerald-800 underline">Xem đầy đủ thông số</a>
              </div>}
            </div>

            {/* Action Buttons */}
            <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center rounded-xl border border-slate-300 bg-white">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3.5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-l-xl"
                  >
                    −
                  </button>
                  <span className="px-4 text-sm font-bold text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={quantity >= maxQuantity}
                    onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                    className="px-3.5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-r-xl"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!selectedVariant || maxQuantity < 1}
                  onClick={handleBuyNow}
                  className={`${isPreorder ? "bg-amber-700 hover:bg-amber-800 text-white" : "store-primary"} flex-1 min-w-[180px] rounded-xl px-6 py-3 text-sm font-extrabold shadow-sm disabled:opacity-50`}
                >
                  {isPreorder ? "Đặt trước" : "Mua ngay"}
                </button>

                <button
                  type="button"
                  disabled={!selectedVariant || selectedStock < 1}
                  onClick={() => handleAdd(false)}
                  className="rounded-xl border border-emerald-700 px-5 py-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  + Thêm vào giỏ
                </button>
              </div>

              {isPreorder && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
                  Đặt trước chỉ cần thanh toán trước <strong>10%</strong> ({formatVND(Math.round(displayPrice * quantity * 0.1))}); phần còn lại thanh toán khi nhận hàng.
                </p>
              )}

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleCompare?.(product)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <span>⇄</span> So sánh thông số
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWishlist?.(product.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    isWishlisted
                      ? "border-rose-200 bg-rose-50 text-rose-600"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{isWishlisted ? "♥" : "♡"}</span>{" "}
                  {isWishlisted ? "Đã yêu thích" : "Yêu thích"}
                </button>
              </div>

            </div>
          </div>
        </div>
      </div>

      <div className="product-information">
        <div className="min-w-0 space-y-6">
          {product.description && (
            <section className="store-glass rounded-3xl border p-5 sm:p-8" aria-labelledby="product-intro">
              <h2 id="product-intro" className="mb-3 text-xl font-extrabold text-slate-900">Giới thiệu sản phẩm</h2>
              {readDescription(product.description).map((section, index) => (
                <div key={index} className="product-description-section">
                  {section.title && <h3>{section.title}</h3>}
                  {section.paragraphs.map((paragraph, position) => <p key={position}>{paragraph}</p>)}
                </div>
              ))}
            </section>
          )}

          <ProductReviewsSection
            productId={product.id}
            productName={displayName}
            variants={variants}
            selectedVariantId={selectedVariant?.id ?? null}
            jwtToken={jwtToken}
            activeTab={reviewTab}
            onTabChange={setReviewTab}
            onRequireAuth={onRequireAuth ?? (() => {})}
            onRatingUpdated={onRatingUpdated}
          />
        </div>

        <section id="thong-so" className="store-glass rounded-3xl border p-5 sm:p-8" aria-labelledby="spec-title">
          <h2 id="spec-title" className="mb-4 text-xl font-extrabold text-slate-900">Thông số kỹ thuật</h2>
          <div className="product-spec-groups">
            {selectedVariant && <div>
              <h3>Phiên bản đang chọn</h3>
              <dl className="product-spec-rows">
                <div><dt>Mã SKU</dt><dd>{selectedVariant.sku}</dd></div>
                <div><dt>Màu sắc</dt><dd>{selectedVariant.color}</dd></div>
                {selectedVariant.ram_gb && <div><dt>RAM</dt><dd>{selectedVariant.ram_gb} GB</dd></div>}
                {selectedVariant.storage_gb && <div><dt>Bộ nhớ trong</dt><dd>{storageLabel(selectedVariant.storage_gb)}</dd></div>}
              </dl>
            </div>}
            {(product.spec_groups?.length ? product.spec_groups : [{
              title: "Cấu hình",
              rows: Object.entries(product.specs_json || {}).map(([key, value]) => ({ label: SPEC_LABELS[key] || key, value: specValue(value) })),
            }]).filter((group) => group.rows.length > 0).map((group) => (
              <div key={group.title}>
                <h3>{group.title}</h3>
                <dl className="product-spec-rows">
                  {group.rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{variantSpec(row.label, row.value)}</dd></div>)}
                </dl>
              </div>
            ))}
          </div>
          {product.specs_source_url?.startsWith("https://") && <a href={product.specs_source_url} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm font-bold text-emerald-800 underline">Nguồn thông số</a>}
        </section>
      </div>

      {/* Natural Retail Bundle Section (No technical AI labels) */}
      {compatibleItems.length > 0 && (
        <div className="store-glass rounded-3xl border p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              {product.product_type === "PHONE"
                ? "Phụ kiện tương thích"
                : "Điện thoại tương thích"}
            </h2>
            <p className="text-xs text-slate-500">
              Các sản phẩm còn hàng có thông tin tương thích với {displayName}.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {compatibleItems.map((item) => (
              <div
                key={item.id}
                className="group flex flex-col justify-between rounded-2xl border border-emerald-900/15 bg-white/55 p-4 transition hover:border-emerald-800/45 hover:shadow-md"
              >
                <button type="button" onClick={() => onSelectProduct?.(item.id)} className="text-left">
                  <ProductVisual
                    name={item.name}
                    productType={
                      product.product_type === "PHONE" ? "ACCESSORY" : "PHONE"
                    }
                    brandName={item.brand_name}
                    imageUrl={item.image_url}
                    size="sm"
                  />
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-indigo-600 line-clamp-2">
                    {item.name}
                  </h3>
                  <p className="text-sm text-emerald-800">{{
                    EXACT_FIT: "Vừa đúng mẫu máy",
                    POWER_MATCH: "Công suất sạc phù hợp",
                    ECOSYSTEM: "Tương thích hệ sinh thái",
                  }[item.compatibility_level]}</p>
                </button>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-sm font-extrabold text-rose-600">
                    {formatVND(Number(item.available_price ?? item.base_price))}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectProduct?.(item.id)}
                    className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-600"
                  >
                    Xem phiên bản
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
