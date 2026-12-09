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

type ActiveVoucher = Pick<Voucher, "code" | "percent" | "min_subtotal" | "max_discount" | "expires_at"> & {
  full_name: string; email: string;
};

function ActiveVouchers({ token, revision }: { token: string; revision: number }) {
  const pageSize = 5;
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [loaded, setResult] = useState<{ page: number; vouchers: ActiveVoucher[]; has_more: boolean; total: number } | null>(null);
  const result = loaded?.page === page ? loaded : null;
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;
    setError("");
    async function load() {
      try {
        const response = await fetch(`${API}/api/v1/admin/vouchers/active?offset=${page * pageSize}&limit=${pageSize}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (page > 0 && !data.vouchers.length) { setPage(Math.max(0, Math.ceil(data.total / pageSize) - 1)); return; }
        setResult({ ...data, page });
        setError("");
        const firstExpiry = data.vouchers[0]?.expires_at;
        const delay = firstExpiry ? Math.max(1000, new Date(firstExpiry).getTime() - Date.now()) : 60000;
        timer = window.setTimeout(load, Math.min(delay, 60000));
      } catch {
        if (!controller.signal.aborted) setError("Không tải được danh sách mã đang có hiệu lực.");
      }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [page, token, revision, refresh]);

  return <section aria-labelledby="active-vouchers" className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 id="active-vouchers" className="text-lg font-extrabold">Mã giảm giá đang có hiệu lực</h2>
        {loaded && <p className="text-sm text-slate-600">{loaded.total} mã có thể sử dụng</p>}</div>
      <div className="flex flex-wrap items-center gap-3">
      <button type="button" aria-expanded={expanded} aria-controls="active-voucher-list"
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
        onClick={() => setExpanded(!expanded)}>{expanded ? "Thu gọn" : "Xem danh sách"}</button>
      <button type="button" className="text-sm font-semibold text-emerald-800 underline" onClick={() => setRefresh((n) => n + 1)}>Làm mới</button>
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-rose-800">{error}</p>}
    <div id="active-voucher-list" hidden={!expanded}>
    {!result ? !error && <p role="status" className="mt-3 text-sm">Đang tải mã…</p>
      : !result.vouchers.length ? <p className="mt-3 text-sm text-slate-600">Hiện chưa có mã giảm giá nào có thể sử dụng.</p>
      : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[580px] text-left text-sm">
        <thead><tr>{["Mã giảm giá", "Khách hàng", "Ưu đãi", "Hết hạn"].map((label) => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
        <tbody>{result.vouchers.map((row) => <tr key={row.code} className="border-t border-slate-200">
          <td className="p-2 font-mono">{row.code}</td>
          <td className="p-2">{row.full_name}<span className="block text-xs text-slate-600">{row.email}</span></td>
          <td className="p-2">{row.percent}% · Tối đa {currency.format(row.max_discount)}
            <span className="block text-xs text-slate-600">Đơn từ {currency.format(row.min_subtotal)}</span></td>
          <td className="p-2">{date.format(new Date(row.expires_at))}</td>
        </tr>)}</tbody>
      </table></div>}
    {(page > 0 || result?.has_more) && <nav aria-label="Trang mã đang có hiệu lực" className="mt-3 flex items-center gap-3 text-sm">
      <button type="button" className="underline disabled:opacity-50" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span aria-live="polite">Trang {page + 1}{result && ` / ${Math.ceil(result.total / pageSize)}`}</span>
      <button type="button" className="underline disabled:opacity-50" disabled={!result?.has_more} onClick={() => setPage(page + 1)}>Trang sau</button>
    </nav>}
    </div>
  </section>;
}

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
      <ActiveVouchers token={token} revision={revision} />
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
          : <div className="mt-3 max-h-72 overflow-auto" role="region" aria-label="Danh sách mã của khách" tabIndex={0}><table className="w-full min-w-[550px] text-left text-sm">
            <thead className="sticky top-0 bg-white"><tr>{["Mã", "Ưu đãi", "Nguồn cấp", "Hết hạn", "Trạng thái"].map((column) => <th className="p-2" key={column}>{column}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr className="border-t border-slate-200" key={row.code}>
              <td className="p-2 font-mono">{row.code}</td>
              <td className="p-2">{row.percent}% · Tối đa {currency.format(row.max_discount)}</td>
              <td className="p-2">{row.batch_id ? "Cấp hàng loạt" : row.spending_threshold === null ? "Quản trị" : `Mốc ${currency.format(row.spending_threshold)}`}</td>
              <td className="p-2">{date.format(new Date(row.expires_at))}</td>
              <td className="p-2">{statusNames[row.status]}{row.order_code && <span className="block text-xs">{row.order_code}</span>}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>}
    </div>
  );
}
