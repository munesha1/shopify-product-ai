// import { json } from "@remix-run/node";
// import { authenticate } from "../shopify.server";
// import { prisma } from "../db.server";

// // Generates a consistent, unique title for each variant.
// // The draft-save route may not always store a "title" field
// // (only name/size/color), so the same logic is reused here
// // to ensure options, variants, and image-matching all use the same title.
// function getVariantTitle(v, index) {
//   if (v.title) return v.title;
//   const parts = [v.name, v.size, v.color].filter(Boolean);
//   return parts.length ? parts.join(" / ") : `Option ${index + 1}`;
// }

// export const action = async ({ request }) => {
//   try {
//     const { admin } = await authenticate.admin(request);

//     const formData = await request.formData();
//     const id = formData.get("id");

//     const draft = await prisma.productDraft.findUnique({
//       where: { id },
//     });

//     if (!draft) {
//       return json({ success: false, error: "Product not found" });
//     }

//     const cleanDescription = (draft.description || "")
//       .replace(/<[^>]*>/g, " ")
//       .replace(/\s+/g, " ")
//       .trim();

//     const variantsRaw = draft.variants || [];

//     // Assign a stable title to each variant (compute once, reuse everywhere)
//     const variantsWithTitle = variantsRaw.map((v, i) => ({
//       ...v,
//       _title: getVariantTitle(v, i),
//     }));

//     // =========================
//     // 1. CREATE PRODUCT
//     // =========================
//     // NOTE: Shopify auto-creates ONE default variant ("Default Title",
//     // price: 0) whenever a product is created without variants. That
//     // default variant is the source of the "$0.00 stuck variant" bug —
//     // it never gets touched by productVariantsBulkCreate below, so it
//     // must be found and updated explicitly (see step 3.5).
//     const createRes = await admin.graphql(
//       `#graphql
//       mutation ProductCreate($input: ProductInput!) {
//         productCreate(input: $input) {
//           product {
//             id
//           }
//           userErrors {
//             field
//             message
//           }
//         }
//       }`,
//       {
//         variables: {
//           input: {
//             title: draft.title,
//             descriptionHtml: cleanDescription,
//             status: "ACTIVE",
//           },
//         },
//       }
//     );

//     const createJson = await createRes.json();
//     const productId = createJson?.data?.productCreate?.product?.id;
//     const createErrors = createJson?.data?.productCreate?.userErrors;

//     if (!productId) {
//       return json({
//         success: false,
//         step: "productCreate",
//         error: createErrors?.length ? createErrors : "Product could not be created",
//       });
//     }

//     // =========================
//     // 2. CREATE OPTIONS
//     // =========================
//     const optionValues = [
//       ...new Set(variantsWithTitle.map((v) => v._title)),
//     ];

//     const optionsRes = await admin.graphql(
//       `#graphql
//       mutation CreateOptions($productId: ID!, $options: [OptionCreateInput!]!) {
//         productOptionsCreate(productId: $productId, options: $options) {
//           userErrors {
//             field
//             message
//           }
//         }
//       }`,
//       {
//         variables: {
//           productId,
//           options: [
//             {
//               name: "Title",
//               values: optionValues.map((v) => ({ name: v })),
//             },
//           ],
//         },
//       }
//     );

//     const optionsJson = await optionsRes.json();
//     const optionsErrors = optionsJson?.data?.productOptionsCreate?.userErrors;
//     if (optionsErrors?.length) {
//       console.error("productOptionsCreate errors:", optionsErrors);
//     }

//     // =========================
//     // 3. VALIDATE PRICES BEFORE SENDING TO SHOPIFY
//     // =========================
//     // If a variant's price is missing/0 in the database, don't silently
//     // publish it as $0.00 — block and tell the caller exactly which
//     // variant needs a price fixed first.
//     const invalidPriceVariants = variantsWithTitle.filter(
//       (v) => !v.price || Number(v.price) <= 0
//     );

//     if (invalidPriceVariants.length) {
//       return json({
//         success: false,
//         step: "priceValidation",
//         error: `These variants have no price set: ${invalidPriceVariants
//           .map((v) => v._title)
//           .join(", ")}. Edit the price for each one before publishing.`,
//       });
//     }

