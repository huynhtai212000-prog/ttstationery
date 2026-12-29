
    import { useEffect, useMemo, useState } from "react";
    import { supabase } from "./supabase";

    export default function Sales({ onBack, onSaleCompleted }) {
    const [products, setProducts] = useState([]);
    const [cart, setCart] = useState([]);
    const [search, setSearch] = useState("");
    const [customerName, setCustomerName] = useState("");
    const [customerPhone, setCustomerPhone] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("Tiền mặt");
    const [note, setNote] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [createdOrderCode, setCreatedOrderCode] = useState("");

    useEffect(() => {
        fetchProducts();
    }, []);

    async function fetchProducts() {
        setLoading(true);
        setError("");

        const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name");

        if (error) {
        setError("Không thể tải sản phẩm: " + error.message);
        } else {
        setProducts(data || []);
        }

        setLoading(false);
    }

    const filteredProducts = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        if (!keyword) return products;

        return products.filter((product) =>
        `${product.name || ""} ${product.sku || ""}`
            .toLowerCase()
            .includes(keyword)
        );
    }, [products, search]);

    const totalQuantity = cart.reduce(
        (sum, item) => sum + item.quantity,
        0
    );

    const totalAmount = cart.reduce(
        (sum, item) => sum + item.quantity * item.selling_price,
        0
    );

    function formatMoney(value) {
        return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
        }).format(value || 0);
    }

    function addToCart(product) {
        setMessage("");
        setError("");

        if (Number(product.stock_quantity) <= 0) {
        setError("Sản phẩm đã hết hàng.");
        return;
        }

        setCart((current) => {
        const existing = current.find(
            (item) => item.id === product.id
        );

        if (existing) {
            if (existing.quantity >= Number(product.stock_quantity)) {
            setError("Số lượng vượt quá tồn kho.");
            return current;
            }

            return current.map((item) =>
            item.id === product.id
                ? { ...item, quantity: item.quantity + 1 }
                : item
            );
        }

        return [
            ...current,
            {
            id: product.id,
            sku: product.sku,
            name: product.name,
            selling_price: Number(product.selling_price) || 0,
            stock_quantity: Number(product.stock_quantity) || 0,
            quantity: 1,
            },
        ];
        });
    }

    function updateQuantity(productId, value) {
        const quantity = Number(value);

        if (!Number.isInteger(quantity) || quantity < 1) return;

        setCart((current) =>
        current.map((item) => {
            if (item.id !== productId) return item;

            return {
            ...item,
            quantity: Math.min(quantity, item.stock_quantity),
            };
        })
        );
    }

    function removeFromCart(productId) {
        setCart((current) =>
        current.filter((item) => item.id !== productId)
        );
    }

    async function createOrder() {
        setMessage("");
        setError("");

        if (cart.length === 0) {
        setError("Vui lòng chọn ít nhất một sản phẩm.");
        return;
        }

        if (!customerName.trim()) {
        setError("Vui lòng nhập tên khách hàng.");
        return;
        }

        for (const item of cart) {
        if (item.quantity > item.stock_quantity) {
            setError(`Sản phẩm ${item.name} không đủ tồn kho.`);
            return;
        }
        }

        setSaving(true);

        try {
        const items = cart.map((item) => ({
            product_id: item.id,
            quantity: item.quantity,
            unit_price: item.selling_price,
        }));

        const { data: saleId, error: saleError } = await supabase.rpc(
  "create_sale",
  {
    p_customer_name: customerName.trim(),
    p_customer_phone: customerPhone.trim() || null,
    p_payment_method:
      paymentMethod === "Tiền mặt" ? "cash" : "transfer",
    p_note: note.trim() || null,
    p_items: items,
  }
);

if (saleError) throw saleError;

// Lấy mã đơn vừa tạo từ Supabase
const { data: sale, error: lookupError } = await supabase
  .from("sales")
  .select("order_code")
  .eq("id", saleId)
  .single();

if (lookupError) {
  console.error("Không lấy được mã đơn:", lookupError);
  setMessage("Đã tạo đơn hàng thành công!");
  setCreatedOrderCode("");
} else {
  setCreatedOrderCode(sale.order_code);
  setMessage("Đã tạo đơn hàng thành công!");
}

setCart([]);
setCustomerName("");
setCustomerPhone("");
setPaymentMethod("Tiền mặt");
setNote("");

await fetchProducts();

if (onSaleCompleted) onSaleCompleted(saleId);
        } catch (err) {
        setError(
            "Không thể tạo đơn hàng: " +
            (err.message || "Vui lòng thử lại.")
        );
        } finally {
        setSaving(false);
        }
    }

    const styles = {
        page: {
        padding: "24px",
        background: "#f5f6fa",
        minHeight: "100vh",
        color: "#1f2937",
        fontFamily: "Arial, sans-serif",
        },
        header: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
        marginBottom: "24px",
        },
        title: {
        fontSize: "26px",
        fontWeight: "700",
        margin: 0,
        },
        button: {
        border: "none",
        borderRadius: "8px",
        padding: "10px 16px",
        cursor: "pointer",
        fontWeight: "600",
        },
        layout: {
        display: "grid",
        gridTemplateColumns: "minmax(0, 1.5fr) minmax(320px, 1fr)",
        gap: "20px",
        alignItems: "start",
        },
        panel: {
        background: "#fff",
        borderRadius: "12px",
        padding: "20px",
        boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
        minWidth: 0,
        },
        input: {
        width: "100%",
        boxSizing: "border-box",
        padding: "11px 12px",
        border: "1px solid #d1d5db",
        borderRadius: "8px",
        fontSize: "14px",
        marginBottom: "12px",
        },
        productGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
        gap: "12px",
        marginTop: "16px",
        },
        product: {
        border: "1px solid #e5e7eb",
        borderRadius: "10px",
        padding: "14px",
        background: "#fff",
        },
        muted: {
        color: "#6b7280",
        fontSize: "13px",
        },
        table: {
        width: "100%",
        borderCollapse: "collapse",
        fontSize: "13px",
        },
        cell: {
        padding: "10px 6px",
        borderBottom: "1px solid #eee",
        textAlign: "left",
        verticalAlign: "middle",
        },
        total: {
        display: "flex",
        justifyContent: "space-between",
        gap: "12px",
        padding: "14px 0",
        borderTop: "1px solid #eee",
        fontSize: "18px",
        fontWeight: "700",
        },
    };

    return (
        <div style={styles.page}>
        <div style={styles.header}>
            <div>
            <h1 style={styles.title}>Bán hàng</h1>
            <p style={styles.muted}>
                Tạo đơn hàng và cập nhật tồn kho
            </p>
            </div>

            {onBack && (
            <button
                style={{
                ...styles.button,
                background: "#e5e7eb",
                color: "#374151",
                }}
                onClick={onBack}
            >
                Quay lại
            </button>
            )}
        </div>

       {message && (
  <div style={{
    background: "#dcfce7",
    color: "#166534",
    padding: "16px",
    borderRadius: "8px",
    marginBottom: "16px",
  }}>
    <div style={{ fontWeight: "700", marginBottom: "8px" }}>
      {message}
    </div>

    {createdOrderCode && (
      <div>
        Mã đơn hàng:
        <strong style={{
          display: "block",
          fontSize: "22px",
          marginTop: "6px",
          letterSpacing: "1px",
        }}>
          {createdOrderCode}
        </strong>
      </div>
    )}
  </div>
)}

        {error && (
            <div style={{
            background: "#fee2e2",
            color: "#991b1b",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "16px",
            }}>
            {error}
            </div>
        )}

        <div className="sales-layout" style={styles.layout}>
            <section style={styles.panel}>
            <h3>Danh sách sản phẩm</h3>

            <input
                style={styles.input}
                placeholder="Tìm theo tên sản phẩm hoặc SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />

            {loading ? (
                <p>Đang tải sản phẩm...</p>
            ) : filteredProducts.length === 0 ? (
                <p style={styles.muted}>Không tìm thấy sản phẩm.</p>
            ) : (
                <div style={styles.productGrid}>
                {filteredProducts.map((product) => (
                    <div key={product.id} style={styles.product}>
                    <div style={{
                        fontWeight: "700",
                        marginBottom: "8px",
                    }}>
                        {product.name}
                    </div>

                    <div style={styles.muted}>
                        SKU: {product.sku || "Chưa có"}
                    </div>

                    <p style={{
                        color: "#2563eb",
                        fontWeight: "700",
                        margin: "10px 0",
                    }}>
                        {formatMoney(product.selling_price)}
                    </p>

                    <p style={styles.muted}>
                        Tồn kho: {product.stock_quantity}
                    </p>

                    <button
                        style={{
                        ...styles.button,
                        width: "100%",
                        background:
                            Number(product.stock_quantity) > 0
                            ? "#2563eb"
                            : "#9ca3af",
                        color: "#fff",
                        cursor:
                            Number(product.stock_quantity) > 0
                            ? "pointer"
                            : "not-allowed",
                        }}
                        disabled={Number(product.stock_quantity) <= 0}
                        onClick={() => addToCart(product)}
                    >
                        + Thêm vào giỏ
                    </button>
                    </div>
                ))}
                </div>
            )}
            </section>

            <section style={styles.panel}>
            <h3>Giỏ hàng ({totalQuantity} sản phẩm)</h3>

            {cart.length === 0 ? (
                <p style={styles.muted}>
                Chưa có sản phẩm trong giỏ hàng.
                </p>
            ) : (
                <div style={{ overflowX: "auto" }}>
                <table style={styles.table}>
                    <thead>
                    <tr>
                        <th style={styles.cell}>Sản phẩm</th>
                        <th style={styles.cell}>SL</th>
                        <th style={styles.cell}>Thành tiền</th>
                        <th style={styles.cell}></th>
                    </tr>
                    </thead>

                    <tbody>
                    {cart.map((item) => (
                        <tr key={item.id}>
                        <td style={styles.cell}>
                            <strong>{item.name}</strong>
                            <div style={styles.muted}>
                            {formatMoney(item.selling_price)}
                            </div>
                        </td>

                        <td style={styles.cell}>
                            <input
                            type="number"
                            min="1"
                            max={item.stock_quantity}
                            value={item.quantity}
                            onChange={(e) =>
                                updateQuantity(item.id, e.target.value)
                            }
                            style={{
                                width: "55px",
                                padding: "6px",
                                border: "1px solid #ddd",
                                borderRadius: "6px",
                            }}
                            />
                        </td>

                        <td style={styles.cell}>
                            {formatMoney(
                            item.quantity * item.selling_price
                            )}
                        </td>

                        <td style={styles.cell}>
                            <button
                            onClick={() => removeFromCart(item.id)}
                            style={{
                                border: "none",
                                background: "transparent",
                                color: "#dc2626",
                                cursor: "pointer",
                            }}
                            >
                            Xóa
                            </button>
                        </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                </div>
            )}

            <div style={{ marginTop: "20px" }}>
                <h3>Thông tin khách hàng</h3>

                <input
                style={styles.input}
                placeholder="Tên khách hàng *"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                />

                <input
                style={styles.input}
                placeholder="Số điện thoại"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                />

                <select
                style={styles.input}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                >
                <option value="Tiền mặt">Tiền mặt</option>
                <option value="Chuyển khoản">Chuyển khoản</option>
                </select>

                <textarea
                style={{
                    ...styles.input,
                    minHeight: "75px",
                    resize: "vertical",
                }}
                placeholder="Ghi chú đơn hàng..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                />
            </div>

            <div style={styles.total}>
                <span>Tổng thanh toán</span>
                <span style={{ color: "#2563eb" }}>
                {formatMoney(totalAmount)}
                </span>
            </div>

            <button
                style={{
                ...styles.button,
                width: "100%",
                padding: "14px",
                background: saving ? "#9ca3af" : "#16a34a",
                color: "#fff",
                fontSize: "15px",
                cursor: saving ? "not-allowed" : "pointer",
                }}
                disabled={saving || cart.length === 0}
                onClick={createOrder}
            >
                {saving ? "Đang xử lý..." : "XÁC NHẬN THANH TOÁN"}
            </button>
            </section>
        </div>

        <style>{`
    .sales-layout {
        width: 100%;
        min-width: 0;
    }

    .sales-layout > section {
        min-width: 0;
    }

    @media (max-width: 850px) {
        .sales-layout {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) !important;
            gap: 16px !important;
            width: 100%;
        }

        .sales-layout > section {
            width: 100%;
            min-width: 0;
            padding: 14px;
            box-sizing: border-box;
        }

        .sales-layout input,
        .sales-layout select,
        .sales-layout textarea {
            max-width: 100%;
        }

        .sales-layout > section > div {
            min-width: 0;
        }
    }

    @media (max-width: 480px) {
        .sales-layout {
            gap: 12px !important;
        }

        .sales-layout > section {
            padding: 12px;
        }

        .sales-layout h3 {
            font-size: 17px;
        }

        .sales-layout table {
            min-width: 420px;
        }
    }
`}</style>
        </div>
    );
    }
