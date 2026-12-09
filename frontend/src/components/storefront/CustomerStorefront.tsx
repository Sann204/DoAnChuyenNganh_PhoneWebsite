"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import "./product-and-checkout.css";

import ProductDetailClient, {
  VariantInfo,
} from "@/components/product/ProductDetailClient";
import ProductVisual from "@/components/product/ProductVisual";
import CartCheckout, { type CartItem, type PaymentMethod } from "@/components/storefront/CartCheckout";
import CustomerProfile, { type CustomerProfileFields } from "@/components/storefront/CustomerProfile";
import ShoppingChat from "@/components/storefront/ShoppingChat";
import VariantPurchaseDialog, { type PurchaseAction } from "./VariantPurchaseDialog";
import OrderReturnPanel from "@/components/OrderReturnPanel";
import { cancellationLabels, orderStatusLabels } from "@/lib/orderStatus";
import { configurationLabel, variantName } from "@/components/product/variantName";
import { Catalog, StoreFooter, StoreHeader, StoreHero, type ProductItem } from "@/components/storefront/Storefront";
import { addressFromProfile, deliveryMapUrl, deliveryProvinces, formatShippingAddress, newPasswordError,
  normalizedPersonName, normalizedPhone, personNameError, shippingDraft, shippingHints, validEmail, validPhone,
  type ShippingDraft, type ShippingErrors } from "@/lib/shipping";
import {
  useBehaviorTracker,
  getOrCreateSessionId,
  resetTrackingSession,
} from "@/hooks/useBehaviorTracker";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
const emailHint = "Nhập email đúng định dạng, ví dụ ten@gmail.com.";

interface CustomerSession extends CustomerProfileFields {
  userId: string | null;
  token: string | null;
}

const GUEST_SESSION: CustomerSession = {
  userId: null,
  fullName: "Khách",
  email: "",
  phone: "",
  token: null,
};

interface CheckoutQuote {
  promo_code: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  deposit_amount?: number;
  payable_amount?: number;
  remaining_amount?: number;
}

interface OrderPayment {
  orderId: number;
  payment_status: "UNPAID" | "PAID";
  reference: string;
  account_name: string;
  bank_bin: string;
  account_number: string;
  amount: number;
  qr_image: string;
  is_preorder?: boolean;
  total_amount?: number;
  deposit_amount?: number;
}

function errorMessage(detail: unknown, fallback: string) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const first = detail[0];
    if (typeof first?.msg === "string" && first.msg.startsWith("Value error, ")) {
      return first.msg.slice("Value error, ".length);
    }
    const location = first?.loc;
    const field = Array.isArray(location) ? location[location.length - 1] : "";
    if (field === "phone") return shippingHints.phone;
    if (field === "address") return shippingHints.address;
    if (field === "recipient_name" || field === "full_name") return shippingHints.recipient_name;
    if (field === "promo_code") return "Mã giảm giá chỉ gồm chữ, số và dấu gạch ngang.";
    if (field === "email") return emailHint;
    if (field === "password" || field === "new_password") {
      return "Mật khẩu phải từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng.";
    }
    if (field === "old_password") return "Vui lòng nhập mật khẩu cũ.";
  }
  return fallback;
}

