import { useState, useEffect } from "react";
import { useFetcher } from "react-router";

export default function AIProductGenerator() {
  const fetcher = useFetcher();
  const [title, setTitle] = useState("");

  const [editableProduct, setEditableProduct] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const isLoading =
    fetcher.state === "submitting" || fetcher.state === "loading";

  const generateProduct = () => {
    const formData = new FormData();
    formData.append("title", title);

    fetcher.submit(formData, {
      method: "POST",
      action: "/api/generate-ai",
    });
  };

  const product = fetcher.data?.product;

  // ================= SYNC =================
  useEffect(() => {
    if (product) {
      setEditableProduct(JSON.parse(JSON.stringify(product)));
      setIsEditing(false);
    }
  }, [product]);

  const data = isEditing ? editableProduct : product;

  return (
    <s-page heading="AI Product Generator">

      {/* ================= INPUT ================= */}
      <s-section heading="Generate Product">

        <s-text-field
          label="Product Name"
          value={title}
          onInput={(e) => setTitle(e.target.value)}
        />

        <s-button
          onClick={generateProduct}
          loading={isLoading}
          variant="primary"
        >
          Generate Product
        </s-button>

      </s-section>

      {/* ================= PREVIEW ================= */}
      {product && data && (
        <s-section heading="AI Generated Product Preview">

          {/* TITLE */}
          {isEditing ? (
            <s-text-field
              value={data.title || ""}
              onInput={(e) =>
                setEditableProduct({
                  ...data,
                  title: e.target.value,
                })
              }
            />
          ) : (
            <s-heading>{data.title}</s-heading>
          )}

          {/* DESCRIPTION */}
          {isEditing ? (
            <s-text-area
              value={data.description || ""}
              onInput={(e) =>
                setEditableProduct({
                  ...data,
                  description: e.target.value,
                })
              }
            />
          ) : (
            <s-paragraph>{data.description}</s-paragraph>
          )}

          {/* FEATURES (SAFE) */}
          {data.features?.length > 0 && (
            <s-section heading="Features">
              <s-unordered-list>
                {data.features.map((f, i) => (
                  <s-list-item key={i}>
                    {isEditing ? (
                      <input
                        value={f}
                        onChange={(e) => {
                          const updated = [...data.features];

                          updated[i] = e.target.value;

                          setEditableProduct({
                            ...data,
                            features: updated,
                          });
                        }}
                      />
                    ) : (
                      f
                    )}
                  </s-list-item>
                ))}
              </s-unordered-list>
            </s-section>
          )}

          {/* SEO */}
          <s-section heading="SEO Data">

            <p>
              <b>SEO Title:</b>{" "}
              {isEditing ? (
                <input
                  value={data.seo_title || ""}
                  onChange={(e) =>
                    setEditableProduct({
                      ...data,
                      seo_title: e.target.value,
                    })
                  }
                />
              ) : (
                data.seo_title
              )}
            </p>

            <p>
              <b>SEO Description:</b>{" "}
              {isEditing ? (
                <input
                  value={data.seo_description || ""}
                  onChange={(e) =>
                    setEditableProduct({
                      ...data,
                      seo_description: e.target.value,
                    })
                  }
                />
              ) : (
                data.seo_description
              )}
            </p>

          </s-section>

          {/* VARIANTS (🔥 IMAGE SAFE FIX HERE) */}
          {data.variants?.length > 0 && (
            <s-section heading="Variants">

              {data.variants.map((v, i) => (
                <s-box
                  key={i}
                  padding="base"
                  borderWidth="base"
                  borderRadius="base"
                  background="subdued"
                >

                  {/* NAME */}
                  {isEditing ? (
                    <input
                      value={v.name}
                      onChange={(e) => {
                        const updated = [...data.variants];

                        updated[i] = {
                          ...updated[i], // 🔥 PRESERVE IMAGE
                          name: e.target.value,
                        };

                        setEditableProduct({
                          ...data,
                          variants: updated,
                        });
                      }}
                    />
                  ) : (
                    <s-heading>{v.name}</s-heading>
                  )}

                  {/* PRICE */}
                  <p>
                    Price:{" "}
                    {isEditing ? (
                      <input
                        value={v.price}
                        onChange={(e) => {
                          const updated = [...data.variants];

                          updated[i] = {
                            ...updated[i], // 🔥 PRESERVE IMAGE
                            price: e.target.value,
                          };

                          setEditableProduct({
                            ...data,
                            variants: updated,
                          });
                        }}
                      />
                    ) : (
                      <b>${v.price}</b>
                    )}
                  </p>

                  {/* IMAGE (SAFE) */}
                  {v.image && (
                    <s-image
                      src={`data:image/png;base64,${v.image}`}
                      style={{
                        maxWidth: "45%",
                        borderRadius: "8px",
                      }}
                    />
                  )}

                </s-box>
              ))}

            </s-section>
          )}

          {/* ================= BUTTONS ================= */}
          <s-section heading="Save Product">

            <s-box style={{ display: "flex", gap: "12px" }}>

              {!isEditing ? (
                <s-button
                  variant="secondary"
                  onClick={() => setIsEditing(true)}
                >
                  Edit Product
                </s-button>
              ) : (
                <s-button
                  variant="secondary"
                  onClick={() => {
                    setEditableProduct(product);
                    setIsEditing(false);
                  }}
                >
                  Cancel Edit
                </s-button>
              )}

              <s-button
                variant="primary"
                onClick={() => {
                  fetcher.submit(
                    {
                      product: JSON.stringify(data),
                    },
                    {
                      method: "POST",
                      action: "/api/save-product",
                    }
                  );
                }}
              >
                Save to Database
              </s-button>

            </s-box>

          </s-section>

        </s-section>
      )}

    </s-page>
  );
}
