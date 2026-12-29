
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";
import Sales from "./Sales";
import Customers from "./Customers";
import Purchase from "./Purchase";
import Revenue from "./Revenue";

const emptyProduct = {
  sku: "",
  name: "",
  category_id: "",
  description: "",
  cost_price: "",
  selling_price: "",
  stock_quantity: "",
  min_stock: "10",
  image_url: "",
};

function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [activePage, setActivePage] = useState("Tổng quan");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showInactive, setShowInactive] = useState(false);

  // Bộ lọc danh mục riêng cho Admin và khách hàng
  const [adminCategory, setAdminCategory] = useState("all");
  const [publicCategory, setPublicCategory] = useState("all");
  const [publicSearch, setPublicSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [productForm, setProductForm] = useState(emptyProduct);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingProductId, setUploadingProductId] = useState(null);
  // Đóng modal bằng phím ESC
useEffect(() => {
  const handleEsc = (event) => {
    if (event.key === "Escape") {
      setShowForm(false);
      setEditingProduct(null);
    }
  };

  window.addEventListener("keydown", handleEsc);

  return () => {
    window.removeEventListener("keydown", handleEsc);
  };
}, []);

  const money = (value) =>
    new Intl.NumberFormat("vi-VN").format(Number(value) || 0) + " ₫";

  const getCategoryName = (categoryId) => {
    return categories.find((c) => c.id === categoryId)?.name
      || "Chưa phân loại";
  };

  // ==============================
  // TẢI SẢN PHẨM
  // ==============================

  const loadProducts = async (
    admin = false,
    includeInactive = showInactive
  ) => {
    setLoading(true);
    setError("");

    let query = supabase
      .from("products")
      .select("*")
      .order("name", { ascending: true });

    if (!admin || !includeInactive) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;

    if (error) {
      setError("Không thể tải sản phẩm: " + error.message);
    } else {
      setProducts(data || []);
    }

    setLoading(false);
  };

  // ==============================
  // TẢI DANH MỤC
  // ==============================

  const loadCategories = async () => {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .order("name", { ascending: true });

    if (error) {
      setError("Không thể tải danh mục: " + error.message);
    } else {
      setCategories(data || []);
    }
  };

  // ==============================
  // THEO DÕI ĐĂNG NHẬP
  // ==============================

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setLoginError(error.message);

      setSession(data?.session || null);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  
  // ==============================
  // KIỂM TRA QUYỀN ADMIN
  // ==============================

  useEffect(() => {
    if (!authReady) return;

    let cancelled = false;

    const checkAdmin = async () => {
      setCheckingAdmin(true);
      setIsAdmin(false);
      setError("");

      try {
        // Chưa đăng nhập: hiển thị website khách hàng
        if (!session?.user) {
          if (!cancelled) {
            setIsAdmin(false);
            setActivePage("Tổng quan");
          }

          await loadCategories();
          await loadProducts(false);
          return;
        }

        // Kiểm tra tài khoản có quyền quản trị
        const { data, error } = await supabase
          .from("store_admins")
          .select("user_id")
          .eq("user_id", session.user.id)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          setError("Lỗi kiểm tra quyền Admin: " + error.message);
          return;
        }

        // Không có quyền Admin
        if (!data) {
          await supabase.auth.signOut();

          if (!cancelled) {
            setSession(null);
            setIsAdmin(false);
            setLoginError(
              "Tài khoản chưa được cấp quyền quản trị."
            );
          }

          return;
        }

        // Đã xác nhận quyền Admin
        if (!cancelled) {
          setIsAdmin(true);
          setActivePage("Tổng quan");
          setLoginError("");
        }

        await loadCategories();

        if (!cancelled) {
          await loadProducts(true);
        }

      } catch (err) {
        if (!cancelled) {
          setError("Có lỗi khi kiểm tra tài khoản: " + err.message);
        }
      } finally {
        if (!cancelled) {
          setCheckingAdmin(false);
        }
      }
    };

    checkAdmin();

    return () => {
      cancelled = true;
    };
  }, [session, authReady]);


  // ==============================
  // ĐĂNG NHẬP
  // ==============================

  const handleLogin = async (e) => {
    e.preventDefault();

    setLoginLoading(true);
    setLoginError("");

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setLoginError("Đăng nhập thất bại: " + error.message);
    }

    setPassword("");
    setLoginLoading(false);
  };

  // ==============================
  // ĐĂNG XUẤT
  // ==============================

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      return;
    }

    setIsAdmin(false);
    setSession(null);
    setActivePage("Tổng quan");
    setShowForm(false);
    setEditingProduct(null);
    setLoginError("");
    setEmail("");
    setPassword("");
    setSearch("");
    setAdminCategory("all");
  };

  // ==============================
  // MỞ FORM THÊM SẢN PHẨM
  // ==============================

  const openAddForm = () => {
    setProductForm({
      ...emptyProduct,
      category_id: categories[0]?.id || "",
    });
    setImageFile(null);
    setImagePreview("");

    setEditingProduct(null);
    setShowForm(true);
     };

  // ==============================
  // MỞ FORM SỬA SẢN PHẨM
  // ==============================

  const openEditForm = (product) => {
    setImageFile(null);
    setImagePreview(product.image_url || "");
    setEditingProduct(product);

    setProductForm({
      sku: product.sku || "",
      name: product.name || "",
      category_id: product.category_id || "",
      description: product.description || "",
      cost_price: String(product.cost_price ?? ""),
      selling_price: String(product.selling_price ?? ""),
      stock_quantity: String(product.stock_quantity ?? ""),
      min_stock: String(product.min_stock ?? 10),
      image_url: product.image_url || "",
    });

    setShowForm(true);
  };

  // ==============================
  // LƯU SẢN PHẨM
  // ==============================
