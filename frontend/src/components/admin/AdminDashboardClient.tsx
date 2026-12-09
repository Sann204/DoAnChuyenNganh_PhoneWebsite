"use client";

import React, { useEffect, useState, useCallback, useId, useRef } from "react";
import AdminHeader from "@/components/admin/AdminHeader";
import { useRouter } from "next/navigation";

import GalleryFields from "@/components/admin/GalleryFields";
import { cancellationLabels, orderStatusLabels } from "@/lib/orderStatus";
import OrderReturnPanel from "@/components/OrderReturnPanel";
import AdminVouchers from "@/components/admin/AdminVouchers";
import AdminReviews from "@/components/admin/AdminReviews";
import BusinessDashboard from "@/components/admin/BusinessDashboard";
import { adminTabUrls, type AdminTab } from "@/components/admin/adminTabs";
import InventoryHistory from "@/components/admin/InventoryHistory";
import { variantGallery, type GalleryImage } from "@/components/product/gallery";
import { deliveryMapUrl, formatShippingAddress } from "@/lib/shipping";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
const orderFilters = [
  { value: "", label: "Tất cả" },
  ...Object.entries(orderStatusLabels).map(([value, label]) => ({ value, label })),
  { value: "RETURNS_OPEN", label: "Trả hàng chờ xử lý" },
  { value: "CANCEL_REQUEST", label: cancellationLabels.REQUESTED },
  { value: "PREORDER", label: "Đơn đặt trước" },
  { value: "VIETQR_PAID", label: "Đã thanh toán qua VietQR" },
];

const lowStockLimit = 5;
const stockLabels = { available: "Còn hàng", low: "Sắp hết hàng", empty: "Hết hàng" };
function stockState(quantity: number): keyof typeof stockLabels {
  if (quantity <= 0) return "empty";
  return quantity <= lowStockLimit ? "low" : "available";
}