//     // =========================
//     // 3.5 FIND THE AUTO-CREATED DEFAULT VARIANT
//     // =========================
//     // After productOptionsCreate, Shopify's leftover default variant gets
//     // relabelled with the FIRST option value (i.e. variantsWithTitle[0]._title).
//     // That variant already exists — we must UPDATE its price, not try to
//     // create a duplicate for the same title (which either errors or gets
//     // silently skipped, leaving it at $0.00 forever).
//     const existingVariantsFetch = await admin.graphql(
//       `#graphql
//       query GetExistingVariants($id: ID!) {
//         product(id: $id) {
//           variants(first: 50) {
//             nodes {
//               id
//               title
//               price
//             }
//           }
//         }
//       }`,
//       {
//         variables: { id: productId },
//       }
//     );

//     const existingVariantsJson = await existingVariantsFetch.json();
//     const existingVariants =
//       existingVariantsJson?.data?.product?.variants?.nodes || [];

//     console.log(
//       "Existing variants right after productOptionsCreate:",
//       existingVariants
//     );

//     // Split our variants into "already exists in Shopify -> update price"
//     // vs "does not exist yet -> create"
//     const variantsToUpdate = [];
//     const variantsToCreate = [];

//     for (const v of variantsWithTitle) {
//       const match = existingVariants.find((sv) => sv.title === v._title);
//       if (match) {
//         variantsToUpdate.push({ ...v, _shopifyVariantId: match.id });
//       } else {
//         variantsToCreate.push(v);
//       }
//     }

//     // =========================
//     // 4a. UPDATE THE LEFTOVER DEFAULT VARIANT(S) WITH CORRECT PRICE
//     // =========================
//     let updateErrors;

//     if (variantsToUpdate.length) {
//       const updateInput = variantsToUpdate.map((v) => {
//         const price = Number(v.price).toFixed(2);
//         console.log(
//           `[update existing variant "${v._title}"] raw price:`,
//           v.price,
//           "-> sending:",
//           price
//         );
//         return {
//           id: v._shopifyVariantId,
//           price,
//         };
//       });

//       const updateRes = await admin.graphql(
//         `#graphql
//         mutation ProductVariantsBulkUpdate(
//           $productId: ID!
//           $variants: [ProductVariantsBulkInput!]!
//         ) {
//           productVariantsBulkUpdate(productId: $productId, variants: $variants) {
//             productVariants {
//               id
//               title
//               price
//             }
//             userErrors {
//               field
//               message
//             }
//           }
//         }`,
//         {
//           variables: {
//             productId,
//             variants: updateInput,
//           },
//         }
//       );

//       const updateJson = await updateRes.json();
//       updateErrors = updateJson?.data?.productVariantsBulkUpdate?.userErrors;
//       if (updateErrors?.length) {
//         console.error("productVariantsBulkUpdate errors:", updateErrors);
//       }
//     }

//     // =========================
//     // 4b. CREATE THE REMAINING (NEW) VARIANTS
//     // =========================
//     const variantsInput = variantsToCreate.map((v) => {
//       const price = Number(v.price).toFixed(2);

//       console.log(`[create new variant "${v._title}"] raw price:`, v.price, "-> sending:", price);

//       return {
//         optionValues: [
//           {
//             name: v._title,
//             optionName: "Title",
//           },
//         ],
//         price,
//       };
//     });

//     let variantsCreateErrors;

//     if (variantsInput.length) {
//       console.log(
//         "variantsInput being sent to productVariantsBulkCreate:",
//         JSON.stringify(variantsInput, null, 2)
//       );

//       const variantsRes = await admin.graphql(
//         `#graphql
//         mutation ProductVariantsBulkCreate(
//           $productId: ID!
//           $variants: [ProductVariantsBulkInput!]!
//         ) {
//           productVariantsBulkCreate(productId: $productId, variants: $variants) {
//             productVariants {
//               id
//               title
//             }
//             userErrors {
//               field
//               message
//             }
//           }
//         }`,
//         {
//           variables: {
//             productId,
//             variants: variantsInput,
//           },
//         }
//       );

