
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchCustomers = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("sales")
      .select("customer_name, total_amount, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      alert("Lỗi tải khách hàng: " + error.message);
      setLoading(false);
      return;
    }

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
      grouped[name].totalSpent += Number(sale.total_amount || 0);
    });

    setCustomers(Object.values(grouped));
    setLoading(false);
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const filteredCustomers = customers.filter((customer) =>
    customer.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="customers-page">
      <h2>Quản lý khách hàng</h2>

      <input
        type="text"
        placeholder="Tìm kiếm khách hàng..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading ? (
        <p>Đang tải dữ liệu...</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Số đơn hàng</th>
              <th>Tổng chi tiêu</th>
              <th>Mua gần nhất</th>
            </tr>
          </thead>

          <tbody>
            {filteredCustomers.map((customer) => (
              <tr key={customer.name}>
                <td>{customer.name}</td>
                <td>{customer.totalOrders}</td>
                <td>
                  {customer.totalSpent.toLocaleString("vi-VN")} đ
                </td>
                <td>
                  {new Date(customer.lastPurchase).toLocaleDateString("vi-VN")}
                </td>
              </tr>
            ))}

            {filteredCustomers.length === 0 && (
              <tr>
                <td colSpan="4">Chưa tìm thấy khách hàng.</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default Customers;
