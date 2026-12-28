
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import "./Purchase.css";

const money = (value) =>
  Number(value || 0).toLocaleString("vi-VN") + " đ";

function Purchase() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [note, setNote] = useState("");
  const [activeOrder, setActiveOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const total = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + Number(item.quantity) * Number(item.unit_cost),
        0
      ),
    [items]
  );

  useEffect(() => {
    loadOrders();
    loadProducts();
  }, []);

  async function loadOrders() {
    const { data, error } = await supabase
      .from("purchase_orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
      return;
    }

    setOrders(data || []);
  }

  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("id, sku, name, cost_price, stock_quantity")
      .eq("is_active", true)
      .order("name");

    if (error) {
      setError(error.message);
      return;
    }

    setProducts(data || []);
  }

  function createNewOrder() {
    setActiveOrder(null);
    setItems([]);
    setSupplier("");
    setNote("");
    setSearch("");
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setError("");
  }

  function addProduct(product) {
    const existing = items.find(
      (item) => item.product_id === product.id
    );

    if (existing) {
      setItems(
        items.map((item) =>
          item.product_id === product.id
            ? { ...item, quantity: Number(item.quantity) + 1 }
            : item
        )
      );
    } else {
      setItems([
        ...items,
        {
          product_id: product.id,
          sku: product.sku,
          product_name: product.name,
          quantity: 1,
          unit_cost: Number(product.cost_price || 0),
        },
      ]);
    }

    setSearch("");
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  function removeItem(index) {
    setItems((current) => current.filter((_, i) => i !== index));
  }

  async function saveOrder() {
    setError("");

    if (!items.length) {
      setError("Vui lòng thêm ít nhất một sản phẩm.");
      return;
    }

    if (
      items.some(
        (item) =>
          !Number.isInteger(Number(item.quantity)) ||
          Number(item.quantity) <= 0 ||
          !Number.isFinite(Number(item.unit_cost)) ||
          Number(item.unit_cost) < 0
      )
    ) {
      setError("Số lượng hoặc giá nhập không hợp lệ.");
      return;
    }

    setLoading(true);

    try {
      const orderCode =
        "PN" +
        new Date().toISOString().replace(/\D/g, "").slice(0, 14);

      const { data: order, error: orderError } = await supabase
        .from("purchase_orders")
        .insert({
          order_code: orderCode,
          supplier_name: supplier || null,
          purchase_date: purchaseDate,
          note: note || null,
          total_amount: total,
          status: "draft",
        })
        .select()
        .single();

      if (orderError) throw orderError;

      const rows = items.map((item) => ({
        purchase_order_id: order.id,
        product_id: item.product_id,
        sku: item.sku,
        product_name: item.product_name,
        quantity: Number(item.quantity),
        unit_cost: Number(item.unit_cost),
      }));

      const { error: itemError } = await supabase
        .from("purchase_order_items")
        .insert(rows);

      if (itemError) {
        await supabase
          .from("purchase_orders")
          .delete()
          .eq("id", order.id);

        throw itemError;
      }

      alert("Đã lưu phiếu nhập nháp!");

      setActiveOrder(order);
      await loadOrders();
    } catch (err) {
      setError(err.message || "Không thể lưu phiếu nhập.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmOrder() {
    if (!activeOrder) return;

    if (
      !window.confirm(
        "Xác nhận phiếu nhập? Tồn kho và giá vốn sẽ được cập nhật."
      )
    ) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.rpc(
        "confirm_purchase_order",
        { p_order_id: activeOrder.id }
      );

      if (error) throw error;

      alert("Xác nhận nhập kho thành công!");

      setActiveOrder(null);
      setItems([]);
      await loadOrders();
      await loadProducts();
    } catch (err) {
      setError(err.message || "Xác nhận thất bại.");
    } finally {
      setLoading(false);
    }
  }

  async function openOrder(order) {
    setActiveOrder(order);
    setError("");

    const { data, error } = await supabase
      .from("purchase_order_items")
      .select("*")
      .eq("purchase_order_id", order.id);

    if (error) {
      setError(error.message);
      return;
    }

    setItems(
      (data || []).map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        unit_cost: Number(item.unit_cost),
      }))
    );

    setSupplier(order.supplier_name || "");
    setNote(order.note || "");
    setPurchaseDate(order.purchase_date);
  }

  const filteredProducts = products.filter((product) => {
    const keyword = search.toLowerCase().trim();

    return (
      keyword &&
      (product.sku.toLowerCase().includes(keyword) ||
        product.name.toLowerCase().includes(keyword))
    );
  });

  const isReadOnly =
    activeOrder && activeOrder.status !== "draft";

  return (
    <div className="purchase-page">
      <div className="purchase-header">
        <div>
          <h2>Quản lý nhập hàng</h2>
          <p>Quản lý phiếu nhập và giá vốn sản phẩm</p>
        </div>

        <button onClick={createNewOrder}>
          + Tạo phiếu nhập
        </button>
      </div>

      {error && <div className="purchase-error">{error}</div>}

      <div className="purchase-layout">
        <section className="purchase-list">
          <h3>Danh sách phiếu nhập</h3>

          {orders.map((order) => (
            <div
              className="purchase-order-card"
              key={order.id}
              onClick={() => openOrder(order)}
            >
              <strong>{order.order_code}</strong>
              <span>{order.supplier_name || "Chưa có nhà cung cấp"}</span>
              <span>{money(order.total_amount)}</span>
              <small>
                {order.status === "confirmed"
                  ? "Đã xác nhận"
                  : order.status === "cancelled"
                  ? "Đã hủy"
                  : "Bản nháp"}
              </small>
            </div>
          ))}

          {orders.length === 0 && <p>Chưa có phiếu nhập nào.</p>}
        </section>

        <section className="purchase-form">
          <h3>
            {activeOrder
              ? `Phiếu nhập ${activeOrder.order_code}`
              : "Phiếu nhập mới"}
          </h3>

          <div className="purchase-fields">
            <label>
              Nhà cung cấp
              <input
                value={supplier}
                disabled={Boolean(isReadOnly)}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Tên nhà cung cấp"
              />
            </label>

            <label>
              Ngày nhập
              <input
                type="date"
                value={purchaseDate}
                disabled={Boolean(isReadOnly)}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </label>
          </div>

          {!isReadOnly && (
            <div className="purchase-search">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm SKU hoặc tên sản phẩm..."
              />

              {search && (
                <div className="purchase-search-results">
                  {filteredProducts.map((product) => (
                    <button
                      key={product.id}
                      onClick={() => addProduct(product)}
                    >
                      <strong>{product.sku}</strong>
                      <span>{product.name}</span>
                    </button>
                  ))}

                  {filteredProducts.length === 0 && (
                    <p>Không tìm thấy SKU phù hợp.</p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="purchase-table-wrapper">
            <table className="purchase-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Sản phẩm</th>
                  <th>Số lượng</th>
                  <th>Giá nhập</th>
                  <th>Thành tiền</th>
                  {!isReadOnly && <th></th>}
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr key={item.id || item.product_id}>
                    <td>{item.sku}</td>
                    <td>{item.product_name}</td>
                    <td>
                      <input
                        type="number"
                        min="1"
                        disabled={Boolean(isReadOnly)}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(index, "quantity", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        disabled={Boolean(isReadOnly)}
                        value={item.unit_cost}
                        onChange={(e) =>
                          updateItem(index, "unit_cost", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      {money(
                        Number(item.quantity) * Number(item.unit_cost)
                      )}
                    </td>
                    {!isReadOnly && (
                      <td>
                        <button onClick={() => removeItem(index)}>
                          Xóa
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <label className="purchase-note">
            Ghi chú
            <textarea
              value={note}
              disabled={Boolean(isReadOnly)}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú phiếu nhập..."
            />
          </label>

          <div className="purchase-total">
            <span>Tổng tiền nhập</span>
            <strong>{money(total)}</strong>
          </div>

          {!activeOrder && (
            <button
              className="purchase-save"
              onClick={saveOrder}
              disabled={loading}
            >
              {loading ? "Đang lưu..." : "Lưu phiếu nhập nháp"}
            </button>
          )}

          {activeOrder?.status === "draft" && (
            <button
              className="purchase-save"
              onClick={confirmOrder}
              disabled={loading}
            >
              {loading ? "Đang xử lý..." : "Xác nhận nhập kho"}
            </button>
          )}

          {activeOrder?.status === "confirmed" && (
            <div className="purchase-success">
              Phiếu nhập đã được xác nhận.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Purchase;