//       const variantsJson = await variantsRes.json();
//       variantsCreateErrors = variantsJson?.data?.productVariantsBulkCreate?.userErrors;
//       if (variantsCreateErrors?.length) {
//         console.error("productVariantsBulkCreate errors:", variantsCreateErrors);
//       }
//     }

//     // =========================
//     // 5. UPLOAD IMAGES (map built by title, not by index)
//     // =========================
//     // key: variant title -> mediaId
//     const mediaByTitle = {};

//     for (const v of variantsWithTitle) {
//       if (!v.imageUrl) continue;

//       const mediaRes = await admin.graphql(
//         `#graphql
//         mutation ProductCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
//           productCreateMedia(productId: $productId, media: $media) {
//             media {
//               id
//             }
//             mediaUserErrors {
//               field
//               message
//             }
//           }
//         }`,
//         {
//           variables: {
//             productId,
//             media: [
//               {
//                 mediaContentType: "IMAGE",
//                 originalSource: v.imageUrl,
//                 alt: v._title,
//               },
//             ],
//           },
//         }
//       );

//       const mediaJson = await mediaRes.json();
//       const mediaId = mediaJson?.data?.productCreateMedia?.media?.[0]?.id;
//       const mediaErrors = mediaJson?.data?.productCreateMedia?.mediaUserErrors;

//       if (mediaErrors?.length) {
//         console.error(`productCreateMedia errors for "${v._title}":`, mediaErrors);
//       }

//       if (mediaId) {
//         mediaByTitle[v._title] = mediaId;
//       }
//     }

//     // =========================
//     // 6. GET VARIANTS (fetch with title so it can be matched)
//     // =========================
//     const variantFetch = await admin.graphql(
//       `#graphql
//       query GetVariants($id: ID!) {
//         product(id: $id) {
//           variants(first: 50) {
//             nodes {
//               id
//               title
//               price
//             }
//           }
//         }
//       }`,
//       {
//         variables: { id: productId },
//       }
//     );

//     const variantFetchJson = await variantFetch.json();
//     const shopifyVariants = variantFetchJson?.data?.product?.variants?.nodes || [];

//     console.log("Final variants on product after create+update:", shopifyVariants);

//     // =========================
//     // 7. ASSIGN IMAGES (TITLE-BASED MATCHING — not by index)
//     // =========================
//     // NOTE: productVariantAppendMedia takes (productId, variantMedia: [...])
//     // where variantMedia is an array of { variantId, mediaIds } objects.
//     // It does NOT take a bare variantId + mediaIds pair — that was the bug
//     // causing "missing required arguments: productId, variantMedia".
//     // We batch every variant that has a matching image into a single call.
//     const variantMediaInput = [];
//     const skippedVariants = [];

//     for (const variant of shopifyVariants) {
//       const mediaId = mediaByTitle[variant.title];

//       if (!mediaId) {
//         // No image existed for this variant — skip it, don't attach someone else's image
//         skippedVariants.push(variant.title);
//         continue;
//       }

//       variantMediaInput.push({
//         variantId: variant.id,
//         mediaIds: [mediaId],
//       });
//     }

//     let attachErrors;

//     if (variantMediaInput.length) {
//       const attachRes = await admin.graphql(
//         `#graphql
//         mutation VariantMediaAttach(
//           $productId: ID!
//           $variantMedia: [ProductVariantAppendMediaInput!]!
//         ) {
//           productVariantAppendMedia(productId: $productId, variantMedia: $variantMedia) {
//             productVariants {
//               id
//             }
//             userErrors {
//               field
//               message
//             }
//           }
//         }`,
//         {
//           variables: {
//             productId,
//             variantMedia: variantMediaInput,
//           },
//         }
//       );

//       const attachJson = await attachRes.json();
//       attachErrors = attachJson?.data?.productVariantAppendMedia?.userErrors;
//       if (attachErrors?.length) {
//         console.error("productVariantAppendMedia errors:", attachErrors);
//       }
//     }

//     // =========================
//     // 8. SAVE TO DB
//     // =========================
//     await prisma.productDraft.update({
//       where: { id },
//       data: {
//         status: "PUBLISHED",
//         shopifyProductId: productId,
//       },
//     });

