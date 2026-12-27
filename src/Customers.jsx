
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

function Customers() {
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [error, setError] = useState("");

  const money = (value) =>
    Number(value || 0).toLocaleString("vi-VN") + " ₫";

  const formatDate = (value) => {
    if (!value) return "-";
    return new Date(value).toLocaleDateString("vi-VN");
  };

  const fetchCustomers = async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("sales")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError("Không thể tải khách hàng: " + error.message);
      setLoading(false);
      return;
    }

    setSales(data || []);

    const grouped = {};

    (data || []).forEach((sale) => {
      const name = sale.customer_name?.trim() || "Khách lẻ";

      if (!grouped[name]) {
        grouped[name] = {
          name,
          totalOrders: 0,
          totalSpent: 0,
          lastPurchase: sale.created_at,
        };
      }

      grouped[name].totalOrders += 1;
      grouped[name].totalSpent += Number(
        sale.total_amount || 0
      );
    });

    setCustomers(Object.values(grouped));
    setLoading(false);
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const filteredCustomers = customers.filter((customer) =>
    customer.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  const totalRevenue = customers.reduce(
    (sum, customer) => sum + customer.totalSpent,
    0
  );

  const totalOrders = customers.reduce(
    (sum, customer) => sum + customer.totalOrders,
    0
  );

  const customerSales = selectedCustomer
    ? sales.filter(
        (sale) =>
          (sale.customer_name?.trim() || "Khách lẻ") ===
          selectedCustomer.name
      )
    : [];

  return (
    <div className="content-card">
      <div className="section-header">
        <div>
          <h2>Quản lý khách hàng</h2>
          <p>Theo dõi khách hàng và lịch sử mua hàng</p>
        </div>

        <button className="cancel-btn" onClick={fetchCustomers}>
          ↻ Làm mới
        </button>
      </div>

      {error && (
        <div style={{ color: "#b91c1c", padding: 12 }}>
          {error}
        </div>
      )}

      <div className="stats">
        <div className="stat-card">
          <span>👥 Tổng khách hàng</span>
          <h2>{loading ? "..." : customers.length}</h2>
          <small>Khách hàng có đơn mua</small>
        </div>

        <div className="stat-card">
          <span>🛒 Tổng đơn hàng</span>
          <h2>{loading ? "..." : totalOrders}</h2>
          <small>Tổng số giao dịch</small>
        </div>

        <div className="stat-card">
          <span>💰 Tổng doanh thu</span>
          <h2>{loading ? "..." : money(totalRevenue)}</h2>
          <small>Tổng giá trị đơn hàng</small>
        </div>
      </div>

      <div style={{ margin: "20px 0" }}>
        <input
          className="search"
          type="text"
          placeholder="🔍 Tìm kiếm khách hàng..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {selectedCustomer && (
        <div className="content-card" style={{ marginBottom: 20 }}>
          <div className="section-header">
            <div>
              <h2>{selectedCustomer.name}</h2>
              <p>Chi tiết lịch sử mua hàng</p>
            </div>

            <button
              className="cancel-btn"
              onClick={() => setSelectedCustomer(null)}
            >
              Đóng chi tiết
            </button>
          </div>

          <p>
            Tổng đơn hàng: <strong>{selectedCustomer.totalOrders}</strong>
          </p>

          <p>
            Tổng chi tiêu: <strong>{money(selectedCustomer.totalSpent)}</strong>
          </p>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày mua</th>
                  <th>Mã đơn hàng</th>
                  <th>Giá trị đơn</th>
                </tr>
              </thead>

              <tbody>
                {customerSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{formatDate(sale.created_at)}</td>
                    <td>{sale.order_code || sale.id || "-"}</td>
                    <td>{money(sale.total_amount)}</td>
                  </tr>
                ))}

                {customerSales.length === 0 && (
                  <tr>
                    <td colSpan="3">Không có lịch sử mua hàng.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loading ? (
        <p>Đang tải dữ liệu khách hàng...</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STT</th>
                <th>Khách hàng</th>
                <th>Số đơn hàng</th>
                <th>Tổng chi tiêu</th>
                <th>Mua gần nhất</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {filteredCustomers.map((customer, index) => (
                <tr key={customer.name}>
                  <td>{index + 1}</td>
                  <td><strong>{customer.name}</strong></td>
                  <td>{customer.totalOrders}</td>
                  <td>{money(customer.totalSpent)}</td>
                  <td>{formatDate(customer.lastPurchase)}</td>
                  <td>
                    <button
                      className="cancel-btn"
                      onClick={() => setSelectedCustomer(customer)}
                    >
                      Xem chi tiết
                    </button>
                  </td>
                </tr>
              ))}

              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan="6" className="empty">
                    Chưa tìm thấy khách hàng.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default Customers;