export default function CustomerStorefront({ initialView = "STORE" }: { initialView?: "STORE" | "CART" | "BUY_NOW" }) {
  const [customer, setCustomer] = useState<CustomerSession>(
    GUEST_SESSION
  );
  const [activeView, setActiveView] = useState<
    "STORE" | "DETAIL" | "ORDERS" | "WISHLIST" | "CART" | "BUY_NOW"
  >(initialView === "BUY_NOW" ? "STORE" : initialView);

  // Danh mục sản phẩm & Bộ lọc
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [brands, setBrands] = useState<Array<{ id: number; name: string }>>([]);
  const [categories, setCategories] = useState<
    Array<{ id: number; name: string; category_group: string }>
  >([]);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(
    null
  );
  const [filterType, setFilterType] = useState<"" | "PHONE" | "ACCESSORY">("");
  const [filterBrandId, setFilterBrandId] = useState<number | null>(null);
  const [filterCategoryId, setFilterCategoryId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<string>("popular");
  const [keyword, setKeyword] = useState("");
  const [price, setPrice] = useState("");
  const [page, setPage] = useState(0);
  const [totalProducts, setTotalProducts] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [savedProducts, setSavedProducts] = useState<ProductItem[]>([]);
  const catalogRequest = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);

  // Điểm gợi ý AI chạy ngầm theo từng tài khoản (Ẩn hoàn toàn khỏi giao diện)
  const [silentAiScores, setSilentAiScores] = useState<Record<number, number>>(
    {}
  );

  // Giỏ hàng, Thanh toán trực tiếp, Yêu thích, So sánh, Đơn mua
  const [cart, setCart] = useState<CartItem[]>([]);
  const [buyNowCart, setBuyNowCart] = useState<CartItem[]>([]);
  const buyNowCartRef = useRef<CartItem[]>([]);

  const [selections, setSelections] = useState<Record<number, number>>({});
  const [purchaseRequest, setPurchaseRequest] = useState<{ product: ProductItem; action: PurchaseAction } | null>(null);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [compareItems, setCompareItems] = useState<ProductItem[]>([]);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [cancellingOrder, setCancellingOrder] = useState<number | null>(null);

  // Form đặt hàng
  const [checkoutForm, setCheckoutForm] = useState<ShippingDraft>(() => shippingDraft());
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [cartRefreshing, setCartRefreshing] = useState(false);
  const checkoutAttempt = useRef<{ body: string; key: string } | null>(null);
  const checkoutInFlight = useRef(false);
  const [shippingErrors, setShippingErrors] = useState<ShippingErrors>({});
  const [needsCartRefresh, setNeedsCartRefresh] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("COD");
  const [vietqrAvailable, setVietqrAvailable] = useState(false);
  const [payment, setPayment] = useState<OrderPayment | null>(null);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [storedQuote, setQuote] = useState<(CheckoutQuote & { userId: string | null }) | null>(null);
  const quote = storedQuote?.userId === customer.userId ? storedQuote : null;
  const [promoError, setPromoError] = useState("");
  const [applyingCode, setApplyingCode] = useState(false);
  const quoteRequest = useRef(0);

  // Modal Đăng nhập / Đăng ký / Quên mật khẩu
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<"LOGIN" | "REGISTER" | "FORGOT">("LOGIN");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [regName, setRegName] = useState<string>("");
  const [regEmail, setRegEmail] = useState<string>("");
  const [regPhone, setRegPhone] = useState<string>("");
  const [regPassword, setRegPassword] = useState<string>("");
  const [forgotEmail, setForgotEmail] = useState<string>("");
  const [forgotOldPassword, setForgotOldPassword] = useState<string>("");
  const [forgotNewPassword, setForgotNewPassword] = useState<string>("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  const [authNotice, setAuthNotice] = useState<string>("");
  const [authBusy, setAuthBusy] = useState(false);
  const [demoEmail, setDemoEmail] = useState("");

  // Thông báo mua sắm
  const [toastMsg, setToastMsg] = useState<string>("");

  const { trackEvent } = useBehaviorTracker(customer.token);

  useEffect(() => {
    if (!authModalOpen && !compareOpen && !profileOpen && !payment) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAuthModalOpen(false);
      setProfileOpen(false);
      setPayment(null);
      setCompareOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [authModalOpen, compareOpen, profileOpen, payment]);

  useEffect(() => {
    if (!authModalOpen || customer.token) return;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/api/v1/auth/options`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!controller.signal.aborted) setDemoEmail(data?.demo_customer_email ?? "");
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authModalOpen, customer.token]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? "" : prev));
    }, 3500);
  }, []);

  // Khởi tạo dữ liệu danh mục, giỏ hàng và phiên người dùng
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/v1/catalog/metadata`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.brands) setBrands(d.brands);
        if (d?.categories) setCategories(d.categories);
      })
      .catch(console.error);

    try {
      const savedUser = localStorage.getItem("phone_store_customer_session");
      if (savedUser) {
        const parsed: CustomerSession = JSON.parse(savedUser);
        if (parsed && typeof parsed === "object" && parsed.token && parsed.userId) {
          setCustomer(parsed);
          if (parsed.fullName) {
            setCheckoutForm(shippingDraft(parsed));
          }
        } else {
          localStorage.removeItem("phone_store_customer_session");
        }
      }
    } catch (e) {
      console.warn(e);
    }

    try {
      const savedCart = localStorage.getItem("phone_store_cart_v3") ?? localStorage.getItem("phone_store_cart_v2");
      if (savedCart) setCart(JSON.parse(savedCart));
      const savedWishlist = localStorage.getItem("phone_store_wishlist");
      if (savedWishlist) setWishlistIds(JSON.parse(savedWishlist));
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const updateCustomerSession = useCallback((nextSession: CustomerSession) => {
    setCustomer(nextSession);
    try {
      if (nextSession.token && nextSession.userId) {
        localStorage.setItem(
          "phone_store_customer_session",
          JSON.stringify(nextSession)
        );
      } else {
        localStorage.removeItem("phone_store_customer_session");
      }
    } catch (e) {
      console.warn(e);
    }
    if (nextSession.userId) {
      setCheckoutForm((prev) => ({
        ...prev,
        recipient_name: prev.recipient_name || nextSession.fullName,
        phone: prev.phone || nextSession.phone,
        ...(!prev.address && !prev.province && !prev.ward && nextSession.address
          ? addressFromProfile(nextSession.address) : {}),
      }));
    }
  }, []);

  useEffect(() => {
    if (!customer.token) return;
    const token = customer.token;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          resetTrackingSession();
          updateCustomerSession(GUEST_SESSION);
          setCheckoutForm(shippingDraft());
          setShippingErrors({});
          return;
        }
        if (response.ok) {
          const data = await response.json();
          if (!controller.signal.aborted) updateCustomerSession({
            token, userId: data.id, fullName: data.full_name, email: data.email, phone: data.phone ?? "", address: data.address ?? "",
          });
        }
      }).catch(() => {});
    return () => controller.abort();
  }, [customer.token, updateCustomerSession]);

  const saveProfile = async (details: CustomerProfileFields) => {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${customer.token}` },
      body: JSON.stringify({ full_name: details.fullName, phone: details.phone || null, address: details.address || null }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(errorMessage(data.detail, "Không thể lưu hồ sơ khách hàng."));
    updateCustomerSession({ ...customer, fullName: data.full_name, phone: data.phone ?? "", address: data.address ?? "" });
    setCheckoutForm(shippingDraft({ fullName: data.full_name, phone: data.phone ?? "", address: data.address ?? "" }));
    setShippingErrors({});
  };

  const changePassword = async (oldPassword: string, newPassword: string) => {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${customer.token}` },
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(errorMessage(data.detail, "Không thể đổi mật khẩu."));
    showToast("Đã cập nhật mật khẩu mới thành công.");
  };

  const clearQuote = useCallback(() => {
    quoteRequest.current++;
    setQuote(null);
    setApplyingCode(false);
    setPromoError("");
  }, []);

  const updateBuyNowCart = useCallback((nextCart: CartItem[]) => {
    buyNowCartRef.current = nextCart;
    setBuyNowCart(nextCart);
  }, []);

  const leaveBuyNow = useCallback(() => {
    if (buyNowCartRef.current.length > 0) {
      updateBuyNowCart([]);
      checkoutAttempt.current = null;
      clearQuote();
      setCheckoutError("");
      setNeedsCartRefresh(false);
    }
  }, [clearQuote, updateBuyNowCart]);

  const logout = () => {
    updateCustomerSession(GUEST_SESSION);
    resetTrackingSession();
    setSilentAiScores({});
    checkoutAttempt.current = null;
    setMyOrders([]);
    setCheckoutForm(shippingDraft());
    setShippingErrors({});
    setProfileOpen(false);
    setPayment(null);
    updateBuyNowCart([]);
    clearQuote();
    setCheckoutError("");
    setNeedsCartRefresh(false);
    if (window.location.pathname === "/thanh-toan") window.history.replaceState(null, "", "/");
    if (activeView === "BUY_NOW" || activeView === "ORDERS") setActiveView("STORE");
    showToast("Đã đăng xuất tài khoản.");
  };

  const saveCart = (nextCart: CartItem[]) => {
    clearQuote();
    setNeedsCartRefresh(false);
    setCart(nextCart);
    try {
      localStorage.setItem("phone_store_cart_v3", JSON.stringify(nextCart));
      localStorage.removeItem("phone_store_cart_v2");
    } catch (e) {
      console.warn(e);
    }
  };

  // CHẠY NGẦM: Tự động đồng bộ & lấy điểm gợi ý cá nhân hóa theo tài khoản mà không hiển thị khối AI ra giao diện
  const syncSilentRecommendations = useCallback(
    async (forceRefresh = false) => {
      if (!customer.token) {
        setSilentAiScores({});
        return;
      }
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/recommendations/me?top_k=30&refresh=${forceRefresh}`,
          {
            headers: {
              Authorization: `Bearer ${customer.token}`,
            },
          }
        );
        if (res.ok) {
          const data = await res.json();
          const scoreMap: Record<number, number> = {};
          (data.recommendations || []).forEach(
            (rec: { product_id: number; score: number }, idx: number) => {
              // Ưu tiên thứ tự gợi ý ngầm cho tài khoản hiện tại
              scoreMap[rec.product_id] = Number(rec.score) + (20 - idx) * 0.01;
            }
          );
          setSilentAiScores(scoreMap);
        }
      } catch {
        // Chạy ngầm hoàn toàn im lặng
      }
    },
    [customer.token]
  );

  useEffect(() => {
    syncSilentRecommendations(false);

    const handleSilentRefresh = () => {
      setTimeout(() => syncSilentRecommendations(true), 400);
    };

    window.addEventListener("ai-recommendations-refresh", handleSilentRefresh);
    return () => {
      window.removeEventListener(
        "ai-recommendations-refresh",
        handleSilentRefresh
      );
    };
  }, [syncSilentRecommendations]);

  const pageSize = 12;
  const reloadCatalog = () => setCatalogRevision((value) => value + 1);

  useEffect(() => {
    catalogRequest.current?.abort();
    const controller = new AbortController();
    catalogRequest.current = controller;
    const params = new URLSearchParams({
      sort_by: sortBy, limit: String(pageSize), offset: String(page * pageSize),
    });
    if (filterType) params.set("product_type", filterType);
    if (filterBrandId) params.set("brand_id", String(filterBrandId));
    if (filterCategoryId) params.set("category_id", String(filterCategoryId));
    if (keyword) params.set("keyword", keyword);
    const [minimum, maximum] = price.split("-");
    if (minimum) params.set("min_price", minimum);
    if (maximum) params.set("max_price", maximum);
    setCatalogLoading(true);
    setCatalogError("");
    (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/products?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        setProducts(data.items);
        setTotalProducts(data.total ?? data.count);
      } catch {
        if (!controller.signal.aborted) setCatalogError("Không thể tải sản phẩm. Vui lòng thử lại.");
      } finally {
        if (!controller.signal.aborted) setCatalogLoading(false);
      }
    })();
    return () => controller.abort();
  }, [filterType, filterBrandId, filterCategoryId, sortBy, keyword, price, page, catalogRevision]);

  useEffect(() => {
    if (activeView !== "WISHLIST") return;
    const controller = new AbortController();
    Promise.all(wishlistIds.map(async (id) => {
      const response = await fetch(`${API_BASE_URL}/api/v1/products/${id}`, { signal: controller.signal });
      if (!response.ok) return null;
      const data = await response.json();
      return { ...data.product, variants: data.variants, total_stock: data.total_stock } as ProductItem;
    })).then((items) => {
      if (!controller.signal.aborted) setSavedProducts(items.filter((item): item is ProductItem => item !== null));
    }).catch(() => {});
    return () => controller.abort();
  }, [activeView, wishlistIds]);

  // Sắp xếp danh sách sản phẩm tự nhiên dựa trên điểm AI chạy ngầm khi ở chế độ mặc định "popular"
  const displayedProducts = useMemo(() => {
    if (sortBy !== "popular" || Object.keys(silentAiScores).length === 0) {
      return products;
    }
    return [...products].sort((a, b) => {
      const scoreA = silentAiScores[a.id] ?? 0;
      const scoreB = silentAiScores[b.id] ?? 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.id - b.id;
    });
  }, [products, sortBy, silentAiScores]);

  const fetchMyOrders = useCallback(async (background = false, signal?: AbortSignal) => {
    if (!customer.token) {
      setMyOrders([]);
      return;
    }
    try {
      if (!background) {
        setOrdersLoading(true);
        setOrdersError("");
      }
      const res = await fetch(`${API_BASE_URL}/api/v1/orders/me`, {
        headers: { Authorization: `Bearer ${customer.token}` },
        signal,
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!signal?.aborted) setMyOrders(data.orders || []);
    } catch (e) {
      if (!signal?.aborted) console.error(e);
    } finally {
      if (!background && !signal?.aborted) setOrdersLoading(false);
    }
  }, [customer.token]);

  useEffect(() => {
    if (activeView === "ORDERS") {
      fetchMyOrders();
    }
  }, [activeView, fetchMyOrders]);

  const pendingPaymentId = payment?.payment_status === "UNPAID" ? payment.orderId : null;
  const awaitingOrderUpdate = myOrders.some((order) =>
    order.cancellation_status === "REQUESTED" || ["REQUESTED", "APPROVED", "RECEIVED"].includes(order.return_request?.status) ||
    order.payment_method === "VIETQR" && order.payment_status === "UNPAID" && order.status !== "CANCELLED");

  useEffect(() => {
    if (pendingPaymentId === null || !customer.token) return;
    const controller = new AbortController();
    let timer = 0;
    const check = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/orders/${pendingPaymentId}/payment?status_only=true`, {
          headers: { Authorization: `Bearer ${customer.token}` },
          signal: controller.signal,
          cache: "no-store",
        });
        if (response.ok) {
          const status = await response.json();
          if (controller.signal.aborted) return;
          if (status.payment_status === "PAID") {
            setPayment((current) => current?.orderId === pendingPaymentId ? { ...current, payment_status: "PAID" } : current);
            void fetchMyOrders(true);
            return;
          }
          if (status.order_status === "CANCELLED") {
            setPayment((current) => current?.orderId === pendingPaymentId ? null : current);
            void fetchMyOrders(true);
            showToast("Đơn hàng đã hủy.");
            return;
          }
        }
      } catch {
        // A temporary connection failure is retried by the next check.
      }
      if (!controller.signal.aborted) timer = window.setTimeout(check, 6000);
    };
    timer = window.setTimeout(check, 4000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [customer.token, pendingPaymentId, fetchMyOrders, showToast]);

  useEffect(() => {
    if (activeView !== "ORDERS" || !customer.token || !awaitingOrderUpdate || pendingPaymentId !== null) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchMyOrders(true, controller.signal);
    }, 12000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [activeView, customer.token, fetchMyOrders, awaitingOrderUpdate, pendingPaymentId]);

  // Đăng nhập khách hàng
  const signIn = async (demo = false) => {
    setAuthError("");
    setAuthNotice("");
    if (!demo && !validEmail(loginEmail)) {
      setAuthError(emailHint);
      return;
    }
    if (!demo && !loginPassword) {
      setAuthError("Vui lòng nhập mật khẩu.");
      return;
    }
    setAuthBusy(true);
    try {
      const sessionId = getOrCreateSessionId();
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/${demo ? "demo" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(!demo && { email: loginEmail.trim(), password: loginPassword }),
          session_id: sessionId,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAuthError(errorMessage(d.detail, "Đăng nhập thất bại"));
        return;
      }
      const userObj = d.user;
      if (userObj.role === "ADMIN") {
        // Lưu phiên Admin và chuyển hướng sang trang /admin riêng biệt
        localStorage.setItem(
          "phone_store_admin_session",
          JSON.stringify({
            userId: userObj.id,
            fullName: userObj.full_name,
            email: userObj.email,
            role: "ADMIN",
            token: d.access_token,
          })
        );
        window.location.href = "/admin";
        return;
      }

      const nextCustomer: CustomerSession = {
        userId: userObj.id,
        fullName: userObj.full_name,
        email: userObj.email,
        phone: userObj.phone || "",
        address: userObj.address || "",
        token: d.access_token,
      };
      setCheckoutForm(shippingDraft({ fullName: nextCustomer.fullName, phone: nextCustomer.phone, address: nextCustomer.address }));
      setShippingErrors({});
      updateCustomerSession(nextCustomer);
      setAuthModalOpen(false);
      setLoginPassword("");
      showToast(`Xin chào, ${nextCustomer.fullName}!`);
    } catch {
      setAuthError("Không thể kết nối máy chủ xác thực");
    } finally {
      setAuthBusy(false);
    }
  };

  // Đăng ký khách hàng mới
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    const nameErr = personNameError(regName);
    if (nameErr) {
      setAuthError(nameErr);
      return;
    }
    if (!validEmail(regEmail)) {
      setAuthError(emailHint);
      return;
    }
    if (regPhone.trim() && !validPhone(regPhone)) {
      setAuthError(shippingHints.phone);
      return;
    }
    const pwErr = newPasswordError(regPassword);
    if (pwErr) {
      setAuthError(pwErr);
      return;
    }
    setAuthBusy(true);
    try {
      const sessionId = getOrCreateSessionId();
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: normalizedPersonName(regName),
          email: regEmail.trim().toLowerCase(),
          phone: regPhone.trim() ? normalizedPhone(regPhone) : null,
          password: regPassword,
          session_id: sessionId,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAuthError(errorMessage(d.detail, "Đăng ký thất bại. Mật khẩu cần ít nhất 8 ký tự."));
        return;
      }
      const userObj = d.user;
      const nextCustomer: CustomerSession = {
        userId: userObj.id,
        fullName: userObj.full_name,
        email: userObj.email,
        phone: userObj.phone || "",
        address: userObj.address || "",
        token: d.access_token,
      };
      setCheckoutForm(shippingDraft({ fullName: nextCustomer.fullName, phone: nextCustomer.phone, address: nextCustomer.address }));
      setShippingErrors({});
      updateCustomerSession(nextCustomer);
      setAuthModalOpen(false);
      setRegName("");
      setRegEmail("");
      setRegPhone("");
      setRegPassword("");
      showToast(`Đăng ký tài khoản thành công. Xin chào ${nextCustomer.fullName}!`);
    } catch {
      setAuthError("Không thể kết nối máy chủ");
    } finally {
      setAuthBusy(false);
    }
  };

  // Quên mật khẩu bằng mật khẩu cũ
  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    if (!validEmail(forgotEmail)) {
      setAuthError(emailHint);
      return;
    }
    if (!forgotOldPassword) {
      setAuthError("Vui lòng nhập mật khẩu cũ đã sử dụng.");
      return;
    }
    const pwErr = newPasswordError(forgotNewPassword);
    if (pwErr) {
      setAuthError(pwErr);
      return;
    }
    if (forgotNewPassword === forgotOldPassword) {
      setAuthError("Mật khẩu mới phải khác mật khẩu cũ.");
      return;
    }
    if (forgotConfirmPassword !== forgotNewPassword) {
      setAuthError("Mật khẩu xác nhận không khớp với mật khẩu mới.");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          old_password: forgotOldPassword,
          new_password: forgotNewPassword,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAuthError(errorMessage(d.detail, "Không thể đặt lại mật khẩu."));
        return;
      }
      setLoginEmail(forgotEmail.trim());
      setLoginPassword("");
      setForgotOldPassword("");
      setForgotNewPassword("");
      setForgotConfirmPassword("");
      setAuthMode("LOGIN");
      setAuthNotice(d.message || "Đã đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.");
      showToast("Đã đặt lại mật khẩu thành công!");
    } catch {
      setAuthError("Không thể kết nối máy chủ xác thực");
    } finally {
      setAuthBusy(false);
    }
  };

  const showStore = () => {
    detailRequest.current?.abort();
    leaveBuyNow();
    if (
      window.location.pathname === "/gio-hang" ||
      window.location.pathname === "/thanh-toan" ||
      new URLSearchParams(window.location.search).has("san-pham")
    ) {
      window.history.pushState(null, "", "/");
    }
    setActiveView("STORE");
  };

  const showCart = () => {
    detailRequest.current?.abort();
    leaveBuyNow();
    if (window.location.pathname !== "/gio-hang") window.history.pushState(null, "", "/gio-hang");
    setActiveView("CART");
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (activeView !== "CART" && activeView !== "BUY_NOW") return;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/api/v1/orders/payment-options`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((options) => {
        if (controller.signal.aborted || !options) return;
        setVietqrAvailable(options.vietqr_available);
        if (!options.vietqr_available) setMethod("COD");
      }).catch(() => {});
    return () => controller.abort();
  }, [activeView]);

  const handleProductRatingUpdated = useCallback(
    (productId: number, avgRating: number, reviewCount: number) => {
      setSelectedProduct((prev) =>
        prev && prev.id === productId ? { ...prev, avg_rating: avgRating, review_count: reviewCount } : prev
      );
      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId ? { ...item, avg_rating: avgRating, review_count: reviewCount } : item
        )
      );
      setSavedProducts((prev) =>
        prev.map((item) =>
          item.id === productId ? { ...item, avg_rating: avgRating, review_count: reviewCount } : item
        )
      );
    },
    []
  );

  const handleOpenProduct = useCallback(async (id: number, pushUrl = true, anchor?: string) => {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/products/${id}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Sản phẩm đã ngừng bán hoặc tạm thời không tải được.");
      const data = await response.json();
      if (controller.signal.aborted) return;
      leaveBuyNow();
      setSelectedProduct({ ...data.product, variants: data.variants, total_stock: data.total_stock, compatibleItems: data.compatible_accessories });
      setActiveView("DETAIL");
      const hash = anchor ? `#${anchor}` : (!pushUrl && window.location.hash ? window.location.hash : "");
      if (pushUrl) window.history.pushState(null, "", `/?san-pham=${id}${hash}`);
      const targetId = hash.replace(/^#/, "");
      if (targetId) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
          });
        });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    } catch (error) {
      if (!controller.signal.aborted) setToastMsg(error instanceof Error ? error.message : "Không thể tải sản phẩm.");
    }
  }, [leaveBuyNow]);

  useEffect(() => {
    const readLocation = () => {
      setPurchaseRequest(null);
      if (window.location.pathname === "/gio-hang") {
        detailRequest.current?.abort();
        leaveBuyNow();
        setActiveView("CART");
        return;
      }
      if (window.location.pathname === "/thanh-toan") {
        detailRequest.current?.abort();
        if (buyNowCartRef.current.length > 0) {
          setActiveView("BUY_NOW");
          return;
        }
        window.history.replaceState(null, "", "/");
      }
      leaveBuyNow();
      const id = Number(new URLSearchParams(window.location.search).get("san-pham"));
      if (Number.isSafeInteger(id) && id > 0) {
        void handleOpenProduct(id, false);
      } else {
        detailRequest.current?.abort();
        setActiveView("STORE");
      }
    };
    readLocation();
    window.addEventListener("popstate", readLocation);
    return () => {
      window.removeEventListener("popstate", readLocation);
      detailRequest.current?.abort();
    };
  }, [handleOpenProduct, leaveBuyNow]);

  const chooseCategory = (kind: "" | "PHONE" | "ACCESSORY", category: number | null = null) => {
    showStore();
    setFilterType(kind);
    setFilterCategoryId(category);
    setFilterBrandId(null);
    setPrice("");
    setKeyword("");
    setPage(0);
    requestAnimationFrame(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }));
  };

  const handleSearch = (query: string) => {
    chooseCategory("");
    setKeyword(query.trim());
    if (query.trim()) void trackEvent("SEARCH", null, { keyword: query.trim() });
  };

  const resolveProductVariant = async (
    productId: number, variant?: VariantInfo, allowOutOfStock = false
  ) => {
    let product = [selectedProduct, ...products, ...savedProducts].find((item) => item?.id === productId);
    if (!product) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/products/${productId}`);
        if (response.ok) {
          const data = await response.json();
          product = { ...data.product, variants: data.variants };
        }
      } catch {
        showToast("Không thể tải phiên bản sản phẩm.");
        return null;
      }
    }
    const picked = variant
      ?? product?.variants?.find((item) => item.stock_quantity > 0)
      ?? (allowOutOfStock ? product?.variants?.[0] : undefined);
    if (!product || !picked || (!allowOutOfStock && picked.stock_quantity < 1)) {
      showToast("Phiên bản này hiện hết hàng.");
      return null;
    }
    const isPreorder = picked.stock_quantity < 1;
    const maximum = isPreorder ? 20 : Math.min(20, picked.stock_quantity);
    return { product, picked, maximum, isPreorder };
  };

  const buildCartLine = (
    product: Pick<ProductItem, "name" | "product_type" | "brand_name">,
    productId: number,
    picked: VariantInfo,
    quantity: number,
    maxStock: number,
    isPreorder = false
  ): CartItem => ({
    variantId: picked.id, productId, productName: variantName(product.name, picked.storage_gb), productType: product.product_type,
    brandName: product.brand_name, sku: picked.sku, color: picked.color, ramGb: picked.ram_gb, storageGb: picked.storage_gb,
    unitPrice: Number(picked.price), quantity, maxStock, imageUrl: picked.image_url, isPreorder,
  });

  const handleAddToCart = async (
    productId: number, variant?: VariantInfo, quantity = 1, openDrawer = false
  ) => {
    const resolved = await resolveProductVariant(productId, variant);
    if (!resolved) return false;
    const { product, picked, maximum } = resolved;
    const existing = cart.find((item) => item.variantId === picked.id);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;
    if (nextQuantity > maximum) {
      showToast(`Bạn có thể đặt tối đa ${maximum} sản phẩm cho phiên bản này.`);
      return false;
    }
    const item = buildCartLine(product, productId, picked, nextQuantity, maximum);
    saveCart(existing ? cart.map((line) => line.variantId === picked.id ? item : line) : [...cart, item]);
    setCheckoutError("");
    void trackEvent("ADD_TO_CART", productId, { variant_id: picked.id, quantity });
    if (openDrawer) showCart();
    showToast(`Đã thêm ${product.name} vào giỏ hàng.`);
    return true;
  };

  const handleBuyNow = async (
    productId: number, variant?: VariantInfo, quantity = 1
  ) => {
    const resolved = await resolveProductVariant(productId, variant, true);
    if (!resolved) return false;
    const { product, picked, maximum, isPreorder } = resolved;
    const nextQuantity = Math.max(1, Math.min(maximum, quantity));
    checkoutAttempt.current = null;
    clearQuote();
    setCheckoutError("");
    setNeedsCartRefresh(false);
    updateBuyNowCart([buildCartLine(product, productId, picked, nextQuantity, maximum, isPreorder)]);
    detailRequest.current?.abort();
    if (window.location.pathname !== "/thanh-toan") window.history.pushState(null, "", "/thanh-toan");
    setActiveView("BUY_NOW");
    window.scrollTo(0, 0);
    return true;
  };

  const rememberVariant = (productId: number, variant: VariantInfo) => {
    setSelections((current) => ({ ...current, [productId]: variant.id }));
  };

  const openProductVariant = (productId: number, variantId?: number) => {
    if (variantId !== undefined) setSelections((current) => ({ ...current, [productId]: variantId }));
    void handleOpenProduct(productId);
  };

  const startPurchase = (product: ProductItem, action: PurchaseAction, selected?: VariantInfo) => {
    if (!selected && (product.variants?.length ?? 0) > 1) {
      setPurchaseRequest({ product, action });
      return;
    }
    const variant = selected ?? product.variants?.[0];
    if (!variant) return;
    if (action === "cart") void handleAddToCart(product.id, variant);
    else void handleBuyNow(product.id, variant);
  };

  const isBuyNowView = activeView === "BUY_NOW";
  const checkoutCart = isBuyNowView ? buyNowCart : cart;
  const totalCheckoutAmount = checkoutCart.reduce(
    (acc, item) => acc + item.unitPrice * item.quantity,
    0
  );
  const isPreorderSession = isBuyNowView && checkoutCart.some((item) => item.isPreorder);
  const fullCheckoutTotal = Number(quote?.total_amount ?? totalCheckoutAmount);
  const payableCheckoutTotal = isPreorderSession
    ? Number(quote?.payable_amount ?? Math.round(fullCheckoutTotal * 0.1))
    : fullCheckoutTotal;

  const handleUpdateCheckoutQty = (variantId: number, delta: number) => {
    if (isBuyNowView) {
      updateBuyNowCart(buyNowCart.map((line) => line.variantId === variantId
        ? { ...line, quantity: Math.max(1, Math.min(line.maxStock, line.quantity + delta)) }
        : line));
      clearQuote();
      setCheckoutError("");
      setNeedsCartRefresh(false);
      return;
    }
    saveCart(cart.map((line) => line.variantId === variantId
      ? { ...line, quantity: Math.min(line.maxStock, line.quantity + delta) }
      : line).filter((line) => line.quantity > 0));
    setCheckoutError("");
  };

  const refreshCart = async () => {
    setCartRefreshing(true);
    const refreshingBuyNow = activeView === "BUY_NOW";
    const sourceItems = refreshingBuyNow ? buyNowCart : cart;
    try {
      const productIds = Array.from(new Set(sourceItems.map((item) => item.productId)));
      const results = await Promise.all(productIds.map(async (id) => {
        const response = await fetch(`${API_BASE_URL}/api/v1/products/${id}`);
        if (response.status === 404) return [id, []] as const;
        if (!response.ok) throw new Error();
        const data = await response.json();
        return [id, data.variants as VariantInfo[]] as const;
      }));
      const byProduct = new Map<number, readonly VariantInfo[]>(results);
      const current = sourceItems.flatMap((item) => {
        const variant = byProduct.get(item.productId)?.find((entry) => entry.id === item.variantId);
        if (!variant) return [];
        if (variant.stock_quantity < 1) {
          if (!refreshingBuyNow) return [];
          const maxStock = 20;
          return [{ ...item, quantity: Math.min(item.quantity, maxStock), maxStock, unitPrice: Number(variant.price), imageUrl: variant.image_url, isPreorder: true }];
        }
        const maxStock = Math.min(variant.stock_quantity, 20);
        return [{ ...item, quantity: Math.min(item.quantity, maxStock), maxStock, unitPrice: Number(variant.price), imageUrl: variant.image_url, isPreorder: false }];
      });
      if (refreshingBuyNow) {
        updateBuyNowCart(current);
        clearQuote();
        setNeedsCartRefresh(false);
      } else {
        saveCart(current);
      }
      setCheckoutError("");
      showToast(refreshingBuyNow
        ? "Đã cập nhật giá và số lượng còn hàng của sản phẩm."
        : "Đã cập nhật giá và số lượng còn hàng trong giỏ.");
    } catch {
      setCheckoutError("Không thể cập nhật thông tin sản phẩm. Vui lòng thử lại.");
    } finally {
      setCartRefreshing(false);
    }
  };

  const checkoutItems = () => checkoutCart.map((item) => ({
    variant_id: item.variantId, quantity: item.quantity, expected_unit_price: item.unitPrice,
  }));

  const applyPromo = async (code: string) => {
    if (!customer.token) return false;
    const requestId = ++quoteRequest.current;
    setPromoError("");
    setApplyingCode(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/orders/quote`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${customer.token}` },
        body: JSON.stringify({
          items: checkoutItems(),
          promo_code: code,
          is_preorder: isBuyNowView && checkoutCart.some((item) => item.isPreorder),
        }),
      });
      const data = await response.json();
      if (requestId !== quoteRequest.current) return false;
      if (!response.ok) {
        const message = errorMessage(data.detail, "Không thể áp dụng mã giảm giá.");
        if (response.status === 409 || response.status === 404) {
          setCheckoutError(message);
          setNeedsCartRefresh(true);
        }
        throw new Error(message);
      }
      setQuote({ ...data, userId: customer.userId });
      return true;
    } catch (failure) {
      if (requestId === quoteRequest.current) setPromoError(failure instanceof Error ? failure.message : "Không thể áp dụng mã giảm giá.");
      return false;
    } finally {
      if (requestId === quoteRequest.current) setApplyingCode(false);
    }
  };

  const showOrderPayment = async (id: number) => {
    setLoadingPayment(true);
    setOrdersError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/orders/${id}/payment`, { headers: { Authorization: `Bearer ${customer.token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(errorMessage(data.detail, "Không thể tải mã QR của đơn."));
      if (data.payment_status === "PAID") {
        setPayment(null);
        void fetchMyOrders();
        showToast("Đơn hàng đã được xác nhận thanh toán.");
      } else {
        setPayment({ ...data, orderId: id });
      }
    } catch (failure) {
      setOrdersError(failure instanceof Error ? failure.message : "Không thể tải mã QR của đơn.");
    } finally {
      setLoadingPayment(false);
    }
  };

  const handleCheckoutSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!customer.token) {
      setAuthModalOpen(true);
      return;
    }
    const submittingBuyNow = activeView === "BUY_NOW";
    const submittingPreorder = submittingBuyNow && checkoutCart.some((item) => item.isPreorder);
    if (checkoutCart.length === 0 || checkoutInFlight.current || cartRefreshing || applyingCode) return;
    const errors: ShippingErrors = {};
    const { recipient_name, phone, email, province, ward, address, location } = checkoutForm;
    const delivery = {
      recipient_name: normalizedPersonName(recipient_name),
      phone: normalizedPhone(phone),
      email: email.trim(),
      province,
      ward: ward.trim(),
      address: address.trim(),
    };
    const recipientErr = personNameError(recipient_name);
    if (recipientErr) errors.recipient_name = recipientErr;
    if (!validPhone(phone)) errors.phone = shippingHints.phone;
    if (delivery.email && (!validEmail(delivery.email) || delivery.email.length > 150)) errors.email = shippingHints.email;
    if (!deliveryProvinces.includes(province)) errors.province = shippingHints.province;
    if (delivery.ward.length < 2 || delivery.ward.length > 100) errors.ward = shippingHints.ward;
    if (delivery.address.length < 2 || delivery.address.length > 500) errors.address = shippingHints.address;
    setShippingErrors(errors);
    if (Object.keys(errors).length) {
      setCheckoutError("Vui lòng sửa thông tin giao hàng được đánh dấu.");
      setNeedsCartRefresh(false);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("#checkout-form [aria-invalid='true']")?.focus());
      return;
    }
    checkoutInFlight.current = true;
    setCheckoutLoading(true);
    setCheckoutError("");
    setNeedsCartRefresh(false);
    const body = JSON.stringify({
      session_id: getOrCreateSessionId(),
      shipping_address: { ...delivery, email: delivery.email || null, location },
      payment_method: method,
      promo_code: quote?.promo_code ?? null,
      expected_total: Number(payableCheckoutTotal.toFixed(2)),
      items: checkoutItems(),
      is_preorder: submittingPreorder,
    });
    if (checkoutAttempt.current?.body !== body) checkoutAttempt.current = { body, key: crypto.randomUUID() };

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${customer.token}`,
          "Idempotency-Key": checkoutAttempt.current.key,
        },
        body,
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          updateCustomerSession(GUEST_SESSION);
          setCheckoutForm(shippingDraft());
          setAuthModalOpen(true);
        }
        if (Array.isArray(data.detail)) {
          const nextErrors: ShippingErrors = {};
          for (const issue of data.detail) {
            const field = issue.loc?.[2] as keyof ShippingDraft;
            if (issue.loc?.[1] === "shipping_address" && shippingHints[field]) nextErrors[field] = shippingHints[field];
          }
          setShippingErrors(nextErrors);
        }
        setNeedsCartRefresh(response.status === 409 || response.status === 404);
        const message = errorMessage(data.detail, "Không thể đặt hàng. Vui lòng kiểm tra thông tin đã nhập.");
        if (quote && response.status === 422 && message.startsWith("Mã giảm giá")) clearQuote();
        setCheckoutError(message);
        return;
      }
      checkoutAttempt.current = null;
      if (submittingBuyNow) {
        updateBuyNowCart([]);
        clearQuote();
        setNeedsCartRefresh(false);
      } else {
        saveCart([]);
      }
      setCheckoutForm((current) => ({ ...current, location: null }));
      setMethod("COD");
      showStore();
      setActiveView("ORDERS");
      void fetchMyOrders();
      reloadCatalog();
      showToast(submittingPreorder
        ? `Đặt trước thành công. Mã đơn ${data.order_code}.`
        : `Đặt hàng thành công. Mã đơn ${data.order_code}.`);
      if (method === "VIETQR") void showOrderPayment(data.order_id);
    } catch {
      setCheckoutError("Mất kết nối. Bạn có thể bấm đặt lại để kiểm tra đơn.");
    } finally {
      checkoutInFlight.current = false;
      setCheckoutLoading(false);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    setCancellingOrder(orderId);
    setOrdersError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/orders/${orderId}/cancel`, {
        method: "POST", headers: { Authorization: `Bearer ${customer.token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(errorMessage(data.detail, "Không thể gửi yêu cầu hủy."));
      setMyOrders((orders) => orders.map((order) => order.id === orderId ? { ...order, cancellation_status: data.cancellation_status } : order));
      void fetchMyOrders(true);
      showToast("Đã gửi yêu cầu hủy. Cửa hàng sẽ xét duyệt.");
    } catch (error) {
      setOrdersError(error instanceof Error ? error.message : "Không thể gửi yêu cầu hủy.");
    } finally {
      setCancellingOrder(null);
    }
  };

  const handleToggleWishlist = (id: number) => {
    const saved = wishlistIds.includes(id);
    const next = saved ? wishlistIds.filter((item) => item !== id) : [...wishlistIds, id];
    setWishlistIds(next);
    localStorage.setItem("phone_store_wishlist", JSON.stringify(next));
    if (!saved) void trackEvent("WISHLIST", id);
    showToast(saved ? "Đã bỏ khỏi danh sách yêu thích." : "Đã lưu vào danh sách yêu thích.");
  };

  const handleToggleCompare = (product: ProductItem) => {
    if (compareItems.some((item) => item.id === product.id)) {
      setCompareItems(compareItems.filter((item) => item.id !== product.id));
      return;
    }
    if (compareItems.length >= 3) {
      showToast("Có thể so sánh tối đa 3 sản phẩm cùng lúc.");
      return;
    }
    setCompareItems([...compareItems, product]);
    void trackEvent("COMPARE", product.id, { category: product.product_type });
    setCompareOpen(true);
  };

  const formatVND = (price: number) =>
    new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(price);

  const totalCartItems = cart.reduce((acc, c) => acc + c.quantity, 0);

  return (
    <div className="storefront">
      <StoreHeader
        keyword={keyword}
        token={customer.token}
        customer={customer}
        cartCount={totalCartItems}
        wishlistCount={wishlistIds.length}
        compareCount={compareItems.length}
        filterType={filterType}
        activeCategoryId={filterCategoryId}
        categories={categories}
        onHome={() => { showStore(); setFilterType(""); setFilterBrandId(null); setFilterCategoryId(null); setPrice(""); setKeyword(""); setPage(0); window.scrollTo(0, 0); }}
        onSearch={handleSearch}
        onOpenProduct={openProductVariant}
        onCategory={chooseCategory}
        onCart={showCart}
        onWishlist={() => { showStore(); setActiveView("WISHLIST"); }}
        onOrders={() => { showStore(); if (customer.token) setActiveView("ORDERS"); else setAuthModalOpen(true); }}
        onCompare={() => setCompareOpen(true)}
        onAccount={() => { setAuthError(""); if (customer.token) setProfileOpen(true); else setAuthModalOpen(true); }}
      />
      {toastMsg && !authModalOpen && !compareOpen && !profileOpen && !payment && <div className="store-toast" role="status">{toastMsg}</div>}
      <main className="flex-1 pb-14">
        {activeView === "STORE" && (
          <div className="store-shell">
            {!keyword && !filterType && !filterBrandId && !filterCategoryId && !price && page === 0 && (
              <StoreHero onCategory={chooseCategory} onOpen={handleOpenProduct} />
            )}
            <Catalog
              products={displayedProducts}
              brands={brands}
              categories={categories}
              filterType={filterType}
              brand={filterBrandId}
              category={filterCategoryId}
              price={price}
              sort={sortBy}
              keyword={keyword}
              page={page}
              pageCount={Math.ceil(totalProducts / pageSize)}
              total={totalProducts}
              loading={catalogLoading}
              error={catalogError}
              wishlist={wishlistIds}
              compare={compareItems.map((item) => item.id)}
              onBrand={(value) => { setFilterBrandId(value); setPage(0); }}
              onCategory={(value) => { setFilterCategoryId(value); setPage(0); }}
              onPrice={(value) => { setPrice(value); setPage(0); }}
              onSort={(value) => { setSortBy(value); setPage(0); }}
              onPage={(value) => { setPage(value); document.getElementById("catalog")?.scrollIntoView(); }}
              onReset={() => chooseCategory("")}
              onRetry={reloadCatalog}
              onOpen={openProductVariant}
              onFavorite={handleToggleWishlist}
              onCompare={handleToggleCompare}
              onPurchase={startPurchase}
            />
          </div>
        )}
        {activeView === "DETAIL" && selectedProduct && (
          <div>
            <div className="mx-auto max-w-7xl px-4 pt-4 flex items-center justify-between">
              <button
                onClick={showStore}
                className="inline-flex items-center gap-1.5 store-glass rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-emerald-800"
              >
                ← Tiếp tục mua sắm
              </button>
              <div className="text-xs text-slate-400">
                Trang chủ / {selectedProduct.category_name || "Sản phẩm"} /{" "}
                <span className="font-bold text-slate-700">
                  {selectedProduct.name}
                </span>
              </div>
            </div>
            <ProductDetailClient
              key={selectedProduct.id}
              product={selectedProduct}
              initialVariantId={selections[selectedProduct.id]}
              onVariantChange={(variant) => rememberVariant(selectedProduct.id, variant)}
              jwtToken={customer.token}
              compatibleItems={selectedProduct.compatibleItems ?? []}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onSelectProduct={handleOpenProduct}
              onToggleCompare={handleToggleCompare}
              onToggleWishlist={handleToggleWishlist}
              isWishlisted={wishlistIds.includes(selectedProduct.id)}
              onRequireAuth={() => {
                setAuthError("");
                setAuthModalOpen(true);
              }}
              onRatingUpdated={handleProductRatingUpdated}
            />
          </div>
        )}

        {/* WISHLIST VIEW */}
        {activeView === "WISHLIST" && (
          <div className="mx-auto max-w-7xl px-4 py-8">
            <div className="store-glass rounded-3xl p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Sản phẩm Yêu thích ({wishlistIds.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Danh sách các thiết bị và phụ kiện bạn đã lưu lại để xem sau
                  </p>
                </div>
                <button
                  onClick={showStore}
                  className="rounded-xl store-primary px-4 py-2 text-xs font-bold text-white"
                >
                  Tiếp tục mua sắm
                </button>
              </div>

              {wishlistIds.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Danh sách yêu thích đang trống.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {savedProducts
                    .map((p) => {
                      const inStockVar = p.variants?.find((v) => v.stock_quantity > 0);
                      const fallbackVar = inStockVar ?? p.variants?.[0];
                      return (
                      <div
                        key={p.id}
                        className="store-glass-inset flex flex-col justify-between rounded-2xl border p-4"
                      >
                        <div
                          onClick={() => handleOpenProduct(p.id)}
                          className="cursor-pointer"
                        >
                          <ProductVisual
                            name={p.name}
                            productType={p.product_type}
                            brandName={p.brand_name}
                            imageUrl={fallbackVar?.image_url}
                            size="sm"
                          />
                          <h3 className="mt-3 text-sm font-bold text-slate-900">
                            {p.name}
                          </h3>
                          <div className="mt-1 text-base font-black text-rose-600">
                            {formatVND(Number(fallbackVar?.price ?? p.base_price))}
                          </div>
                        </div>
                        <div className="mt-4 flex gap-2">
                          {inStockVar ? (
                            <button
                              onClick={() => startPurchase(p, "cart")}
                              className="flex-1 rounded-xl store-primary py-2 text-xs font-bold text-white"
                            >
                              + Thêm giỏ
                            </button>
                          ) : (
                            <button
                              disabled={!fallbackVar}
                              onClick={() => startPurchase(p, "buy")}
                              className="flex-1 rounded-xl bg-amber-700 py-2 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Đặt trước
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleWishlist(p.id)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600"
                          >
                            Bỏ lưu
                          </button>
                        </div>
                      </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MY ORDERS VIEW */}
        {activeView === "ORDERS" && (
          <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
            <div className="flex items-center justify-between store-glass rounded-3xl p-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  Đơn hàng của {customer.fullName}
                </h2>
                <p className="text-xs text-slate-500">
                  Theo dõi tiến độ xử lý và giao nhận đơn hàng
                </p>
              </div>
              <button
                onClick={showStore}
                className="rounded-xl store-primary px-4 py-2 text-xs font-bold text-white"
              >
                + Mua thêm sản phẩm
              </button>
            </div>

            {ordersError && <div className="rounded-xl bg-rose-50 p-3 text-rose-800" role="alert">{ordersError} <button type="button" className="underline" onClick={() => void fetchMyOrders()}>Thử lại</button></div>}
            {ordersLoading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Đang tải lịch sử đơn hàng...
              </div>
            ) : myOrders.length === 0 ? (
              <div className="store-glass rounded-3xl p-12 text-center">
                <div className="text-base font-bold text-slate-800">
                  Bạn chưa có đơn hàng nào
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Hãy chọn sản phẩm vào giỏ hàng để đặt mua ngay hôm nay.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {myOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="store-glass rounded-3xl p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span className="font-mono text-sm font-black text-emerald-800">
                          Mã đơn: #{ord.order_code}
                        </span>
                        {ord.is_preorder && (
                          <span className="ml-2 inline-block rounded bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            Đặt trước
                          </span>
                        )}
                        <span className={`ml-3 inline-block rounded px-2.5 py-0.5 text-xs font-bold ${
                          ord.payment_method === "VIETQR" && ord.payment_status === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                        }`}>
                          {ord.payment_method === "VIETQR" ? "VietQR" : ord.payment_method}
                          {ord.payment_method === "VIETQR" && (ord.payment_status === "REFUNDED" ? " · Đã hoàn tiền" : ord.payment_status === "PAID" ? (ord.is_preorder ? " · Đã cọc 10%" : " · Đã thanh toán") : ord.status === "CANCELLED" ? " · Chưa thanh toán" : (ord.is_preorder ? " · Chờ cọc 10%" : " · Chờ chuyển khoản"))}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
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
                          <span className="text-lg font-black text-rose-600">
                            {formatVND(Number(ord.total_amount))}
                          </span>
                          {ord.is_preorder && ord.status !== "RETURNED" && (
                            <span className="block text-[11px] font-bold text-amber-800">
                              Cọc 10%: {formatVND(Number(ord.deposit_amount ?? Math.round(Number(ord.total_amount) * 0.1)))} · Còn lại: {formatVND(Math.max(0, Number(ord.total_amount) - Number(ord.deposit_amount ?? Math.round(Number(ord.total_amount) * 0.1))))}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      {(ord.items || []).map((it: any, idx: number) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 store-glass-inset rounded-xl px-4 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              {variantName(it.product_name, it.storage_gb)}
                            </span>{" "}
                            <span className="text-slate-500">
                              ({it.color}{(it.ram_gb || it.storage_gb) ? ` · ${configurationLabel(it.ram_gb, it.storage_gb)}` : ""} • Mã: {it.sku})
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-800">
                              {it.quantity} x {formatVND(Number(it.unit_price))}
                            </span>
                            {ord.status === "COMPLETED" && (
                              <button
                                type="button"
                                onClick={() => void handleOpenProduct(it.product_id, true, "danh-gia")}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                  it.reviewed
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                    : "border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
                                }`}
                              >
                                {it.reviewed ? "✓ Xem đánh giá" : "★ Đánh giá"}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                      <div className="min-w-0 break-words">
                        <span>{new Date(ord.created_at).toLocaleDateString("vi-VN")}{ord.shipping_address?.address ? ` · ${formatShippingAddress(ord.shipping_address)}` : ""}</span>
                        {ord.shipping_address?.email && <p>Email giao hàng {ord.shipping_address.email}</p>}
                        {ord.shipping_address?.location && <a className="store-text-button" href={deliveryMapUrl(ord.shipping_address.location)} target="_blank" rel="noopener noreferrer">Xem vị trí trên Google Maps</a>}
                      </div>
                      {ord.promo_code && <span className="font-medium text-emerald-800">Giảm {formatVND(Number(ord.discount_amount))} · {ord.promo_code}</span>}
                      {ord.payment_method === "VIETQR" && ord.payment_status === "UNPAID" && ord.status !== "CANCELLED" && ord.cancellation_status !== "REQUESTED" && <button type="button" disabled={loadingPayment} onClick={() => showOrderPayment(ord.id)} className="store-primary rounded-lg px-3 py-2">Xem mã VietQR</button>}
                      {ord.cancellation_status && <span className="rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-700">{cancellationLabels[ord.cancellation_status]}</span>}
                      {ord.status === "PENDING" && ord.cancellation_status !== "REQUESTED" && !(ord.payment_method === "VIETQR" && ord.payment_status === "PAID") && <button type="button" disabled={cancellingOrder !== null} className="rounded-lg border border-rose-200 px-3 py-2 text-rose-700 disabled:opacity-50" onClick={() => handleCancelOrder(ord.id)}>
                        {cancellingOrder === ord.id ? "Đang gửi…" : "Yêu cầu hủy đơn"}
                      </button>}
                    </div>
                    <OrderReturnPanel order={ord} token={customer.token || ""} onChange={() => fetchMyOrders(true)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {(activeView === "CART" || activeView === "BUY_NOW") && <CartCheckout
          key={`${isBuyNowView ? "buy-now" : "cart"}-${customer.userId ?? "guest"}`}
          mode={isBuyNowView ? "BUY_NOW" : "CART"}
          cart={checkoutCart.map((item) => ({
            ...item,
            imageUrl: [selectedProduct, ...products, ...savedProducts].find((product) => product?.id === item.productId)?.variants
              ?.find((variant) => variant.id === item.variantId)?.image_url ?? item.imageUrl,
          }))} shipping={checkoutForm} fieldErrors={shippingErrors} token={customer.token}
          loading={checkoutLoading || cartRefreshing} error={checkoutError} needsRefresh={needsCartRefresh}
          method={method} vietqrAvailable={vietqrAvailable} subtotal={Number(quote?.subtotal ?? totalCheckoutAmount)}
          discount={Number(quote?.discount_amount ?? 0)} appliedCode={quote?.promo_code ?? ""}
          promoError={promoError} applyingCode={applyingCode}
          onShipping={(field, value) => {
            setCheckoutForm((current) => ({ ...current, [field]: value }));
            setShippingErrors((current) => ({ ...current, [field]: undefined }));
            if (!needsCartRefresh) setCheckoutError("");
          }}
          onLocation={(location) => {
            setCheckoutForm((current) => ({ ...current, location }));
            setShippingErrors((current) => ({ ...current, location: undefined }));
            if (!needsCartRefresh) setCheckoutError("");
          }}
          onMethod={setMethod}
          onApply={applyPromo} onRemoveCode={clearQuote} onOpenProduct={openProductVariant}
          onQuantity={handleUpdateCheckoutQty} onRefresh={refreshCart} onCheckout={handleCheckoutSubmit}
          onSignIn={() => { setAuthError(""); setAuthModalOpen(true); }} onContinueShopping={showStore}
        />}
      </main>
      {purchaseRequest?.product.variants?.length ? (
        <VariantPurchaseDialog product={purchaseRequest.product} variants={purchaseRequest.product.variants}
          action={purchaseRequest.action} onDismiss={() => setPurchaseRequest(null)}
          onConfirm={(variant) => {
            rememberVariant(purchaseRequest.product.id, variant);
            setPurchaseRequest(null);
            startPurchase(purchaseRequest.product, purchaseRequest.action, variant);
          }} />
      ) : null}
      <ShoppingChat onOpenProduct={handleOpenProduct} hidden={authModalOpen || profileOpen || compareOpen || !!payment || !!purchaseRequest} />

      {profileOpen && customer.token && <CustomerProfile
        key={customer.userId}
        profile={customer}
        onSave={saveProfile}
        onChangePassword={changePassword}
        onClose={() => setProfileOpen(false)}
        onLogout={logout}
      />}
      {payment && <div className="store-glass-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="qr-title" className="checkout-card store-glass-dialog max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto">
          <div className="flex justify-between gap-4">
            <h2 id="qr-title">Chuyển khoản VietQR</h2>
            <button type="button" aria-label="Đóng mã QR" onClick={() => setPayment(null)} className="rounded-lg bg-slate-100 px-3 py-1">✕</button>
          </div>
          {payment.payment_status === "PAID" ? <>
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              <strong>Đã thanh toán</strong>
              <span className="block">Đã ghi nhận {formatVND(Number(payment.amount))} cho đơn {payment.reference}.</span>
            </p>
            <button type="button" onClick={() => setPayment(null)} className="store-primary rounded-lg px-3 py-2">Xem đơn hàng</button>
          </> : <>
            <p>{payment.is_preorder
              ? `Quét mã bằng ứng dụng ngân hàng để đặt cọc 10% đơn đặt trước${payment.total_amount ? ` (tổng giá trị ${formatVND(Number(payment.total_amount))})` : ""}.`
              : "Quét mã bằng ứng dụng ngân hàng. Kiểm tra người nhận, số tiền và giữ nguyên nội dung chuyển khoản."}</p>
            <img src={payment.qr_image} alt={`Mã VietQR cho đơn ${payment.reference}`} className="mx-auto h-52 w-52 rounded-lg border border-slate-200" />
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt>Người nhận</dt><dd className="text-right font-bold">{payment.account_name}</dd></div>
              <div className="flex justify-between gap-3"><dt>Ngân hàng</dt><dd>{payment.bank_bin === "970418" ? "BIDV" : payment.bank_bin}</dd></div>
              <div className="flex justify-between gap-3"><dt>Số tài khoản</dt><dd>{payment.account_number}</dd></div>
              <div className="flex justify-between gap-3"><dt>{payment.is_preorder ? "Số tiền cọc (10%)" : "Số tiền"}</dt><dd className="font-bold">{formatVND(Number(payment.amount))}</dd></div>
              <div className="flex justify-between gap-3"><dt>Nội dung</dt><dd className="font-mono">{payment.reference}</dd></div>
            </dl>
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <strong>Đang chờ xác nhận giao dịch</strong>
              <span className="block">Trạng thái sẽ tự cập nhật tại đây và trong Đơn hàng sau khi giao dịch được đối soát.</span>
            </p>
          </>}
        </div>
      </div>}

      {/* PRODUCT COMPARISON MODAL */}
      {compareOpen && (
        <div className="store-glass-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="compare-title" aria-describedby="compare-help" className="store-glass-dialog w-full max-w-4xl p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 id="compare-title" className="text-lg font-extrabold text-slate-900">
                  ⇄ So sánh Thông số Sản phẩm ({compareItems.length}/3)
                </h3>
                <p id="compare-help" className="mt-1 text-sm text-slate-700">
                  {compareItems.length < 3
                    ? "Nhấn “Đóng” để chọn thêm thiết bị so sánh."
                    : "Đã đủ 3 thiết bị. Để chọn thiết bị khác, hãy xóa một thiết bị rồi nhấn “Đóng”."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="min-h-10 shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                ✕ Đóng
              </button>
            </div>

            {compareItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Chưa có sản phẩm nào trong danh sách so sánh.
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {compareItems.map((item) => (
                  <div
                    key={item.id}
                    className="store-glass-inset rounded-2xl border p-4 flex flex-col justify-between"
                  >
                    <div>
                      <ProductVisual
                        name={item.name}
                        productType={item.product_type}
                        brandName={item.brand_name}
                        size="sm"
                      />
                      <h4 className="mt-3 text-sm font-extrabold text-slate-900">
                        {item.name}
                      </h4>
                      <div className="mt-1 text-base font-black text-rose-600">
                        {formatVND(item.base_price)}
                      </div>
                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                        {Object.entries(item.specs_json || {}).map(([k, v]) => (
                          <div
                            key={k}
                            className="store-glass-inset flex justify-between rounded px-2 py-1"
                          >
                            <span className="text-slate-400 uppercase text-[10px] font-bold">
                              {k}
                            </span>
                            <span className="font-bold text-slate-800">
                              {String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={() => {
                          setCompareOpen(false);
                          handleOpenProduct(item.id);
                        }}
                        className="flex-1 rounded-xl store-primary py-2 text-xs font-bold text-white"
                      >
                        Xem chi tiết
                      </button>
                      <button
                        onClick={() =>
                          setCompareItems((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-500"
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CUSTOMER LOGIN / REGISTER / FORGOT PASSWORD MODAL */}
      {authModalOpen && !customer.token && (
        <div className="store-glass-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Tài khoản" className="store-glass-dialog max-h-[calc(100dvh-32px)] w-full max-w-md overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {authMode === "LOGIN"
                    ? "Đăng nhập Tài khoản Khách hàng"
                    : authMode === "REGISTER"
                    ? "Đăng ký Thành viên Mới"
                    : "Khôi phục Mật khẩu"}
                </h3>
                <p className="text-xs text-slate-500">
                  {authMode === "FORGOT"
                    ? "Xác minh bằng mật khẩu cũ từng sử dụng để đặt mật khẩu mới"
                    : "Đăng nhập để đặt hàng và theo dõi lịch sử mua sắm"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthModalOpen(false);
                  setAuthError("");
                  setAuthNotice("");
                }}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="store-glass-inset grid grid-cols-3 gap-1.5 rounded-xl border p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("LOGIN");
                  setAuthError("");
                  setAuthNotice("");
                }}
                className={`rounded-lg py-2 text-xs font-extrabold ${
                  authMode === "LOGIN"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("REGISTER");
                  setAuthError("");
                  setAuthNotice("");
                }}
                className={`rounded-lg py-2 text-xs font-extrabold ${
                  authMode === "REGISTER"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Đăng ký mới
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!forgotEmail && loginEmail.trim()) setForgotEmail(loginEmail.trim());
                  setAuthMode("FORGOT");
                  setAuthError("");
                  setAuthNotice("");
                }}
                className={`rounded-lg py-2 text-xs font-extrabold ${
                  authMode === "FORGOT"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Quên mật khẩu
              </button>
            </div>

            {authNotice && (
              <div role="status" className="rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 border border-emerald-200">
                {authNotice}
              </div>
            )}

            {authError && (
              <div role="alert" className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-600 border border-rose-200">
                {authError}
              </div>
            )}

            {authMode === "LOGIN" ? (
              <form onSubmit={(event) => { event.preventDefault(); void signIn(); }} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="customer-login-email" className="block text-xs font-bold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    id="customer-login-email" aria-describedby="customer-login-email-hint" autoComplete="username" maxLength={150}
                    placeholder="ten@gmail.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2.5 text-xs"
                  />
                  <p id="customer-login-email-hint" className="mt-1 text-xs text-slate-600">{emailHint}</p>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="customer-login-password" className="block text-xs font-bold text-slate-700">
                      Mật khẩu
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (loginEmail.trim()) setForgotEmail(loginEmail.trim());
                        setAuthMode("FORGOT");
                        setAuthError("");
                        setAuthNotice("");
                      }}
                      className="text-xs font-bold text-emerald-800 hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    id="customer-login-password" autoComplete="current-password" maxLength={128}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2.5 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl store-primary py-3 text-xs font-extrabold text-white shadow-sm disabled:opacity-60"
                >
                  {authBusy ? "Đang xử lý…" : "Đăng nhập"}
                </button>
                {demoEmail && <div className="store-glass-inset rounded-xl border p-3 text-xs text-slate-700">
                  <button type="button" disabled={authBusy} onClick={() => void signIn(true)} className="font-bold text-emerald-800 underline disabled:opacity-60">Dùng tài khoản khách mẫu</button>
                  <span className="mt-1 block break-all">{demoEmail}</span>
                </div>}
              </form>
            ) : authMode === "REGISTER" ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-3" noValidate>
                <div>
                  <label htmlFor="customer-register-name" className="block text-xs font-bold text-slate-700 mb-1">
                    Họ và tên *
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    id="customer-register-name" autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Nguyễn Văn A (không chứa chữ số)"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-register-email" className="block text-xs font-bold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    id="customer-register-email" autoComplete="email" maxLength={150}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="khachhang@gmail.com"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-register-phone" className="block text-xs font-bold text-slate-700 mb-1">
                    Số điện thoại (tùy chọn)
                  </label>
                  <input
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    id="customer-register-phone" type="tel" autoComplete="tel" maxLength={20}
                    placeholder="0988123456 hoặc +84988123456"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-register-password" className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu * (tối thiểu 8 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    id="customer-register-password" autoComplete="new-password" minLength={8} maxLength={128}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl store-primary py-3 text-xs font-extrabold text-white shadow-sm disabled:opacity-60"
                >
                  {authBusy ? "Đang xử lý…" : "Tạo tài khoản"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3" noValidate>
                <div>
                  <label htmlFor="customer-forgot-email" className="block text-xs font-bold text-slate-700 mb-1">
                    Email tài khoản *
                  </label>
                  <input
                    type="email"
                    required
                    id="customer-forgot-email" autoComplete="email" maxLength={150}
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="ten@gmail.com"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-forgot-old-password" className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu cũ từng sử dụng *
                  </label>
                  <input
                    type="password"
                    required
                    id="customer-forgot-old-password" autoComplete="off" maxLength={128}
                    value={forgotOldPassword}
                    onChange={(e) => setForgotOldPassword(e.target.value)}
                    placeholder="Nhập một mật khẩu cũ bạn còn nhớ"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-forgot-new-password" className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu mới * (tối thiểu 8 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    id="customer-forgot-new-password" autoComplete="new-password" minLength={8} maxLength={128}
                    value={forgotNewPassword}
                    onChange={(e) => setForgotNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="customer-forgot-confirm-password" className="block text-xs font-bold text-slate-700 mb-1">
                    Xác nhận mật khẩu mới *
                  </label>
                  <input
                    type="password"
                    required
                    id="customer-forgot-confirm-password" autoComplete="new-password" minLength={8} maxLength={128}
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full rounded-xl border border-slate-400/70 bg-white/45 px-3.5 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl store-primary py-3 text-xs font-extrabold text-white shadow-sm disabled:opacity-60"
                >
                  {authBusy ? "Đang đặt lại…" : "Đặt lại mật khẩu"}
                </button>
              </form>
            )}

          </div>
        </div>
      )}

      <StoreFooter
        onHome={() => {
          showStore();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onCategory={chooseCategory}
        onOrders={() => {
          showStore();
          if (customer.token) {
            setActiveView("ORDERS");
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            setAuthError("");
            setAuthNotice("");
            setAuthModalOpen(true);
          }
        }}
        onCart={showCart}
      />
    </div>
  );
}