//     return json({
//       success: true,
//       productId,
//       message: "Product published with variant images successfully",
//       warnings: {
//         optionsErrors: optionsErrors?.length ? optionsErrors : undefined,
//         variantsUpdateErrors: updateErrors?.length ? updateErrors : undefined,
//         variantsCreateErrors: variantsCreateErrors?.length ? variantsCreateErrors : undefined,
//         variantMediaAttachErrors: attachErrors?.length ? attachErrors : undefined,
//         variantsWithoutImage: skippedVariants.length ? skippedVariants : undefined,
//       },
//     });
//   } catch (error) {
//     return json({
//       success: false,
//       error: error?.message || "Failed",
//     });
//   }
// };


import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { prisma } from "../db.server";

/* =========================
   HELPER: VARIANT TITLE
========================= */
function getVariantTitle(v, index) {
  if (v.title) return v.title;
  const parts = [v.name, v.size, v.color].filter(Boolean);
  return parts.length ? parts.join(" / ") : `Option ${index + 1}`;
}

/* =========================
   HELPER: WAIT MEDIA READY
========================= */
async function waitForMediaReady(admin, mediaId, retries = 10) {
  for (let i = 0; i < retries; i++) {
    const res = await admin.graphql(
      `#graphql
      query ($id: ID!) {
        node(id: $id) {
          ... on MediaImage {
            id
            status
          }
        }
      }`,
      {
        variables: { id: mediaId },
      }
    );

    const jsonData = await res.json();
    const media = jsonData?.data?.node;

    if (media?.status === "READY") return true;

    await new Promise((r) => setTimeout(r, 1000));
  }

  return false;
}

