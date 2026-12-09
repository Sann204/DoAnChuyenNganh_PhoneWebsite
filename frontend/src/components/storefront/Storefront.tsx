"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoCarousel } from "@/hooks/useAutoCarousel";
import { getOrCreateSessionId } from "@/hooks/useBehaviorTracker";
import { preferredVariant } from "@/components/product/VariantSelector";
import { storageLabel } from "@/components/product/variantName";
import type { PurchaseAction } from "./VariantPurchaseDialog";
import ProductVisual from "@/components/product/ProductVisual";
import type { CompatibleItem, SpecGroup, VariantInfo } from "@/components/product/ProductDetailClient";

export interface ProductItem {
  id: number;
  name: string;
  slug: string;
  product_type: "PHONE" | "ACCESSORY";
  base_price: number;
  specs_json: Record<string, any>;
  description?: string | null;
  spec_groups?: SpecGroup[];
  specs_source_url?: string | null;
  catalog_source_url?: string | null;
  avg_rating: number;
  review_count?: number;
  brand_id: number;
  brand_name: string;
  category_id: number;
  category_name: string;
  total_stock?: number;
  variants?: VariantInfo[];
  compatibleItems?: CompatibleItem[];
}

type ProductType = "" | "PHONE" | "ACCESSORY";
type Category = { id: number; name: string; category_group: string };
type ChooseCategory = (type: ProductType, category?: number | null) => void;

const iconPaths = {
  logo: "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 14h2",
  search: "m21 21-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  cart: "M4 8h16l1 13H3L4 8Zm4 0V6a4 4 0 0 1 8 0v2",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
  orders: "M4 7 12 3l8 4v10l-8 4-8-4V7Zm0 0 8 4 8-4m-8 4v10",
  compare: "M8 6h13m-4-4 4 4-4 4M16 18H3m4-4-4 4 4 4",
  charger: "M8 3v5m8-5v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4",
  headphones: "M3 14v-2a9 9 0 0 1 18 0v2M7 12H5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h2v-7Zm10 0h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2v-7Z",
  shield: "M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Zm-3-10 2 2 4-4",
  watch: "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm1 0V3.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V6m-6 12v2.5a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V18m-3-8.5V12l2 1.2",
  sliders: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-5 2v4",
  grid: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z",
  check: "m5 12 4 4L19 6",
  clock: "M12 6v6l4 2.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  pin: "M12 21s-7-5.7-7-11a7 7 0 1 1 14 0c0 5.3-7 11-7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5.1 3h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L9 10.9a16 16 0 0 0 4.1 4.1l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z",
  chat: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z",
  mail: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm17 2-9 6-9-6",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  pause: "M9 5v14m6-14v14",
  play: "m8 5 11 7-11 7V5Z",
} as const;

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

export const money = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;

interface SuggestedKeyword {
  keyword: string;
  score: number;
  source: "recent" | "recommended" | "popular";
}

interface SuggestedProduct {
  product_id: number;
  variant_id: number | null;
  name: string;
  product_type: "PHONE" | "ACCESSORY";
  brand_name: string;
  category_name: string;
  price: number;
  stock_quantity: number;
  image_url: string | null;
  catalog_source_url: string | null;
  score: number;
  reason: string;
  algo: string;
}

interface SearchSuggestionsResponse {
  query: string;
  shopping_context: string;
  anchor_phone_id: number | null;
  keywords: SuggestedKeyword[];
  suggestions: SuggestedProduct[];
}

interface HeaderProps {
  keyword: string;
  token?: string | null;
  customer: { userId: string | null; fullName: string };
  cartCount: number;
  wishlistCount: number;
  compareCount: number;
  filterType: ProductType;
  activeCategoryId: number | null;
  categories: Category[];
  onHome: () => void;
  onSearch: (query: string) => void;
  onOpenProduct: (id: number, variantId?: number) => void;
  onCategory: ChooseCategory;
  onCart: () => void;
  onWishlist: () => void;
  onOrders: () => void;
  onCompare: () => void;
  onAccount: () => void;
}

