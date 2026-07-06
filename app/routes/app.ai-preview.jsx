import { useFetcher } from "react-router";

export default function ProductEdit({ data }) {
  const fetcher = useFetcher();
  const product = data.product;

  const updateField = (field, value) => {
    fetcher.submit(
      { field, value, id: product.id },
      {
        method: "POST",
        action: "/api/product-draft/update",
      }
    );
  };

  const regenerateImage = async (index) => {
    await fetch(`/api/regenerate-image`, {
      method: "POST",
      body: JSON.stringify({
        productId: product.id,
        variantIndex: index,
      }),
    });
  };

  return (
    <s-page heading="Edit Product">

      {/* TITLE */}
      <s-text-field
        value={product.title}
        onInput={(e) => updateField("title", e.target.value)}
      />

      {/* DESCRIPTION */}
      <s-textarea
        value={product.description}
        onInput={(e) => updateField("description", e.target.value)}
      />

      {/* VARIANTS */}
      {product.variants.map((v, i) => (
        <s-box key={i} padding="base">

          <s-heading>{v.name}</s-heading>

          <s-text-field
            value={v.price}
            onInput={(e) =>
              updateField(`variants.${i}.price`, e.target.value)
            }
          />

          {v.image && (
            <s-image src={`data:image/png;base64,${v.image}`} />
          )}

          <s-button onClick={() => regenerateImage(i)}>
            Regenerate Image
          </s-button>

        </s-box>
      ))}

    </s-page>
  );
}
