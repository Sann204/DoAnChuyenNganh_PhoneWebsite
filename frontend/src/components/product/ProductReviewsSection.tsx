"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { VariantInfo } from "@/components/product/ProductDetailClient";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

const RATING_LABELS: Record<number, string> = {
  1: "Rất tệ",
  2: "Không hài lòng",
  3: "Bình thường",
  4: "Hài lòng",
  5: "Tuyệt vời",
};

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export interface ReplyItem {
  id: number;
  product_id: number;
  user_id: string;
  author_name: string;
  author_role: string;
  content: string;
  verified_buyer: boolean;
  created_at: string;
  updated_at: string;
  is_edited: boolean;
  is_owner: boolean;
}

export interface ReviewItem {
  id: number;
  product_id: number;
  user_id: string;
  author_name: string;
  author_role: string;
  rating: number;
  comment: string | null;
  variant_id: number | null;
  variant_label: string | null;
  verified_purchase: boolean;
  created_at: string;
  updated_at: string;
  is_edited: boolean;
  is_owner: boolean;
  replies: ReplyItem[];
}

export interface CommentItem extends ReplyItem {
  replies: ReplyItem[];
}

interface ReviewsPayload {
  product_id: number;
  avg_rating: number;
  review_count: number;
  verified_count: number;
  rating_breakdown: Record<string, number>;
  my_review: ReviewItem | null;
  has_purchased: boolean;
  can_review: boolean;
  total: number;
  count: number;
  reviews: ReviewItem[];
}

interface CommentsPayload {
  product_id: number;
  total: number;
  total_all: number;
  count: number;
  comments: CommentItem[];
}

export type ReviewSectionTab = "reviews" | "comments";

interface ProductReviewsSectionProps {
  productId: number;
  productName: string;
  variants: VariantInfo[];
  selectedVariantId?: number | null;
  jwtToken?: string | null;
  activeTab?: ReviewSectionTab;
  onTabChange?: (tab: ReviewSectionTab) => void;
  onRequireAuth: () => void;
  onRatingUpdated?: (productId: number, avgRating: number, reviewCount: number) => void;
}

function StarIcon({ filled, size = 15 }: { filled: boolean; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={filled ? "text-amber-400" : "text-slate-300"}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function StarRow({ rating, size = 14 }: { rating: number; size?: number }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon key={star} filled={star <= rounded} size={size} />
      ))}
    </span>
  );
}