function PhoneSeriesField({ value, brandId, products, onChange }: {
  value: string; brandId: number; products: { brand_id: number; model_series?: string | null }[]; onChange: (value: string) => void;
}) {
  const listId = useId();
  const series = new Set(products.flatMap((p) => p.brand_id === brandId && p.model_series ? [p.model_series] : []));
  return <label className="block text-sm font-semibold">Dòng máy
    <input value={value} maxLength={100} placeholder="Ví dụ: Galaxy S24" list={listId}
      onChange={(event) => onChange(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" />
    <datalist id={listId}>{Array.from(series, (name) => <option key={name} value={name} />)}</datalist>
  </label>;
}

interface DashboardData {
  summary: {
    total_customers: number;
    active_products: number;
    total_orders: number;
    total_revenue?: number;
    total_behavior_logs: number;
  };
  behavior_funnel: Array<{
    event_type: string;
    total_sessions: number;
    total_events: number;
  }>;
  hot_products: Array<{
    id: number;
    name: string;
    product_type: string;
    base_price: number;
    total_score: number;
    interaction_count: number;
  }>;
  ai_context_distribution: Array<{
    shopping_context: string;
    user_count: number;
  }>;
  recent_logs?: Array<{
    id: number;
    session_id: string;
    event_type: string;
    base_weight: number;
    created_at: string;
    user_name: string | null;
    user_email: string | null;
    product_name: string | null;
    product_type: string | null;
  }>;
}

interface AdminProps {
  activeTab: AdminTab;
  jwtAdminToken: string;
  adminName: string;
  adminEmail: string;
  onLogout: () => void;
}

const ALGO_BADGE_CONFIG: Record<
  string,
  { label: string; bgClass: string; dotClass: string }
> = {
  COMPATIBILITY_BOOST: {
    label: "COMPATIBILITY_BOOST (Tương thích phần cứng)",
    bgClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  SVD_COLLABORATIVE: {
    label: "SVD_COLLABORATIVE (Lọc cộng tác TruncatedSVD)",
    bgClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
  },
  TFIDF_CONTENT: {
    label: "TFIDF_CONTENT (Đồng điệu nội dung TF-IDF)",
    bgClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
};

export default function AdminDashboardClient({
  activeTab: subTab,
  jwtAdminToken,
  adminName,
  adminEmail,
  onLogout,
}: AdminProps) {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState<string>("");
  const [retraining, setRetraining] = useState(false);
  const [toastMsg, setToastMsg] = useState<string>("");

  // Products & Compatibility state
  const [adminProducts, setAdminProducts] = useState<any[]>([]);
  const [inventoryRevision, setInventoryRevision] = useState(0);
  const [stockFilter, setStockFilter] = useState("");
  const visibleProducts = adminProducts.filter((item) => !stockFilter || stockState(item.total_stock) === stockFilter);
  const [brands, setBrands] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const productEditorHeading = useRef<HTMLHeadingElement>(null);
  const focusProductEditor = useCallback(() => {
    const heading = productEditorHeading.current;
    if (!heading) return;
    const headerHeight = document.getElementById("admin-header")?.offsetHeight ?? 0;
    const top = window.scrollY + heading.getBoundingClientRect().top - headerHeight - 24;
    heading.focus({ preventScroll: true });
    window.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);
  const editingProductId = editingProduct?.id;
  useEffect(() => {
    if (editingProductId != null) focusProductEditor();
  }, [editingProductId, focusProductEditor]);
  const [productEditError, setProductEditError] = useState("");
  const [compatList, setCompatList] = useState<any[]>([]);
  const [newCompat, setNewCompat] = useState({
    phone_product_id: 1,
    accessory_product_id: 5,
    compatibility_level: "EXACT_FIT" as
      | "EXACT_FIT"
      | "POWER_MATCH"
      | "ECOSYSTEM",
  });

  // New Product form
  const [newProd, setNewProd] = useState({
    name: "",
    model_series: "",
    description: "",
    gallery: [] as GalleryImage[],
    slug: "",
    product_type: "PHONE" as "PHONE" | "ACCESSORY",
    brand_id: 1,
    category_id: 1,
    base_price: 25990000,
    sku: "",
    color: "Titan Tự Nhiên",
    ram_gb: 12,
    storage_gb: 256,
    stock_quantity: 35,
    chip: "Snapdragon 8 Elite",
    screen: "6.8 inch OLED 120Hz",
  });

  // Orders state
  const [adminOrders, setAdminOrders] = useState<any[]>([]);
  const [confirmingPayment, setConfirmingPayment] = useState<number | null>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("");
  const [reviewingOrder, setReviewingOrder] = useState<number | null>(null);
  const orderRequestVersion = useRef(0);

  // Users & Per-User AI state
  const [usersData, setUsersData] = useState<{
    users: any[];
    roles: any[];
  }>({ users: [], roles: [] });
  const [selectedAiUserId, setSelectedAiUserId] = useState<string>(
    "11111111-1111-1111-1111-111111111111"
  );

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 4500);
  };

  const fetchOverview = useCallback(async () => {
    if (!jwtAdminToken) {
      setAccessDeniedMsg(
        "Bạn chưa đăng nhập tài khoản Quản trị viên (ADMIN)."
      );
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(
        `${API_BASE_URL}/api/v1/admin/dashboard/metrics`,
        {
          headers: { Authorization: `Bearer ${jwtAdminToken}` },
        }
      );
      if (res.status === 401 || res.status === 403) {
        const err = await res.json().catch(() => ({}));
        setAccessDeniedMsg(
          err.detail ||
            "Quyền truy cập bị từ chối: Yêu cầu quyền Quản trị viên (ADMIN)"
        );
        setData(null);
      } else if (res.ok) {
        const result = await res.json();
        setData(result);
        setAccessDeniedMsg("");
      }
    } catch (err) {
      console.error("Lỗi tải Admin Dashboard:", err);
    } finally {
      setLoading(false);
    }
  }, [jwtAdminToken]);

  const fetchAdminProducts = useCallback(async () => {
    if (!jwtAdminToken) return;
    try {
      const [prodRes, metaRes, compatRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/v1/admin/products`, {
          headers: { Authorization: `Bearer ${jwtAdminToken}` },
        }),
        fetch(`${API_BASE_URL}/api/v1/catalog/metadata`),
        fetch(`${API_BASE_URL}/api/v1/admin/compatibility`, {
          headers: { Authorization: `Bearer ${jwtAdminToken}` },
        }),
      ]);
      if (prodRes.ok) {
        const pd = await prodRes.json();
        setAdminProducts(pd.items || []);
        setInventoryRevision((value) => value + 1);
      }
      if (metaRes.ok) {
        const md = await metaRes.json();
        setBrands(md.brands || []);
        setCategories(md.categories || []);
      }
      if (compatRes.ok) {
        const cd = await compatRes.json();
        setCompatList(cd.items || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, [jwtAdminToken]);

  const fetchAdminOrders = useCallback(async (signal?: AbortSignal) => {
    if (!jwtAdminToken) return;
    const version = ++orderRequestVersion.current;
    try {
      const q = orderStatusFilter === "VIETQR_PAID"
        ? "?vietqr_paid=true"
        : orderStatusFilter === "RETURNS_OPEN" ? "?returns_open=true"
        : orderStatusFilter === "CANCEL_REQUEST" ? "?cancellation_pending=true"
        : orderStatusFilter === "PREORDER"
        ? "?preorder_only=true"
        : orderStatusFilter ? `?status_filter=${encodeURIComponent(orderStatusFilter)}` : "";
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/orders${q}`, {
        headers: { Authorization: `Bearer ${jwtAdminToken}` },
        signal,
      });
      if (res.ok) {
        const d = await res.json();
        if (!signal?.aborted && version === orderRequestVersion.current) setAdminOrders(d.orders || []);
      }
    } catch (e) {
      if (!signal?.aborted) console.error(e);
    }
  }, [jwtAdminToken, orderStatusFilter]);

  const fetchUsersRBAC = useCallback(async () => {
    if (!jwtAdminToken) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/dashboard/users`, {
        headers: { Authorization: `Bearer ${jwtAdminToken}` },
      });
      if (res.ok) {
        const d = await res.json();
        setUsersData({ users: d.users || [], roles: d.roles || [] });
      }
    } catch (e) {
      console.error(e);
    }
  }, [jwtAdminToken]);

  useEffect(() => {
    fetchOverview();
    fetchUsersRBAC();
    fetchAdminProducts();
  }, [fetchOverview, fetchUsersRBAC, fetchAdminProducts]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchAdminOrders(controller.signal);
    const timer = subTab === "orders" ? window.setInterval(() => {
      if (!document.hidden) void fetchAdminOrders(controller.signal);
    }, 15000) : undefined;
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchAdminOrders, subTab]);

  const formatVND = (p: number) =>
    new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(p);

  const handleRetrainAI = async () => {
    if (retraining) return;
    setRetraining(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/ai/retrain`, {
        method: "POST",
        headers: { Authorization: `Bearer ${jwtAdminToken}` },
      });
      const d = await res.json();
      if (res.ok) {
        showNotice(
          "Đã huấn luyện lại toàn bộ Ma trận Time-Decay + TF-IDF + TruncatedSVD thành công!"
        );
        fetchOverview();
        fetchUsersRBAC();
      } else {
        showNotice(`Lỗi: ${d.detail}`);
      }
    } catch {
      showNotice("Không thể kết nối để huấn luyện lại mô hình AI.");
    } finally {
      setRetraining(false);
    }
  };

  const handleRefreshUserAI = async (userId: string, userName: string) => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/admin/dashboard/users/${userId}/refresh-ai`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${jwtAdminToken}` },
        }
      );
      if (res.ok) {
        showNotice(
          `Đã tính toán và cập nhật lại gợi ý AI ngầm cho tài khoản "${userName}"!`
        );
        fetchUsersRBAC();
        fetchOverview();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const autoSlug =
      newProd.slug.trim() ||
      newProd.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") +
        "-" +
        Math.floor(Math.random() * 900 + 100);

    const autoSku =
      newProd.sku.trim() ||
      `SKU-${autoSlug.slice(0, 10).toUpperCase()}-${Math.floor(
        Math.random() * 90 + 10
      )}`;

    const specs =
      newProd.product_type === "PHONE"
        ? {
            chip: newProd.chip,
            ram_gb: Number(newProd.ram_gb),
            screen: newProd.screen,
          }
        : {
            type: "accessory",
            feature: newProd.chip,
          };

    const payload = {
      category_id: Number(newProd.category_id),
      brand_id: Number(newProd.brand_id),
      name: newProd.name,
      model_series: newProd.product_type === "PHONE" ? newProd.model_series.trim() || null : null,
      description: newProd.description.trim() || null,
      slug: autoSlug,
      product_type: newProd.product_type,
      base_price: Number(newProd.base_price),
      specs_json: specs,
      variants: [
        {
          sku: autoSku,
          color: newProd.color,
          ram_gb:
            newProd.product_type === "PHONE" ? Number(newProd.ram_gb) : null,
          storage_gb:
            newProd.product_type === "PHONE"
              ? Number(newProd.storage_gb)
              : null,
          price: Number(newProd.base_price),
          stock_quantity: Number(newProd.stock_quantity),
          gallery_images: newProd.gallery,
        },
      ],
    };

    const res = await fetch(`${API_BASE_URL}/api/v1/admin/products`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwtAdminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (res.ok) {
      showNotice(
        `Đã thêm sản phẩm #${d.product_id} và tự động sinh vector TF-IDF thành công!`
      );
      setShowAddModal(false);
      setNewProd({ ...newProd, name: "", model_series: "", slug: "", sku: "", description: "", gallery: [] });
      fetchAdminProducts();
      fetchOverview();
    } else {
      showNotice(typeof d.detail === "string" ? d.detail : "Kiểm tra URL ảnh và thông tin sản phẩm.");
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setProductEditError("");
    const variant = editingProduct.variant;
    const original = editingProduct.variants?.find((entry: any) => entry.id === variant?.id);
    const variantChanges = original ? {
      variant_id: original.id,
      ...(Number(variant.stock_quantity) !== Number(original.stock_quantity) && {
        stock_quantity: Number(variant.stock_quantity),
        expected_stock_quantity: Number(original.stock_quantity),
      }),
      ...(Number(variant.price) !== Number(original.price) && { variant_price: Number(variant.price) }),
      ...(JSON.stringify(editingProduct.gallery) !== JSON.stringify(variantGallery(original)) && {
        gallery_images: editingProduct.gallery,
      }),
    } : {};
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/products/${editingProduct.id}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtAdminToken}`,
        },
        body: JSON.stringify({
          name: editingProduct.name,
          model_series: editingProduct.model_series?.trim() || null,
          base_price: Number(editingProduct.base_price),
          is_active: Boolean(editingProduct.is_active),
          description: editingProduct.description?.trim() || null,
          ...variantChanges,
        }),
      }
    );
    if (res.ok) {
      showNotice(`Đã cập nhật sản phẩm #${editingProduct.id} thành công!`);
      setEditingProduct(null);
      fetchAdminProducts();
      setInventoryRevision((value) => value + 1);
    } else {
      const result = await res.json().catch(() => null);
      setProductEditError(typeof result?.detail === "string" ? result.detail : "Kiểm tra URL ảnh và thông tin sản phẩm.");
    }
  };

  const handleToggleProductActive = async (prod: any) => {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/products/${prod.id}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtAdminToken}`,
        },
        body: JSON.stringify({
          is_active: !prod.is_active,
        }),
      }
    );
    if (res.ok) {
      showNotice(
        prod.is_active
          ? `Đã tạm ẩn "${prod.name}" khỏi cửa hàng.`
          : `Đã mở bán lại "${prod.name}".`
      );
      fetchAdminProducts();
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: number,
    newStatus: string
  ) => {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/orders/${orderId}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtAdminToken}`,
        },
        body: JSON.stringify({ status: newStatus }),
      }
    );
    const d = await res.json();
    if (res.ok) {
      showNotice(
        `Đã chuyển đơn hàng #${orderId} sang trạng thái ${orderStatusLabels[newStatus]}`
      );
      if (newStatus === "CANCELLED") void fetchAdminProducts();
      fetchAdminOrders();
      fetchOverview();
      fetchUsersRBAC();
    } else {
      showNotice(`Lỗi: ${d.detail}`);
    }
  };

  const reviewCancellation = async (orderId: number, requestId: string, decision: "APPROVED" | "REJECTED") => {
    setReviewingOrder(orderId);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/admin/orders/${orderId}/cancellation`, {
        method: "PATCH", headers: { Authorization: `Bearer ${jwtAdminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: requestId, decision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Không thể xử lý yêu cầu hủy.");
      showNotice(cancellationLabels[decision]);
      if (decision === "APPROVED") void fetchAdminProducts();
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Không thể xử lý yêu cầu hủy.");
    } finally {
      await fetchAdminOrders();
      setReviewingOrder(null);
    }
  };

  const handleConfirmPayment = async (event: React.FormEvent, orderId: number) => {
    event.preventDefault();
    setSavingPayment(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/admin/orders/${orderId}/payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwtAdminToken}` },
        body: JSON.stringify({ reference: paymentReference.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Vui lòng kiểm tra mã giao dịch.");
      setConfirmingPayment(null);
      setPaymentReference("");
      showNotice("Đã xác nhận nhận tiền qua VietQR.");
      fetchAdminOrders();
    } catch (failure) {
      showNotice(failure instanceof Error ? failure.message : "Không thể cập nhật thanh toán.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleAddCompatibility = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/compatibility`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwtAdminToken}`,
      },
      body: JSON.stringify({
        phone_product_id: Number(newCompat.phone_product_id),
        accessory_product_id: Number(newCompat.accessory_product_id),
        compatibility_level: newCompat.compatibility_level,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      showNotice(
        `Đã lưu liên kết tương thích: ${d.phone} ↔ ${d.accessory} (${d.compatibility_level})`
      );
      fetchAdminProducts();
    } else {
      showNotice(`Lỗi: ${d.detail}`);
    }
  };

  const handleDeleteCompatibility = async (compatId: number) => {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/compatibility/${compatId}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${jwtAdminToken}` },
      }
    );
    if (res.ok) {
      showNotice(`Đã xóa liên kết tương thích #${compatId}`);
      fetchAdminProducts();
    }
  };

  const account = { name: adminName, email: adminEmail, onLogout };
  if (accessDeniedMsg) {
    return (
      <>
        <AdminHeader account={account} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <div className="rounded-3xl border-2 border-rose-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-3xl text-rose-600 font-black">
              403
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
              Truy cập bị từ chối (RBAC Guard)
            </h1>
            <p className="mt-2 text-sm text-slate-600">{accessDeniedMsg}</p>
            <button
              onClick={onLogout}
              className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white"
            >
              Đăng nhập lại tài khoản ADMIN
            </button>
          </div>
        </main>
      </>
    );
  }

  const phonesList = adminProducts.filter((p) => p.product_type === "PHONE");
  const accessoriesList = adminProducts.filter(
    (p) => p.product_type === "ACCESSORY"
  );
  const customerAccounts = usersData.users.filter(
    (u) => u.role_name === "USER"
  );
  const inspectedUser =
    customerAccounts.find((u) => u.id === selectedAiUserId) ||
    customerAccounts[0] ||
    null;

  return (
    <>
      <AdminHeader activeTab={subTab} account={account} onRetrain={handleRetrainAI} retraining={retraining}
        counts={{
          orders: data?.summary.total_orders,
          products: adminProducts.length || data?.summary.active_products,
          users: usersData.users.length || undefined,
        }} />
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 space-y-6 px-4 py-5">
      {subTab === "business" && <BusinessDashboard token={jwtAdminToken} />}
      {subTab === "vouchers" && <AdminVouchers token={jwtAdminToken} customers={customerAccounts.filter((customer) => customer.is_active)} />}
      {subTab === "reviews" && <AdminReviews token={jwtAdminToken} />}

      {toastMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-sm flex items-center justify-between">
          <span>✓ {toastMsg}</span>
          <button
            onClick={() => setToastMsg("")}
            className="text-emerald-600 hover:underline"
          >
            Đóng
          </button>
        </div>
      )}

      {/* =====================================================================
          MODULE 1: AI CENTER & PER-USER SILENT RECOMMENDATIONS INSPECTOR
         ===================================================================== */}
      {subTab === "ai" && (
        <div className="space-y-6">
          {/* 5 KPI Summary Cards */}
          {data && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  Doanh thu hệ thống
                </div>
                <div className="mt-1.5 text-xl font-black text-rose-600">
                  {formatVND(Number(data.summary.total_revenue || 0))}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Đơn hàng hợp lệ
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  Tổng đơn hàng
                </div>
                <div className="mt-1.5 text-3xl font-black text-emerald-600">
                  {data.summary.total_orders}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Tự động ghi PURCHASE (w=5.0)
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  Tài khoản Khách hàng
                </div>
                <div className="mt-1.5 text-3xl font-black text-slate-900">
                  {data.summary.total_customers}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Có hồ sơ AI chạy ngầm
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  Sản phẩm kinh doanh
                </div>
                <div className="mt-1.5 text-3xl font-black text-indigo-600">
                  {data.summary.active_products}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Đã vector hóa TF-IDF
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  Log hành vi thu thập
                </div>
                <div className="mt-1.5 text-3xl font-black text-purple-600">
                  {data.summary.total_behavior_logs}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Time-Decay Affinity
                </div>
              </div>
            </div>
          )}

          {/* PER-USER SILENT AI RECOMMENDATIONS INSPECTOR */}
          <div className="rounded-3xl border-2 border-indigo-200 bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-bold text-white">
                  🔍 Giám sát Gợi ý AI Chạy Ngầm theo Từng Tài Khoản
                </span>
                <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
                  Hồ sơ Cá nhân hóa & Danh sách Đề xuất Ngầm của Khách hàng
                </h2>
                <p className="text-xs text-slate-500">
                  Trên trang người dùng (<code className="font-bold">/</code>),
                  khối AI được ẩn đi và tự động sắp xếp độ ưu tiên sản phẩm ngầm
                  theo từng tài khoản dưới đây.
                </p>
              </div>

              {/* User Selector Pills */}
              <div className="flex flex-wrap gap-2">
                {customerAccounts.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => setSelectedAiUserId(u.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                      inspectedUser?.id === u.id
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    👤 {u.full_name}
                  </button>
                ))}
              </div>
            </div>

            {inspectedUser ? (
              <div className="space-y-6">
                {/* User AI Context Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4 border border-slate-200/80">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {inspectedUser.full_name} ({inspectedUser.email})
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                          inspectedUser.shopping_context ===
                          "CROSS_SELL_ACCESSORY"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        Ngữ cảnh AI:{" "}
                        {inspectedUser.shopping_context || "EXPLORING_PHONE"}
                      </span>
                      {inspectedUser.anchor_phone_name && (
                        <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                          Thiết bị mỏ neo: {inspectedUser.anchor_phone_name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      Thiết bị đang sở hữu:{" "}
                      <strong className="text-slate-700">
                        {inspectedUser.current_device_name || "Chưa xác định"}
                      </strong>{" "}
                      • Tổng sự kiện hành vi:{" "}
                      <strong className="text-indigo-600">
                        {inspectedUser.total_events} sự kiện
                      </strong>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      handleRefreshUserAI(
                        inspectedUser.id,
                        inspectedUser.full_name
                      )
                    }
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-600"
                  >
                    ↻ Tính toán lại AI cho {inspectedUser.full_name}
                  </button>
                </div>

                {/* Grid: Left = Time-Decay Affinity Matrix | Right = Top AI Recommended Items */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* User-Item Time-Decay Affinity Table */}
                  <div className="lg:col-span-5 rounded-2xl border border-slate-200 p-4">
                    <h3 className="text-sm font-extrabold text-slate-900 mb-1">
                      Ma trận Điểm Tương tác Time-Decay (user_item_affinity)
                    </h3>
                    <p className="text-[11px] text-slate-500 mb-3">
                      Điểm quan tâm tích lũy có suy giảm theo thời gian của{" "}
                      {inspectedUser.full_name}
                    </p>
                    {(inspectedUser.affinities || []).length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        Chưa có dữ liệu tương tác.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {(inspectedUser.affinities || []).map((aff: any) => (
                          <div
                            key={aff.product_id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-100 text-xs"
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                #{aff.product_id} - {aff.product_name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                Sự kiện cuối:{" "}
                                <span className="font-bold text-slate-700">
                                  {aff.last_event_type}
                                </span>{" "}
                                • {aff.interaction_count} lần tương tác
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-black text-indigo-600 border border-indigo-200">
                                {Number(aff.affinity_score).toFixed(3)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* AI Recommended Products Computed in Background */}
                  <div className="lg:col-span-7 rounded-2xl border border-slate-200 p-4">
                    <h3 className="text-sm font-extrabold text-slate-900 mb-1">
                      Danh sách Sản phẩm AI Đề xuất Ngầm (user_recommendations)
                    </h3>
                    <p className="text-[11px] text-slate-500 mb-3">
                      Các sản phẩm được AI âm thầm đẩy lên đầu trang chủ khi{" "}
                      {inspectedUser.full_name} duyệt cửa hàng
                    </p>
                    {(inspectedUser.recommended_items || []).length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        Nhấn nút &quot;Tính toán lại AI&quot; để tạo danh sách gợi ý.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-h-96 overflow-y-auto pr-1">
                        {(inspectedUser.recommended_items || []).map(
                          (rec: any, idx: number) => {
                            const badge =
                              ALGO_BADGE_CONFIG[rec.algo] ||
                              ALGO_BADGE_CONFIG.TFIDF_CONTENT;
                            return (
                              <div
                                key={rec.product_id}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between text-xs"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-black text-indigo-600">
                                      Hạng #{idx + 1}
                                    </span>
                                    <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-800">
                                      Score: {Number(rec.score).toFixed(4)}
                                    </span>
                                  </div>
                                  <div className="mt-1.5 font-extrabold text-slate-900">
                                    #{rec.product_id} - {rec.name}
                                  </div>
                                  <div className="mt-1">
                                    <span
                                      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.bgClass}`}
                                    >
                                      {rec.algo}
                                    </span>
                                  </div>
                                  <div className="mt-2 text-[11px] text-slate-600 bg-white rounded-lg p-2 border border-slate-100">
                                    <strong>Lý do AI:</strong> {rec.reason}
                                  </div>
                                </div>
                                <div className="mt-2 pt-2 border-t border-slate-200/70 flex justify-between items-center">
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {rec.product_type}
                                  </span>
                                  <span className="font-extrabold text-rose-600">
                                    {formatVND(Number(rec.base_price))}
                                  </span>
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                Đang tải dữ liệu hồ sơ AI người dùng...
              </div>
            )}
          </div>

          {/* Global Behavior Funnel & Real-time Event Logs */}
          {!loading && data && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-extrabold text-slate-900 mb-4">
                  Phễu Hành vi Người dùng Toàn Hệ thống
                </h3>
                <div className="space-y-3">
                  {data.behavior_funnel.map((item) => {
                    const maxEvents = Math.max(
                      1,
                      ...data.behavior_funnel.map((x) => x.total_events)
                    );
                    const pct = Math.round(
                      (item.total_events / maxEvents) * 100
                    );
                    return (
                      <div
                        key={item.event_type}
                        className="rounded-xl bg-slate-50 p-3 border border-slate-100"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-slate-800">
                            {item.event_type}
                          </span>
                          <span className="font-bold text-indigo-600">
                            {item.total_events} sự kiện • {item.total_sessions}{" "}
                            phiên
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Nhật ký Hành vi Thu thập Ngầm Thời gian thực
                  </h3>
                  <button
                    onClick={fetchOverview}
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    ↻ Làm mới log
                  </button>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(data.recent_logs || []).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700">
                          {log.event_type} (w={log.base_weight})
                        </span>
                        <span className="ml-2 font-bold text-slate-900">
                          {log.user_name || `Khách (${log.session_id})`}
                        </span>
                        <div className="mt-1 text-slate-600">
                          Sản phẩm:{" "}
                          <strong className="text-slate-800">
                            {log.product_name || "Tìm kiếm từ khóa"}
                          </strong>
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-slate-400">
                        Log #{log.id}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODULE 2: ORDERS MANAGEMENT
         ===================================================================== */}
      {subTab === "orders" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Quản lý & Xử lý Đơn hàng
              </h2>
              <p className="text-xs text-slate-500">
                Theo dõi giao hàng, xét duyệt yêu cầu hủy và xử lý trả hàng, hoàn tiền.
              </p>
            </div>
            <div role="group" aria-label="Lọc đơn hàng" className="flex flex-wrap gap-1.5">
              {orderFilters.map(({ value, label }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={orderStatusFilter === value}
                  onClick={() => setOrderStatusFilter(value)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    orderStatusFilter === value
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {adminOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              {orderStatusFilter === "PREORDER"
                ? "Chưa có đơn đặt trước nào."
                : orderStatusFilter === "VIETQR_PAID"
                ? "Chưa có đơn đã thanh toán qua VietQR."
                : "Chưa có đơn hàng nào ở trạng thái này."}
            </div>
          ) : (
            <div className="space-y-4">
              {adminOrders.map((ord) => {
                const fullAmount = Number(ord.total_amount);
                const depositAmount = ord.is_preorder
                  ? Number(ord.deposit_amount ?? Math.round(fullAmount * 0.1))
                  : 0;
                const dueAmount = ord.is_preorder ? depositAmount : fullAmount;
                const remainingAmount = Math.max(0, fullAmount - dueAmount);
                const recipientName = ord.shipping_address?.recipient_name || ord.full_name;
                const contactPhone = ord.shipping_address?.phone || ord.phone || "";
                const contactEmail = ord.shipping_address?.email || ord.email || "";
                const addressText = formatShippingAddress(ord.shipping_address);

                return (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <span className="font-mono text-sm font-black text-indigo-600">
                        #{ord.order_code}
                      </span>
                      {ord.is_preorder && (
                        <span className="ml-2 inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          Đặt trước (Cọc 10%)
                        </span>
                      )}
                      <span className="ml-3 text-xs font-bold text-slate-800">
                        Khách hàng: {ord.full_name}{contactPhone ? ` · ${contactPhone}` : ""} ({ord.email})
                      </span>
                      <span className="ml-3 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        Thanh toán: {ord.payment_method === "COD" ? "Khi nhận hàng" : ord.payment_method === "VIETQR" ? "VietQR" : ord.payment_method}
                      </span>
                      {ord.payment_method === "VIETQR" && (
                        <span className={`ml-2 inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                          ord.payment_status === "PAID" ? "bg-emerald-100 text-emerald-800"
                            : ord.status === "CANCELLED" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-900"
                        }`}>
                          {ord.payment_status === "REFUNDED" ? "Đã hoàn tiền" : ord.payment_status === "PAID" ? (ord.is_preorder ? "Đã cọc 10%" : "Đã thanh toán") : ord.status === "CANCELLED" ? "Chưa thanh toán" : (ord.is_preorder ? "Chờ cọc 10%" : "Chờ chuyển khoản")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                          ord.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : ord.status === "CANCELLED"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {orderStatusLabels[ord.status] ?? ord.status}
                      </span>
                      <div className="text-right">
                        <span className="text-base font-black text-rose-600">
                          {formatVND(fullAmount)}
                        </span>
                        {ord.is_preorder && ord.status !== "RETURNED" && (
                          <span className="block text-[11px] font-bold text-amber-800">
                            Cọc 10%: {formatVND(depositAmount)} · Còn lại: {formatVND(remainingAmount)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="lg:col-span-7 space-y-1.5">
                      {(ord.items || []).map((it: any, idx: number) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              {it.product_name}
                            </span>{" "}
                            <span className="text-slate-500">
                              ({it.color} • {it.sku})
                            </span>
                          </div>
                          <div className="font-bold text-slate-800">
                            {it.quantity} x {formatVND(Number(it.unit_price))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-between rounded-xl bg-slate-50 p-3 text-xs">
                      <div className="space-y-2">
                        <div>
                          <div className="font-bold text-slate-800">
                            Thông tin liên hệ khách hàng
                          </div>
                          <div className="mt-1 space-y-0.5 break-words text-slate-700">
                            <p>
                              <span className="font-semibold">Người nhận:</span> {recipientName}
                              {ord.shipping_address?.recipient_name && ord.shipping_address.recipient_name !== ord.full_name && (
                                <span className="text-slate-500"> (Tài khoản: {ord.full_name})</span>
                              )}
                            </p>
                            <p>
                              <span className="font-semibold">Điện thoại:</span>{" "}
                              {contactPhone ? (
                                <a href={`tel:${contactPhone}`} className="font-bold text-indigo-700 hover:underline">
                                  {contactPhone}
                                </a>
                              ) : (
                                <span className="text-slate-400">Chưa có SĐT</span>
                              )}
                              {ord.phone && ord.shipping_address?.phone && ord.phone !== ord.shipping_address.phone && (
                                <span className="text-slate-500"> · SĐT tài khoản:{" "}
                                  <a href={`tel:${ord.phone}`} className="font-semibold text-indigo-700 hover:underline">{ord.phone}</a>
                                </span>
                              )}
                            </p>
                            <p>
                              <span className="font-semibold">Email:</span>{" "}
                              {contactEmail ? (
                                <a href={`mailto:${contactEmail}`} className="font-semibold text-indigo-700 hover:underline">
                                  {contactEmail}
                                </a>
                              ) : (
                                <span className="text-slate-400">Chưa có email</span>
                              )}
                              {ord.email && ord.shipping_address?.email && ord.email !== ord.shipping_address.email && (
                                <span className="text-slate-500"> · Email tài khoản:{" "}
                                  <a href={`mailto:${ord.email}`} className="font-semibold text-indigo-700 hover:underline">{ord.email}</a>
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="border-t border-slate-200/80 pt-2">
                          <div className="font-bold text-slate-700">Địa chỉ giao hàng</div>
                          <div className="mt-0.5 break-words text-slate-600">
                            <p>{addressText || "Chưa có địa chỉ giao hàng"}</p>
                            {ord.shipping_address?.location && <a className="mt-1 inline-block font-semibold text-emerald-800 underline"
                              href={deliveryMapUrl(ord.shipping_address.location)} target="_blank" rel="noopener noreferrer">Xem vị trí trên Google Maps</a>}
                          </div>
                        </div>
                      </div>

                      {ord.promo_code && <p className="mt-3 text-sm font-semibold text-emerald-800">Mã {ord.promo_code} · Giảm {formatVND(Number(ord.discount_amount))}</p>}
                      {ord.payment_reference && <p className="mt-3 text-sm">Mã giao dịch ngân hàng: {ord.payment_reference}</p>}
                      {ord.payment_method === "VIETQR" && ord.paid_at && (
                        <p className="mt-1 text-sm text-slate-700">Ghi nhận lúc {new Date(ord.paid_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
                      )}
                      {ord.payment_method === "VIETQR" && ord.payment_status === "UNPAID" && ord.status !== "CANCELLED" && (
                        confirmingPayment === ord.id ? (
                          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => void handleConfirmPayment(event, ord.id)}>
                            <label className="flex flex-col gap-1 text-sm font-semibold">Mã giao dịch trên sao kê
                              <input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} required minLength={3} maxLength={100} className="rounded-lg border border-slate-300 px-3 py-1.5" />
                            </label>
                            <button type="submit" disabled={savingPayment} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white">Đã nhận {ord.is_preorder ? "cọc " : ""}{formatVND(dueAmount)}</button>
                            <button type="button" onClick={() => setConfirmingPayment(null)} className="rounded-lg border px-3 py-2 text-sm">Đóng</button>
                          </form>
                        ) : <button type="button" onClick={() => { setConfirmingPayment(ord.id); setPaymentReference(""); }} className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900">Đối soát VietQR</button>
                      )}
                      <OrderReturnPanel order={ord} token={jwtAdminToken} admin onChange={async () => {
                        await Promise.all([fetchAdminOrders(), fetchAdminProducts(), fetchOverview(), fetchUsersRBAC()]);
                      }} />
                      {ord.cancellation_status && <section className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <strong className="text-sm">{cancellationLabels[ord.cancellation_status]}</strong>
                        {ord.cancellation_requested_at && <p className="mt-1 text-xs text-slate-600">Khách gửi lúc {new Date(ord.cancellation_requested_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>}
                        {ord.cancellation_status === "REQUESTED" && <div className="mt-2 flex flex-wrap gap-2">
                          {ord.payment_method === "VIETQR" && ord.payment_status === "PAID"
                            ? <p className="w-full text-sm">Đơn đã nhận chuyển khoản. Vui lòng liên hệ khách để xử lý hoàn tiền.</p>
                            : <button type="button" disabled={reviewingOrder !== null} onClick={() => reviewCancellation(ord.id, ord.cancellation_id, "APPROVED")}
                                className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Duyệt hủy đơn</button>}
                          <button type="button" disabled={reviewingOrder !== null} onClick={() => reviewCancellation(ord.id, ord.cancellation_id, "REJECTED")}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50">Từ chối hủy</button>
                        </div>}
                      </section>}
                      {ord.cancellation_status !== "REQUESTED" && ord.status !== "COMPLETED" && ord.status !== "RETURNED" &&
                        ord.status !== "CANCELLED" && (
                          <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
                            {ord.status === "PENDING" && (ord.payment_method !== "VIETQR" || ord.payment_status === "PAID") && (
                              <button
                                onClick={() =>
                                  handleUpdateOrderStatus(ord.id, "CONFIRMED")
                                }
                                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                              >
                                Xác nhận đơn
                              </button>
                            )}
                            {ord.status === "CONFIRMED" && (
                              <button
                                onClick={() =>
                                  handleUpdateOrderStatus(ord.id, "SHIPPING")
                                }
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                              >
                                Giao vận chuyển
                              </button>
                            )}
                            {ord.status === "SHIPPING" && (
                            <button
                              onClick={() =>
                                handleUpdateOrderStatus(ord.id, "COMPLETED")
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              ✓ Hoàn tất đơn
                            </button>
                            )}
                            {!(ord.payment_method === "VIETQR" && ord.payment_status === "PAID") && (
                            <button
                              onClick={() =>
                                handleUpdateOrderStatus(ord.id, "CANCELLED")
                              }
                              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                            >
                              {ord.is_preorder ? "✕ Hủy đặt trước" : "✕ Hủy & Hoàn kho"}
                            </button>
                            )}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODULE 3: PRODUCTS, INVENTORY & HARDWARE COMPATIBILITY
         ===================================================================== */}
      {subTab === "products" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Quản lý Sản phẩm, Kho hàng & Ma trận Tương thích
              </h2>
              <p className="text-xs text-slate-500">
                Thêm mới, chỉnh sửa giá bán, cập nhật tồn kho và cấu hình liên
                kết Điện thoại ↔ Phụ kiện
              </p>
            </div>
            <button
              onClick={() => setShowAddModal(!showAddModal)}
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700"
            >
              {showAddModal ? "Đóng biểu mẫu" : "+ Thêm sản phẩm mới"}
            </button>
          </div>

          {showAddModal && (
            <form
              onSubmit={handleCreateProduct}
              className="rounded-2xl border-2 border-indigo-200 bg-white p-6 shadow-md space-y-4"
            >
              <h3 className="text-base font-extrabold text-slate-900">
                Thêm Sản phẩm Mới
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên sản phẩm *
                  </label>
                  <input
                    required
                    value={newProd.name}
                    onChange={(e) =>
                      setNewProd({ ...newProd, name: e.target.value })
                    }
                    placeholder="VD: iPhone 16 Pro 256GB"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Loại sản phẩm *
                  </label>
                  <select
                    value={newProd.product_type}
                    onChange={(e) =>
                      setNewProd({
                        ...newProd,
                        product_type: e.target.value as "PHONE" | "ACCESSORY",
                        category_id: e.target.value === "PHONE" ? 1 : 3,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="PHONE">PHONE (Điện thoại)</option>
                    <option value="ACCESSORY">ACCESSORY (Phụ kiện)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Giá niêm yết (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    value={newProd.base_price}
                    onChange={(e) =>
                      setNewProd({
                        ...newProd,
                        base_price: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Thương hiệu
                  </label>
                  <select
                    value={newProd.brand_id}
                    onChange={(e) =>
                      setNewProd({
                        ...newProd,
                        brand_id: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Danh mục
                  </label>
                  <select
                    value={newProd.category_id}
                    onChange={(e) =>
                      setNewProd({
                        ...newProd,
                        category_id: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.category_group})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Màu sắc & Tồn kho
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={newProd.color}
                      onChange={(e) =>
                        setNewProd({ ...newProd, color: e.target.value })
                      }
                      placeholder="Màu sắc"
                      className="w-2/3 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      value={newProd.stock_quantity}
                      onChange={(e) =>
                        setNewProd({
                          ...newProd,
                          stock_quantity: Number(e.target.value),
                        })
                      }
                      placeholder="Kho"
                      className="w-1/3 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
              {newProd.product_type === "PHONE" && <PhoneSeriesField value={newProd.model_series ?? ""} brandId={newProd.brand_id}
                products={adminProducts} onChange={(model_series) => setNewProd({ ...newProd, model_series })} />}
              <label className="block text-sm font-semibold">Mô tả sản phẩm
                <textarea value={newProd.description} onChange={(event) => setNewProd({ ...newProd, description: event.target.value })} maxLength={4000} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2" />
              </label>
              <GalleryFields images={newProd.gallery} onChange={(gallery) => setNewProd({ ...newProd, gallery })} />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white"
                >
                  Lưu sản phẩm
                </button>
              </div>
            </form>
          )}

          {editingProduct && (
            <form
              aria-labelledby="edit-product-heading"
              onSubmit={handleUpdateProduct}
              className="rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 id="edit-product-heading" ref={productEditorHeading} tabIndex={-1}
                  className="text-sm font-extrabold text-slate-900">
                  Chỉnh sửa Sản phẩm #{editingProduct.id}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="text-xs font-bold text-slate-500"
                >
                  ✕ Đóng
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên sản phẩm
                  </label>
                  <input
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        name: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Giá bán (VNĐ)
                  </label>
                  <input
                    type="number"
                    value={editingProduct.base_price}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        base_price: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
              {editingProduct.product_type === "PHONE" && <PhoneSeriesField value={editingProduct.model_series ?? ""} brandId={editingProduct.brand_id}
                products={adminProducts} onChange={(model_series) => setEditingProduct({ ...editingProduct, model_series })} />}
              <label className="block text-sm font-semibold">Mô tả sản phẩm
                <span className="block text-xs font-normal text-slate-600">Bắt đầu mỗi tiêu đề mục bằng ## và xuống dòng trước phần nội dung.</span>
                <textarea value={editingProduct.description ?? ""} onChange={(event) => setEditingProduct({ ...editingProduct, description: event.target.value })} maxLength={4000} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2" />
              </label>
              {editingProduct.variant && <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Phiên bản (SKU)
                  <select value={editingProduct.variant.id} onChange={(event) => {
                      const variant = editingProduct.variants.find((item: any) => item.id === Number(event.target.value));
                      setEditingProduct({ ...editingProduct, variant, gallery: variantGallery(variant) });
                    }} className="mt-1 w-full rounded-lg border px-3 py-2">
                    {editingProduct.variants.map((item: any) => <option value={item.id} key={item.id}>{item.sku} · {item.color}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold">Giá phiên bản
                  <input type="number" min={0} required value={editingProduct.variant.price} onChange={(event) => setEditingProduct({ ...editingProduct, variant: { ...editingProduct.variant, price: event.target.value } })} className="mt-1 w-full rounded-lg border px-3 py-2" />
                </label>
                <label className="block text-sm font-semibold">Tồn kho phiên bản
                  <input type="number" min={0} required value={editingProduct.variant.stock_quantity} onChange={(event) => setEditingProduct({ ...editingProduct, variant: { ...editingProduct.variant, stock_quantity: event.target.value } })} className="mt-1 w-full rounded-lg border px-3 py-2" />
                </label>
              </div>}
              {editingProduct.variant && <GalleryFields images={editingProduct.gallery} onChange={(gallery) => setEditingProduct({ ...editingProduct, gallery })} />}
              {productEditError && <p role="alert" className="text-sm font-semibold text-rose-800">{productEditError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-extrabold text-white"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          )}

          <div className="text-right">
            <a href="#inventory-history" className="text-sm font-bold text-emerald-800 underline">Xem lịch sử kho và phiên đặt hàng</a>
          </div>
          {/* Products Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm overflow-x-auto">
            <div role="group" aria-label="Lọc theo tồn kho" className="mb-3 flex flex-wrap items-center gap-2">
              {[["", "Tất cả"], ...Object.entries(stockLabels)].map(([value, label]) => <button key={value} type="button"
                onClick={() => setStockFilter(value)} aria-pressed={stockFilter === value}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${stockFilter === value ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>{label}</button>)}
            </div>
            <p className="mb-3 text-xs text-slate-600">Sắp hết hàng khi tổng tồn các phiên bản còn từ 1 đến {lowStockLimit} sản phẩm.</p>
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">Sản phẩm</th>
                  <th className="p-3">Thương hiệu / Loại</th>
                  <th className="p-3">Giá niêm yết</th>
                  <th className="p-3">Tồn kho</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.length === 0 && <tr><td colSpan={7} className="p-4 text-center">Không có sản phẩm phù hợp.</td></tr>}
                {visibleProducts.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-slate-100 hover:bg-slate-50/60"
                  >
                    <td className="p-3 font-bold text-slate-900">#{p.id}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-[11px] text-slate-400 line-clamp-1">
                        TF-IDF: {p.tfidf_soup}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="font-semibold text-slate-700">
                        {p.brand_name}
                      </span>{" "}
                      •{" "}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                        {p.product_type === "PHONE" ? "Điện thoại" : "Phụ kiện"}
                      </span>
                    </td>
                    <td className="p-3 font-extrabold text-rose-600">
                      {formatVND(Number(p.base_price))}
                    </td>
                    <td className="p-3 font-bold text-slate-800">{p.total_stock}</td>
                    <td className="p-3">
                      <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        p.total_stock === 0 ? "bg-rose-100 text-rose-800" : p.total_stock <= lowStockLimit
                          ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"
                      }`}>{stockLabels[stockState(p.total_stock)]}</span>
                      <span className="mt-1 block text-[11px] text-slate-600">{p.is_active ? "Đang bán" : "Đã ẩn"}</span>
                    </td>
                    <td className="p-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProductEditError("");
                          setEditingProduct({ ...p, variant: p.variants?.[0], gallery: variantGallery(p.variants?.[0]) });
                          if (editingProductId === p.id) focusProductEditor();
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        Sửa
                      </button>
                      <button
                        onClick={() => handleToggleProductActive(p)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                          p.is_active
                            ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {p.is_active ? "Ẩn" : "Mở bán"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <InventoryHistory token={jwtAdminToken}
            variants={adminProducts.flatMap((product) => product.variants || [])}
            revision={inventoryRevision} />


          {/* Hardware Compatibility Matrix Management */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              🔗 Ma trận Tương thích Điện thoại ↔ Phụ kiện
            </h3>
            <form
              onSubmit={handleAddCompatibility}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4 bg-slate-50 p-4 rounded-xl border border-slate-100"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Điện thoại (PHONE)
                </label>
                <select
                  value={newCompat.phone_product_id}
                  onChange={(e) =>
                    setNewCompat({
                      ...newCompat,
                      phone_product_id: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {phonesList.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.id} - {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Phụ kiện (ACCESSORY)
                </label>
                <select
                  value={newCompat.accessory_product_id}
                  onChange={(e) =>
                    setNewCompat({
                      ...newCompat,
                      accessory_product_id: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {accessoriesList.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.id} - {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Mức tương thích
                </label>
                <select
                  value={newCompat.compatibility_level}
                  onChange={(e) =>
                    setNewCompat({
                      ...newCompat,
                      compatibility_level: e.target.value as any,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="EXACT_FIT">EXACT_FIT (Khớp khuôn 100%)</option>
                  <option value="POWER_MATCH">
                    POWER_MATCH (Tương thích sạc)
                  </option>
                  <option value="ECOSYSTEM">ECOSYSTEM (Cùng hệ sinh thái)</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  + Thêm liên kết
                </button>
              </div>
            </form>

            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 uppercase text-slate-400 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Điện thoại</th>
                    <th className="p-2.5">Phụ kiện tương thích</th>
                    <th className="p-2.5">Cấp độ</th>
                    <th className="p-2.5 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody>
                  {compatList.map((c) => (
                    <tr
                      key={c.compatibility_id}
                      className="border-b border-slate-100"
                    >
                      <td className="p-2.5 font-bold text-slate-900">
                        {c.phone_name}
                      </td>
                      <td className="p-2.5 text-slate-800">
                        {c.accessory_name}
                      </td>
                      <td className="p-2.5">
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {c.compatibility_level}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          onClick={() =>
                            handleDeleteCompatibility(c.compatibility_id)
                          }
                          className="text-rose-600 font-bold hover:underline"
                        >
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODULE 4: USERS MANAGEMENT & RBAC ROLES
         ===================================================================== */}
      {subTab === "users" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {usersData.roles.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      r.role_name === "ADMIN"
                        ? "bg-slate-900 text-white"
                        : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    VAI TRÒ: {r.role_name}
                  </span>
                  <span className="text-xs text-slate-400">
                    Role ID: #{r.id}
                  </span>
                </div>
                <div className="mt-3 text-xs font-bold text-slate-700">
                  Quyền hạn hệ thống (Permissions):
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(r.permissions || []).map((perm: string) => (
                    <span
                      key={perm}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700"
                    >
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm overflow-x-auto">
            <h3 className="text-base font-extrabold text-slate-900 mb-4">
              Danh sách Người dùng Hệ thống ({usersData.users.length})
            </h3>
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="p-3">Họ và tên</th>
                  <th className="p-3">Email / SĐT</th>
                  <th className="p-3">Vai trò</th>
                  <th className="p-3">Thiết bị sở hữu</th>
                  <th className="p-3">Đơn mua / Chi tiêu</th>
                  <th className="p-3">Log hành vi</th>
                  <th className="p-3 text-right">Hồ sơ AI chạy ngầm</th>
                </tr>
              </thead>
              <tbody>
                {usersData.users.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b border-slate-100 hover:bg-slate-50/50"
                  >
                    <td className="p-3 font-bold text-slate-900">
                      {u.full_name}
                    </td>
                    <td className="p-3">
                      <div className="font-mono text-slate-700">{u.email}</div>
                      <div className="text-[11px] text-slate-400">
                        {u.phone || "—"}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          u.role_name === "ADMIN"
                            ? "bg-slate-900 text-white"
                            : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {u.role_name}
                      </span>
                    </td>
                    <td className="p-3 font-semibold text-slate-700">
                      {u.current_device_name || "Chưa xác định"}
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900">
                        {u.total_orders} đơn
                      </span>{" "}
                      •{" "}
                      <span className="font-bold text-rose-600">
                        {formatVND(Number(u.total_spent || 0))}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-indigo-600">
                      {u.total_events} sự kiện
                    </td>
                    <td className="p-3 text-right">
                      {u.role_name === "USER" ? (
                        <button
                          onClick={() => {
                            setSelectedAiUserId(u.id);
                            router.push(adminTabUrls.ai);
                          }}
                          className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100"
                        >
                          🔍 Xem gợi ý AI ({(u.recommended_items || []).length})
                        </button>
                      ) : (
                        <span className="text-slate-400">Quản trị viên</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </main>
    </>
  );
}
