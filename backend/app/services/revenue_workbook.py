from collections.abc import Mapping, Sequence
from datetime import date
from decimal import Decimal
from io import BytesIO

from xlsxwriter import Workbook
from xlsxwriter.utility import xl_rowcol_to_cell


FIELDS = (
    ("placed_orders", "Đơn đặt"),
    ("completed_orders", "Đơn hoàn tất"),
    ("units", "Sản phẩm đã bán"),
    ("discounts", "Giảm giá (₫)"),
    ("revenue", "Doanh thu sau giảm giá (₫)"),
    ("expenses", "Chi phí đã ghi (₫)"),
)


def build_revenue_workbook(start: date, end: date, daily: Sequence[Mapping]) -> bytes:
    output = BytesIO()
    fractional_amounts = any(
        row[field] % Decimal(1) for row in daily for field in ("discounts", "revenue", "expenses")
    )
    money_format = "#,##0.00" if fractional_amounts else "#,##0"
    totals = {field: sum(row[field] for row in daily) for field, _ in FIELDS}
    balance = totals["revenue"] - totals["expenses"]
    period = f"Từ {start:%d/%m/%Y} đến {end:%d/%m/%Y} · Giờ Việt Nam"

    with Workbook(output, {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False}) as workbook:
        workbook.set_properties({"title": "Báo cáo doanh thu PhoneStore"})
        overview = workbook.add_worksheet("Tổng quan")
        by_day = workbook.add_worksheet("Theo ngày")
        overview.set_tab_color("#086249")
        base = {"font_name": "Arial", "font_size": 11, "font_color": "#182820", "valign": "vcenter"}
        title = workbook.add_format({**base, "font_size": 16, "bold": True})
        context = workbook.add_format({**base, "italic": True, "font_color": "#4F6559"})
        header = workbook.add_format({**base, "bold": True, "bg_color": "#174D3D", "font_color": "#FFFFFF",
                                      "align": "center", "text_wrap": True})
        label = workbook.add_format(base)
        number = workbook.add_format({**base, "num_format": "#,##0"})
        money = workbook.add_format({**base, "num_format": money_format})
        calendar_day = workbook.add_format({**base, "num_format": "dd/mm/yyyy", "align": "center"})
        total_style = {**base, "bg_color": "#E5F1EA", "bold": True, "top": 1, "top_color": "#AAC9B8"}
        total_label = workbook.add_format(total_style)
        total_number = workbook.add_format({**total_style, "num_format": "#,##0"})
        total_money = workbook.add_format({**total_style, "num_format": money_format})

        overview.hide_gridlines(2)
        overview.set_column("A:A", 34)
        overview.set_column("B:B", 25)
        overview.set_row(1, 26)
        overview.write("A2", "Báo cáo doanh thu", title)
        overview.write("A3", period, context)
        overview.write("A4", "Doanh thu tính theo ngày hoàn tất đơn.", context)
        overview.set_row(5, 25)
        overview.write_row("A6", ["Chỉ tiêu", "Giá trị"], header)

        by_day.hide_gridlines(2)
        by_day.set_column("A:A", 14)
        by_day.set_column("B:D", 16)
        by_day.set_column("E:H", 23)
        by_day.set_row(1, 26)
        by_day.write("A2", "Doanh thu và chi phí theo ngày", title)
        by_day.write("A3", period, context)
        header_row = 4
        data_start = header_row + 1
        total_row = data_start + len(daily)
        by_day.set_row(header_row, 34)
        by_day.write_row(header_row, 0, ["Ngày", *(name for _, name in FIELDS), "Chênh lệch thu – chi (₫)"], header)
        by_day.freeze_panes(data_start, 1)
        by_day.autofilter(header_row, 0, total_row - 1, 7)
        for index, day in enumerate(daily, start=data_start):
            by_day.write_datetime(index, 0, day["day"], calendar_day)
            for column, (field, _) in enumerate(FIELDS, start=1):
                by_day.write_number(index, column, day[field], number if column <= 3 else money)
            row = index + 1
            by_day.write_formula(index, 7, f"=F{row}-G{row}", money, day["revenue"] - day["expenses"])

        by_day.write(total_row, 0, "Tổng kỳ", total_label)
        for column, (field, _) in enumerate(FIELDS, start=1):
            first = xl_rowcol_to_cell(data_start, column)
            last = xl_rowcol_to_cell(total_row - 1, column)
            by_day.write_formula(total_row, column, f"=SUM({first}:{last})",
                                 total_number if column <= 3 else total_money, totals[field])
        total_excel_row = total_row + 1
        by_day.write_formula(total_row, 7, f"=F{total_excel_row}-G{total_excel_row}", total_money, balance)

        for row, (field, name) in enumerate(FIELDS, start=6):
            daily_total = xl_rowcol_to_cell(total_row, row - 5)
            overview.write(row, 0, name, label)
            overview.write_formula(row, 1, f"='Theo ngày'!{daily_total}", number if row < 9 else money, totals[field])
        overview.write("A13", "Chênh lệch thu – chi (₫)", total_label)
        overview.write_formula("B13", f"='Theo ngày'!H{total_excel_row}", total_money, balance)

    return output.getvalue()
