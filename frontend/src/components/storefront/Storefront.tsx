"use client";

import { useEffect, useState } from "react";
import { useAutoCarousel } from "@/hooks/useAutoCarousel";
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
  sliders: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-5 2v4",
  check: "m5 12 4 4L19 6",
} as const;

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

export const money = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;

interface HeaderProps {
  keyword: string;
  customer: { userId: string | null; fullName: string };
  cartCount: number;
  wishlistCount: number;
  compareCount: number;
  filterType: ProductType;
  onHome: () => void;
  onSearch: (query: string) => void;
  onCategory: ChooseCategory;
  onCart: () => void;
  onWishlist: () => void;
  onOrders: () => void;
  onCompare: () => void;
  onAccount: () => void;
}

export function StoreHeader({ keyword, customer, cartCount, wishlistCount, compareCount, filterType, onHome, onSearch, onCategory, onCart, onWishlist, onOrders, onCompare, onAccount }: HeaderProps) {
  const [draft, setDraft] = useState(keyword);
  useEffect(() => { setDraft(keyword); }, [keyword]);

  return (
    <header className="store-header">
      <div className="store-shell store-header-main">
        <button type="button" className="store-logo" onClick={() => { setDraft(""); onHome(); }} aria-label="PhoneStore, trang chủ">
          <span className="store-logo-mark"><Icon name="logo" /></span>
          <span>Phone<span>Store</span></span>
        </button>
        <form role="search" className="store-search" onSubmit={(event) => { event.preventDefault(); onSearch(draft); }}>
          <Icon name="search" />
          <input type="search" maxLength={100} aria-label="Tìm sản phẩm" placeholder="Tìm điện thoại, phụ kiện…" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit">Tìm kiếm</button>
        </form>
        <div className="store-header-actions">
          <button type="button" title="Đơn hàng" onClick={onOrders}><Icon name="orders" /><span>Đơn hàng</span></button>
          <button type="button" title="Tài khoản" onClick={onAccount}><Icon name="user" /><span>{customer.userId ? customer.fullName : "Tài khoản"}</span></button>
          <button type="button" className="store-cart-action" onClick={onCart}><Icon name="cart" /><span>Giỏ hàng</span><b>{cartCount}</b></button>
        </div>
      </div>
      <div className="store-header-nav">
        <nav className="store-shell" aria-label="Danh mục cửa hàng">
          <button type="button" className={!filterType ? "store-nav-active" : ""} onClick={() => onCategory("")}><span className="store-nav-all">Tất cả sản phẩm</span><span className="store-nav-all-compact">Tất cả</span></button>
          <button type="button" className={filterType === "PHONE" ? "store-nav-active" : ""} onClick={() => onCategory("PHONE")}><Icon name="logo" /> Điện thoại</button>
          <button type="button" className={filterType === "ACCESSORY" ? "store-nav-active" : ""} onClick={() => onCategory("ACCESSORY")}><Icon name="headphones" /> Phụ kiện</button>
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

export function StoreHero({ categories, onCategory, onOpen }: {
  categories: Category[]; onCategory: ChooseCategory; onOpen: (id: number) => void;
}) {
  const [featured, setFeatured] = useState<FeaturedPhone[]>([]);
  const [selected, setSelected] = useState(0);
  const phone = featured[selected];
  const carousel = useAutoCarousel(featured.length, selected, setSelected, 5500);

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

  const shortcuts = [
    { label: "Điện thoại", type: "PHONE", icon: "logo", text: "Xem các mẫu smartphone" },
    { label: "Cáp & sạc", type: "ACCESSORY", icon: "charger", text: "Sạc nhanh, củ sạc và cáp", match: /sạc/i },
    { label: "Tai nghe", type: "ACCESSORY", icon: "headphones", text: "Nghe nhạc và đàm thoại", match: /tai nghe/i },
    { label: "Ốp lưng", type: "ACCESSORY", icon: "shield", text: "Ốp lưng và bao da", match: /ốp lưng/i },
  ] as const;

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
            }}>Xem sản phẩm <span aria-hidden="true">→</span></a>
          </div>
          <div className="store-featured-image store-slide" key={phone.id}>
            <img src={phone.image_url} alt={phone.name} referrerPolicy="no-referrer" />
          </div>
        </div>
        {featured.length > 1 && <button className="store-rotation store-featured-rotation" type="button"
          data-rotation-control onClick={carousel.toggle} aria-label={carousel.playing ? "Tạm dừng banner" : "Phát banner"}>
          <span aria-hidden="true">{carousel.playing ? "Ⅱ" : "▶"}</span>
        </button>}
        <div className="store-featured-choices" role="group" aria-label="Chọn mẫu máy nổi bật">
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
      <div className="store-shortcuts" aria-label="Mua theo danh mục">
        {shortcuts.map((entry) => {
          const category = "match" in entry ? categories.find((item) => entry.match.test(item.name)) : undefined;
          return <button type="button" key={entry.label} onClick={() => onCategory(entry.type, category?.id)}>
            <span className="store-shortcut-icon"><Icon name={entry.icon} /></span>
            <span><strong>{entry.label}</strong><small>{entry.text}</small></span>
          </button>;
        })}
      </div>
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
  onOpen: (id: number) => void;
  onFavorite: (id: number) => void;
  onCompare: (product: ProductItem) => void;
  onAdd: (id: number, variant?: VariantInfo) => void;
}

