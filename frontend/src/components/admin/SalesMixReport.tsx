import { useState } from "react";

type ProductType = "PHONE" | "ACCESSORY";
type SalesRow = { product_type: ProductType; name: string; units: number; order_count: number };
export type BestSeller = SalesRow & { product_id: number };
export type SalesGroup = SalesRow & { dimension: "brand" | "family" };

const colors = ["#13725d", "#4774a5", "#c58530", "#8565a4", "#bc5c69", "#87959a"];
const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const count = new Intl.NumberFormat("vi-VN");

function share(units: number, total: number) {
  const ratio = units / total;
  return ratio > 0 && ratio < 0.001 ? "<0,1%" : percent.format(ratio);
}

function ShareChart({ title, rows, total, groupNoun }: {
  title: string; rows: SalesGroup[]; total: number; groupNoun: string;
}) {
  // Keep small contributors in the denominator and make their individual shares available below the chart.
  const remainder = rows.length > colors.length ? rows.slice(colors.length - 1) : [];
  const slices = remainder.length
    ? [...rows.slice(0, colors.length - 1), { name: "Khác", units: remainder.reduce((sum, row) => sum + row.units, 0) }]
    : rows;

  let cumulative = 0;
  const stops = slices.map((slice, index) => {
    const start = cumulative;
    cumulative += slice.units;
    return `${colors[index]} ${100 * start / total}% ${100 * cumulative / total}%`;
  });
  const gradient = slices.length === 1 ? colors[0] : `conic-gradient(${stops.join(", ")})`;

  return <section className="sales-share">
    <h3>{title}</h3>
    <div className="sales-share-body">
      <div aria-hidden="true" className="sales-donut" style={{ background: gradient }}>
        <div><strong>{count.format(rows.length)}</strong><span>{groupNoun}</span></div>
      </div>
      <table className="sales-key" aria-label={title}>
        <thead><tr><th scope="col">{groupNoun}</th><th scope="col">Đã bán</th><th scope="col">Tỷ trọng</th></tr></thead>
        <tbody>{slices.map((row, index) => <tr key={index}>
          <th scope="row"><span className="sales-marker" aria-hidden="true" style={{ background: colors[index] }} />{row.name}</th>
          <td>{count.format(row.units)}</td><td>{share(row.units, total)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {remainder.length > 0 && <details className="sales-remainder">
      <summary>Chi tiết nhóm khác ({remainder.length})</summary>
      <ul>{remainder.map((row) => <li key={row.name}><span>{row.name}</span><span>{count.format(row.units)} · {share(row.units, total)}</span></li>)}</ul>
    </details>}
  </section>;
}

export default function SalesMixReport({ bestSellers, groups }: { bestSellers: BestSeller[]; groups: SalesGroup[] }) {
  const [selection, setSelection] = useState<ProductType | null>(null);
  const totals = { PHONE: 0, ACCESSORY: 0 };
  for (const row of groups) if (row.dimension === "brand") totals[row.product_type] += row.units;
  const selected = selection ?? (totals.PHONE || !totals.ACCESSORY ? "PHONE" : "ACCESSORY");
  const isPhone = selected === "PHONE";
  const total = totals[selected];
  const label = isPhone ? "điện thoại" : "phụ kiện";
  const current = groups.filter((row) => row.product_type === selected);

  return <section className="business-card sales-mix" aria-labelledby="best-sellers">
    <div className="business-chart-heading">
      <h2 id="best-sellers">Sản phẩm bán chạy</h2>
      <div className="sales-scope" role="group" aria-label="Nhóm sản phẩm bán chạy">
        {(["PHONE", "ACCESSORY"] as const).map((type) =>
          <button type="button" key={type} aria-pressed={selected === type} onClick={() => setSelection(type)}>
            {type === "PHONE" ? "Điện thoại" : "Phụ kiện"} <span>{count.format(totals[type])}</span>
          </button>)}
      </div>
    </div>
    {total === 0 ? <p className="business-empty">Chưa bán {label} nào trong kỳ đã chọn.</p> : <>
      <p className="sales-basis">Tỷ trọng tính trên {count.format(total)} {label} đã bán trong các đơn hoàn tất của kỳ đã chọn.</p>
      <div className="sales-charts">
        <ShareChart title={isPhone ? "Tỷ trọng theo dòng máy" : "Tỷ trọng theo nhóm phụ kiện"} groupNoun={isPhone ? "Dòng máy" : "Nhóm"}
          rows={current.filter((row) => row.dimension === "family")} total={total} />
        <ShareChart title="Tỷ trọng theo hãng" groupNoun="Hãng" rows={current.filter((row) => row.dimension === "brand")} total={total} />
      </div>
      <div className="sales-models">
        <h3>Top 5 mẫu {label} bán chạy</h3>
        <table className="business-table" aria-label={isPhone ? "Điện thoại bán chạy" : "Phụ kiện bán chạy"}>
          <thead><tr><th scope="col">Mẫu sản phẩm</th><th scope="col">Đã bán</th><th scope="col">Tỷ trọng</th><th scope="col">Số đơn</th></tr></thead>
          <tbody>{bestSellers.filter((row) => row.product_type === selected).map((row) =>
            <tr key={row.product_id}><th scope="row">{row.name}</th><td>{count.format(row.units)}</td><td>{share(row.units, total)}</td><td>{count.format(row.order_count)}</td></tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
