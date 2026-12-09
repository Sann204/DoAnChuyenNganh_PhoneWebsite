"use client";

import { useState, type FormEvent } from "react";

const api = process.env.NEXT_PUBLIC_API_URL || "";
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const titles = {
  REQUESTED: "Chờ duyệt trả hàng", APPROVED: "Đã duyệt · Chờ nhận lại hàng",
  REJECTED: "Đã từ chối trả hàng", RECEIVED: "Đã nhận lại hàng · Chờ hoàn tiền", REFUNDED: "Đã hoàn tiền",
};
type ReturnStatus = keyof typeof titles;
type ReturnOrder = {
  id: number; status: string; payment_status: string; is_preorder: boolean; payment_method: string;
  deposit_amount: number; total_amount: number;
  return_request: {
    status: ReturnStatus; reason: string; review_note: string | null; refund_reference: string | null;
    refund_amount: number | null; refunded_at: string | null; restock: boolean | null;
  } | null;
};
const button = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:opacity-50";
const primary = "rounded-lg bg-emerald-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50";
const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal";

export default function OrderReturnPanel({ order, token, admin = false, onChange }: {
  order: ReturnOrder; token: string; admin?: boolean; onChange: () => Promise<void>;
}) {
  const [form, setForm] = useState<"request" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [restock, setRestock] = useState(false);
  const [balanceCollected, setBalanceCollected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = order.return_request;
  if (!request && (admin || order.status !== "COMPLETED" || order.payment_status !== "PAID")) return null;

  const depositPaid = order.is_preorder && order.payment_method === "VIETQR";
  const refundAmount = depositPaid && !balanceCollected ? order.deposit_amount : order.total_amount;
  async function save(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${api}/api/v1${admin ? "/admin" : ""}/orders/${order.id}/return`, {
        method: admin ? "PATCH" : "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Vui lòng kiểm tra thông tin đã nhập.");
      await onChange();
      setForm(null);
      setNote("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Chưa thể lưu yêu cầu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  function sendNote(event: FormEvent) {
    event.preventDefault();
    void save(admin ? { status: "REJECTED", note: note.trim() } : { reason: note.trim() });
  }
  return <section aria-label="Trả hàng và hoàn tiền" className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-800">
    {request && <div className="space-y-1 break-words">
      <strong className="text-emerald-900">{titles[request.status]}</strong>
      <p>Lý do trả hàng: {request.reason}</p>
      {request.review_note && <p>Lý do từ chối: {request.review_note}</p>}
      {!admin && request.status === "APPROVED" && <p>Cửa hàng sẽ liên hệ để nhận lại hàng.</p>}
      {admin && request.restock !== null && <p>{request.restock ? "Đã chọn nhập lại hàng đủ điều kiện vào kho." : "Hàng trả được giữ ngoài kho bán."}</p>}
      {request.status === "REFUNDED" && <p>Đã hoàn <b>{money.format(Number(request.refund_amount))}</b>
        {request.refunded_at && ` ngày ${new Date(request.refunded_at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`}
        {" · "}Mã đối soát: {request.refund_reference}</p>}
    </div>}
    {!admin && !request && !form && <button type="button" className={button} onClick={() => setForm("request")}>Yêu cầu trả hàng, hoàn tiền</button>}
    {admin && request?.status === "REQUESTED" && !form && <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={busy} onClick={() => void save({ status: "APPROVED" })}>Duyệt trả hàng</button>
      <button type="button" className={button} disabled={busy} onClick={() => setForm("reject")}>Từ chối trả hàng</button>
    </div>}
    {((form === "request" && !request) || (form === "reject" && request?.status === "REQUESTED")) &&
      <form className="mt-2 space-y-2" onSubmit={sendNote}>
        <label className="block font-semibold">{admin ? "Lý do từ chối gửi cho khách" : "Lý do trả toàn bộ đơn hàng"}
          <textarea required maxLength={500} rows={2} className={field} value={note} onChange={e => setNote(e.target.value)} /></label>
        <div className="flex flex-wrap gap-2"><button type="submit" className={primary} disabled={busy || !note.trim()}>
          {admin ? "Xác nhận từ chối" : "Gửi yêu cầu trả hàng"}</button>
          <button type="button" className={button} disabled={busy} onClick={() => { setForm(null); setNote(""); setError(""); }}>Đóng</button></div>
      </form>}
    {admin && request?.status === "APPROVED" && <div className="mt-2 space-y-2">
      <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={restock} onChange={e => setRestock(e.target.checked)} />
        Nhập lại các sản phẩm đã trừ kho nếu toàn bộ hàng đủ điều kiện bán.</label>
      <button type="button" className={primary} disabled={busy} onClick={() => void save({ status: "RECEIVED", restock })}>Xác nhận đã nhận lại hàng</button>
    </div>}
    {admin && request?.status === "RECEIVED" && <form className="mt-3 space-y-2" onSubmit={e => {
      e.preventDefault();
      void save({ status: "REFUNDED", reference: reference.trim(), balance_collected: balanceCollected });
    }}>
      {depositPaid && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={balanceCollected} onChange={e => setBalanceCollected(e.target.checked)} />
        Đã thu cả phần còn lại khi giao hàng. Bỏ trống để chỉ hoàn tiền cọc.</label>}
      <p>Số tiền cần hoàn <strong>{money.format(refundAmount)}</strong></p>
      <label className="block font-semibold">Mã giao dịch hoàn tiền hoặc số phiếu chi
        <input required minLength={3} maxLength={100} value={reference} className={field} onChange={e => setReference(e.target.value)} /></label>
      <p className="text-xs text-slate-600">Chuyển khoản hoặc trả tiền mặt cho khách trước khi xác nhận.</p>
      <button type="submit" className={primary} disabled={busy || reference.trim().length < 3}>Xác nhận đã hoàn tiền</button>
    </form>}
    {busy && <p role="status" className="mt-2">Đang lưu…</p>}
    {error && <p role="alert" className="mt-2 text-rose-800">{error}</p>}
  </section>;
}
