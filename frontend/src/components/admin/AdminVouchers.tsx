"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "";
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const statusNames = { AVAILABLE: "Có thể dùng", EXPIRED: "Hết hạn", REDEEMED: "Đã dùng" };
const ALL_CUSTOMERS = "all";

type Customer = { id: string; full_name: string; email: string; total_spent: number };
type Voucher = {
  code: string; percent: number; min_subtotal: number; max_discount: number; expires_at: string;
  spending_threshold: number | null; batch_id: string | null; status: keyof typeof statusNames; order_code: string | null;
};
const fields = [
  { name: "percent", label: "Phần trăm giảm", min: 1, max: 100 },
  { name: "min_subtotal", label: "Đơn tối thiểu (₫)", min: 0, max: 9999999999 },
  { name: "max_discount", label: "Mức giảm tối đa (₫)", min: 1, max: 9999999999 },
  { name: "valid_days", label: "Hiệu lực (ngày)", min: 1, max: 365 },
] as const;

export default function AdminVouchers({ token, customers }: { token: string; customers: Customer[] }) {
  const [customerId, setCustomerId] = useState("");
  const customer = customers.find((item) => item.id === customerId);
  const allCustomers = customerId === ALL_CUSTOMERS;
  const [values, setValues] = useState({ percent: "5", min_subtotal: "1000000", max_discount: "300000", valid_days: "30" });
  const [rows, setRows] = useState<Voucher[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadingError, setLoadingError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [success, setSuccess] = useState("");
  const pendingBatch = useRef<{ requestBody: string; id: string } | null>(null);

  useEffect(() => {
    if (!customerId || allCustomers) return;
    const controller = new AbortController();
    fetch(`${API}/api/v1/admin/vouchers?user_id=${encodeURIComponent(customerId)}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setRows(data.vouchers);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadingError("Không tải được lịch sử mã.");
    });
    return () => controller.abort();
  }, [customerId, allCustomers, revision, token]);

  const issue = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !(allCustomers ? customers.length : customer)) return;
    setSaving(true);
    setSaveError("");
    setSuccess("");
    try {
      const terms = Object.fromEntries(fields.map(({ name }) => [name, Number(values[name])]));
      const requestBody = JSON.stringify(allCustomers ? terms : { ...terms, user_id: customerId });
      const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
      if (allCustomers && pendingBatch.current?.requestBody !== requestBody) {
        pendingBatch.current = { requestBody, id: crypto.randomUUID() };
      }
      const response = await fetch(`${API}/api/v1/admin/vouchers${allCustomers ? "/bulk" : ""}`, {
        method: "POST",
        headers: allCustomers && pendingBatch.current
          ? { ...headers, "Idempotency-Key": pendingBatch.current.id } : headers,
        body: requestBody,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Kiểm tra lại thông tin cấp mã.");
      if (allCustomers) {
        pendingBatch.current = null;
        setSuccess(`Đã cấp mã riêng cho ${result.recipient_count} khách hàng.`);
      } else {
        setSuccess(`Đã cấp mã ${result.code} cho ${customer?.full_name}.`);
      }
      setLoadingError("");
      setRevision((value) => value + 1);
    } catch (failure) {
      setSaveError(failure instanceof Error ? failure.message : "Không thể cấp mã.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-extrabold">Cấp mã giảm giá</h2>
        <form className="mt-4 space-y-4" onSubmit={issue}>
          <label className="block text-sm font-semibold">Khách hàng
            <select required disabled={saving} value={customerId} onChange={(event) => {
              setCustomerId(event.target.value); setRows(null); setLoadingError(""); setSuccess(""); setSaveError("");
            }} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Chọn khách hàng</option>
              <option value={ALL_CUSTOMERS} disabled={customers.length === 0}>Tất cả khách hàng</option>
              {customers.map((account) => <option key={account.id} value={account.id}>{account.full_name} · {account.email}</option>)}
            </select>
          </label>
          {customer && <p className="text-sm text-slate-600">Chi tiêu đã ghi nhận {currency.format(customer.total_spent)}</p>}
          {allCustomers && <p className="text-sm text-slate-600">Mỗi khách hàng đang hoạt động nhận một mã riêng. Hiện có {customers.length} khách hàng.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map(({name, label, min, max}) => <label key={name} className="min-w-0 text-sm font-semibold">{label}
              <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" type="number" required min={min} max={max}
                value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })} />
            </label>)}
          </div>
          <button className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" type="submit"
            disabled={saving || !(allCustomers ? customers.length : customer)}>
            {saving ? "Đang cấp mã…" : allCustomers ? "Cấp mã cho tất cả khách hàng" : "Cấp mã cho khách"}
          </button>
          {success && <p role="status" className="text-sm text-emerald-800">{success}</p>}
          {saveError && <p role="alert" className="text-sm text-rose-800">{saveError}</p>}
        </form>
      </section>
      {customer && <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">Lịch sử mã của khách</h2>
        {loadingError ? <div className="mt-3 text-sm"><p role="alert">{loadingError}</p><button className="underline" type="button" onClick={() => {
          setLoadingError(""); setRevision((value) => value + 1);
        }}>Tải lại</button></div> : rows === null ? <p className="mt-3 text-sm" role="status">Đang tải…</p> : rows.length === 0
          ? <p className="mt-3 text-sm">Khách hàng này chưa có mã.</p>
          : <table className="mt-3 w-full min-w-[550px] text-left text-sm">
            <thead><tr>{["Mã", "Ưu đãi", "Nguồn cấp", "Hết hạn", "Trạng thái"].map((column) => <th className="p-2" key={column}>{column}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr className="border-t border-slate-200" key={row.code}>
              <td className="p-2 font-mono">{row.code}</td>
              <td className="p-2">{row.percent}% · Tối đa {currency.format(row.max_discount)}</td>
              <td className="p-2">{row.batch_id ? "Cấp hàng loạt" : row.spending_threshold === null ? "Quản trị" : `Mốc ${currency.format(row.spending_threshold)}`}</td>
              <td className="p-2">{date.format(new Date(row.expires_at))}</td>
              <td className="p-2">{statusNames[row.status]}{row.order_code && <span className="block text-xs">{row.order_code}</span>}</td>
            </tr>)}</tbody>
          </table>}
      </section>}
    </div>
  );
}