const handleImageChange = (e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Vui lòng chọn file hình ảnh.");
    e.target.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Ảnh không được vượt quá 5MB.");
    e.target.value = "";
    return;
  }

  setImageFile(file);
  setImagePreview(URL.createObjectURL(file));
};
      // ==============================
// CẬP NHẬT ẢNH NHANH SẢN PHẨM CŨ
// ==============================

const handleQuickImageUpload = async (product, e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Vui lòng chọn file hình ảnh.");
    e.target.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Ảnh không được vượt quá 5MB.");
    e.target.value = "";
    return;
  }

  setUploadingProductId(product.id);
  setError("");

  try {
    const extension =
      file.name.split(".").pop()?.toLowerCase() || "jpg";

    const filePath =
      `products/${crypto.randomUUID()}.${extension}`;

    // Upload ảnh lên Supabase
    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicData } = supabase.storage
      .from("product-images")
      .getPublicUrl(filePath);

    const newImageUrl = publicData.publicUrl;

    // Chỉ cập nhật ảnh của sản phẩm được chọn
    const { error: updateError } = await supabase
      .from("products")
      .update({
        image_url: newImageUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", product.id);

    if (updateError) {
      throw updateError;
    }

    // Cập nhật giao diện ngay lập tức
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id
          ? { ...p, image_url: newImageUrl }
          : p
      )
    );

    alert(`Đã cập nhật ảnh cho "${product.name}" thành công!`);

  } catch (err) {
    setError("Không thể cập nhật ảnh: " + err.message);
  } finally {
    setUploadingProductId(null);
    e.target.value = "";
  }
};


  const saveProduct = async (e) => {
    e.preventDefault();

    if (!isAdmin || saving) return;

    if (!productForm.name.trim()) {
      alert("Vui lòng nhập tên sản phẩm.");
      return;
    }

    if (
      productForm.cost_price === "" ||
      productForm.selling_price === "" ||
      productForm.stock_quantity === ""
    ) {
      alert("Vui lòng nhập đầy đủ giá và số lượng tồn kho.");
      return;
    }

    const cost = Number(productForm.cost_price);
    const selling = Number(productForm.selling_price);
    const stock = Number(productForm.stock_quantity);
    const minimum = Number(productForm.min_stock);

    if (
      !Number.isFinite(cost) ||
      !Number.isFinite(selling) ||
      !Number.isInteger(stock) ||
      !Number.isInteger(minimum) ||
      cost < 0 ||
      selling < 0 ||
      stock < 0 ||
      minimum < 0
    ) {
      alert("Giá và số lượng phải là số hợp lệ, không được âm.");
      return;
    }

    setSaving(true);
setError("");

let finalImageUrl = productForm.image_url.trim();

if (imageFile) {
  setUploadingImage(true);

  const extension =
    imageFile.name.split(".").pop()?.toLowerCase() || "jpg";

  const filePath =
    `products/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from("product-images")
    .upload(filePath, imageFile, {
      cacheControl: "3600",
      upsert: false,
      contentType: imageFile.type
    });

  setUploadingImage(false);

  if (uploadError) {
    setError("Không thể tải ảnh lên: " + uploadError.message);
    setSaving(false);
    return;
  }

  const { data: publicData } = supabase.storage
    .from("product-images")
    .getPublicUrl(filePath);

  finalImageUrl = publicData.publicUrl;
}

    const productData = {
      sku: productForm.sku.trim() || "TT" + Date.now(),
      name: productForm.name.trim(),
      category_id: productForm.category_id || null,
      description: productForm.description.trim() || null,
      cost_price: cost,
      selling_price: selling,
      stock_quantity: stock,
      min_stock: minimum,
      image_url: finalImageUrl || null,
      updated_at: new Date().toISOString(),
    };

    const isEditing = Boolean(editingProduct);

    let result;

    if (isEditing) {
      result = await supabase
        .from("products")
        .update(productData)
        .eq("id", editingProduct.id)
        .select();
    } else {
      result = await supabase
        .from("products")
        .insert([{
          id: crypto.randomUUID(),
          ...productData,
          is_active: true,
        }])
        .select();
    }

    if (result.error) {
      setError("Không thể lưu sản phẩm: " + result.error.message);
      setSaving(false);
      return;
    }

    setShowForm(false);
    setEditingProduct(null);
    setProductForm(emptyProduct);
    setImageFile(null);
    setImagePreview("");
    await loadProducts(true);

    setSaving(false);

    alert(
      isEditing
        ? "Đã cập nhật sản phẩm thành công!"
        : "Đã thêm sản phẩm thành công!"
    );
  };

  // ==============================
  // NGỪNG KINH DOANH / KHÔI PHỤC
  // ==============================

  const toggleProductStatus = async (product) => {
    if (!isAdmin) return;

    const action = product.is_active
      ? "ngừng kinh doanh"
      : "khôi phục kinh doanh";

    if (
      !window.confirm(
        `Bạn có chắc muốn ${action} sản phẩm "${product.name}"?`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .update({
        is_active: !product.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", product.id);

    if (error) {
      setError("Không thể cập nhật trạng thái: " + error.message);
      return;
    }

    await loadProducts(true);
  };

  // ==============================
  // BỘ LỌC SẢN PHẨM ADMIN
  // ==============================

  const filteredProducts = products.filter((p) => {
    const categoryName = getCategoryName(p.category_id);

    const keyword = search.toLowerCase().trim();

    const matchesSearch = (
      `${p.name || ""} ${p.sku || ""} ${categoryName}`
    ).toLowerCase().includes(keyword);

    const matchesCategory =
      adminCategory === "all" ||
      p.category_id === adminCategory;

    return matchesSearch && matchesCategory;
  });

  // ==============================
  // BỘ LỌC SẢN PHẨM KHÁCH HÀNG
  // ==============================

  const publicProducts = products.filter((p) => {
    if (!p.is_active) return false;

    const keyword = publicSearch.toLowerCase().trim();

    const matchesSearch = (
      `${p.name || ""} ${p.sku || ""} ${getCategoryName(p.category_id)}`
    ).toLowerCase().includes(keyword);

    const matchesCategory =
      publicCategory === "all" ||
      p.category_id === publicCategory;

    return matchesSearch && matchesCategory;
  });

  // ==============================
  // THỐNG KÊ KHO HÀNG
  // ==============================

  const activeProducts = products.filter((p) => p.is_active);

  const totalStock = activeProducts.reduce(
    (sum, p) => sum + Number(p.stock_quantity || 0),
    0
  );

  const lowStock = activeProducts.filter(
    (p) =>
      Number(p.stock_quantity || 0) <= Number(p.min_stock ?? 10)
  ).length;

  const inventoryValue = activeProducts.reduce(
    (sum, p) =>
      sum +
      Number(p.cost_price || 0) *
      Number(p.stock_quantity || 0),
    0
  );

  const menu = [
    { icon: "▦", name: "Tổng quan" },
    { icon: "▤", name: "Sản phẩm" },
    { icon: "⇅", name: "Nhập hàng" },
    { icon: "🛒", name: "Bán hàng" },
    { icon: "♙", name: "Khách hàng" },
    { icon: "📊", name: "Thống kê doanh thu" },
    ];

  // ==============================
  // MÀN HÌNH ĐANG KIỂM TRA
  // ==============================

  if (!authReady || checkingAdmin) {
    return (
      <div style={centerStyle}>
        <h2>VĂN PHÒNG PHẨM TT</h2>
        <p>Đang kiểm tra tài khoản...</p>
      </div>
    );
  }

  // ==============================
  // WEBSITE KHÁCH HÀNG
  // ==============================

  if (!isAdmin) {
    return (
      <div style={publicStyle}>
        <header style={publicHeaderStyle}>
          <div>
            <h1 style={{ margin: 0, color: "#166534" }}>
              Tài & Thảo
            </h1>
            <small>VĂN PHÒNG PHẨM</small>
          </div>

          <button
            style={adminButtonStyle}
            onClick={() =>
              document
                .getElementById("admin-login")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Đăng nhập quản trị
          </button>
        </header>

        <section style={publicBannerStyle}>
          <div style={{ maxWidth: 1100, margin: "auto" }}>
            <p style={{ color: "#166534", fontWeight: "bold" }}>
              VĂN PHÒNG PHẨM TT KÍNH CHÀO QUÝ KHÁCH
            </p>

            <h1 style={{ fontSize: 36, margin: "10px 0" }}>
              Welcome to TT Stationery!
            </h1>

            <p>
              Đây là nơi khám phá các sản phẩm văn phòng phẩm phục vụ
              học tập, làm việc và cuộc sống.
            </p>

            <button
              style={shopButtonStyle}
              onClick={() =>
                document
                  .getElementById("public-products")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              KHÁM PHÁ SẢN PHẨM
            </button>
          </div>
        </section>

        <section
          id="public-products"
          style={{
            maxWidth: 1200,
            margin: "auto",
            padding: "35px 20px",
          }}
        >
          <h2 style={{ color: "#166534" }}>
            Danh mục sản phẩm
          </h2>

          <p style={{ color: "#64748b" }}>
            Chọn danh mục để khám phá sản phẩm.
          </p>

          <div style={categoryGridStyle}>
            <button
              style={{
                ...categoryButtonStyle,
                ...(publicCategory === "all"
                  ? categoryActiveStyle
                  : {}),
              }}
              onClick={() => setPublicCategory("all")}
            >
              <span style={{ fontSize: 25 }}>🛍️</span>
              <strong>Tất cả sản phẩm</strong>
              <small>{activeProducts.length} sản phẩm</small>
            </button>

            {categories.map((c) => {
              const count = activeProducts.filter(
                (p) => p.category_id === c.id
              ).length;

              return (
                <button
                  key={c.id}
                  style={{
                    ...categoryButtonStyle,
                    ...(publicCategory === c.id
                      ? categoryActiveStyle
                      : {}),
                  }}
                  onClick={() => setPublicCategory(c.id)}
                >
                  <span style={{ fontSize: 25 }}>📚</span>
                  <strong>{c.name}</strong>
                  <small>{count} sản phẩm</small>
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              marginTop: 35,
              marginBottom: 20,
            }}
          >
            <div>
              <h2 style={{ marginBottom: 5 }}>
                {publicCategory === "all"
                  ? "Tất cả sản phẩm"
                  : getCategoryName(publicCategory)}
              </h2>
              <small style={{ color: "#64748b" }}>
                Tìm thấy {publicProducts.length} sản phẩm
              </small>
            </div>

            <input
              style={publicSearchStyle}
              placeholder="🔍 Tìm kiếm sản phẩm..."
              value={publicSearch}
              onChange={(e) => setPublicSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <p>Đang tải sản phẩm...</p>
          ) : error ? (
            <p style={{ color: "red" }}>{error}</p>
          ) : publicProducts.length === 0 ? (
            <div style={emptyPublicStyle}>
              <div style={{ fontSize: 40 }}>📦</div>
              <h3>Chưa có sản phẩm trong danh mục này</h3>
              <p>Vui lòng chọn danh mục khác hoặc quay lại sau.</p>
              <button
                style={shopButtonStyle}
                onClick={() => {
                  setPublicCategory("all");
                  setPublicSearch("");
                }}
              >
                Xem tất cả sản phẩm
              </button>
            </div>
          ) : (
            <div style={publicGridStyle}>
              {publicProducts.map((p) => (
                <div key={p.id} style={publicProductStyle}>
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      style={productImageStyle}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <div style={publicImageStyle}>📚</div>
                  )}

                  <small style={categoryTagStyle}>
                    {getCategoryName(p.category_id)}
                  </small>

                  <h3>{p.name}</h3>

                  <p style={{ color: "#64748b", fontSize: 14 }}>
                    {p.description || "Văn phòng phẩm TT"}
                  </p>

                  <strong
                    style={{
                      color: "#15803d",
                      fontSize: 19,
                    }}
                  >
                    {money(p.selling_price)}
                  </strong>

                  <p
                    style={{
                      fontSize: 13,
                      color:
                        Number(p.stock_quantity) > 0
                          ? "#15803d"
                          : "#dc2626",
                    }}
                  >
                    {Number(p.stock_quantity) > 0
                      ? "✓ Còn hàng"
                      : "Tạm hết hàng"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="admin-login" style={loginSectionStyle}>
          <form onSubmit={handleLogin} style={loginCardStyle}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 38 }}>🔐</div>
              <h2>Đăng nhập quản trị</h2>
              <p style={{ color: "#64748b" }}>
                Dành riêng cho chủ cửa hàng
              </p>
            </div>

            {loginError && (
              <div style={errorStyle}>{loginError}</div>
            )}

            <label>Email đăng nhập</label>
            <input
              style={fieldStyle}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Nhập email quản trị"
            />

            <label>Mật khẩu</label>
            <input
              style={fieldStyle}
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
            />

            <button
              type="submit"
              disabled={loginLoading}
              style={loginButtonStyle}
            >
              {loginLoading ? "Đang đăng nhập..." : "ĐĂNG NHẬP"}
            </button>
          </form>
        </section>

        <footer
          style={{
            textAlign: "center",
            padding: 25,
            background: "#fff",
          }}
        >
          © 2026 TT Stationery
        </footer>
      </div>
    );
  }

  // ==============================
  // GIAO DIỆN QUẢN TRỊ ADMIN
  // ==============================

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
        <img
           src="/logo-tt-stationery.webp"
           alt="TT Stationery"
           className="brand-logo"
       />
          </div>

        <p className="menu-title">QUẢN LÝ CỬA HÀNG</p>

        {menu.map((item) => (
          <button
            key={item.name}
            className={`menu-item ${
              activePage === item.name ? "active" : ""
            }`}
            onClick={() => setActivePage(item.name)}
          >
            <span>{item.icon}</span>
            {item.name}
          </button>
        ))}

        <div className="sidebar-bottom">
          <div className="avatar">T</div>
          <div>
            <strong>Chủ cửa hàng</strong>
            <small>{session?.user?.email}</small>
          </div>
          <button onClick={handleLogout}>↪</button>
        </div>
            </aside>
      
          <main className="main">

  {/* MENU ĐIỀU HƯỚNG MOBILE - CHỈ CÓ MỘT */}
  <nav className="mobile-nav">
    {menu.map((item) => (
      <button
        key={item.name}
        className={`mobile-nav-item ${
          activePage === item.name ? "active" : ""
        }`}
        onClick={() => setActivePage(item.name)}
      >
        <span className="mobile-nav-icon">{item.icon}</span>

        <span className="mobile-nav-label">
          {item.name === "Thống kê doanh thu"
            ? "Doanh thu"
            : item.name}
        </span>
      </button>
    ))}
  </nav>

        <header className="topbar">
          <div>
            <h2>{activePage}</h2>
            <p>Xin chào quý khách.</p>
          </div>

          <div className="topbar-right">
            <span>🔔</span>
            <button
              className="cancel-btn"
              onClick={handleLogout}
            >
              Đăng xuất
            </button>
          </div>
        </header>

        {error && <div style={errorStyle}>{error}</div>}

        {/* TỔNG QUAN */}

        {activePage === "Tổng quan" && (
          <>
            <section className="welcome">
              <div>
                <h1>Chào mừng đến với TT Stationery!</h1>
                <p>
                  Quản lý kinh doanh văn phòng phẩm dễ dàng và hiệu quả.
                </p>
              </div>
              <span className="welcome-icon">📚</span>
            </section>

            <section className="stats">
              <div className="stat-card">
                <span>📦 Tổng sản phẩm</span>
                <h2>
                  {loading ? "..." : activeProducts.length}
                </h2>
                <small>Sản phẩm đang kinh doanh</small>
              </div>

              <div className="stat-card">
                <span>🛍️ Tổng tồn kho</span>
                <h2>{loading ? "..." : totalStock}</h2>
                <small>Tổng số lượng hàng hóa</small>
              </div>

              <div className="stat-card">
                <span>⚠️ Sắp hết hàng</span>
                <h2>{loading ? "..." : lowStock}</h2>
                <small>Sản phẩm cần nhập thêm</small>
              </div>

              <div className="stat-card">
                <span>💰 Giá trị vốn tồn kho</span>
                <h2>
                  {loading ? "..." : money(inventoryValue)}
                </h2>
                <small>Tính theo giá nhập</small>
              </div>
            </section>

            <section className="content-card">
              <h2>Danh mục sản phẩm</h2>
              <div style={adminCategoryGridStyle}>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    style={adminCategoryCardStyle}
                    onClick={() => {
                      setAdminCategory(c.id);
                      setActivePage("Sản phẩm");
                    }}
                  >
                    <strong>{c.name}</strong>
                    <span>
                      {activeProducts.filter(
                        (p) => p.category_id === c.id
                      ).length} sản phẩm
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {/* DANH SÁCH SẢN PHẨM */}

        {(activePage === "Sản phẩm" ||
          activePage === "Tổng quan") && (
          <section className="content-card">
            <div className="section-header">
              <div>
                <h2>Danh sách sản phẩm</h2>
                <p>
                  Quản lý thông tin, danh mục, giá và tồn kho
                </p>
              </div>

              <button
                className="primary-btn"
                onClick={openAddForm}
              >
                + Thêm sản phẩm
              </button>
            </div>

            <input
              className="search"
              placeholder="🔍 Tìm theo tên, mã hoặc danh mục..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div style={filterRowStyle}>
              <select
                style={filterSelectStyle}
                value={adminCategory}
                onChange={(e) => setAdminCategory(e.target.value)}
              >
                <option value="all">Tất cả danh mục</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setShowInactive(checked);
                    await loadProducts(true, checked);
                  }}
                />
                Hiển thị cả sản phẩm ngừng kinh doanh
              </label>

              <button
                className="cancel-btn"
                onClick={() => {
                  setSearch("");
                  setAdminCategory("all");
                }}
              >
                Xóa bộ lọc
              </button>
            </div>

            <p style={{ color: "#64748b", fontSize: 13 }}>
              Tìm thấy {filteredProducts.length} sản phẩm
            </p>

            {loading ? (
              <p>Đang tải dữ liệu...</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ảnh</th>
                      <th>Mã SP</th>
                      <th>Tên sản phẩm</th>
                      <th>Danh mục</th>
                      <th>Giá nhập</th>
                      <th>Giá bán</th>
                      <th>Tồn kho</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredProducts.map((p) => {
                      const stock = Number(
                        p.stock_quantity || 0
                      );

                      const minimum = Number(
                        p.min_stock ?? 10
                      );

                      const isLow = stock <= minimum;

                      return (
                        <tr key={p.id}>
  <td>
    <div style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 6,
      minWidth: 90
    }}>
      {p.image_url ? (
        <img
          src={p.image_url}
          alt={p.name}
          style={{
            width: 65,
            height: 65,
            objectFit: "contain",
            borderRadius: 8,
            border: "1px solid #e2e8f0",
            background: "#fff"
          }}
        />
      ) : (
        <div style={{
          width: 65,
          height: 65,
          display: "grid",
          placeItems: "center",
          background: "#f1f5f9",
          borderRadius: 8,
          fontSize: 25
        }}>
          📷
        </div>
      )}

      <label
        htmlFor={`quick-image-${p.id}`}
        style={{
          color: "#166534",
          fontSize: 12,
          fontWeight: "bold",
          cursor: "pointer",
          whiteSpace: "nowrap"
        }}
      >
        {uploadingProductId === p.id
          ? "Đang tải..."
          : p.image_url
            ? "Đổi ảnh"
            : "+ Thêm ảnh"}
      </label>

      <input
        id={`quick-image-${p.id}`}
        type="file"
        accept="image/*"
        disabled={uploadingProductId === p.id}
        onChange={(e) => handleQuickImageUpload(p, e)}
        style={{ display: "none" }}
      />
    </div>
  </td>

  <td>{p.sku}</td>

                          <td>
                            <strong>{p.name}</strong>
                          </td>

                          <td>
                            {getCategoryName(p.category_id)}
                          </td>

                          <td>{money(p.cost_price)}</td>

                          <td>{money(p.selling_price)}</td>

                          <td>{stock}</td>

                          <td>
                            <span
                              className={
                                !p.is_active
                                  ? "low-stock"
                                  : isLow
                                    ? "low-stock"
                                    : "in-stock"
                              }
                            >
                              {!p.is_active
                                ? "Ngừng kinh doanh"
                                : stock === 0
                                  ? "Hết hàng"
                                  : isLow
                                    ? "Sắp hết hàng"
                                    : "Còn hàng"}
                            </span>
                          </td>

                          <td>
                            <div
                              style={{
                                display: "flex",
                                gap: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                className="cancel-btn"
                                onClick={() => openEditForm(p)}
                              >
                                Sửa
                              </button>

                              <button
                                className="cancel-btn"
                                onClick={() =>
                                  toggleProductStatus(p)
                                }
                              >
                                {p.is_active
                                  ? "Ngừng bán"
                                  : "Khôi phục"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {filteredProducts.length === 0 && (
                  <p className="empty">
                    Không tìm thấy sản phẩm.
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* NHẬP HÀNG */}

            {activePage === "Nhập hàng" && (
              <Purchase />
          )}

        {/* BÁN HÀNG */}

        {activePage === "Bán hàng" && (
          <Sales
        onBack={() => setActivePage("Tổng quan")}
        onSaleCompleted={async () => {
          await loadProducts(true);
       }}
     />
    )}

        {/* KHÁCH HÀNG */}

        
      {activePage === "Khách hàng" && (
          <Customers />
      )}
    
  
      {/* THỐNG KÊ DOANH THU */}

      {activePage === "Thống kê doanh thu" && (
        <Revenue />
      )}




      </main>

      {/* FORM THÊM / SỬA SẢN PHẨM */}

      {showForm && (
        <div className="modal-overlay">
          <form className="modal" onSubmit={saveProduct}>
            <h2>
              {editingProduct
                ? "Cập nhật sản phẩm"
                : "Thêm sản phẩm mới"}
            </h2>

            <label>Mã sản phẩm</label>
            <input
              value={productForm.sku}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  sku: e.target.value,
                })
              }
              placeholder="Ví dụ: VP001"
            />

            <label>Tên sản phẩm *</label>
            <input
              required
              value={productForm.name}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  name: e.target.value,
                })
              }
              placeholder="Nhập tên sản phẩm"
            />

            <label>Danh mục sản phẩm</label>
            <select
              value={productForm.category_id}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  category_id: e.target.value,
                })
              }
            >
              <option value="">-- Chọn danh mục --</option>

              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <label>Giá nhập (VNĐ) *</label>
            <input
              type="number"
              min="0"
              required
              value={productForm.cost_price}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  cost_price: e.target.value,
                })
              }
            />

            <label>Giá bán (VNĐ) *</label>
            <input
              type="number"
              min="0"
              required
              value={productForm.selling_price}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  selling_price: e.target.value,
                })
              }
            />

            <label>Số lượng tồn kho *</label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={productForm.stock_quantity}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  stock_quantity: e.target.value,
                })
              }
            />

            <label>Tồn kho tối thiểu</label>
            <input
              type="number"
              min="0"
              step="1"
              value={productForm.min_stock}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  min_stock: e.target.value,
                })
              }
            />

           <label>Hình ảnh sản phẩm</label>

<div style={{
  border: "1px dashed #94a3b8",
  borderRadius: 12,
  padding: 15,
  textAlign: "center",
  background: "#f8fafc",
  marginBottom: 15
}}>

  {imagePreview ? (
    <img
      src={imagePreview}
      alt="Xem trước sản phẩm"
      style={{
        width: "100%",
        maxWidth: 220,
        height: 180,
        objectFit: "contain",
        borderRadius: 8,
        background: "#fff",
        marginBottom: 12
      }}
    />
  ) : (
    <div style={{
      fontSize: 45,
      padding: 20
    }}>
      📷
    </div>
  )}

  <div>
    <label
      htmlFor="product-image"
      style={{
        display: "inline-block",
        background: "#166534",
        color: "#fff",
        padding: "11px 18px",
        borderRadius: 8,
        cursor: "pointer",
        fontWeight: "bold"
      }}
    >
      📁 Chọn ảnh từ thiết bị
    </label>

    <input
      id="product-image"
      type="file"
      accept="image/*"
      onChange={handleImageChange}
      style={{ display: "none" }}
    />
  </div>

  <small style={{
    display: "block",
    marginTop: 10,
    color: "#64748b"
  }}>
    JPG, PNG, WEBP - Tối đa 5MB
  </small>

  {imagePreview && (
    <button
      type="button"
      onClick={() => {
        setImageFile(null);
        setImagePreview("");
        setProductForm({
          ...productForm,
          image_url: ""
        });
        const input = document.getElementById("product-image");
        if (input) input.value = "";
      }}
      style={{
        marginTop: 10,
        border: 0,
        background: "transparent",
        color: "#dc2626",
        cursor: "pointer"
      }}
    >
      ✕ Xóa ảnh
    </button>
  )}
</div>

            <label>Mô tả sản phẩm</label>
            <textarea
              rows="3"
              value={productForm.description}
              onChange={(e) =>
                setProductForm({
                  ...productForm,
                  description: e.target.value,
                })
              }
              placeholder="Thông tin sản phẩm"
            />

            <div className="modal-actions">
              <button
                type="button"
                className="cancel-btn"
                disabled={saving}
                onClick={() => {
                  setShowForm(false);
                  setEditingProduct(null);
                }}
              >
                Hủy
              </button>

              <button
                type="submit"
                className="primary-btn"
                disabled={saving}
              >
                {saving
                  ? "Đang lưu..."
                  : editingProduct
                    ? "Cập nhật"
                    : "Lưu sản phẩm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =================================
// CÁC STYLE GIAO DIỆN KHÁCH HÀNG
// =================================

const centerStyle = {
  minHeight: "100vh",
  display: "grid",
  placeContent: "center",
  textAlign: "center",
};

const publicStyle = {
  minHeight: "100vh",
  background: "#f8fafc",
  color: "#1e293b",
  fontFamily: "Arial, sans-serif",
};

const publicHeaderStyle = {
  background: "#fff",
  padding: "18px 5%",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
};

const adminButtonStyle = {
  background: "#166534",
  color: "#fff",
  border: 0,
  padding: "12px 18px",
  borderRadius: 8,
  cursor: "pointer",
};

const publicBannerStyle = {
  padding: "55px 5%",
  background: "linear-gradient(120deg, #dcfce7, #bbf7d0)",
};

const shopButtonStyle = {
  background: "#166534",
  color: "#fff",
  border: 0,
  padding: "13px 22px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: "bold",
  marginTop: 12,
};

const categoryGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
  gap: 12,
};

const categoryButtonStyle = {
  background: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: 16,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 8,
  cursor: "pointer",
  textAlign: "left",
  color: "#1e293b",
};

const categoryActiveStyle = {
  border: "2px solid #15803d",
  background: "#f0fdf4",
};

const categoryTagStyle = {
  display: "inline-block",
  background: "#dcfce7",
  color: "#166534",
  padding: "5px 9px",
  borderRadius: 20,
  fontSize: 11,
  marginTop: 10,
};

const publicSearchStyle = {
  width: "100%",
  maxWidth: 340,
  padding: 13,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 14,
};

const publicGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
  gap: 20,
};

const publicProductStyle = {
  background: "#fff",
  padding: 18,
  borderRadius: 12,
  boxShadow: "0 2px 10px #0000000d",
  border: "1px solid #f1f5f9",
};

const publicImageStyle = {
  height: 150,
  background: "#f1f5f9",
  display: "grid",
  placeItems: "center",
  fontSize: 48,
  borderRadius: 8,
};

const productImageStyle = {
  width: "100%",
  height: 150,
  objectFit: "contain",
  borderRadius: 8,
  background: "#f8fafc",
};

const emptyPublicStyle = {
  textAlign: "center",
  background: "#fff",
  borderRadius: 12,
  padding: 40,
};

const adminCategoryGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
  gap: 12,
  marginTop: 18,
};

const adminCategoryCardStyle = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 8,
  padding: 18,
  background: "#f0fdf4",
  border: "1px solid #bbf7d0",
  borderRadius: 10,
  cursor: "pointer",
  color: "#166534",
};

const filterRowStyle = {
  display: "flex",
  alignItems: "center",
  gap: 15,
  flexWrap: "wrap",
  margin: "15px 0",
};

const filterSelectStyle = {
  minWidth: 200,
  padding: 11,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  background: "#fff",
};

const loginSectionStyle = {
  padding: "50px 20px",
  background: "#e2e8f0",
  display: "flex",
  justifyContent: "center",
};

const loginCardStyle = {
  width: "100%",
  maxWidth: 420,
  padding: 28,
  background: "#fff",
  borderRadius: 14,
  boxShadow: "0 5px 25px #00000012",
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

const fieldStyle = {
  padding: 13,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 15,
};

const loginButtonStyle = {
  background: "#166534",
  color: "#fff",
  border: 0,
  padding: 14,
  borderRadius: 8,
  fontWeight: "bold",
  cursor: "pointer",
  marginTop: 8,
};

const errorStyle = {
  background: "#fee2e2",
  color: "#b91c1c",
  padding: 13,
  borderRadius: 8,
  marginBottom: 15,
};

export default App;
