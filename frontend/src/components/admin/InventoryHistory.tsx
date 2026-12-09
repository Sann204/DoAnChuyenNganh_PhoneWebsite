import { useEffect, useState } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
const dateTime = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const outcomes: Record<string, string> = {
  RECEIVED: "Đã tiếp nhận", ORDERED: "Đã tạo đơn", REPLAYED: "Trả lại đơn cũ",
  OUT_OF_STOCK: "Hết hàng", REJECTED: "Bị từ chối", ERROR: "Lỗi xử lý",
};
const reasons: Record<string, string> = {
  ORDER_PLACED: "Đặt đơn", ORDER_RETURNED: "Nhận hàng trả", ORDER_CANCELLED: "Hủy đơn", ADMIN_ADJUSTMENT: "Điều chỉnh kho",
};
interface History {
  movements: { id: number; created_at: string; reason: string; previous_quantity: number; new_quantity: number;
    product_name: string; sku: string; order_code: string | null; actor: string | null }[];
  attempts: { id: number; submitted_at: string; outcome: string; session_id: string; customer: string | null;
    available_quantity: number | null; unavailable_sku: string | null; order_code: string | null;
    items: { sku: string; quantity: number }[] }[];
}

export default function InventoryHistory({ token, variants, revision }: {
  token: string; variants: { id: number; sku: string }[]; revision: number;
}) {
  const [sku, setSku] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setLoading(true);
    fetch(`${API_BASE_URL}/api/v1/admin/inventory/history${sku ? `?variant_id=${sku}` : ""}`, {
      signal: controller.signal, headers: { Authorization: `Bearer ${token}` },
    }).then(async (response) => {
      if (!response.ok) throw new Error("Không thể tải lịch sử kho.");
      const data = await response.json();
      if (!controller.signal.aborted) setHistory(data);
    }).catch(() => { if (!controller.signal.aborted) setError("Không thể tải lịch sử kho."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, sku, refresh, revision]);

  return <section className="business-card space-y-4" aria-labelledby="inventory-history">
    <div className="business-chart-heading">
      <div><h2 id="inventory-history">Lịch sử tồn kho và phiên đặt hàng</h2><p className="text-sm text-slate-600">Hiển thị 30 bản ghi mới nhất cho mỗi bảng.</p></div>
      <div className="flex items-center gap-2">
        <select aria-label="Lọc theo SKU" value={sku} onChange={(event) => setSku(event.target.value)} className="max-w-52 rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
          <option value="">Tất cả SKU</option>
          {variants.map((item) => <option value={item.id} key={item.id}>{item.sku}</option>)}
        </select>
        <button className="rounded-lg border px-3 py-1.5 text-sm font-bold" type="button" onClick={() => setRefresh((value) => value + 1)}>Làm mới</button>
      </div>
    </div>
    {loading && <p role="status" className="text-sm">Đang tải lịch sử…</p>}
    {error && <p role="alert" className="text-rose-800">{error}</p>}
    {history && !loading && !error && <>
      <h3 className="font-bold">Thay đổi tồn kho</h3>
      {history.movements.length === 0 ? <p className="text-sm text-slate-600">Chưa có biến động tồn kho được ghi nhận.</p> : <div className="overflow-x-auto"><table className="business-table">
        <thead><tr><th>Thời gian</th><th>SKU</th><th>Lý do</th><th>Trước</th><th>Sau</th><th>Mã đơn</th><th>Người thực hiện</th></tr></thead>
        <tbody>{history.movements.map((entry) => <tr key={entry.id}>
          <td>{dateTime(entry.created_at)}</td><td title={entry.product_name}>{entry.sku}</td><td>{reasons[entry.reason]}</td><td>{entry.previous_quantity}</td><td>{entry.new_quantity}</td><td>{entry.order_code ?? "—"}</td><td>{entry.actor ?? "—"}</td>
        </tr>)}</tbody>
      </table></div>}
      <h3 className="font-bold">Phiên đặt hàng</h3>
      {history.attempts.length === 0 ? <p className="text-sm text-slate-600">Chưa có yêu cầu đặt hàng được ghi nhận.</p> : <div className="overflow-x-auto"><table className="business-table">
        <thead><tr><th>Thời gian</th><th>Khách hàng / Phiên</th><th>SKU đặt mua</th><th>Kết quả</th><th>Mã đơn</th></tr></thead>
        <tbody>{history.attempts.map((entry) => <tr key={entry.id}>
          <td>{dateTime(entry.submitted_at)}</td>
          <td>{entry.customer ?? "—"}<div className="max-w-48 truncate font-mono text-xs text-slate-500" title={entry.session_id}>{entry.session_id}</div></td>
          <td>{entry.items.map((item) => `${item.sku} × ${item.quantity}`).join(", ")}</td>
          <td className={entry.outcome === "OUT_OF_STOCK" ? "font-bold text-rose-800" : ""}>{outcomes[entry.outcome]}
            {entry.unavailable_sku && <div>{entry.unavailable_sku} còn {entry.available_quantity}</div>}
          </td><td>{entry.order_code ?? "—"}</td>
        </tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}
