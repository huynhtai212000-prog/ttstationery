
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./Revenue.css";

function Revenue() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("today");

  const [data, setData] = useState({
    revenue: 0,
    orders: 0,
    profit: 0,
    quantity: 0,
    topProducts: [],
    chartData: [],
    previousRevenue: 0,
  });

  const formatMoney = (value) =>
    new Intl.NumberFormat("vi-VN").format(
      Math.round(Number(value) || 0)
    ) + "đ";

  const formatNumber = (value) =>
    new Intl.NumberFormat("vi-VN").format(
      Number(value) || 0
    );

  const getDate = (date) =>
    new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

  const addDays = (date, days) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  };

  const formatDate = (date) =>
    new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
    }).format(date);

  const todayLabel = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  const periods = [
    { value: "today", label: "Hôm nay" },
    { value: "yesterday", label: "Hôm qua" },
    { value: "7days", label: "7 ngày gần nhất" },
    { value: "month", label: "Tháng này" },
  ];

  useEffect(() => {
    fetchRevenue();
  }, [period]);

  const fetchRevenue = async () => {
    setLoading(true);
    setError("");

    try {
      const today = getDate(new Date());

      let start;
      let end;

      if (period === "today") {
        start = today;
        end = addDays(today, 1);
      } else if (period === "yesterday") {
        start = addDays(today, -1);
        end = today;
      } else if (period === "7days") {
        start = addDays(today, -6);
        end = addDays(today, 1);
      } else {
        start = new Date(
          today.getFullYear(),
          today.getMonth(),
          1
        );

        end = new Date(
          today.getFullYear(),
          today.getMonth() + 1,
          1
        );
      }

      const duration = Math.round(
        (end - start) / 86400000
      );

      const previousEnd = start;
      const previousStart = addDays(start, -duration);

      const { data: sales, error: salesError } =
        await supabase
          .from("sales")
          .select(
            "id, total_amount, subtotal, discount, created_at"
          )
          .eq("payment_status", "paid")
          .gte("created_at", previousStart.toISOString())
          .lt("created_at", end.toISOString());

      if (salesError) throw salesError;

      const allSales = sales || [];

      const currentSales = allSales.filter((sale) => {
        const date = new Date(sale.created_at);
        return date >= start && date < end;
      });

      const previousSales = allSales.filter((sale) => {
        const date = new Date(sale.created_at);
        return date >= previousStart && date < previousEnd;
      });

      const saleIds = allSales.map((sale) => sale.id);

      let items = [];

      if (saleIds.length > 0) {
        const { data: saleItems, error: itemError } =
          await supabase
            .from("sale_items")
            .select(
              "sale_id, sku, product_name, quantity, cost_price, line_total"
            )
            .in("sale_id", saleIds);

        if (itemError) throw itemError;

        items = saleItems || [];
      }

      const currentIds = new Set(
        currentSales.map((sale) => sale.id)
      );

      const currentItems = items.filter((item) =>
        currentIds.has(item.sale_id)
      );

      const salesMap = new Map(
        currentSales.map((sale) => [sale.id, sale])
      );

      const revenue = currentSales.reduce(
        (sum, sale) =>
          sum + Number(sale.total_amount || 0),
        0
      );

      const previousRevenue = previousSales.reduce(
        (sum, sale) =>
          sum + Number(sale.total_amount || 0),
        0
      );

      let profit = 0;
      let quantity = 0;
      const productMap = {};

      currentItems.forEach((item) => {
        const sale = salesMap.get(item.sale_id);
        if (!sale) return;

        const lineTotal = Number(item.line_total || 0);
        const cost = Number(item.cost_price || 0);
        const qty = Number(item.quantity || 0);
        const subtotal = Number(sale.subtotal || 0);
        const totalAmount = Number(sale.total_amount || 0);

        const ratio =
          subtotal > 0 ? totalAmount / subtotal : 1;

        const netRevenue = lineTotal * ratio;

        profit += netRevenue - cost * qty;
        quantity += qty;

        if (!productMap[item.sku]) {
          productMap[item.sku] = {
            sku: item.sku,
            name: item.product_name,
            quantity: 0,
            revenue: 0,
          };
        }

        productMap[item.sku].quantity += qty;
        productMap[item.sku].revenue += netRevenue;
      });

      const topProducts = Object.values(productMap)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10);

      let chartData = [];

      if (period === "today") {
        chartData = Array.from(
          { length: 24 },
          (_, hour) => ({
            label: `${String(hour).padStart(2, "0")}h`,
            revenue: 0,
          })
        );

        currentSales.forEach((sale) => {
          const hour = new Date(sale.created_at).getHours();

          chartData[hour].revenue += Number(
            sale.total_amount || 0
          );
        });
      } else {
        chartData = Array.from(
          { length: duration },
          (_, index) => ({
            label: formatDate(addDays(start, index)),
            revenue: 0,
          })
        );

        currentSales.forEach((sale) => {
          const saleDate = getDate(
            new Date(sale.created_at)
          );

          const index = Math.round(
            (saleDate - start) / 86400000
          );

          if (chartData[index]) {
            chartData[index].revenue += Number(
              sale.total_amount || 0
            );
          }
        });
      }

      setData({
        revenue,
        orders: currentSales.length,
        profit,
        quantity,
        topProducts,
        chartData,
        previousRevenue,
      });

    } catch (err) {
      console.error("Lỗi thống kê doanh thu:", err);
      setError(
        err.message || "Không thể tải dữ liệu thống kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const difference = data.revenue - data.previousRevenue;

  const percent = data.previousRevenue
    ? (difference / data.previousRevenue) * 100
    : null;

  const margin = data.revenue
    ? (data.profit / data.revenue) * 100
    : 0;

  const maxRevenue = Math.max(
    ...data.chartData.map((item) => item.revenue),
    1
  );

  const maxProductQuantity = Math.max(
    ...data.topProducts.map((item) => item.quantity),
    1
  );

  const periodLabel =
    periods.find((item) => item.value === period)?.label || "";

  const previousLabel = {
    today: "Hôm qua",
    yesterday: "Ngày trước đó",
    "7days": "7 ngày trước",
    month: "Tháng trước",
  }[period];

  const chartDescription =
    period === "today"
      ? "Phân bố doanh thu theo từng giờ trong ngày"
      : `Phân bố doanh thu trong ${periodLabel.toLowerCase()}`;

  if (loading) {
    return (
      <div className="revenue-loading">
        <div className="revenue-spinner" />
        <p>Đang tải dữ liệu kinh doanh...</p>
      </div>
    );
  }

  return (
    <div className="revenue-page">

      {/* HEADER */}

      <div className="revenue-header">
        <div>
          <div className="revenue-eyebrow">
            <span className="eyebrow-dot" />
            BUSINESS ANALYTICS
          </div>

          <h1>Thống kê doanh thu</h1>

          <p>
            Theo dõi và phân tích tình hình kinh doanh của cửa hàng
          </p>

          <div className="revenue-date">
            <span>◷</span>
            {todayLabel}
          </div>
        </div>

        <button
          className="revenue-refresh"
          onClick={fetchRevenue}
          type="button"
        >
          <span className="refresh-icon">↻</span>
          Làm mới dữ liệu
        </button>
      </div>

      {error && (
        <div className="revenue-error">
          <span>⚠</span>
          {error}
          <button onClick={fetchRevenue} type="button">
            Thử lại
          </button>
        </div>
      )}

      {/* TIME FILTER */}

      <section className="revenue-period-filter">
        <div className="period-heading">
          <div>
            <h3>Thời gian thống kê</h3>
            <p>Chọn khoảng thời gian xem báo cáo</p>
          </div>

          <span className="period-current">
            <span />
            {periodLabel}
          </span>
        </div>

        <div className="revenue-period-buttons">
          {periods.map((item, index) => (
            <button
              key={item.value}
              type="button"
              className={
                period === item.value
                  ? "active"
                  : ""
              }
              onClick={() => setPeriod(item.value)}
            >
              <span className="period-button-icon">
                {["◷", "↶", "▦", "▣"][index]}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* KPI CARDS */}

      <div className="revenue-cards">

        <div className="revenue-card revenue-card-main">
          <div className="revenue-card-top">
            <span>Tổng doanh thu</span>
            <span className="revenue-icon">₫</span>
          </div>

          <h2>{formatMoney(data.revenue)}</h2>

          <div className="revenue-card-bottom">
            <span>Doanh thu đã thanh toán</span>
            <span className="revenue-tag">{periodLabel}</span>
          </div>
        </div>

        <div className="revenue-card">
          <div className="revenue-card-top">
            <span>Lợi nhuận tạm tính</span>
            <span className="revenue-icon green">↗</span>
          </div>

          <h2>{formatMoney(data.profit)}</h2>

          <div className="revenue-card-bottom">
            <span>Biên lợi nhuận</span>
            <strong className="revenue-green">
              {margin.toFixed(1)}%
            </strong>
          </div>
        </div>

        <div className="revenue-card">
          <div className="revenue-card-top">
            <span>Đơn hàng thành công</span>
            <span className="revenue-icon blue">▤</span>
          </div>

          <h2>{formatNumber(data.orders)}</h2>

          <div className="revenue-card-bottom">
            <span>Đơn đã thanh toán</span>
            <span className="revenue-tag">Đơn hàng</span>
          </div>
        </div>

        <div className="revenue-card">
          <div className="revenue-card-top">
            <span>Sản phẩm đã bán</span>
            <span className="revenue-icon orange">▦</span>
          </div>

          <h2>{formatNumber(data.quantity)}</h2>

          <div className="revenue-card-bottom">
            <span>Tổng số lượng sản phẩm</span>
            <span className="revenue-tag">Sản phẩm</span>
          </div>
        </div>

      </div>

      {/* CHART + COMPARISON */}

      <div className="revenue-middle">

        <section className="revenue-panel revenue-chart-panel">
          <div className="revenue-panel-header">
            <div>
              <h3>
                {period === "today"
                  ? "Doanh thu theo giờ"
                  : "Doanh thu theo ngày"}
              </h3>

              <p>{chartDescription}</p>
            </div>

            <span className="revenue-chart-label">
              {period === "today" ? "24 GIỜ" : "THEO NGÀY"}
            </span>
          </div>

          <div className="hourly-chart">
            {data.chartData.map((item, index) => {
              const height =
                item.revenue > 0
                  ? Math.max(
                      (item.revenue / maxRevenue) * 150,
                      5
                    )
                  : 3;

              return (
                <div
                  className="hour-bar"
                  key={index}
                  title={`${item.label} - ${formatMoney(item.revenue)}`}
                >
                  <div className="hour-bar-area">
                    <div
                      className={`hour-bar-fill ${
                        item.revenue > 0 ? "has-data" : ""
                      }`}
                      style={{ height: `${height}px` }}
                    />
                  </div>

                  <small>
                    {period === "today"
                      ? index % 2 === 0 ? item.label : ""
                      : period === "month"
                      ? index % 3 === 0 ||
                        index === data.chartData.length - 1
                        ? item.label
                        : ""
                      : item.label}
                  </small>
                </div>
              );
            })}
          </div>
        </section>

        <section className="revenue-panel revenue-compare-panel">
          <div className="revenue-panel-header">
            <div>
              <h3>So sánh doanh thu</h3>
              <p>{periodLabel} và {previousLabel}</p>
            </div>

            <span className="compare-icon">↗</span>
          </div>

          <div className="compare-current">
            <span>Kỳ hiện tại</span>
            <h2>{formatMoney(data.revenue)}</h2>
          </div>

          <div className="compare-divider" />

          <div className="compare-yesterday">
            <span>{previousLabel}</span>
            <strong>
              {formatMoney(data.previousRevenue)}
            </strong>
          </div>

          <div
            className={`compare-result ${
              difference >= 0 ? "positive" : "negative"
            }`}
          >
            <strong>
              {percent === null
                ? "Chưa có dữ liệu kỳ trước"
                : `${difference >= 0 ? "↑ Tăng" : "↓ Giảm"} ${Math.abs(percent).toFixed(1)}%`}
            </strong>

            {percent !== null && (
              <span>
                {difference >= 0 ? "+" : ""}
                {formatMoney(difference)}
              </span>
            )}
          </div>
        </section>

      </div>

      {/* TOP PRODUCTS */}

      <section className="revenue-panel revenue-products">
        <div className="revenue-panel-header">
          <div>
            <h3>Top 10 sản phẩm bán chạy</h3>
            <p>
              Thứ hạng theo số lượng bán trong {periodLabel.toLowerCase()}
            </p>
          </div>

          <span className="revenue-chart-label">
            TOP 10 SKU
          </span>
        </div>

        {data.topProducts.length > 0 ? (
          <div className="revenue-table-wrap">
            <table className="revenue-table">
              <thead>
                <tr>
                  <th>Hạng</th>
                  <th>Mã SKU</th>
                  <th>Tên sản phẩm</th>
                  <th>Số lượng</th>
                  <th>Tỷ trọng</th>
                  <th>Doanh thu</th>
                </tr>
              </thead>

              <tbody>
                {data.topProducts.map((item, index) => (
                  <tr key={item.sku}>
                    <td>
                      <span
                        className={`product-rank rank-${index + 1}`}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </td>

                    <td>
                      <strong className="product-sku">
                        {item.sku}
                      </strong>
                    </td>

                    <td className="product-name">
                      {item.name}
                    </td>

                    <td>
                      <strong>
                        {formatNumber(item.quantity)}
                      </strong>
                    </td>

                    <td>
                      <div className="product-progress">
                        <div
                          className="product-progress-fill"
                          style={{
                            width: `${
                              (item.quantity /
                                maxProductQuantity) * 100
                            }%`,
                          }}
                        />
                      </div>
                    </td>

                    <td className="product-revenue">
                      {formatMoney(item.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="revenue-empty">
            <span>▧</span>
            <strong>Chưa có sản phẩm bán trong kỳ này</strong>
            <p>
              Dữ liệu sẽ tự động xuất hiện khi có đơn hàng.
            </p>
          </div>
        )}
      </section>

      {/* FOOTER */}

      <div className="revenue-footer">
        <span>TT</span> STATIONERY
        <small>BUSINESS MANAGEMENT</small>
      </div>

    </div>
  );
}

export default Revenue;
