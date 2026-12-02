"use client";

import React, { useEffect, useState, useCallback } from "react";
import ProductVisual from "@/components/product/ProductVisual";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

export interface RecommendedProduct {
  product_id: number;
  name: string;
  product_type: "PHONE" | "ACCESSORY";
  base_price: number;
  score: number;
  reason: string;
  algo: "COMPATIBILITY_BOOST" | "SVD_COLLABORATIVE" | "TFIDF_CONTENT";
}

interface RecommendationResponse {
  user_id: string;
  shopping_context: "EXPLORING_PHONE" | "CROSS_SELL_ACCESSORY";
  anchor_phone_id: number | null;
  recommendations: RecommendedProduct[];
}

interface Props {
  jwtToken?: string | null;
  onSelectProduct?: (productId: number) => void;
  onQuickAddToCart?: (productId: number) => void;
}

const ALGO_BADGE_CONFIG = {
  COMPATIBILITY_BOOST: {
    label: "Tương thích phần cứng 100%",
    bgClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  SVD_COLLABORATIVE: {
    label: "Xu hướng người dùng cùng gu",
    bgClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
  },
  TFIDF_CONTENT: {
    label: "Đồng điệu cấu hình & phân khúc",
    bgClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
};

export default function PersonalizedRecs({
  jwtToken,
  onSelectProduct,
  onQuickAddToCart,
}: Props) {
  const [data, setData] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchRecommendations = useCallback(
    async (forceRefresh = false) => {
      if (!jwtToken) {
        setData(null);
        return;
      }
      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE_URL}/api/v1/recommendations/me?top_k=4&refresh=${forceRefresh}`,
          {
            headers: {
              Authorization: `Bearer ${jwtToken}`,
            },
          }
        );
        if (res.ok) {
          const result: RecommendationResponse = await res.json();
          setData(result);
        }
      } catch (err) {
        console.error("Lỗi tải danh sách gợi ý AI:", err);
      } finally {
        setLoading(false);
      }
    },
    [jwtToken]
  );

  useEffect(() => {
    fetchRecommendations(false);

    const handleRefresh = () => {
      setTimeout(() => fetchRecommendations(true), 350);
    };

    window.addEventListener("ai-recommendations-refresh", handleRefresh);
    return () => {
      window.removeEventListener("ai-recommendations-refresh", handleRefresh);
    };
  }, [fetchRecommendations]);

  const formatVND = (price: number) =>
    new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);

  if (!jwtToken) {
    return null;
  }

  if (loading && !data) {
    return (
      <div className="my-6 rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
        <div className="h-6 w-64 animate-pulse rounded bg-slate-200 mb-4" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.recommendations.length === 0) return null;

  const isCrossSell = data.shopping_context === "CROSS_SELL_ACCESSORY";

  return (
    <section className="my-8 rounded-3xl border border-indigo-100/80 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/40 p-6 shadow-sm">
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-indigo-100/80 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1 text-xs font-bold text-white shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
              Gợi ý Cá nhân hóa Hybrid AI
            </span>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-bold border ${
                isCrossSell
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              }`}
            >
              {isCrossSell
                ? "Ngữ cảnh: Bán chéo Phụ kiện Đồng bộ (Cross-Sell)"
                : "Ngữ cảnh: Khám phá Thiết bị Phù hợp (Exploring)"}
            </span>
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900">
            {isCrossSell
              ? "Phụ kiện tương thích chuẩn cho thiết bị bạn vừa chọn"
              : "Đề xuất thông minh dựa trên gu công nghệ của bạn"}
          </h2>
        </div>

        <button
          onClick={() => fetchRecommendations(true)}
          className="self-start inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-600 sm:self-auto"
        >
          <span>↻</span> Cập nhật gợi ý AI
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {data.recommendations.map((item) => {
          const badge =
            ALGO_BADGE_CONFIG[item.algo] || ALGO_BADGE_CONFIG.TFIDF_CONTENT;
          const matchPercent = Math.min(99, Math.max(68, Math.round(item.score * 100 + 25)));

          return (
            <div
              key={item.product_id}
              className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 transition-all duration-200 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${badge.bgClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                    {badge.label}
                  </span>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-extrabold text-indigo-600">
                    {matchPercent}% hợp
                  </span>
                </div>

                <div
                  onClick={() => onSelectProduct?.(item.product_id)}
                  className="cursor-pointer"
                >
                  <ProductVisual
                    name={item.name}
                    productType={item.product_type}
                    size="sm"
                  />
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.product_type === "PHONE" ? "Điện thoại" : "Phụ kiện"}
                    </span>
                  </div>
                  <h3 className="mt-0.5 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-indigo-600">
                    {item.name}
                  </h3>
                </div>

                <div className="mt-2.5 rounded-xl bg-slate-50/90 p-2.5 text-xs leading-relaxed text-slate-600 border border-slate-100">
                  <span className="font-bold text-slate-800">AI giải thích: </span>
                  {item.reason}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-base font-extrabold text-rose-600">
                  {formatVND(item.base_price)}
                </span>
                <div className="flex gap-1.5">
                  {onSelectProduct && (
                    <button
                      onClick={() => onSelectProduct(item.product_id)}
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Xem
                    </button>
                  )}
                  <button
                    onClick={() => onQuickAddToCart?.(item.product_id)}
                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
                  >
                    + Thêm giỏ
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
