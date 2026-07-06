import { json } from "@remix-run/node";
import { prisma } from "../db.server";
import { uploadBase64ToCloudinary } from "../utils/uploadBase64ToCloudinary";

// This exact function also exists in publish-product.jsx.
// The title-generation logic must stay identical in both files,
// otherwise image-to-variant matching will break again during publish.
function getVariantTitle(v, index) {
  if (v.title) return v.title;
  const parts = [v.name, v.size, v.color].filter(Boolean);
  return parts.length ? parts.join(" / ") : `Option ${index + 1}`;
}

// Safely resolves a variant's price, falling back to the product's
// base_price, then a hard default — and treats "", null, undefined,
// NaN, and non-positive numbers all as "missing" so a bad value never
// silently becomes 0.
function resolveVariantPrice(v, product) {
  const rawPrice = v.price;
  const parsedPrice = Number(rawPrice);

  if (rawPrice !== "" && rawPrice !== null && rawPrice !== undefined && !isNaN(parsedPrice) && parsedPrice > 0) {
    return parsedPrice;
  }

  const basePrice = Number(product.base_price);
  if (!isNaN(basePrice) && basePrice > 0) {
    return basePrice;
  }

  return 49.99;
}

export const action = async ({ request }) => {
  try {
    const formData = await request.formData();
    const productRaw = formData.get("product");

    if (!productRaw) {
      return json(
        { success: false, error: "No product data" },
        { status: 400 }
      );
    }

    const product = JSON.parse(productRaw);

    // ================= VARIANTS PROCESS =================
    const safeVariants = await Promise.all(
      (product.variants || []).map(async (v, i) => {
        let imageUrl = null;

        // If it's a base64 image, upload it to Cloudinary
        if (v.image && v.image.startsWith("data:image")) {
          try {
            imageUrl = await uploadBase64ToCloudinary(v.image);
          } catch (err) {
            console.error("Cloudinary upload failed:", err);
            imageUrl = null;
          }
        }

        // If base64 upload didn't happen or there was no image, use the existing URL
        if (!imageUrl && v.imageUrl) {
          imageUrl = v.imageUrl;
        }

        const finalPrice = resolveVariantPrice(v, product);

        console.log(
          `[draft-save] variant "${v.name || v.title || i}" raw price:`,
          v.price,
          "-> resolved:",
          finalPrice
        );

        return {
          name: v.name || "",
          size: v.size || "",
          color: v.color || "",
          price: finalPrice,
          image_prompt: v.image_prompt || "",
          imageUrl,
          // title is saved here (derived from name/size/color),
          // so the publish route can match images by title instead of by index.
          title: getVariantTitle(v, i),
        };
      })
    );

    const safeSeoTags = Array.isArray(product.seo_tags)
      ? product.seo_tags
      : product.seoTags || [];

    const saved = await prisma.productDraft.create({
      data: {
        title: product.title || "",
        description: product.description || "",
        features: product.features || [],
        seoTags: safeSeoTags,
        variants: safeVariants,
        status: "DRAFT",
      },
    });

    return json({
      success: true,
      message: "Product saved successfully",
      data: saved,
    });
  } catch (error) {
    return json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
};