/* =========================
   MAIN ACTION
========================= */
export const action = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    const formData = await request.formData();
    const id = formData.get("id");

    const draft = await prisma.productDraft.findUnique({
      where: { id },
    });

    if (!draft) {
      return json({ success: false, error: "Product not found" });
    }

    const cleanDescription = (draft.description || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const variantsRaw = draft.variants || [];

    const variantsWithTitle = variantsRaw.map((v, i) => ({
      ...v,
      _title: getVariantTitle(v, i),
    }));

    /* =========================
       1. CREATE PRODUCT
    ========================= */
    const createRes = await admin.graphql(
      `#graphql
      mutation ProductCreate($input: ProductInput!) {
        productCreate(input: $input) {
          product {
            id
          }
          userErrors {
            field
            message
          }
        }
      }`,
      {
        variables: {
          input: {
            title: draft.title,
            descriptionHtml: cleanDescription,
            status: "ACTIVE",
          },
        },
      }
    );

    const createJson = await createRes.json();
    const productId = createJson?.data?.productCreate?.product?.id;

    if (!productId) {
      return json({
        success: false,
        error: "Product creation failed",
        details: createJson?.data?.productCreate?.userErrors,
      });
    }

    /* =========================
       2. OPTIONS
    ========================= */
    const optionValues = [...new Set(variantsWithTitle.map((v) => v._title))];

    await admin.graphql(
      `#graphql
      mutation CreateOptions($productId: ID!, $options: [OptionCreateInput!]!) {
        productOptionsCreate(productId: $productId, options: $options) {
          userErrors {
            field
            message
          }
        }
      }`,
      {
        variables: {
          productId,
          options: [
            {
              name: "Title",
              values: optionValues.map((v) => ({ name: v })),
            },
          ],
        },
      }
    );

    /* =========================
       3. PRICE VALIDATION
    ========================= */
    const invalidPriceVariants = variantsWithTitle.filter(
      (v) => !v.price || Number(v.price) <= 0
    );

    if (invalidPriceVariants.length) {
      return json({
        success: false,
        error: `Missing prices: ${invalidPriceVariants
          .map((v) => v._title)
          .join(", ")}`,
      });
    }

    /* =========================
       4. FETCH EXISTING VARIANTS
    ========================= */
    const existingRes = await admin.graphql(
      `#graphql
      query ($id: ID!) {
        product(id: $id) {
          variants(first: 50) {
            nodes {
              id
              title
            }
          }
        }
      }`,
      {
        variables: { id: productId },
      }
    );

    const existingJson = await existingRes.json();
    const existingVariants =
      existingJson?.data?.product?.variants?.nodes || [];

    const variantsToUpdate = [];
    const variantsToCreate = [];

    for (const v of variantsWithTitle) {
      const match = existingVariants.find((sv) => sv.title === v._title);
      if (match) {
        variantsToUpdate.push({ ...v, id: match.id });
      } else {
        variantsToCreate.push(v);
      }
    }

    /* =========================
       5. UPDATE VARIANTS
    ========================= */
    if (variantsToUpdate.length) {
      await admin.graphql(
        `#graphql
        mutation ($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $productId, variants: $variants) {
            userErrors {
              field
              message
            }
          }
        }`,
        {
          variables: {
            productId,
            variants: variantsToUpdate.map((v) => ({
              id: v.id,
              price: Number(v.price).toFixed(2),
            })),
          },
        }
      );
    }

    /* =========================
       6. CREATE VARIANTS
    ========================= */
    if (variantsToCreate.length) {
      await admin.graphql(
        `#graphql
        mutation ($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkCreate(productId: $productId, variants: $variants) {
            userErrors {
              field
              message
            }
          }
        }`,
        {
          variables: {
            productId,
            variants: variantsToCreate.map((v) => ({
              optionValues: [
                {
                  name: v._title,
                  optionName: "Title",
                },
              ],
              price: Number(v.price).toFixed(2),
            })),
          },
        }
      );
    }

    /* =========================
       7. UPLOAD MEDIA (FIXED)
    ========================= */
    const mediaByTitle = {};

    for (const v of variantsWithTitle) {
      if (!v.imageUrl) continue;

      const mediaRes = await admin.graphql(
        `#graphql
        mutation ($productId: ID!, $media: [CreateMediaInput!]!) {
          productCreateMedia(productId: $productId, media: $media) {
            media {
              id
            }
            mediaUserErrors {
              field
              message
            }
          }
        }`,
        {
          variables: {
            productId,
            media: [
              {
                mediaContentType: "IMAGE",
                originalSource: v.imageUrl,
                alt: v._title,
              },
            ],
          },
        }
      );

      const mediaJson = await mediaRes.json();
      const mediaId = mediaJson?.data?.productCreateMedia?.media?.[0]?.id;

      if (!mediaId) continue;

      // 🔥 WAIT UNTIL READY (IMPORTANT FIX)
      const ready = await waitForMediaReady(admin, mediaId);

      if (ready) {
        mediaByTitle[v._title] = mediaId;
      }
    }

    /* =========================
       8. FETCH FINAL VARIANTS
    ========================= */
    const finalRes = await admin.graphql(
      `#graphql
      query ($id: ID!) {
        product(id: $id) {
          variants(first: 50) {
            nodes {
              id
              title
            }
          }
        }
      }`,
      { variables: { id: productId } }
    );

    const finalJson = await finalRes.json();
    const shopifyVariants = finalJson?.data?.product?.variants?.nodes || [];

    /* =========================
       9. ATTACH MEDIA (SAFE)
    ========================= */
    const variantMedia = [];

    for (const v of shopifyVariants) {
      const mediaId = mediaByTitle[v.title];
      if (!mediaId) continue;

      variantMedia.push({
        variantId: v.id,
        mediaIds: [mediaId],
      });
    }

    if (variantMedia.length) {
      await admin.graphql(
        `#graphql
        mutation ($productId: ID!, $variantMedia: [ProductVariantAppendMediaInput!]!) {
          productVariantAppendMedia(productId: $productId, variantMedia: $variantMedia) {
            userErrors {
              field
              message
            }
          }
        }`,
        {
          variables: {
            productId,
            variantMedia,
          },
        }
      );
    }

    /* =========================
       10. SAVE DB
    ========================= */
    await prisma.productDraft.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        shopifyProductId: productId,
      },
    });

    return json({
      success: true,
      productId,
      message: "Product published successfully with variant images",
    });
  } catch (error) {
    return json({
      success: false,
      error: error.message || "Unknown error",
    });
  }
};
