"use client";

import React, { useState } from "react";
import {
  useProductDwellTracker,
} from "@/hooks/useBehaviorTracker";
import ProductVisual from "@/components/product/ProductVisual";
import ProductGallery from "@/components/product/ProductGallery";
import { variantGallery, type GalleryImage } from "@/components/product/gallery";
import { variantName } from "@/components/product/variantName";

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
  onSelectProduct?: (productId: number) => void;
  onToggleCompare?: (product: any) => void;
  onToggleWishlist?: (productId: number) => void;
  isWishlisted?: boolean;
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
  onSelectProduct,
  onToggleCompare,
  onToggleWishlist,
  isWishlisted = false,
}: ProductDetailProps) {
  const variants = product.variants ?? [];
  const [selectedVariant, setSelectedVariant] = useState(() => variants.find((variant) => variant.stock_quantity > 0) ?? variants[0] ?? null);
  const [quantity, setQuantity] = useState(1);
  const maxQuantity = Math.min(20, selectedVariant?.stock_quantity ?? 0);
  const displayName = variantName(product.name, selectedVariant?.storage_gb);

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
    if (onAddToCart && selectedVariant && maxQuantity > 0) {
      void onAddToCart(product.id, selectedVariant, quantity, openDrawer);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-8">
      {/* Main Product Showcase Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Studio Visual & Retail Commitments */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
            <div className="group relative">
              <ProductGallery key={selectedVariant?.id ?? product.id} images={variantGallery(selectedVariant)}
                name={displayName} productType={product.product_type} brandName={product.brand_name}
                specs={product.specs_json} />
              {Boolean(product.avg_rating) && (
                <div className="pointer-events-none absolute right-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-amber-500 shadow-sm backdrop-blur">
                  ★ {product.avg_rating} / 5.0
                </div>
              )}
            </div>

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
                  <span className="text-xs font-mono text-slate-400">
                    Mã SP: {selectedVariant.sku}
                  </span>
                )}
              </div>

              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {displayName}
              </h1>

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

              {/* Variants Selector */}
              {variants.length > 0 && (
                <div className="mt-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                    Tùy chọn phiên bản & màu sắc:
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {variants.map((v) => {
                      const active = selectedVariant?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => { setSelectedVariant(v); setQuantity(1); }}
                          className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                            active
                              ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              {v.color}
                              {v.storage_gb ? ` • ${v.storage_gb}GB` : ""}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Sẵn có: {v.stock_quantity} sản phẩm
                            </div>
                          </div>
                          <div className="text-xs font-extrabold text-rose-600">
                            {formatVND(Number(v.price))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {Object.keys(product.specs_json || {}).length > 0 && <div className="mt-6">
                <p className="mb-2 text-sm font-bold text-slate-800">Cấu hình nổi bật</p>
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Object.entries(product.specs_json).slice(0, 6).map(([key, value]) => (
                    <div key={key} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <dt className="text-sm text-slate-600">{SPEC_LABELS[key] || key}</dt>
                      <dd className="mt-1 text-sm font-bold">{specValue(value)}</dd>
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
                  disabled={!maxQuantity}
                  onClick={() => handleAdd(true)}
                  className="store-primary flex-1 min-w-[180px] rounded-xl px-6 py-3 text-sm font-extrabold shadow-sm"
                >
                  Mua ngay
                </button>

                <button
                  type="button"
                  disabled={!maxQuantity}
                  onClick={() => handleAdd(false)}
                  className="rounded-xl border border-emerald-700 px-5 py-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  + Thêm vào giỏ
                </button>
              </div>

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
        {product.description && (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8" aria-labelledby="product-intro">
            <h2 id="product-intro" className="mb-3 text-xl font-extrabold text-slate-900">Giới thiệu sản phẩm</h2>
            {readDescription(product.description).map((section, index) => (
              <div key={index} className="product-description-section">
                {section.title && <h3>{section.title}</h3>}
                {section.paragraphs.map((paragraph, position) => <p key={position}>{paragraph}</p>)}
              </div>
            ))}
          </section>
        )}

        <section id="thong-so" className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8" aria-labelledby="spec-title">
          <h2 id="spec-title" className="mb-4 text-xl font-extrabold text-slate-900">Thông số kỹ thuật</h2>
          <div className="product-spec-groups">
            {selectedVariant && <div>
              <h3>Phiên bản đang chọn</h3>
              <dl className="product-spec-rows">
                <div><dt>Mã SKU</dt><dd>{selectedVariant.sku}</dd></div>
                <div><dt>Màu sắc</dt><dd>{selectedVariant.color}</dd></div>
                {selectedVariant.ram_gb && <div><dt>RAM</dt><dd>{selectedVariant.ram_gb} GB</dd></div>}
                {selectedVariant.storage_gb && <div><dt>Bộ nhớ trong</dt><dd>{selectedVariant.storage_gb} GB</dd></div>}
              </dl>
            </div>}
            {(product.spec_groups?.length ? product.spec_groups : [{
              title: "Cấu hình",
              rows: Object.entries(product.specs_json || {}).map(([key, value]) => ({ label: SPEC_LABELS[key] || key, value: specValue(value) })),
            }]).filter((group) => group.rows.length > 0).map((group) => (
              <div key={group.title}>
                <h3>{group.title}</h3>
                <dl className="product-spec-rows">
                  {group.rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
                </dl>
              </div>
            ))}
          </div>
          {product.specs_source_url?.startsWith("https://") && <a href={product.specs_source_url} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm font-bold text-emerald-800 underline">Nguồn thông số</a>}
        </section>
      </div>

      {/* Natural Retail Bundle Section (No technical AI labels) */}
      {compatibleItems.length > 0 && (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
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
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 hover:shadow-md"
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
