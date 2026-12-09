"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import SalesMixReport, { type BestSeller, type SalesGroup } from "./SalesMixReport";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
const categories = {
  COGS: "Giá vốn hàng đã bán", PAYROLL: "Nhân sự", RENT: "Mặt bằng", SHIPPING: "Giao hàng",
  MARKETING: "Marketing", UTILITIES: "Điện nước", PLATFORM: "Phí nền tảng", OTHER: "Khác",
};
type ExpenseCategory = keyof typeof categories;
type Expense = { id: number; expense_date: string; title: string; category: ExpenseCategory; amount: number };
type Totals = { revenue: number; discounts: number; expenses: number; completed_orders: number; placed_orders: number; units: number };
type Day = Totals & { day: string };
type Report = { sales_breakdown: SalesGroup[]; best_sellers: BestSeller[]; start: string; end: string; summary: Totals; daily: Day[]; recent_expenses: Expense[]; expense_categories: {category: ExpenseCategory; total: number}[] };

const formatMoney = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value));
const dateShort = (value: string) => value.slice(5).split("-").reverse().join("/");
const dateFull = (value: string) => value.split("-").reverse().join("/");
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const blankExpense = () => ({ expense_date: today(), title: "", category: "OTHER" as ExpenseCategory, amount: "" });

function chartBuckets(daily: Day[]) {
  const size = Math.max(1, Math.ceil(daily.length / 14));
  const buckets = [];
  for (let index = 0; index < daily.length; index += size) {
    const days = daily.slice(index, index + size);
    buckets.push({
      from: days[0].day,
      to: days[days.length - 1].day,
      revenue: days.reduce((result, day) => result + Number(day.revenue), 0),
      expenses: days.reduce((result, day) => result + Number(day.expenses), 0),
    });
  }
  return buckets;
}