function AuthorAvatar({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const initial = (name.trim()[0] || "K").toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
        isAdmin ? "bg-emerald-800 text-white" : "bg-slate-100 text-slate-700"
      }`}
    >
      {isAdmin ? "PS" : initial}
    </span>
  );
}

function formatDate(iso: string) {
  try {
    return dateFormatter.format(new Date(iso));
  } catch {
    return iso;
  }
}

function extractError(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return fallback;
}

export default function ProductReviewsSection({
  productId,
  productName,
  variants,
  selectedVariantId = null,
  jwtToken,
  activeTab: controlledTab,
  onTabChange,
  onRequireAuth,
  onRatingUpdated,
}: ProductReviewsSectionProps) {
  const [internalTab, setInternalTab] = useState<ReviewSectionTab>("reviews");
  const activeTab = controlledTab ?? internalTab;
  const setTab = useCallback(
    (next: ReviewSectionTab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange]
  );

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#binh-luan") setTab("comments");
      else if (window.location.hash === "#danh-gia") setTab("reviews");
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [setTab]);

  // Reviews state
  const [reviewsData, setReviewsData] = useState<ReviewsPayload | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsLoadingMore, setReviewsLoadingMore] = useState(false);
  const [reviewsError, setReviewsError] = useState("");
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [reviewSort, setReviewSort] = useState<"newest" | "highest" | "lowest">("newest");
  const [reviewsRevision, setReviewsRevision] = useState(0);

  // Review composer state
  const [draftRating, setDraftRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [draftComment, setDraftComment] = useState("");
  const [draftVariantId, setDraftVariantId] = useState<number | "">(selectedVariantId ?? "");
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFormError, setReviewFormError] = useState("");
  const [reviewNotice, setReviewNotice] = useState("");
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<number | null>(null);

  // Comments & Q&A state
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [totalTopComments, setTotalTopComments] = useState(0);
  const [totalAllComments, setTotalAllComments] = useState(0);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsLoadingMore, setCommentsLoadingMore] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [commentsRevision, setCommentsRevision] = useState(0);
  const [newCommentText, setNewCommentText] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentFormError, setCommentFormError] = useState("");
  const [commentNotice, setCommentNotice] = useState("");

  // Shared inline reply & edit state
  const [replyTarget, setReplyTarget] = useState<{ kind: "review" | "comment"; id: number; author: string } | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [editingCommentError, setEditingCommentError] = useState("");
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<number | null>(null);
  const [commentMutationBusy, setCommentMutationBusy] = useState(false);

  useEffect(() => {
    if (!editingReviewId) {
      setDraftVariantId(selectedVariantId ?? "");
    }
  }, [selectedVariantId, editingReviewId]);

  const buildReviewsUrl = useCallback(
    (offset: number) => {
      const params = new URLSearchParams({
        limit: "4",
        offset: String(offset),
        sort_by: reviewSort,
      });
      if (ratingFilter !== null) params.set("rating", String(ratingFilter));
      return `${API_BASE_URL}/api/v1/products/${productId}/reviews?${params}`;
    },
    [productId, ratingFilter, reviewSort]
  );

  useEffect(() => {
    const controller = new AbortController();
    setReviewsLoading(true);
    setReviewsError("");
    const headers: Record<string, string> = {};
    if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
    fetch(buildReviewsUrl(0), { headers, signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(extractError(data.detail, "Không tải được danh sách đánh giá."));
        if (!controller.signal.aborted) setReviewsData(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setReviewsError(err instanceof Error ? err.message : "Không tải được danh sách đánh giá.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setReviewsLoading(false);
      });
    return () => controller.abort();
  }, [buildReviewsUrl, jwtToken, reviewsRevision]);

  useEffect(() => {
    const controller = new AbortController();
    setCommentsLoading(true);
    setCommentsError("");
    const headers: Record<string, string> = {};
    if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
    fetch(`${API_BASE_URL}/api/v1/products/${productId}/comments?limit=5&offset=0`, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const data: CommentsPayload & { detail?: unknown } = await res.json();
        if (!res.ok) throw new Error(extractError(data.detail, "Không tải được bình luận."));
        if (!controller.signal.aborted) {
          setComments(data.comments);
          setTotalTopComments(data.total);
          setTotalAllComments(data.total_all);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setCommentsError(err instanceof Error ? err.message : "Không tải được bình luận.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCommentsLoading(false);
      });
    return () => controller.abort();
  }, [productId, jwtToken, commentsRevision]);

  const loadMoreReviews = async () => {
    if (!reviewsData || reviewsLoadingMore) return;
    setReviewsLoadingMore(true);
    try {
      const headers: Record<string, string> = {};
      if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
      const res = await fetch(buildReviewsUrl(reviewsData.reviews.length), { headers, cache: "no-store" });
      const data: ReviewsPayload & { detail?: unknown } = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể tải thêm đánh giá."));
      setReviewsData((prev) =>
        prev
          ? {
              ...data,
              reviews: [
                ...prev.reviews,
                ...data.reviews.filter((item) => !prev.reviews.some((existing) => existing.id === item.id)),
              ],
            }
          : data
      );
    } catch (err) {
      setReviewsError(err instanceof Error ? err.message : "Không thể tải thêm đánh giá.");
    } finally {
      setReviewsLoadingMore(false);
    }
  };

  const loadMoreComments = async () => {
    if (commentsLoadingMore) return;
    setCommentsLoadingMore(true);
    try {
      const headers: Record<string, string> = {};
      if (jwtToken) headers.Authorization = `Bearer ${jwtToken}`;
      const res = await fetch(
        `${API_BASE_URL}/api/v1/products/${productId}/comments?limit=5&offset=${comments.length}`,
        { headers, cache: "no-store" }
      );
      const data: CommentsPayload & { detail?: unknown } = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể tải thêm bình luận."));
      setComments((prev) => [
        ...prev,
        ...data.comments.filter((item) => !prev.some((existing) => existing.id === item.id)),
      ]);
      setTotalTopComments(data.total);
      setTotalAllComments(data.total_all);
    } catch (err) {
      setCommentsError(err instanceof Error ? err.message : "Không thể tải thêm bình luận.");
    } finally {
      setCommentsLoadingMore(false);
    }
  };

  const startEditReview = (review: ReviewItem) => {
    setTab("reviews");
    setEditingReviewId(review.id);
    setDraftRating(review.rating);
    setDraftComment(review.comment ?? "");
    setDraftVariantId(review.variant_id ?? "");
    setReviewFormError("");
    setReviewNotice("");
    setConfirmDeleteReviewId(null);
  };

  const cancelEditReview = () => {
    setEditingReviewId(null);
    setDraftRating(0);
    setHoverRating(0);
    setDraftComment("");
    setDraftVariantId(selectedVariantId ?? "");
    setReviewFormError("");
  };

  const handleSubmitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!jwtToken) {
      onRequireAuth();
      return;
    }
    if (draftRating < 1 || draftRating > 5) {
      setReviewFormError("Vui lòng chọn mức sao đánh giá từ 1 đến 5.");
      return;
    }
    setReviewSubmitting(true);
    setReviewFormError("");
    setReviewNotice("");
    try {
      const isEditing = editingReviewId !== null;
      const url = isEditing
        ? `${API_BASE_URL}/api/v1/reviews/${editingReviewId}`
        : `${API_BASE_URL}/api/v1/products/${productId}/reviews`;
      const body: Record<string, unknown> = {
        rating: draftRating,
        comment: draftComment.trim() || null,
      };
      if (!reviewsData?.my_review?.verified_purchase && draftVariantId) {
        body.variant_id = Number(draftVariantId);
      }
      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể lưu đánh giá lúc này."));
      onRatingUpdated?.(productId, Number(data.avg_rating), Number(data.review_count));
      setEditingReviewId(null);
      setDraftRating(0);
      setHoverRating(0);
      setDraftComment("");
      setReviewNotice(isEditing ? "Đã cập nhật đánh giá của bạn." : "Cảm ơn bạn đã gửi đánh giá sản phẩm.");
      setReviewsRevision((v) => v + 1);
    } catch (err) {
      setReviewFormError(err instanceof Error ? err.message : "Không thể lưu đánh giá.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    if (!jwtToken) return;
    setReviewSubmitting(true);
    setReviewFormError("");
    setReviewNotice("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/reviews/${reviewId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể xóa đánh giá."));
      setConfirmDeleteReviewId(null);
      if (editingReviewId === reviewId) cancelEditReview();
      onRatingUpdated?.(productId, Number(data.avg_rating), Number(data.review_count));
      setReviewNotice("Đã xóa đánh giá của bạn.");
      setReviewsRevision((v) => v + 1);
    } catch (err) {
      setReviewFormError(err instanceof Error ? err.message : "Không thể xóa đánh giá.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleSubmitStandaloneComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!jwtToken) {
      onRequireAuth();
      return;
    }
    const content = newCommentText.trim();
    if (content.length < 2) {
      setCommentFormError("Bình luận cần có ít nhất 2 ký tự.");
      return;
    }
    setCommentSubmitting(true);
    setCommentFormError("");
    setCommentNotice("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/products/${productId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtToken}`,
        },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể gửi bình luận."));
      const created: CommentItem = { ...data.comment, replies: [] };
      setComments((prev) => [created, ...prev]);
      setTotalTopComments((v) => v + 1);
      setTotalAllComments((v) => v + 1);
      setNewCommentText("");
      setCommentNotice("Đã đăng bình luận của bạn.");
    } catch (err) {
      setCommentFormError(err instanceof Error ? err.message : "Không thể gửi bình luận.");
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleSubmitReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!replyTarget) return;
    if (!jwtToken) {
      onRequireAuth();
      return;
    }
    const content = replyText.trim();
    if (content.length < 2) {
      setReplyError("Nội dung trả lời cần ít nhất 2 ký tự.");
      return;
    }
    setReplySubmitting(true);
    setReplyError("");
    try {
      const payload =
        replyTarget.kind === "review"
          ? { content, review_id: replyTarget.id }
          : { content, parent_id: replyTarget.id };
      const res = await fetch(`${API_BASE_URL}/api/v1/products/${productId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể gửi phản hồi."));
      const savedReply: ReplyItem = data.comment;
      if (replyTarget.kind === "review") {
        setReviewsData((prev) => {
          if (!prev) return prev;
          const attach = (item: ReviewItem) =>
            item.id === replyTarget.id ? { ...item, replies: [...item.replies, savedReply] } : item;
          return {
            ...prev,
            my_review: prev.my_review ? attach(prev.my_review) : null,
            reviews: prev.reviews.map(attach),
          };
        });
      } else {
        setComments((prev) =>
          prev.map((item) =>
            item.id === replyTarget.id ? { ...item, replies: [...item.replies, savedReply] } : item
          )
        );
        setTotalAllComments((v) => v + 1);
      }
      setReplyTarget(null);
      setReplyText("");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "Không thể gửi phản hồi.");
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleSaveCommentEdit = async (commentId: number) => {
    if (!jwtToken) return;
    const content = editingCommentText.trim();
    if (content.length < 2) {
      setEditingCommentError("Nội dung bình luận cần có ít nhất 2 ký tự.");
      return;
    }
    setCommentMutationBusy(true);
    setEditingCommentError("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/comments/${commentId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwtToken}`,
        },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể cập nhật bình luận."));
      const updated: ReplyItem = data.comment;
      setReviewsData((prev) => {
        if (!prev) return prev;
        const updateReplies = (item: ReviewItem) => ({
          ...item,
          replies: item.replies.map((r) => (r.id === commentId ? updated : r)),
        });
        return {
          ...prev,
          my_review: prev.my_review ? updateReplies(prev.my_review) : null,
          reviews: prev.reviews.map(updateReplies),
        };
      });
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, ...updated, replies: c.replies }
            : { ...c, replies: c.replies.map((r) => (r.id === commentId ? updated : r)) }
        )
      );
      setEditingCommentId(null);
      setEditingCommentText("");
    } catch (err) {
      setEditingCommentError(err instanceof Error ? err.message : "Không thể cập nhật bình luận.");
    } finally {
      setCommentMutationBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!jwtToken) return;
    setCommentMutationBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/comments/${commentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(extractError(data.detail, "Không thể xóa bình luận."));
      const deletedTop = comments.find((c) => c.id === commentId);
      const deletedChild = !deletedTop && comments.some((c) => c.replies.some((r) => r.id === commentId));
      setReviewsData((prev) => {
        if (!prev) return prev;
        const removeReply = (item: ReviewItem) => ({
          ...item,
          replies: item.replies.filter((r) => r.id !== commentId),
        });
        return {
          ...prev,
          my_review: prev.my_review ? removeReply(prev.my_review) : null,
          reviews: prev.reviews.map(removeReply),
        };
      });
      setComments((prev) =>
        prev
          .filter((c) => c.id !== commentId)
          .map((c) => ({ ...c, replies: c.replies.filter((r) => r.id !== commentId) }))
      );
      if (deletedTop) {
        setTotalTopComments((v) => Math.max(0, v - 1));
        setTotalAllComments((v) => Math.max(0, v - 1 - deletedTop.replies.length));
      } else if (deletedChild) {
        setTotalAllComments((v) => Math.max(0, v - 1));
      }
      setConfirmDeleteCommentId(null);
    } catch (err) {
      setCommentFormError(err instanceof Error ? err.message : "Không thể xóa bình luận.");
    } finally {
      setCommentMutationBusy(false);
    }
  };

  const renderCommentEditableContent = (item: ReplyItem, extraAction?: React.ReactNode) => {
    if (editingCommentId === item.id) {
      return (
        <div className="mt-2 space-y-2">
          <textarea
            rows={2}
            maxLength={1500}
            value={editingCommentText}
            onChange={(e) => {
              setEditingCommentText(e.target.value);
              setEditingCommentError("");
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
          />
          {editingCommentError && (
            <p role="alert" className="text-xs font-semibold text-rose-700">
              {editingCommentError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={commentMutationBusy || editingCommentText.trim().length < 2}
              onClick={() => void handleSaveCommentEdit(item.id)}
              className="store-primary rounded-lg px-3 py-1 text-xs font-bold disabled:opacity-50"
            >
              Lưu
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCommentId(null);
                setEditingCommentError("");
              }}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
          </div>
        </div>
      );
    }

    return (
      <>
        <p className="mt-1 whitespace-pre-line break-words text-xs sm:text-sm leading-relaxed text-slate-700">
          {item.content}
        </p>
        {(extraAction || item.is_owner) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
            {extraAction}
            {item.is_owner && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCommentId(item.id);
                    setEditingCommentText(item.content);
                    setEditingCommentError("");
                    setConfirmDeleteCommentId(null);
                  }}
                  className="font-semibold text-slate-600 hover:text-emerald-800 hover:underline"
                >
                  Sửa
                </button>
                {confirmDeleteCommentId === item.id ? (
                  <>
                    <button
                      type="button"
                      disabled={commentMutationBusy}
                      onClick={() => void handleDeleteComment(item.id)}
                      className="font-bold text-rose-700 hover:underline"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCommentId(null)}
                      className="text-slate-500 hover:underline"
                    >
                      Hủy
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCommentId(item.id)}
                    className="font-semibold text-rose-600 hover:underline"
                  >
                    Xóa
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </>
    );
  };

  const renderReplyItem = (item: ReplyItem) => {
    const isAdmin = item.author_role === "ADMIN";
    return (
      <div
        key={item.id}
        className={`rounded-xl border p-2.5 text-xs ${
          isAdmin ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200/80 bg-slate-50/70"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-900">{isAdmin ? "PhoneStore" : item.author_name}</span>
          {isAdmin && (
            <span className="rounded-full bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white">
              Quản trị viên
            </span>
          )}
          {!isAdmin && item.verified_buyer && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              ✓ Đã mua hàng
            </span>
          )}
          <span className="text-[11px] text-slate-500">
            {formatDate(item.created_at)}
            {item.is_edited ? " · đã chỉnh sửa" : ""}
          </span>
        </div>
        {renderCommentEditableContent(item)}
      </div>
    );
  };

  const renderReplyForm = (kind: "review" | "comment", id: number) => {
    if (!replyTarget || replyTarget.kind !== kind || replyTarget.id !== id) return null;
    return (
      <form onSubmit={handleSubmitReply} className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Trả lời {replyTarget.author}</span>
          <button
            type="button"
            onClick={() => {
              setReplyTarget(null);
              setReplyText("");
              setReplyError("");
            }}
            className="text-slate-500 hover:text-slate-800"
          >
            Đóng
          </button>
        </div>
        <textarea
          rows={2}
          maxLength={1500}
          value={replyText}
          onChange={(e) => {
            setReplyText(e.target.value);
            setReplyError("");
          }}
          placeholder="Nhập phản hồi của bạn…"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
        />
        {replyError && (
          <p role="alert" className="text-xs font-semibold text-rose-700">
            {replyError}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={replySubmitting}
            className="store-primary rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
          >
            {replySubmitting ? "Đang gửi…" : "Gửi trả lời"}
          </button>
        </div>
      </form>
    );
  };

  const avgRating = reviewsData?.avg_rating ?? 0;
  const reviewCount = reviewsData?.review_count ?? 0;
  const myReview = reviewsData?.my_review ?? null;
  const hasPurchased = Boolean(reviewsData?.has_purchased);
  const activeRating = hoverRating || draftRating;
  const showReviewForm =
    Boolean(jwtToken) && ((hasPurchased && !myReview) || editingReviewId !== null);

  return (
    <section
      id="danh-gia"
      aria-labelledby="reviews-section-title"
      className="store-glass rounded-3xl border p-5 sm:p-6 space-y-4 scroll-mt-6"
    >
      <span id="binh-luan" className="sr-only" aria-hidden="true" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 id="reviews-section-title" className="text-lg sm:text-xl font-extrabold text-slate-900">
            Đánh giá &amp; Bình luận
          </h2>
          <p className="text-xs text-slate-500">{productName}</p>
        </div>
        <div
          role="tablist"
          aria-label="Chuyển đổi đánh giá và bình luận"
          className="inline-flex rounded-xl bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "reviews"}
            onClick={() => setTab("reviews")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "reviews" ? "bg-white text-emerald-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Đánh giá ({reviewCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "comments"}
            onClick={() => setTab("comments")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "comments" ? "bg-white text-emerald-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Bình luận &amp; Hỏi đáp ({totalAllComments})
          </button>
        </div>
      </div>

      {activeTab === "reviews" ? (
        <div className="space-y-4">
          {/* Compact Summary & Breakdown */}
          <div className="store-glass-inset grid grid-cols-1 gap-4 rounded-2xl border p-4 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-4 flex flex-col items-center justify-center text-center sm:border-r sm:border-slate-200 sm:pr-4">
              <div className="text-3xl font-black tracking-tight text-slate-900">
                {reviewCount > 0 ? avgRating.toFixed(1) : "0.0"}
                <span className="text-sm font-bold text-slate-400"> / 5</span>
              </div>
              <div className="mt-1">
                <StarRow rating={reviewCount > 0 ? avgRating : 0} size={16} />
              </div>
              <p className="mt-1 text-[11px] font-semibold text-slate-600">
                {reviewCount > 0 ? `${reviewCount} đánh giá đã mua` : "Chưa có đánh giá"}
              </p>
            </div>

            <div className="sm:col-span-8 space-y-1">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewsData?.rating_breakdown?.[String(star)] ?? 0;
                const pct = reviewCount > 0 ? Math.round((count / reviewCount) * 100) : 0;
                const active = ratingFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRatingFilter((cur) => (cur === star ? null : star))}
                    className={`flex w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-[11px] transition ${
                      active ? "bg-emerald-100/80 font-bold text-emerald-900" : "hover:bg-white"
                    }`}
                  >
                    <span className="w-9 shrink-0 text-left font-bold text-slate-700">{star} ★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-14 shrink-0 text-right tabular-nums text-slate-600">
                      {count} ({pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Purchase-Gated Review Composer / My Review */}
          <div className="store-glass-inset rounded-2xl border p-3.5 sm:p-4">
            {!jwtToken ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-600">
                  Chỉ khách hàng đã mua và hoàn tất đơn hàng mới có thể đánh giá sao.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="store-primary rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Đăng nhập để đánh giá
                </button>
              </div>
            ) : showReviewForm ? (
              <form onSubmit={handleSubmitReview} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {editingReviewId !== null ? "Chỉnh sửa đánh giá của bạn" : "Viết đánh giá của bạn"}
                  </h3>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    ✓ Đã mua tại PhoneStore
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div role="radiogroup" aria-label="Chọn số sao đánh giá" className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={draftRating === star}
                        aria-label={`${star} sao - ${RATING_LABELS[star]}`}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => {
                          setDraftRating(star);
                          setReviewFormError("");
                        }}
                        className="rounded-md p-0.5 transition hover:scale-110"
                      >
                        <StarIcon filled={star <= activeRating} size={24} />
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-bold text-slate-700">
                    {activeRating ? `${activeRating}/5 · ${RATING_LABELS[activeRating]}` : "Chọn 1–5 sao *"}
                  </span>
                </div>

                {variants.length > 1 && !myReview?.verified_purchase && (
                  <select
                    aria-label="Phiên bản đã trải nghiệm"
                    value={draftVariantId}
                    onChange={(e) => setDraftVariantId(e.target.value ? Number(e.target.value) : "")}
                    className="block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs"
                  >
                    <option value="">Tự động lấy phiên bản từ đơn hàng</option>
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.color}
                        {v.storage_gb ? ` • ${v.storage_gb}GB` : ""}
                      </option>
                    ))}
                  </select>
                )}

                <div>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={draftComment}
                    onChange={(e) => {
                      setDraftComment(e.target.value);
                      setReviewFormError("");
                    }}
                    placeholder="Chia sẻ cảm nhận thực tế về thiết kế, màn hình, pin, hiệu năng…"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                  <span className="mt-0.5 block text-right text-[11px] text-slate-400">
                    {draftComment.length} / 1500
                  </span>
                </div>

                {reviewFormError && (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700">
                    {reviewFormError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={reviewSubmitting}
                    className="store-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {reviewSubmitting ? "Đang lưu…" : editingReviewId !== null ? "Lưu thay đổi" : "Gửi đánh giá"}
                  </button>
                  {editingReviewId !== null && (
                    <button
                      type="button"
                      disabled={reviewSubmitting}
                      onClick={cancelEditReview}
                      className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Hủy
                    </button>
                  )}
                </div>
              </form>
            ) : myReview ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                      Đánh giá của bạn
                    </span>
                    <StarRow rating={myReview.rating} size={14} />
                    {myReview.variant_label && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        {myReview.variant_label}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => startEditReview(myReview)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Chỉnh sửa
                    </button>
                    {confirmDeleteReviewId === myReview.id ? (
                      <>
                        <button
                          type="button"
                          disabled={reviewSubmitting}
                          onClick={() => void handleDeleteReview(myReview.id)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReviewId(null)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-600"
                        >
                          Hủy
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReviewId(myReview.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
                <p className="whitespace-pre-line break-words text-xs sm:text-sm text-slate-700">
                  {myReview.comment || <span className="italic text-slate-400">Bạn đã chấm điểm sao (không kèm bình luận).</span>}
                </p>
                {reviewFormError && (
                  <p role="alert" className="text-xs font-bold text-rose-700">
                    {reviewFormError}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <p className="text-slate-600">
                  Cần mua và hoàn tất đơn hàng cho sản phẩm này mới có thể đánh giá sao.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("comments")}
                  className="font-bold text-emerald-800 hover:underline"
                >
                  Đặt câu hỏi ở Bình luận →
                </button>
              </div>
            )}

            {reviewNotice && (
              <p role="status" className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                {reviewNotice}
              </p>
            )}
          </div>

          {/* Filter & Sort */}
          {reviewCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc đánh giá">
                <button
                  type="button"
                  aria-pressed={ratingFilter === null}
                  onClick={() => setRatingFilter(null)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    ratingFilter === null
                      ? "border-emerald-800 bg-emerald-800 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Tất cả ({reviewCount})
                </button>
                {[5, 4, 3, 2, 1].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={ratingFilter === star}
                    onClick={() => setRatingFilter((cur) => (cur === star ? null : star))}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                      ratingFilter === star
                        ? "border-emerald-800 bg-emerald-800 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {star}★ ({reviewsData?.rating_breakdown?.[String(star)] ?? 0})
                  </button>
                ))}
              </div>

              <select
                aria-label="Sắp xếp đánh giá"
                value={reviewSort}
                onChange={(e) => setReviewSort(e.target.value as "newest" | "highest" | "lowest")}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800"
              >
                <option value="newest">Mới nhất</option>
                <option value="highest">Điểm cao nhất</option>
                <option value="lowest">Điểm thấp nhất</option>
              </select>
            </div>
          )}

          {/* Reviews List */}
          {reviewsError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {reviewsError}{" "}
              <button type="button" onClick={() => setReviewsRevision((v) => v + 1)} className="font-bold underline">
                Thử lại
              </button>
            </div>
          ) : reviewsLoading ? (
            <div className="py-5 text-center text-xs text-slate-500">Đang tải đánh giá…</div>
          ) : !reviewsData || reviewsData.reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              {reviewCount > 0 ? (
                <>
                  Không có đánh giá nào ở mức {ratingFilter} sao.{" "}
                  <button
                    type="button"
                    onClick={() => setRatingFilter(null)}
                    className="font-bold text-emerald-800 underline"
                  >
                    Xem tất cả
                  </button>
                </>
              ) : (
                "Chưa có đánh giá nào từ người mua sản phẩm này."
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reviewsData.reviews.map((rev) => (
                <article key={rev.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-2.5">
                    <AuthorAvatar name={rev.author_name} isAdmin={rev.author_role === "ADMIN"} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900">{rev.author_name}</span>
                          {rev.is_owner && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              Bạn
                            </span>
                          )}
                          {rev.verified_purchase && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              ✓ Đã mua
                            </span>
                          )}
                          {rev.variant_label && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {rev.variant_label}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatDate(rev.created_at)}
                          {rev.is_edited ? " · đã sửa" : ""}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center gap-1.5">
                        <StarRow rating={rev.rating} size={13} />
                        <span className="text-[11px] font-bold text-slate-700">
                          {RATING_LABELS[rev.rating] ?? `${rev.rating}/5`}
                        </span>
                      </div>

                      <p className="mt-1.5 whitespace-pre-line break-words text-xs sm:text-sm leading-relaxed text-slate-700">
                        {rev.comment || <span className="italic text-slate-400">Khách hàng chỉ đánh giá sao.</span>}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (!jwtToken) {
                              onRequireAuth();
                              return;
                            }
                            setReplyTarget({ kind: "review", id: rev.id, author: rev.author_name });
                            setReplyText("");
                            setReplyError("");
                          }}
                          className="font-bold text-emerald-800 hover:underline"
                        >
                          Trả lời
                        </button>
                        {rev.is_owner && (
                          <button
                            type="button"
                            onClick={() => startEditReview(rev)}
                            className="font-semibold text-slate-600 hover:underline"
                          >
                            Sửa
                          </button>
                        )}
                      </div>

                      {renderReplyForm("review", rev.id)}

                      {rev.replies.length > 0 && (
                        <div className="mt-2 space-y-2 border-l-2 border-emerald-200 pl-3">
                          {rev.replies.map((rep) => renderReplyItem(rep))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {reviewsData && reviewsData.reviews.length < reviewsData.total && (
            <div className="pt-1 text-center">
              <button
                type="button"
                disabled={reviewsLoadingMore}
                onClick={() => void loadMoreReviews()}
                className="rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {reviewsLoadingMore
                  ? "Đang tải thêm…"
                  : `Xem thêm đánh giá (${reviewsData.reviews.length}/${reviewsData.total})`}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {!jwtToken ? (
            <div className="store-glass-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5">
              <p className="text-xs sm:text-sm text-slate-600">
                Đăng nhập để gửi bình luận hoặc đặt câu hỏi về {productName}.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="store-primary rounded-xl px-4 py-2 text-xs font-bold"
              >
                Đăng nhập để bình luận
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitStandaloneComment} className="space-y-2">
              <textarea
                rows={2}
                maxLength={1500}
                aria-label="Viết bình luận hoặc câu hỏi của bạn"
                value={newCommentText}
                onChange={(e) => {
                  setNewCommentText(e.target.value);
                  setCommentFormError("");
                }}
                placeholder="Đặt câu hỏi về cấu hình, phụ kiện tương thích, bảo hành hoặc bình luận…"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
              {commentFormError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700">
                  {commentFormError}
                </p>
              )}
              {commentNotice && (
                <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                  {commentNotice}
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400">{newCommentText.length} / 1500</span>
                <button
                  type="submit"
                  disabled={commentSubmitting}
                  className="store-primary rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                >
                  {commentSubmitting ? "Đang gửi…" : "Gửi bình luận"}
                </button>
              </div>
            </form>
          )}

          {commentsError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {commentsError}{" "}
              <button type="button" onClick={() => setCommentsRevision((v) => v + 1)} className="font-bold underline">
                Thử lại
              </button>
            </div>
          ) : commentsLoading ? (
            <div className="py-5 text-center text-xs text-slate-500">Đang tải bình luận…</div>
          ) : comments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              Chưa có bình luận nào. Hãy đặt câu hỏi đầu tiên!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {comments.map((comment) => {
                const isAdmin = comment.author_role === "ADMIN";
                return (
                  <article key={comment.id} className="py-3.5 first:pt-1 last:pb-0">
                    <div className="flex items-start gap-2.5">
                      <AuthorAvatar name={comment.author_name} isAdmin={isAdmin} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                              {isAdmin ? "PhoneStore" : comment.author_name}
                            </span>
                            {isAdmin && (
                              <span className="rounded-full bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white">
                                Quản trị viên
                              </span>
                            )}
                            {!isAdmin && comment.verified_buyer && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                ✓ Đã mua hàng
                              </span>
                            )}
                            {comment.is_owner && !isAdmin && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                Bạn
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDate(comment.created_at)}
                            {comment.is_edited ? " · đã sửa" : ""}
                          </span>
                        </div>

                        {renderCommentEditableContent(
                          comment,
                          <button
                            type="button"
                            onClick={() => {
                              if (!jwtToken) {
                                onRequireAuth();
                                return;
                              }
                              setReplyTarget({
                                kind: "comment",
                                id: comment.id,
                                author: isAdmin ? "PhoneStore" : comment.author_name,
                              });
                              setReplyText("");
                              setReplyError("");
                            }}
                            className="font-bold text-emerald-800 hover:underline"
                          >
                            Trả lời
                          </button>
                        )}

                        {renderReplyForm("comment", comment.id)}

                        {comment.replies.length > 0 && (
                          <div className="mt-2 space-y-2 border-l-2 border-emerald-200 pl-3">
                            {comment.replies.map((rep) => renderReplyItem(rep))}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {comments.length < totalTopComments && (
            <div className="pt-1 text-center">
              <button
                type="button"
                disabled={commentsLoadingMore}
                onClick={() => void loadMoreComments()}
                className="rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {commentsLoadingMore
                  ? "Đang tải thêm…"
                  : `Xem thêm bình luận (${comments.length}/${totalTopComments})`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
