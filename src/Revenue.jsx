
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./Revenue.css";

function Revenue() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({
    revenue: 0,
    orders: 0,
    profit: 0,
    quantity: 0,
    topProducts: [],
    hourlyRevenue: [],
    yesterdayRevenue: 0,
  });

  const formatMoney = (value) =>
    new Intl.NumberFormat("vi-VN").format(
      Math.round(Number(value) || 0)
    ) + "đ";

  const formatNumber = (value) =>
    new Intl.NumberFormat("vi-VN").format(value || 0);

  const todayLabel = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  useEffect(() => {
    fetchRevenue();
  }, []);

  const fetchRevenue = async () => {
    setLoading(true);
    setError("");

    try {
      const now = new Date();

      const startToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      );

      const startTomorrow = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1
      );

      const startYesterday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 1
      );

      const { data: sales, error: salesError } = await supabase
        .from("sales")
        .select(
          "id, total_amount, subtotal, discount, created_at"
        )
        .eq("payment_status", "paid")
        .gte("created_at", startYesterday.toISOString())
        .lt("created_at", startTomorrow.toISOString());

      if (salesError) throw salesError;

      const todaySales = (sales || []).filter(
        (s) => new Date(s.created_at) >= startToday
      );

      const yesterdaySales = (sales || []).filter(
        (s) => new Date(s.created_at) < startToday
      );

      const saleIds = (sales || []).map((s) => s.id);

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

      const todayIds = new Set(
        todaySales.map((s) => s.id)
      );

      const todayItems = items.filter((item) =>
        todayIds.has(item.sale_id)
      );

      const salesMap = new Map(
        todaySales.map((sale) => [sale.id, sale])
      );

      const revenue = todaySales.reduce(
        (sum, sale) =>
          sum + Number(sale.total_amount || 0),
        0
      );

      const yesterdayRevenue = yesterdaySales.reduce(
        (sum, sale) =>
          sum + Number(sale.total_amount || 0),
        0
      );

      // Phân bổ giảm giá đơn hàng theo tỷ trọng
      // doanh thu từng sản phẩm để tính lợi nhuận.

      const productMap = {};

      let profit = 0;
      let quantity = 0;

      todayItems.forEach((item) => {
        const sale = salesMap.get(item.sale_id);
        if (!sale) return;

        const lineTotal = Number(item.line_total || 0);
        const cost = Number(item.cost_price || 0);
        const qty = Number(item.quantity || 0);
        const subtotal = Number(sale.subtotal || 0);
        const totalAmount = Number(sale.total_amount || 0);

        const revenueRatio =
          subtotal > 0 ? totalAmount / subtotal : 1;

        const netLineRevenue = lineTotal * revenueRatio;
        const itemProfit = netLineRevenue - cost * qty;

        profit += itemProfit;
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
        productMap[item.sku].revenue += netLineRevenue;
      });

      const topProducts = Object.values(productMap)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10);

      const hourlyRevenue = Array.from(
        { length: 24 },
        (_, hour) => ({
          hour,
          revenue: 0,
        })
      );

      todaySales.forEach((sale) => {
        const hour = new Date(sale.created_at).getHours();

        hourlyRevenue[hour].revenue += Number(
          sale.total_amount || 0
        );
      });

      setData({
        revenue,
        orders: todaySales.length,
        profit,
        quantity,
        topProducts,
        hourlyRevenue,
        yesterdayRevenue,
      });
    } catch (err) {
      console.error("Lỗi thống kê doanh thu:", err);
      setError(err.message || "Không thể tải dữ liệu thống kê.");
    } finally {
      setLoading(false);
    }
  };

  const difference = data.revenue - data.yesterdayRevenue;

  const percent = data.yesterdayRevenue
    ? (difference / data.yesterdayRevenue) * 100
    : null;

  const margin = data.revenue
    ? (data.profit / data.revenue) * 100
    : 0;

  const maxRevenue = Math.max(
    ...data.hourlyRevenue.map((item) => item.revenue),
    1
  );

  const maxProductQuantity = Math.max(
    ...data.topProducts.map((item) => item.quantity),
    1
  );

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
            BUSINESS ANALYTICS
          </div>

          <h1>Thống kê doanh thu</h1>

          <p>
            Theo dõi tình hình kinh doanh của cửa hàng
          </p>

          <div className="revenue-date">
            📅 {todayLabel}
          </div>
        </div>

        <button
          className="revenue-refresh"
          onClick={fetchRevenue}
        >
          ↻ <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {error && (
        <div className="revenue-error">
          ⚠️ {error}
        </div>
      )}

      {/* KPI CARDS */}

      <div className="revenue-cards">

        <div className="revenue-card revenue-card-main">
          <div className="revenue-card-top">
            <span>Tổng doanh thu hôm nay</span>
            <span className="revenue-icon">₫</span>
          </div>

          <h2>{formatMoney(data.revenue)}</h2>

          <div className="revenue-card-bottom">
            <span>Doanh thu đã thanh toán</span>
            <span className="revenue-tag">Hôm nay</span>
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
            <span className="revenue-tag">SKU</span>
          </div>
        </div>

      </div>

      {/* CHART + COMPARISON */}

      <div className="revenue-middle">

        <section className="revenue-panel revenue-chart-panel">
          <div className="revenue-panel-header">
            <div>
              <h3>Doanh thu theo giờ</h3>
              <p>Phân bố doanh thu trong ngày</p>
            </div>

            <span className="revenue-chart-label">
              24 GIỜ
            </span>
          </div>

          <div className="hourly-chart">
            {data.hourlyRevenue.map((item) => {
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
                  key={item.hour}
                  title={`${item.hour}:00 - ${formatMoney(item.revenue)}`}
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
                    {item.hour % 2 === 0
                      ? `${String(item.hour).padStart(2, "0")}h`
                      : ""}
                  </small>
                </div>
              );
            })}
          </div>

          <div className="revenue-chart-footer">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:00</span>
          </div>
        </section>

        <section className="revenue-panel revenue-compare-panel">
          <div className="revenue-panel-header">
            <div>
              <h3>So sánh doanh thu</h3>
              <p>Hôm nay và hôm qua</p>
            </div>

            <span className="compare-icon">↗</span>
          </div>

          <div className="compare-current">
            <span>Hôm nay</span>
            <h2>{formatMoney(data.revenue)}</h2>
          </div>

          <div className="compare-divider" />

          <div className="compare-yesterday">
            <span>Hôm qua</span>
            <strong>
              {formatMoney(data.yesterdayRevenue)}
            </strong>
          </div>

          <div
            className={`compare-result ${
              difference >= 0 ? "positive" : "negative"
            }`}
          >
            <strong>
              {percent === null
                ? "Chưa có dữ liệu hôm qua"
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
            <p>Thứ hạng theo số lượng bán trong ngày</p>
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
                                maxProductQuantity) *
                              100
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
            <span>📦</span>
            <strong>Chưa có sản phẩm bán hôm nay</strong>
            <p>Dữ liệu sẽ tự động xuất hiện khi có đơn hàng.</p>
          </div>
        )}
      </section>

      <div className="revenue-footer">
        TT STATIONERY · BUSINESS MANAGEMENT
      </div>

    </div>
  );
}

export default Revenue;
