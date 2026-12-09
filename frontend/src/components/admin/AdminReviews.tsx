"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { CommentItem, ReplyItem, ReviewItem } from "@/components/product/ProductReviewsSection";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

interface AdminReviewRow extends ReviewItem {
  author_email: string;
  product_name: string;
  product_is_active: boolean;
}

interface AdminCommentRow extends CommentItem {
  author_email: string;
  product_name: string;
  product_is_active: boolean;
}

interface AdminReviewsPayload {
  summary: {
    total_reviews: number;
    avg_rating: number;
    unanswered_reviews: number;
    low_rating_reviews: number;
    total_comments: number;
    unanswered_comments: number;
  };
  reviews: AdminReviewRow[];
  comments: AdminCommentRow[];
}

function formatDate(iso: string) {
  try {
    return dateFormatter.format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminReviews({ token }: { token: string }) {
  const [data, setData] = useState<AdminReviewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "unanswered" | "low_rating">("all");
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);

  const [replyTarget, setReplyTarget] = useState<{
    kind: "review" | "comment";
    id: number;
    productId: number;
    authorName: string;
  } | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<{ kind: "review" | "comment"; id: number } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`${API_BASE_URL}/api/v1/admin/reviews?filter_mode=${filterMode}&limit=100`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Không tải được dữ liệu đánh giá.");
        if (!controller.signal.aborted) setData(body);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Không tải được dữ liệu đánh giá.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, filterMode, revision]);

  const query = search.trim().toLowerCase();

  const filteredReviews = useMemo(() => {
    const items = data?.reviews ?? [];
    if (!query) return items;
    return items.filter((item) =>
      [item.product_name, item.author_name, item.author_email, item.comment ?? ""]
        .some((field) => field.toLowerCase().includes(query))
    );
  }, [data?.reviews, query]);

  const filteredComments = useMemo(() => {
    const items = data?.comments ?? [];
    if (!query) return items;
    return items.filter((item) =>
      [item.product_name, item.author_name, item.author_email, item.content]
        .some((field) => field.toLowerCase().includes(query))
    );
  }, [data?.comments, query]);

  const submitReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!replyTarget || replyText.trim().length < 2) return;
    setReplyBusy(true);
    setActionError("");
    setActionNotice("");
    try {
      const payload =
        replyTarget.kind === "review"
          ? { content: replyText.trim(), review_id: replyTarget.id }
          : { content: replyText.trim(), parent_id: replyTarget.id };
      const res = await fetch(`${API_BASE_URL}/api/v1/products/${replyTarget.productId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Không thể gửi phản hồi.");
      setActionNotice(`Đã phản hồi khách hàng ${replyTarget.authorName}.`);
      setReplyTarget(null);
      setReplyText("");
      setRevision((v) => v + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể gửi phản hồi.");
    } finally {
      setReplyBusy(false);
    }
  };

  const executeDelete = async (kind: "review" | "comment", id: number) => {
    setDeleteBusy(true);
    setActionError("");
    setActionNotice("");
    try {
      const url = kind === "review" ? `${API_BASE_URL}/api/v1/reviews/${id}` : `${API_BASE_URL}/api/v1/comments/${id}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Không thể xóa mục này.");
      setConfirmDelete(null);
      setActionNotice(kind === "review" ? `Đã xóa đánh giá #${id} và cập nhật điểm sản phẩm.` : `Đã xóa bình luận #${id}.`);
      setRevision((v) => v + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể xóa mục này.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const renderReplies = (replies: ReplyItem[]) => {
    if (replies.length === 0) return null;
    return (
      <div className="mt-3 space-y-2 border-l-2 border-emerald-200 pl-3">
        {replies.map((rep) => (
          <div
            key={rep.id}
            className={`rounded-xl border p-2.5 text-xs ${
              rep.author_role === "ADMIN" ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900">
                  {rep.author_role === "ADMIN" ? "PhoneStore (Quản trị viên)" : rep.author_name}
                </span>
                <span className="text-slate-400">{formatDate(rep.created_at)}</span>
              </div>
              {confirmDelete?.kind === "comment" && confirmDelete.id === rep.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => void executeDelete("comment", rep.id)}
                    className="font-bold text-rose-700 hover:underline"
                  >
                    Xác nhận xóa
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    className="text-slate-500 hover:underline"
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete({ kind: "comment", id: rep.id })}
                  className="font-semibold text-rose-600 hover:underline"
                >
                  Xóa phản hồi
                </button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-line break-words text-slate-700">{rep.content}</p>
          </div>
        ))}
      </div>
    );
  };

  const renderReplyComposer = (kind: "review" | "comment", id: number) => {
    if (!replyTarget || replyTarget.kind !== kind || replyTarget.id !== id) return null;
    return (
      <form onSubmit={submitReply} className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
          <span>Phản hồi chính thức từ PhoneStore tới {replyTarget.authorName}</span>
          <button type="button" onClick={() => setReplyTarget(null)} className="text-slate-500 hover:underline">
            Đóng
          </button>
        </div>
        <textarea
          rows={2}
          required
          minLength={2}
          maxLength={1500}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder="Nhập nội dung phản hồi khách hàng…"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={replyBusy || replyText.trim().length < 2}
            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {replyBusy ? "Đang gửi…" : "Gửi phản hồi"}
          </button>
        </div>
      </form>
    );
  };

  return (
    <div className="space-y-6">
      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-slate-400">Tổng đánh giá</div>
            <div className="mt-1.5 text-3xl font-black text-slate-900">{data.summary.total_reviews}</div>
            <div className="mt-1 text-xs font-semibold text-amber-600">
              ★ Điểm TB: {data.summary.avg_rating.toFixed(1)} / 5.0
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-slate-400">Đánh giá chưa phản hồi</div>
            <div className="mt-1.5 text-3xl font-black text-indigo-600">{data.summary.unanswered_reviews}</div>
            <div className="mt-1 text-xs text-slate-500">Chưa có trả lời từ Admin</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-slate-400">Đánh giá 1–3 sao</div>
            <div className="mt-1.5 text-3xl font-black text-rose-600">{data.summary.low_rating_reviews}</div>
            <div className="mt-1 text-xs text-slate-500">Cần chú ý chăm sóc</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-slate-400">Bình luận &amp; Hỏi đáp</div>
            <div className="mt-1.5 text-3xl font-black text-emerald-700">{data.summary.total_comments}</div>
            <div className="mt-1 text-xs text-slate-500">
              {data.summary.unanswered_comments} câu hỏi chưa trả lời
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Quản lý Đánh giá &amp; Bình luận Khách hàng</h2>
          <p className="text-xs text-slate-500">
            Theo dõi nhận xét từng sản phẩm, trả lời thắc mắc với tư cách PhoneStore hoặc xóa nội dung vi phạm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            { value: "all", label: "Tất cả" },
            { value: "unanswered", label: "Chưa phản hồi" },
            { value: "low_rating", label: "Đánh giá thấp (1–3★)" },
          ] as const).map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filterMode === item.value}
              onClick={() => setFilterMode(item.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                filterMode === item.value
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên sản phẩm, khách hàng, email hoặc nội dung…"
          className="min-w-[260px] flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs"
        />
        <button
          type="button"
          onClick={() => setRevision((v) => v + 1)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          ↻ Làm mới
        </button>
      </div>

      {actionNotice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          ✓ {actionNotice}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800">
          {actionError}
        </div>
      )}

      {error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          {error}
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Đang tải đánh giá và bình luận…
        </div>
      ) : (
        <div className="space-y-6">
          {/* Reviews list */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Đánh giá sản phẩm ({filteredReviews.length})
            </h3>
            {filteredReviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Không có đánh giá nào phù hợp bộ lọc.</p>
            ) : (
              <div className="space-y-4">
                {filteredReviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl border border-slate-200 p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div>
                        <span className="font-bold text-indigo-700">
                          #{rev.product_id} · {rev.product_name}
                        </span>
                        {!rev.product_is_active && (
                          <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            Sản phẩm đang ẩn
                          </span>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
                          <span className="font-bold text-slate-900">{rev.author_name}</span>
                          <span>({rev.author_email})</span>
                          {rev.verified_purchase && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              ✓ Đã mua hàng
                            </span>
                          )}
                          {rev.variant_label && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                              {rev.variant_label}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="inline-block rounded-lg bg-amber-50 px-2.5 py-1 font-extrabold text-amber-600 border border-amber-200">
                          {"★".repeat(rev.rating)} ({rev.rating}/5)
                        </span>
                        <div className="mt-1 text-[11px] text-slate-400">{formatDate(rev.created_at)}</div>
                      </div>
                    </div>

                    <p className="mt-2.5 whitespace-pre-line break-words text-sm text-slate-800">
                      {rev.comment || <span className="italic text-slate-400">Không có nội dung bình luận.</span>}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget({
                            kind: "review",
                            id: rev.id,
                            productId: rev.product_id,
                            authorName: rev.author_name,
                          });
                          setReplyText("");
                          setActionError("");
                        }}
                        className="rounded-lg bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        Trả lời
                      </button>
                      <a
                        href={`/?san-pham=${rev.product_id}#danh-gia`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-indigo-700 hover:underline"
                      >
                        Xem trên cửa hàng ↗
                      </a>
                      {confirmDelete?.kind === "review" && confirmDelete.id === rev.id ? (
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deleteBusy}
                            onClick={() => void executeDelete("review", rev.id)}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ kind: "review", id: rev.id })}
                          className="ml-auto font-bold text-rose-600 hover:underline"
                        >
                          Xóa đánh giá
                        </button>
                      )}
                    </div>

                    {renderReplyComposer("review", rev.id)}
                    {renderReplies(rev.replies)}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Standalone Q&A comments */}
          {filterMode !== "low_rating" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">
                Bình luận &amp; Hỏi đáp ({filteredComments.length})
              </h3>
              {filteredComments.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">Không có bình luận nào phù hợp bộ lọc.</p>
              ) : (
                <div className="space-y-4">
                  {filteredComments.map((cmt) => (
                    <div key={cmt.id} className="rounded-2xl border border-slate-200 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <span className="font-bold text-indigo-700">
                            #{cmt.product_id} · {cmt.product_name}
                          </span>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
                            <span className="font-bold text-slate-900">{cmt.author_name}</span>
                            <span>({cmt.author_email})</span>
                            {cmt.author_role === "ADMIN" && (
                              <span className="rounded-full bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white">
                                Quản trị viên
                              </span>
                            )}
                            {cmt.verified_buyer && cmt.author_role !== "ADMIN" && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                ✓ Đã mua hàng
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400">{formatDate(cmt.created_at)}</span>
                      </div>

                      <p className="mt-2.5 whitespace-pre-line break-words text-sm text-slate-800">{cmt.content}</p>

                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              kind: "comment",
                              id: cmt.id,
                              productId: cmt.product_id,
                              authorName: cmt.author_name,
                            });
                            setReplyText("");
                            setActionError("");
                          }}
                          className="rounded-lg bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Trả lời
                        </button>
                        <a
                          href={`/?san-pham=${cmt.product_id}#binh-luan`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-indigo-700 hover:underline"
                        >
                          Xem trên cửa hàng ↗
                        </a>
                        {confirmDelete?.kind === "comment" && confirmDelete.id === cmt.id ? (
                          <div className="ml-auto flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deleteBusy}
                              onClick={() => void executeDelete("comment", cmt.id)}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: "comment", id: cmt.id })}
                            className="ml-auto font-bold text-rose-600 hover:underline"
                          >
                            Xóa bình luận
                          </button>
                        )}
                      </div>

                      {renderReplyComposer("comment", cmt.id)}
                      {renderReplies(cmt.replies)}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