export default function BusinessDashboard({ token }: { token: string }) {
  const [selectedRange, setSelectedRange] = useState({ start: "", end: "" });
  const [range, setRange] = useState({ start: "", end: "" });
  const [data, setData] = useState<Report | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [form, setForm] = useState(blankExpense);
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formStatus, setFormStatus] = useState("");
  const [formError, setFormError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    setExportError("");
    try {
      const query = new URLSearchParams();
      if (range.start && range.end) {
        query.set("start", range.start);
        query.set("end", range.end);
      }
      const response = await fetch(`${API_BASE_URL}/api/v1/admin/business/summary?${query}`, {
        signal, headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Không thể tải báo cáo.");
      if (signal?.aborted) return;
      setData(result);
      setSelectedRange({ start: result.start, end: result.end });
    } catch (failure) {
      if (!signal?.aborted) setError(failure instanceof Error ? failure.message : "Không thể tải báo cáo.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [range, token]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const rangeChanged = !!data && (selectedRange.start !== data.start || selectedRange.end !== data.end);
  const canExport = !!data && !busy && !rangeChanged && !error;
  const exportReport = async () => {
    if (!data || !canExport || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const query = new URLSearchParams({ start: data.start, end: data.end });
      const response = await fetch(`${API_BASE_URL}/api/v1/admin/business/export?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(typeof failure?.detail === "string" ? failure.detail : "Không thể xuất báo cáo Excel.");
      }
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = file;
      link.download = `bao-cao-doanh-thu_${data.start}_${data.end}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(file), 5000);
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : "Không thể xuất báo cáo Excel.");
    } finally {
      setExporting(false);
    }
  };

  const saveExpense = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormStatus("");
    setFormError("");
    try {
      const suffix = editing ? `/${editing}` : "";
      const response = await fetch(`${API_BASE_URL}/api/v1/admin/business/expenses${suffix}`, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Kiểm tra ngày, nội dung và số tiền khoản chi.");
      setFormStatus("Đã lưu khoản chi.");
      setEditing(null);
      setForm(blankExpense());
      if (data && (result.expense_date < data.start || result.expense_date > data.end)) {
        setRange({ start: result.expense_date, end: result.expense_date });
      } else {
        void load();
      }
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : "Không thể lưu khoản chi.");
    } finally {
      setSaving(false);
    }
  };

  const summary = data?.summary;
  const buckets = chartBuckets(data?.daily ?? []);
  const max = Math.max(1, ...buckets.flatMap((entry) => [entry.revenue, entry.expenses]));
  return (
    <section className="business-dashboard" aria-labelledby="business-title">
      <header className="business-heading">
        <div><h1 id="business-title">Tổng quan kinh doanh</h1><p>Đơn hoàn tất, doanh thu sau giảm giá và chi phí đã ghi nhận theo giờ Việt Nam.</p></div>
        <form onSubmit={(event) => { event.preventDefault(); setRange({ ...selectedRange }); }}>
          <label>Từ ngày<input type="date" required value={selectedRange.start} onChange={(event) => setSelectedRange({ ...selectedRange, start: event.target.value })} /></label>
          <label>Đến ngày<input type="date" required min={selectedRange.start || undefined} value={selectedRange.end} onChange={(event) => setSelectedRange({ ...selectedRange, end: event.target.value })} /></label>
          <button type="submit" disabled={busy}>Xem báo cáo</button>
          <button type="button" className="business-export" disabled={!canExport || exporting} onClick={exportReport}
            aria-describedby={rangeChanged ? "business-apply-range" : undefined}>
            {exporting ? "Đang xuất…" : "Xuất Excel"}
          </button>
        </form>
        {rangeChanged && <p id="business-apply-range" className="business-range-help">Bấm Xem báo cáo để áp dụng khoảng ngày mới.</p>}
      </header>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
      {exportError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{exportError}</p>}
      {busy && <p role="status">Đang tải báo cáo…</p>}
      {data && summary && <>
        <div className="business-metrics">
          <div><span>Sản phẩm đã bán</span><strong>{summary.units}</strong><small>{summary.completed_orders} đơn hoàn tất</small></div>
          <div><span>Doanh thu</span><strong>{formatMoney(summary.revenue)}</strong><small>Đã trừ {formatMoney(summary.discounts)} giảm giá</small></div>
          <div><span>Chi phí đã ghi</span><strong>{formatMoney(summary.expenses)}</strong><small>{data?.expense_categories.length} nhóm chi phí</small></div>
          <div><span>Chênh lệch thu – chi</span><strong>{formatMoney(Number(summary.revenue) - Number(summary.expenses))}</strong><small>Dựa trên các khoản chi đã nhập</small></div>
        </div>
        <SalesMixReport bestSellers={data.best_sellers} groups={data.sales_breakdown} />
        <section className="business-card">
          <div className="business-chart-heading"><h2>Doanh thu và chi phí theo thời gian</h2><span>{summary.placed_orders} đơn đặt trong kỳ</span></div>
          <div className="business-legend"><span><i /> Doanh thu</span><span><i /> Chi phí</span></div>
          {buckets.some((bucket) => bucket.revenue || bucket.expenses) ? <div className="business-chart" aria-label="Biểu đồ doanh thu và chi phí">
            {buckets.map((entry) => {
              const rangeLabel = entry.from === entry.to ? dateShort(entry.from) : `${dateShort(entry.from)}–${dateShort(entry.to)}`;
              return <div key={entry.from} className="business-chart-group" tabIndex={0}
                aria-label={`${rangeLabel}, doanh thu ${formatMoney(entry.revenue)}, chi phí ${formatMoney(entry.expenses)}`}>
                <div className="business-bars">
                  <span title={`Doanh thu ${formatMoney(entry.revenue)}`} style={{ height: `${entry.revenue / max * 100}%` }} />
                  <span title={`Chi phí ${formatMoney(entry.expenses)}`} style={{ height: `${entry.expenses / max * 100}%` }} />
                </div>
                <span className="business-chart-date">{rangeLabel}</span>
              </div>;
            })}
          </div> : <p className="business-empty">Chưa phát sinh doanh thu hoặc chi phí trong khoảng đã chọn.</p>}
        </section>
        <section className="business-card" aria-labelledby="business-daily-report">
          <div className="business-chart-heading">
            <h2 id="business-daily-report">Báo cáo doanh thu theo ngày</h2>
            <span>{dateFull(data.start)} – {dateFull(data.end)}</span>
          </div>
          <div className="business-report-scroll" tabIndex={0} role="region" aria-labelledby="business-daily-report">
            <table className="business-table business-report-table">
              <thead><tr>
                <th scope="col">Ngày</th><th scope="col">Đơn hoàn tất</th><th scope="col">Sản phẩm đã bán</th>
                <th scope="col">Giảm giá</th><th scope="col">Doanh thu sau giảm giá</th><th scope="col">Chi phí đã ghi</th>
                <th scope="col">Chênh lệch thu – chi</th>
              </tr></thead>
              <tbody>{[...data.daily].reverse().map((day) => <tr key={day.day}>
                <td><time dateTime={day.day}>{dateFull(day.day)}</time></td>
                <td>{day.completed_orders}</td><td>{day.units}</td><td>{formatMoney(day.discounts)}</td>
                <td className="font-semibold">{formatMoney(day.revenue)}</td><td>{formatMoney(day.expenses)}</td>
                <td>{formatMoney(Number(day.revenue) - Number(day.expenses))}</td>
              </tr>)}</tbody>
              <tfoot><tr>
                <th scope="row">Tổng kỳ</th><td>{summary.completed_orders}</td><td>{summary.units}</td>
                <td>{formatMoney(summary.discounts)}</td><td>{formatMoney(summary.revenue)}</td>
                <td>{formatMoney(summary.expenses)}</td><td>{formatMoney(Number(summary.revenue) - Number(summary.expenses))}</td>
              </tr></tfoot>
            </table>
          </div>
        </section>
      </>}
      <section className="business-card">
        <h2>{editing ? "Chỉnh sửa khoản chi" : "Ghi khoản chi vận hành"}</h2>
        <form className="business-expense-form" onSubmit={saveExpense}>
          <label>Ngày chi<input type="date" required value={form.expense_date} onChange={(event) => setForm({ ...form, expense_date: event.target.value })} /></label>
          <label>Nhóm chi phí<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as ExpenseCategory })}>
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Nội dung<input required minLength={2} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Số tiền (₫)<input required type="number" min={1} value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
          <button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu khoản chi"}</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setForm(blankExpense()); setFormError(""); }}>Hủy sửa</button>}
        </form>
        {formError && <p role="alert" className="mt-2 text-rose-800">{formError}</p>}
        {formStatus && <p role="status" className="mt-2 text-emerald-800">{formStatus}</p>}
      </section>
      {data && <section className="business-card">
        <h2>Chi phí trong kỳ</h2>
        {data.expense_categories.length > 0 && <ul className="business-expense-categories">{data.expense_categories.map((entry) => <li key={entry.category}>{categories[entry.category]} <strong>{formatMoney(entry.total)}</strong></li>)}</ul>}
        {data.recent_expenses.length === 0 ? <p className="business-empty">Chưa có khoản chi nào trong kỳ này.</p> : <div className="overflow-x-auto"><table className="business-table">
          <thead><tr><th>Ngày</th><th>Nội dung</th><th>Nhóm</th><th>Số tiền</th><th>Thao tác</th></tr></thead>
          <tbody>{data.recent_expenses.map((entry) => <tr key={entry.id}>
            <td>{dateShort(entry.expense_date)}/{entry.expense_date.slice(0,4)}</td><td>{entry.title}</td><td>{categories[entry.category]}</td><td>{formatMoney(entry.amount)}</td>
            <td><button type="button" onClick={() => {
              setEditing(entry.id); setForm({ ...entry, amount: String(entry.amount) }); setFormError(""); setFormStatus("");
              document.querySelector(".business-expense-form")?.scrollIntoView({ block: "center" });
            }}>Sửa</button></td>
          </tr>)}</tbody>
        </table></div>}
      </section>}
    </section>
  );
}
