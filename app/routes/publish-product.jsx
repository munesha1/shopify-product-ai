import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    // ================= SAFE PARSE =================
    const formData = await request.formData();
    const raw = formData.get("product");

    if (!raw) {
      return json({ success: false, error: "Product missing" }, { status: 400 });
    }

    let product;
    try {
      product = JSON.parse(raw);
    } catch {
      return json({ success: false, error: "Invalid JSON" }, { status: 400 });
    }

    // ================= SAFE PRICE =================
    const safePrice = (v, fallback = 49.99) =>
      String(Number(v ?? fallback));

    // ================= 1. CREATE PRODUCT =================
    const createRes = await admin.graphql(
      `#graphql
      mutation productCreate($input: ProductInput!) {
        productCreate(input: $input) {
          product {
            id
            options {
              name
              values
            }
          }
          userErrors {
            message
          }
        }
      }`,
      {
        variables: {
          input: {
            title: product?.title || "Untitled Product",
            descriptionHtml: `<p>${product?.description || ""}</p>`,
            status: "ACTIVE",
          },
        },
      }
    );

    const created = await createRes.json();

    const errors = created?.data?.productCreate?.userErrors;
    if (errors?.length) {
      return json({ success: false, error: errors }, { status: 400 });
    }

    const shopifyProduct = created.data.productCreate.product;
    const productId = shopifyProduct.id;

    // ================= 2. OPTIONS =================
    const existingOptions =
      shopifyProduct.options?.map((o) => o.name) || [];

    const requiredOptions = [
      { name: "Size", values: ["S", "M", "L"] },
      { name: "Color", values: ["Black", "White"] },
    ];

    const missingOptions = requiredOptions.filter(
      (opt) => !existingOptions.includes(opt.name)
    );

    if (missingOptions.length) {
      await admin.graphql(
        `#graphql
        mutation productOptionsCreate($productId: ID!, $options: [OptionCreateInput!]!) {
          productOptionsCreate(productId: $productId, options: $options) {
            userErrors { message }
          }
        }`,
        {
          variables: {
            productId,
            options: missingOptions.map((opt) => ({
              name: opt.name,
              values: opt.values.map((v) => ({ name: v })),
            })),
          },
        }
      );
    }

    // ================= 3. FETCH VARIANTS =================
    const variantsRes = await admin.graphql(
      `#graphql
      query ($id: ID!) {
        product(id: $id) {
          variants(first: 100) {
            edges {
              node {
                id
                title
              }
            }
          }
        }
      }`,
      { variables: { id: productId } }
    );

    const variantsJson = await variantsRes.json();

    const existingVariants =
      variantsJson?.data?.product?.variants?.edges?.map(
        (v) => v.node.title
      ) || [];

    // ================= 4. USE AI DB VARIANTS (IMPORTANT FIX) =================
    const dbVariants = product?.variants || [];

    const allCombinations = dbVariants
      .filter((v) => v.size && v.color)
      .map((v) => {
        const title = `${v.size} / ${v.color}`;

        if (existingVariants.includes(title)) return null;

        return {
          price: safePrice(v.price, product.price),
          optionValues: [
            { name: v.size, optionName: "Size" },
            { name: v.color, optionName: "Color" },
          ],
        };
      })
      .filter(Boolean);

    // ================= 5. CREATE VARIANTS =================
    if (allCombinations.length > 0) {
      const variantRes = await admin.graphql(
        `#graphql
        mutation productVariantsBulkCreate(
          $productId: ID!,
          $variants: [ProductVariantsBulkInput!]!
        ) {
          productVariantsBulkCreate(
            productId: $productId,
            variants: $variants
          ) {
            productVariants {
              id
              title
              price
            }
            userErrors {
              message
            }
          }
        }`,
        {
          variables: {
            productId,
            variants: allCombinations,
          },
        }
      );

      const variantJson = await variantRes.json();

      const variantErrors =
        variantJson?.data?.productVariantsBulkCreate?.userErrors;

      if (variantErrors?.length) {
        return json(
          { success: false, error: variantErrors },
          { status: 400 }
        );
      }
    }

    // ================= FINAL RESPONSE =================
    return json({
      success: true,
      productId,
      createdVariants: allCombinations.length,
    });

  } catch (error) {
    return json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
};