const QUICK_ACCESSORY_NAV = [
  { label: "Đồng hồ thông minh", icon: "watch", match: /đồng hồ thông minh/i },
  { label: "Cáp & sạc", icon: "charger", match: /củ sạc|cáp sạc/i },
  { label: "Tai nghe", icon: "headphones", match: /tai nghe/i },
  { label: "Ốp lưng", icon: "shield", match: /ốp lưng/i },
] as const;

export function StoreHeader({ keyword, token, customer, cartCount, wishlistCount, compareCount, filterType, activeCategoryId, categories, onHome, onSearch, onOpenProduct, onCategory, onCart, onWishlist, onOrders, onCompare, onAccount }: HeaderProps) {
  const [draft, setDraft] = useState(keyword);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<SearchSuggestionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [refreshSeed, setRefreshSeed] = useState(0);
  const searchFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => { setDraft(keyword); }, [keyword]);

  useEffect(() => {
    const handleRefresh = () => setRefreshSeed((prev) => prev + 1);
    window.addEventListener("ai-recommendations-refresh", handleRefresh);
    return () => window.removeEventListener("ai-recommendations-refresh", handleRefresh);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!searchFormRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = draft.trim();
    const controller = new AbortController();
    const delay = trimmed ? 140 : 0;
    const timer = window.setTimeout(() => {
      setLoading(true);
      const api = process.env.NEXT_PUBLIC_API_URL || "";
      const params = new URLSearchParams({
        q: trimmed,
        limit: "6",
        session_id: getOrCreateSessionId(),
      });
      fetch(`${api}/api/v1/search/suggestions?${params}`, {
        signal: controller.signal,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload: SearchSuggestionsResponse | null) => {
          if (!controller.signal.aborted && payload) {
            setData(payload);
            setActiveIndex(-1);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, draft, token, refreshSeed]);

  const keywords = data?.keywords ?? [];
  const suggestions = data?.suggestions ?? [];
  const totalOptions = keywords.length + suggestions.length;
  const trimmedDraft = draft.trim();

  const submitSearch = (query: string) => {
    setDraft(query);
    setOpen(false);
    setActiveIndex(-1);
    onSearch(query);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (open) {
        event.stopPropagation();
        setOpen(false);
        setActiveIndex(-1);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalOptions > 0) {
        setActiveIndex((prev) => (prev + 1) % totalOptions);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      if (!open || totalOptions === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1));
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0 && activeIndex < totalOptions) {
      event.preventDefault();
      if (activeIndex < keywords.length) {
        submitSearch(keywords[activeIndex].keyword);
      } else {
        const picked = suggestions[activeIndex - keywords.length];
        if (picked) {
          setOpen(false);
          setActiveIndex(-1);
          onOpenProduct(picked.product_id, picked.variant_id ?? undefined);
        }
      }
    }
  };

  return (
    <header className="store-header">
      <div className="store-shell store-header-main">
        <button type="button" className="store-logo" onClick={() => { setDraft(""); setOpen(false); onHome(); }} aria-label="PhoneStore, trang chủ">
          <span className="store-logo-mark"><Icon name="logo" /></span>
          <span>Phone<span>Store</span></span>
        </button>
        <form
          ref={searchFormRef}
          role="search"
          className="store-search"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch(draft);
          }}
        >
          <Icon name="search" />
          <input
            type="search"
            maxLength={100}
            autoComplete="off"
            aria-label="Tìm sản phẩm"
            aria-expanded={open}
            aria-controls="store-search-suggestions"
            placeholder="Tìm điện thoại, phụ kiện…"
            value={draft}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setDraft(event.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
          />
          <button type="submit">Tìm kiếm</button>

          {open && (keywords.length > 0 || suggestions.length > 0 || loading || trimmedDraft.length > 0) && (
            <div id="store-search-suggestions" className="store-search-dropdown" role="region" aria-label="Gợi ý tìm kiếm">
              {keywords.length > 0 && (
                <div className="store-search-section">
                  <div className="store-search-heading">
                    <span>
                      {trimmedDraft
                        ? "Từ khóa gợi ý"
                        : keywords.some((item) => item.source === "recent")
                        ? "Tìm kiếm gần đây & Đề xuất"
                        : "Từ khóa đề xuất"}
                    </span>
                  </div>
                  <div className="store-search-chips">
                    {keywords.map((entry, idx) => (
                      <button
                        key={entry.keyword}
                        type="button"
                        data-active={activeIndex === idx}
                        className="store-search-chip"
                        onClick={() => submitSearch(entry.keyword)}
                      >
                        <Icon name={entry.source === "recent" ? "clock" : "search"} />
                        <span>{entry.keyword}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="store-search-section">
                <div className="store-search-heading">
                  <span>{trimmedDraft ? "Sản phẩm phù hợp nhất" : "Sản phẩm gợi ý cho bạn"}</span>
                  {loading && <span className="store-search-status">Đang cập nhật…</span>}
                </div>
                {suggestions.length === 0 ? (
                  !loading && trimmedDraft ? (
                    <p className="store-search-empty">
                      Chưa có gợi ý trực tiếp cho “{trimmedDraft}”. Nhấn Tìm kiếm để xem toàn bộ danh mục.
                    </p>
                  ) : null
                ) : (
                  <ul className="store-search-list">
                    {suggestions.map((item, idx) => {
                      const optionIdx = keywords.length + idx;
                      const inStock = item.stock_quantity > 0;
                      return (
                        <li key={item.product_id}>
                          <button
                            type="button"
                            data-active={activeIndex === optionIdx}
                            className="store-search-item"
                            onClick={() => {
                              setOpen(false);
                              setActiveIndex(-1);
                              onOpenProduct(item.product_id, item.variant_id ?? undefined);
                            }}
                          >
                            <span className="store-search-thumb">
                              <ProductVisual
                                name={item.name}
                                productType={item.product_type}
                                brandName=""
                                imageUrl={item.image_url ?? undefined}
                                size="sm"
                              />
                            </span>
                            <span className="store-search-meta">
                              <strong className="store-search-name">{item.name}</strong>
                              <small className="store-search-sub">
                                <span className={item.algo === "COMPATIBILITY_BOOST" ? "store-search-reason-match" : ""}>
                                  {item.reason}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className={inStock ? "store-search-stock-ok" : "store-search-stock-pre"}>
                                  {inStock ? "Còn hàng" : item.catalog_source_url ? "Đặt trước" : "Hết hàng"}
                                </span>
                              </small>
                            </span>
                            <strong className="store-search-price">{money(item.price)}</strong>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {trimmedDraft && (
                  <button
                    type="button"
                    className="store-search-all"
                    onClick={() => submitSearch(draft)}
                  >
                    Xem tất cả kết quả cho “{trimmedDraft}” <Icon name="arrow" />
                  </button>
                )}
              </div>
            </div>
          )}
        </form>
        <div className="store-header-actions">
          <button type="button" title="Đơn hàng" onClick={onOrders}><Icon name="orders" /><span>Đơn hàng</span></button>
          <button type="button" title="Tài khoản" onClick={onAccount}><Icon name="user" /><span>{customer.userId ? customer.fullName : "Tài khoản"}</span></button>
          <button type="button" className="store-cart-action" onClick={onCart}><Icon name="cart" /><span>Giỏ hàng</span><b>{cartCount}</b></button>
        </div>
      </div>
      <div className="store-header-nav">
        <nav className="store-shell" aria-label="Danh mục cửa hàng">
          <button type="button" className={!filterType && !activeCategoryId ? "store-nav-active" : ""} onClick={() => onCategory("")}><span className="store-nav-all">Tất cả sản phẩm</span><span className="store-nav-all-compact">Tất cả</span></button>
          <button type="button" className={filterType === "PHONE" && !activeCategoryId ? "store-nav-active" : ""} onClick={() => onCategory("PHONE")}><Icon name="logo" /> Điện thoại</button>
          <button type="button" className={filterType === "ACCESSORY" && !activeCategoryId ? "store-nav-active" : ""} onClick={() => onCategory("ACCESSORY")}><Icon name="grid" /> Phụ kiện</button>
          {QUICK_ACCESSORY_NAV.map((entry) => {
            const category = categories.find((item) => item.category_group === "ACCESSORY" && entry.match.test(item.name));
            const active = Boolean(category && activeCategoryId === category.id);
            return (
              <button
                key={entry.label}
                type="button"
                className={active ? "store-nav-active" : ""}
                onClick={() => onCategory("ACCESSORY", category?.id)}
              >
                <Icon name={entry.icon} /> {entry.label}
              </button>
            );
          })}
          <div className="store-nav-spacer" />
          <button type="button" onClick={onCompare}><Icon name="compare" /> So sánh{compareCount > 0 ? ` (${compareCount})` : ""}</button>
          <button type="button" onClick={onWishlist}><Icon name="heart" /> Yêu thích{wishlistCount > 0 ? ` (${wishlistCount})` : ""}</button>
        </nav>
      </div>
    </header>
  );
}

interface FeaturedPhone {
  id: number;
  name: string;
  featured_summary: string;
  image_url: string;
  price: number;
  stock_quantity: number;
  reference_listing: boolean;
}

export function StoreHero({ onCategory, onOpen }: {
  onCategory: ChooseCategory; onOpen: (id: number) => void;
}) {
  const [featured, setFeatured] = useState<FeaturedPhone[]>([]);
  const [selected, setSelected] = useState(0);
  const phone = featured[selected];
  const carousel = useAutoCarousel(featured.length, selected, setSelected, 5500);
  const choices = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = choices.current;
    const active = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    const button = active.getBoundingClientRect();
    const viewport = strip.getBoundingClientRect();
    if (button.left < viewport.left || button.right > viewport.right) {
      strip.scrollLeft += button.left - viewport.left - (strip.clientWidth - button.width) / 2;
    }
  }, [selected]);

  useEffect(() => {
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_URL || "";
    fetch(`${api}/api/v1/catalog/featured`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!controller.signal.aborted && data?.items) setFeatured(data.items);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <>
      {phone ? <section {...carousel.props} className="store-featured" aria-labelledby="store-title">
        <div className="store-featured-main">
          <div className="store-featured-copy">
            <p id="store-title" className="store-featured-label">Điện thoại nổi bật 2026</p>
            <div key={phone.id} className="store-slide" aria-live={carousel.rotating ? "off" : "polite"}>
              <h1>{phone.name}</h1>
              <p className="store-featured-summary">{phone.featured_summary}</p>
              <p className="store-featured-price">
                {phone.reference_listing && phone.stock_quantity === 0 && <span>Giá tham khảo</span>}
                <strong>{money(Number(phone.price))}</strong>
              </p>
            </div>
            <a href={`/?san-pham=${phone.id}`} onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                onOpen(phone.id);
              }
            }}>Xem sản phẩm <Icon name="arrow" /></a>
          </div>
          <div className="store-featured-image" key={phone.id}>
            <img src={phone.image_url} alt={phone.name} referrerPolicy="no-referrer" />
          </div>
        </div>
        {featured.length > 1 && <button className="store-rotation store-featured-rotation" type="button"
          data-rotation-control onClick={carousel.toggle} aria-label={carousel.playing ? "Tạm dừng banner" : "Phát banner"}>
          <Icon name={carousel.playing ? "pause" : "play"} />
        </button>}
        <div ref={choices} className="store-featured-choices" role="group" aria-label="Chọn mẫu máy nổi bật">
          {featured.map((item, index) => <button type="button" key={item.id}
            aria-pressed={index === selected} onClick={() => setSelected(index)}>{item.name}</button>)}
        </div>
      </section> : <section className="store-hero" aria-labelledby="store-title">
        <div className="store-hero-content">
          <p>Điện thoại & phụ kiện</p>
          <h1 id="store-title">Chọn máy hợp ý.<br />Tìm phụ kiện đúng máy.</h1>
          <p className="store-hero-description">Tìm theo hãng và tầm giá, so sánh cấu hình, rồi chọn đúng phiên bản bạn cần.</p>
          <div className="store-hero-actions">
            <button type="button" onClick={() => onCategory("PHONE")}>Xem điện thoại</button>
            <button type="button" onClick={() => onCategory("ACCESSORY")}>Xem phụ kiện</button>
          </div>
        </div>
      </section>}
    </>
  );
}

interface CatalogProps {
  products: ProductItem[];
  brands: { id: number; name: string }[];
  categories: Category[];
  filterType: ProductType;
  brand: number | null;
  category: number | null;
  price: string;
  sort: string;
  keyword: string;
  page: number;
  pageCount: number;
  total: number;
  loading: boolean;
  error: string;
  wishlist: number[];
  compare: number[];
  onBrand: (value: number | null) => void;
  onCategory: (value: number | null) => void;
  onPrice: (value: string) => void;
  onSort: (value: string) => void;
  onPage: (value: number) => void;
  onReset: () => void;
  onRetry: () => void;
  onOpen: (id: number, variantId?: number) => void;
  onFavorite: (id: number) => void;
  onCompare: (product: ProductItem) => void;
  onPurchase: (product: ProductItem, action: PurchaseAction) => void;
}

export function Catalog({ products, brands, categories, filterType, brand, category, price, sort, keyword, page, pageCount, total, loading, error, wishlist, compare, onBrand, onCategory, onPrice, onSort, onPage, onReset, onRetry, onOpen, onFavorite, onCompare, onPurchase }: CatalogProps) {
  const title = keyword ? `Kết quả cho “${keyword}”` : category
    ? (categories.find((item) => item.id === category)?.name ?? "Sản phẩm")
    : filterType === "PHONE" ? "Điện thoại" : filterType === "ACCESSORY" ? "Phụ kiện" : "Khám phá sản phẩm";
  return (
    <section className="store-catalog" id="catalog" aria-labelledby="catalog-title" aria-busy={loading}>
      <div className="store-catalog-title">
        <h2 id="catalog-title">{title}</h2>
        {!loading && !error && <span>{total} sản phẩm</span>}
      </div>
      <div className="store-filters">
        <span className="store-filters-label"><Icon name="sliders" /> Bộ lọc</span>
        <label><span className="sr-only">Thương hiệu</span>
          <select value={brand ?? ""} onChange={(event) => onBrand(Number(event.target.value) || null)}>
            <option value="">Tất cả thương hiệu</option>
            {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label><span className="sr-only">Danh mục</span>
          <select value={category ?? ""} onChange={(event) => onCategory(Number(event.target.value) || null)}>
            <option value="">Tất cả danh mục</option>
            {categories.filter((item) => !filterType || item.category_group === filterType).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label><span className="sr-only">Khoảng giá</span>
          <select value={price} onChange={(event) => onPrice(event.target.value)}>
            <option value="">Mọi mức giá</option>
            <option value="0-999999">Dưới 1 triệu</option>
            <option value="1000000-9999999">1 đến dưới 10 triệu</option>
            <option value="10000000-19999999">10 đến dưới 20 triệu</option>
            <option value="20000000-">Từ 20 triệu</option>
          </select>
        </label>
        <label className="store-sort"><span className="sr-only">Sắp xếp</span>
          <select value={sort} onChange={(event) => onSort(event.target.value)}>
            <option value="popular">Đề xuất</option>
            <option value="price_asc">Giá thấp đến cao</option>
            <option value="price_desc">Giá cao đến thấp</option>
            <option value="rating">Đánh giá cao</option>
            <option value="newest">Mới nhất</option>
          </select>
        </label>
        {(brand || category || price || keyword || filterType) && <button className="store-text-button" type="button" onClick={onReset}>Xóa bộ lọc</button>}
      </div>

      {error ? <div className="store-empty" role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Thử lại</button></div>
        : loading ? <div className="store-grid" aria-label="Đang tải sản phẩm">{[1, 2, 3, 4].map((key) => <div key={key} className="store-skeleton" />)}</div>
        : products.length === 0 ? <div className="store-empty"><p>Không tìm thấy sản phẩm phù hợp.</p><button type="button" onClick={onReset}>Xem tất cả sản phẩm</button></div>
        : <div className="store-grid">{products.map((product) => {
          const visual = preferredVariant(product.variants ?? []);
          const available = !!visual && visual.stock_quantity > 0;
          const favorite = wishlist.includes(product.id);
          const comparing = compare.includes(product.id);
          return <article key={product.id} className="store-product">
            <div className="store-product-visual">
              <button type="button" className="group" onClick={() => onOpen(product.id, visual?.id)} aria-label={`Xem ${product.name}`}>
                <ProductVisual name={product.name} productType={product.product_type} specs={product.specs_json} imageUrl={visual?.image_url} />
              </button>
              <button type="button" className="store-favorite" aria-pressed={favorite} aria-label={favorite ? "Bỏ yêu thích" : "Lưu yêu thích"} onClick={() => onFavorite(product.id)}><Icon name="heart" /></button>
            </div>
            <div className="store-product-body">
              <div className="store-product-meta"><span>{product.brand_name}</span><span className={available ? "in-stock" : ""}>{available ? "Còn hàng" : product.catalog_source_url ? "Chưa có hàng" : "Hết hàng"}</span></div>
              <h3><a href={`/?san-pham=${product.id}`} onClick={(event) => {
                if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onOpen(product.id, visual?.id); }
              }}>{product.name}</a></h3>
              {(product.review_count ?? 0) > 0 && (
                <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <span className="text-amber-500" aria-hidden="true">★</span>
                  <span className="font-bold text-slate-800">{Number(product.avg_rating).toFixed(1)}</span>
                  <span className="text-slate-500">({product.review_count} đánh giá)</span>
                </div>
              )}
              <div className="store-product-specs">
                {visual?.ram_gb && <span>{visual.ram_gb} GB RAM</span>}
                {visual?.storage_gb && <span>{storageLabel(visual.storage_gb)}</span>}
                {visual?.color && <span>{visual.color}</span>}
                {product.product_type === "ACCESSORY" && product.category_name && <span>{product.category_name}</span>}
              </div>
              {product.catalog_source_url && !available && <span className="store-price-note">Giá tham khảo</span>}
              <strong className="store-product-price">{money(Number(visual?.price ?? product.base_price))}</strong>
              <div className="store-product-actions">
                {available
                  ? <button type="button" className="store-action-buy" onClick={() => onPurchase(product, "buy")}>Mua ngay</button>
                  : <button type="button" className="store-action-buy store-action-preorder" disabled={!visual} onClick={() => onPurchase(product, "buy")}>Đặt trước</button>}
                <button type="button" className="store-action-cart" disabled={!available} onClick={() => onPurchase(product, "cart")}>Thêm vào giỏ</button>
                <button type="button" aria-pressed={comparing} aria-label={comparing ? "Bỏ so sánh" : "Thêm vào so sánh"} title="So sánh" onClick={() => onCompare(product)}><Icon name={comparing ? "check" : "compare"} /></button>
              </div>
            </div>
          </article>;
        })}</div>}
      {!loading && !error && pageCount > 1 && <nav className="store-pagination" aria-label="Trang sản phẩm">
        <button type="button" disabled={page <= 0} onClick={() => onPage(page - 1)}>Trang trước</button>
        <span>Trang {page + 1} / {pageCount}</span>
        <button type="button" disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)}>Trang sau</button>
      </nav>}
    </section>
  );
}

const STORE_ADDRESS = "303 Xuân Phương - Từ Liêm - Hà Nội";
const STORE_PHONE = "0862723267";
const STORE_ZALO = "0862723267";
const STORE_EMAIL = "sannnn2004@gmail.com";
const STORE_MAP_URL = `https://www.google.com/maps/search/?${new URLSearchParams({
  api: "1",
  query: STORE_ADDRESS,
}).toString()}`;
const STORE_MAP_EMBED_URL = `https://maps.google.com/maps?${new URLSearchParams({
  q: "303 Xuân Phương, Từ Liêm, Hà Nội",
  z: "16",
  ie: "UTF8",
  iwloc: "",
  output: "embed",
}).toString()}`;

export function StoreFooter({
  onHome,
  onCategory,
  onOrders,
  onCart,
}: {
  onHome: () => void;
  onCategory: ChooseCategory;
  onOrders: () => void;
  onCart: () => void;
}) {
  return (
    <footer className="store-footer" aria-label="Thông tin liên hệ cửa hàng">
      <div className="store-shell store-footer-grid">
        <div className="store-footer-brand">
          <button type="button" className="store-logo" onClick={onHome} aria-label="PhoneStore, về đầu trang">
            <span className="store-logo-mark"><Icon name="logo" /></span>
            <span>Phone<span>Store</span></span>
          </button>
          <p className="store-footer-desc">
            Hệ thống bán lẻ điện thoại thông minh, đồng hồ & phụ kiện chính hãng. Cam kết nguyên seal, bảo hành 12 tháng và hỗ trợ đặt trước cọc 10%.
          </p>
          <div className="store-footer-hours">
            <Icon name="clock" />
            <span>Mở cửa: 08:00 – 21:30 (Tất cả các ngày trong tuần)</span>
          </div>
        </div>

        <div className="store-footer-col">
          <h3>Liên hệ & Hỗ trợ</h3>
          <ul className="store-footer-contacts">
            <li>
              <Icon name="pin" />
              <div>
                <span>Địa chỉ cửa hàng</span>
                <a href={STORE_MAP_URL} target="_blank" rel="noopener noreferrer">
                  {STORE_ADDRESS}
                </a>
              </div>
            </li>
            <li>
              <Icon name="phone" />
              <div>
                <span>Hotline mua hàng & bảo hành</span>
                <a href={`tel:${STORE_PHONE}`}>{STORE_PHONE}</a>
              </div>
            </li>
            <li>
              <Icon name="chat" />
              <div>
                <span>Zalo tư vấn trực tuyến</span>
                <a href={`https://zalo.me/${STORE_ZALO}`} target="_blank" rel="noopener noreferrer">
                  {STORE_ZALO}
                </a>
              </div>
            </li>
            <li>
              <Icon name="mail" />
              <div>
                <span>Gmail hỗ trợ khách hàng</span>
                <a href={`mailto:${STORE_EMAIL}`}>{STORE_EMAIL}</a>
              </div>
            </li>
          </ul>
        </div>

        <div className="store-footer-col">
          <h3>Mua sắm & Chính sách</h3>
          <ul className="store-footer-links">
            <li>
              <button type="button" onClick={() => onCategory("PHONE")}>
                Điện thoại thông minh
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onCategory("ACCESSORY")}>
                Phụ kiện chính hãng
              </button>
            </li>
            <li>
              <button type="button" onClick={onOrders}>
                Tra cứu đơn hàng & bảo hành
              </button>
            </li>
            <li>
              <button type="button" onClick={onCart}>
                Giỏ hàng & Thanh toán
              </button>
            </li>
          </ul>
          <p className="store-footer-policy">
            1 đổi 1 trong 30 ngày nếu lỗi nhà sản xuất · Kiểm tra hàng trước khi thanh toán.
          </p>
        </div>

        <div className="store-footer-col store-footer-map-col">
          <h3>Bản đồ cửa hàng</h3>
          <div className="store-footer-map-frame">
            <iframe
              title={`Bản đồ PhoneStore tại ${STORE_ADDRESS}`}
              src={STORE_MAP_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <a
            href={STORE_MAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="store-footer-map-link"
          >
            <span>Xem chỉ đường trên Google Maps</span>
            <Icon name="arrow" />
          </a>
        </div>
      </div>

      <div className="store-shell store-footer-bottom">
        <span>© {new Date().getFullYear()} PhoneStore · {STORE_ADDRESS}</span>
        <div className="store-footer-badges">
          <span>Thanh toán COD</span>
          <span>Chuyển khoản VietQR</span>
          <span>Đặt trước cọc 10%</span>
        </div>
      </div>
    </footer>
  );
}
