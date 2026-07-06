import { useEffect, useState } from "react";
import { useFetcher } from "react-router";

export default function AllProducts() {
  const fetcher = useFetcher();
  const publishFetcher = useFetcher();
  const deleteFetcher = useFetcher();

  const [products, setProducts] = useState([]);
  const [message, setMessage] = useState("");
  const [publishingId, setPublishingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // ================= LOAD PRODUCTS =================
  useEffect(() => {
    fetcher.load("/api/get-products");
  }, []);

  useEffect(() => {
    if (fetcher.data?.data) {
      setProducts(fetcher.data.data);
    }
  }, [fetcher.data]);

  // ================= HANDLE PUBLISH RESPONSE =================
  useEffect(() => {
    const data = publishFetcher.data;

    if (!data) return;

    if (data.success) {
      setMessage(`Published "${data.title || "product"}" to Shopify`);

      // Mark that product as published in local state so the badge updates
      // without needing a full refetch
      setProducts((prev) =>
        prev.map((p) =>
          p.id === publishingId ? { ...p, status: "PUBLISHED" } : p
        )
      );
    } else {
      const errorMsg =
        data.error?.message ||
        data.error?.[0]?.message ||
        (typeof data.error === "string"
          ? data.error
          : "Something went wrong while publishing.");

      setMessage(`error:${errorMsg}`);
    }

    setPublishingId(null);
  }, [publishFetcher.data]);

  // ================= HANDLE DELETE RESPONSE =================
  useEffect(() => {
    const data = deleteFetcher.data;

    console.log("Delete response from server:", data);

    if (!data) return;

    if (data.success) {
      setProducts((prev) => prev.filter((p) => p.id !== data.id));
      setMessage("Product deleted");
    } else {
      setMessage(`error:${data.error || "Could not delete product"}`);
    }

    setDeletingId(null);
  }, [deleteFetcher.data]);

  // ================= PUBLISH PRODUCT =================
  const publishProduct = (id, event) => {
    event?.preventDefault();
    setMessage("");
    setPublishingId(id);

    const formData = new FormData();
    formData.append("id", id);

    publishFetcher.submit(formData, {
      method: "POST",
      action: "/api/publish-products",
    });
  };

  const deleteProduct = (id, title, event) => {
    event?.preventDefault();
    const confirmed = window.confirm(
      `Delete "${title}"? This can't be undone${
        products.find((p) => p.id === id)?.status === "PUBLISHED"
          ? " and will also remove it from your Shopify store."
          : "."
      }`
    );

    if (!confirmed) return;

    console.log("Deleting product with id:", id);

    setMessage("");
    setDeletingId(id);

    const formData = new FormData();
    formData.append("id", id);

    deleteFetcher.submit(formData, {
      method: "POST",
      action: "/api/delete-product",
    });
  };

  const formatPrice = (price) => {
    const num = Number(price);
    return Number.isFinite(num) ? num.toFixed(2) : "0.00";
  };

  const isLoading = fetcher.state === "loading" && products.length === 0;
  const isError = message.startsWith("error:");
  const displayMessage = isError ? message.replace("error:", "") : message;

  return (
    <s-page heading="All Products">
      <div slot="header-actions">
        <s-badge tone={isLoading ? "info" : "neutral"}>
          {products.length} {products.length === 1 ? "product" : "products"}
        </s-badge>
      </div>

      {/* ================= MESSAGE BANNER ================= */}
      {message && (
        <div
          style={{
            marginBottom: "16px",
            padding: "12px 16px",
            borderRadius: "8px",
            border: `1px solid ${isError ? "#f1a3a3" : "#a6e4b3"}`,
            background: isError ? "#fdf1f1" : "#f1faf3",
            color: isError ? "#8e1f1f" : "#0f5c2e",
            fontSize: "13px",
            display: "flex",
            alignItems: "flex-start",
            gap: "8px",
          }}
        >
          <span>{isError ? "⚠" : "✓"}</span>
          <span style={{ whiteSpace: "pre-wrap", lineHeight: 1.4 }}>
            {displayMessage}
          </span>
        </div>
      )}

      {/* ================= LOADING STATE ================= */}
      {isLoading && (
        <div
          style={{
            padding: "48px 0",
            textAlign: "center",
            color: "#6b6b6b",
            fontSize: "14px",
          }}
        >
          Loading your products…
        </div>
      )}

      {/* ================= EMPTY STATE ================= */}
      {!isLoading && products.length === 0 && (
        <div
          style={{
            padding: "64px 24px",
            textAlign: "center",
            border: "1px dashed #d0d0d0",
            borderRadius: "12px",
            background: "#fafafa",
          }}
        >
          <div style={{ fontSize: "15px", fontWeight: 600, color: "#202020" }}>
            No products yet
          </div>
          <div style={{ fontSize: "13px", color: "#6b6b6b", marginTop: "4px" }}>
            Products you generate will show up here, ready to publish to
            Shopify.
          </div>
        </div>
      )}

      {/* ================= PRODUCT GRID ================= */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
          gap: "16px",
        }}
      >
        {products.map((product) => {
          const isPublished = product.status === "PUBLISHED";
          const isPublishingThis =
            publishFetcher.state === "submitting" &&
            publishingId === product.id;

          return (
            <div
              key={product.id}
              style={{
                border: "1px solid #e3e3e3",
                borderRadius: "12px",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {/* ---- Card header ---- */}
              <div style={{ padding: "16px 16px 12px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "8px",
                  }}
                >
                  <s-heading>{product.title}</s-heading>
                  <s-badge tone={isPublished ? "success" : "neutral"}>
                    {isPublished ? "Published" : "Draft"}
                  </s-badge>
                </div>

                {product.description && (
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "13px",
                      color: "#6b6b6b",
                      lineHeight: 1.4,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {product.description}
                  </p>
                )}
              </div>

              {/* ---- Variants strip ---- */}
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  overflowX: "auto",
                  padding: "0 16px 16px",
                }}
              >
                {product.variants?.map((v, i) => (
                  <div
                    key={i}
                    style={{
                      width: "110px",
                      border: "1px solid #ececec",
                      borderRadius: "10px",
                      overflow: "hidden",
                      background: "#fbfbfb",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "110px",
                        height: "110px",
                        background: "#f0f0f0",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                      }}
                    >
                      {v.imageUrl ? (
                        <img
                          src={v.imageUrl}
                          alt={v.name || "Product variant"}
                          style={{
                            width: "110px",
                            height: "110px",
                            objectFit: "cover",
                            display: "block",
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: "11px", color: "#999" }}>
                          No image
                        </span>
                      )}
                    </div>

                    <div style={{ padding: "8px 10px" }}>
                      <div
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "#1f1f1f",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        title={v.name}
                      >
                        {v.name}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: "#2f6f4f",
                          fontWeight: 700,
                          marginTop: "2px",
                        }}
                      >
                        ${formatPrice(v.price)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ---- Footer / action ---- */}
              <div
                style={{
                  marginTop: "auto",
                  padding: "12px 16px",
                  borderTop: "1px solid #f0f0f0",
                  display: "flex",
                  gap: "8px",
                }}
              >
                <div style={{ flex: 1 }}>
                  <s-button
                    type="button"
                    onClick={(e) => publishProduct(product.id, e)}
                    disabled={isPublishingThis || isPublished}
                  >
                    {isPublishingThis
                      ? "Publishing…"
                      : isPublished
                      ? "Published"
                      : "Publish to Shopify"}
                  </s-button>
                </div>

                <s-button
                  type="button"
                  onClick={(e) => deleteProduct(product.id, product.title, e)}
                  disabled={deletingId === product.id}
                  tone="critical"
                >
                  {deletingId === product.id ? "Deleting…" : "Delete"}
                </s-button>
              </div>
            </div>
          );
        })}
      </div>
    </s-page>
  );
}
