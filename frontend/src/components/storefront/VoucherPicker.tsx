"use client";

import { useEffect, useState } from "react";
import { money } from "@/components/storefront/Storefront";

const API = process.env.NEXT_PUBLIC_API_URL || "";
const expiration = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
});

type Wallet = {
  completed_spending: number;
  next_threshold: number | null;
  vouchers: {
    code: string; percent: number; min_subtotal: number; max_discount: number;
    expires_at: string; spending_threshold: number | null;
  }[];
};

export default function VoucherPicker({ token, subtotal, applied, busy, error, onSelect, onSignIn }: {
  token: string | null; subtotal: number; applied: string; busy: boolean; error: string;
  onSelect: (code: string) => Promise<boolean>; onSignIn: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open || !token) return;
    const controller = new AbortController();
    fetch(`${API}/api/v1/vouchers/me`, {
      signal: controller.signal, headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
    }).then(async (response) => {
      if (!response.ok) throw new Error(response.status === 401
        ? "Phiên đăng nhập đã hết hạn. Đăng nhập lại để xem mã."
        : "Không tải được danh sách mã.");
      return await response.json() as Wallet;
    }).then((data) => {
      if (!controller.signal.aborted) setWallet(data);
    }).catch((failure) => {
      if (!controller.signal.aborted) setLoadError(failure instanceof Error ? failure.message : "Không tải được danh sách mã.");
    });
    return () => controller.abort();
  }, [open, refresh, token]);

  return (
    <div className="voucher-picker">
      <button className="voucher-trigger" aria-expanded={open} aria-controls="checkout-vouchers" type="button"
        onClick={() => {
          if (!open) { setWallet(null); setLoadError(""); }
          setOpen(!open);
        }}>
        <span>Mã giảm giá</span><span className="voucher-trigger-action">{applied ? "Đổi mã" : "Chọn mã"} <span aria-hidden="true">{open ? "▴" : "▾"}</span></span>
      </button>
      {open && <div className="voucher-wallet" id="checkout-vouchers">
        {!token ? <div className="voucher-empty">
          <p>Đăng nhập để xem mã giảm giá của bạn.</p>
          <button className="store-text-button" type="button" onClick={onSignIn}>Đăng nhập</button>
        </div> : loadError ? <div className="voucher-empty">
          <p role="alert">{loadError}</p>
          <button className="store-text-button" type="button" onClick={() => { setLoadError(""); setRefresh((value) => value + 1); }}>Tải lại</button>
        </div> : wallet ? <>
          <p className="voucher-progress">
            Chi tiêu đã ghi nhận <strong>{money(Number(wallet.completed_spending))}</strong>
            {wallet.next_threshold !== null && <span>Mốc nhận mã tiếp theo {money(Number(wallet.next_threshold))}</span>}
          </p>
          {wallet.vouchers.length === 0 ? <p className="voucher-empty">Bạn chưa có mã giảm giá khả dụng.</p> :
            <ul className="voucher-list">
              {wallet.vouchers.map((voucher) => {
                const minimum = Number(voucher.min_subtotal);
                const ready = subtotal >= minimum;
                return <li key={voucher.code}>
                  <div>
                    <strong>Giảm {voucher.percent}% · Tối đa {money(Number(voucher.max_discount))}</strong>
                    <small>{voucher.spending_threshold === null ? "Cửa hàng cấp" : "Thưởng thành viên"} · {voucher.code}</small>
                    <small>Đơn từ {money(minimum)} · Hết hạn {expiration.format(new Date(voucher.expires_at))}</small>
                    {!ready && <small className="voucher-need">Thêm {money(minimum - subtotal)} để dùng mã</small>}
                  </div>
                  <button type="button" disabled={busy || !ready || applied === voucher.code} onClick={async () => {
                    if (await onSelect(voucher.code)) setOpen(false);
                    else setRefresh((value) => value + 1);
                  }}>{applied === voucher.code ? "Đang dùng" : "Áp dụng"}</button>
                </li>;
              })}
            </ul>}
        </> : <p className="voucher-empty" role="status">Đang tải mã giảm giá…</p>}
      </div>}
      {error && <p className="checkout-field-error" role="alert">{error}</p>}
    </div>
  );
}
