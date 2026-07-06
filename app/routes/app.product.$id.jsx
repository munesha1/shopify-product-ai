import { useEffect, useState } from "react";
import { useFetcher, useParams } from "react-router";

export default function ProductEditPage() {
  const { id } = useParams();
  const fetcher = useFetcher();

  const [localProduct, setLocalProduct] = useState(null);
  const [editingIndex, setEditingIndex] = useState(null);

  // ================= LOAD PRODUCT =================
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/product-draft/${id}`);
        const data = await res.json();
        setLocalProduct(data.product || null);
      } catch (err) {
        console.log("Load error:", err);
      }
    };

    load();
  }, [id]);

  // ================= UPDATE FIELD =================
  const updateField = (field, value) => {
    setLocalProduct((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // ================= UPDATE VARIANT =================
  const updateVariant = (index, key, value) => {
    setLocalProduct((prev) => {
      const updated = [...(prev.variants || [])];

      updated[index] = {
        ...updated[index],
        [key]: value,
      };

      return {
        ...prev,
        variants: updated,
      };
    });
  };

  // ================= SAVE =================
  const saveChanges = () => {
    fetcher.submit(
      { data: JSON.stringify(localProduct) },
      {
        method: "POST",
        action: "/api/product-draft/update",
      }
    );
  };

  if (!localProduct) {
    return <s-page heading="Loading...">Loading...</s-page>;
  }

  return (
    <s-page heading="AI Product Edit Page">

      {/* TITLE */}
      <s-section heading="Product Info">
        <s-text-field
          label="Title"
          value={localProduct.title || ""}
          onInput={(e) => updateField("title", e.target.value)}
        />

        <s-textarea
          label="Description"
          value={localProduct.description || ""}
          onInput={(e) => updateField("description", e.target.value)}
        />
      </s-section>

      {/* FEATURES */}
      <s-section heading="Features">
        {(localProduct.features || []).map((f, i) => (
          <s-text-field
            key={i}
            value={f}
            onInput={(e) => {
              const updated = [...(localProduct.features || [])];
              updated[i] = e.target.value;
              updateField("features", updated);
            }}
          />
        ))}
      </s-section>

      {/* VARIANTS */}
      <s-section heading="Variants">

        {(localProduct.variants || []).map((v, i) => (
          <s-box
            key={i}
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
            style={{ marginBottom: "12px" }}
          >

            {/* 🔥 EDIT BUTTON ALWAYS VISIBLE */}
            <s-button onClick={() => setEditingIndex(i)}>
              Edit Variant
            </s-button>

            {/* VIEW MODE */}
            {editingIndex !== i && (
              <>
                <s-heading>{v.name}</s-heading>

                <s-paragraph>
                  Size: {v.size} <br />
                  Color: {v.color} <br />
                  Price: <b>${v.price}</b>
                </s-paragraph>

                {v.image && (
                  <img
                    src={`data:image/png;base64,${v.image}`}
                    style={{
                      width: "45%",
                      borderRadius: "8px",
                      marginTop: "10px",
                    }}
                  />
                )}
              </>
            )}

            {/* EDIT MODE */}
            {editingIndex === i && (
              <>
                <s-text-field
                  label="Size"
                  value={v.size}
                  onInput={(e) => updateVariant(i, "size", e.target.value)}
                />

                <s-text-field
                  label="Color"
                  value={v.color}
                  onInput={(e) => updateVariant(i, "color", e.target.value)}
                />

                <s-text-field
                  label="Price"
                  value={v.price}
                  onInput={(e) => updateVariant(i, "price", e.target.value)}
                />

                <s-button onClick={() => setEditingIndex(null)}>
                  Done
                </s-button>
              </>
            )}

          </s-box>
        ))}
      </s-section>

      {/* SAVE */}
      <s-section>
        <s-button onClick={saveChanges} variant="primary">
          Save Changes
        </s-button>
      </s-section>

    </s-page>
  );
}