export function Catalog({ products, brands, categories, filterType, brand, category, price, sort, keyword, page, pageCount, total, loading, error, wishlist, compare, onBrand, onCategory, onPrice, onSort, onPage, onReset, onRetry, onOpen, onFavorite, onCompare, onAdd }: CatalogProps) {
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
          const variant = product.variants?.find((item) => item.stock_quantity > 0);
          const visual = variant ?? product.variants?.[0];
          const favorite = wishlist.includes(product.id);
          const comparing = compare.includes(product.id);
          return <article key={product.id} className="store-product">
            <div className="store-product-visual">
              <button type="button" className="group" onClick={() => onOpen(product.id)} aria-label={`Xem ${product.name}`}>
                <ProductVisual name={product.name} productType={product.product_type} specs={product.specs_json} imageUrl={visual?.image_url} />
              </button>
              <button type="button" className="store-favorite" aria-pressed={favorite} aria-label={favorite ? "Bỏ yêu thích" : "Lưu yêu thích"} onClick={() => onFavorite(product.id)}><Icon name="heart" /></button>
            </div>
            <div className="store-product-body">
              <div className="store-product-meta"><span>{product.brand_name}</span><span className={variant ? "in-stock" : ""}>{variant ? "Còn hàng" : product.catalog_source_url ? "Chưa có hàng" : "Hết hàng"}</span></div>
              <h3><a href={`/?san-pham=${product.id}`} onClick={(event) => {
                if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onOpen(product.id); }
              }}>{product.name}</a></h3>
              <div className="store-product-specs">
                {visual?.ram_gb && <span>{visual.ram_gb} GB RAM</span>}
                {visual?.storage_gb && <span>{visual.storage_gb} GB</span>}
                {product.product_type === "ACCESSORY" && product.category_name && <span>{product.category_name}</span>}
              </div>
              {product.catalog_source_url && !variant && <span className="store-price-note">Giá tham khảo</span>}
              <strong className="store-product-price">{money(Number(visual?.price ?? product.base_price))}</strong>
              <div className="store-product-actions">
                {product.catalog_source_url && !variant
                  ? <button type="button" onClick={() => onOpen(product.id)}>Xem sản phẩm</button>
                  : <button type="button" disabled={!variant} onClick={() => product.variants && product.variants.length > 1 ? onOpen(product.id) : onAdd(product.id, variant)}>{product.variants && product.variants.length > 1 ? "Chọn phiên bản" : "Thêm vào giỏ"}</button>}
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
