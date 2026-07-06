import OpenAI from "openai";
import { authenticate } from "../shopify.server";
import cloudinary from "../utils/cloudinary.server";

export const action = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    const formData = await request.formData();
    const title = formData.get("title");

    if (!title) {
      return Response.json({ error: "Title required" }, { status: 400 });
    }

    // ---------------- AI TEXT GENERATION ----------------
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const ai = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Return ONLY valid JSON with title and description.",
        },
        {
          role: "user",
          content: `
Create Shopify product JSON for:
${title}

Return:
{
  "title": "",
  "description": ""
}
          `,
        },
      ],
    });

    const product = JSON.parse(ai.choices[0].message.content);

    const safeTitle = product.title || title;
    const safeDesc = product.description || "AI generated product";

    // ---------------- AI IMAGE GENERATION ----------------
    const imagePrompt = `High quality e-commerce product image of ${safeTitle}, studio lighting, clean white background, professional photography`;

    const image = await openai.images.generate({
      model: "gpt-image-1",
      prompt: imagePrompt,
      size: "1024x1024",
    });

    const aiImage = image.data[0].b64_json;

    // ---------------- CLOUDINARY UPLOAD ----------------
    const uploadResult = await cloudinary.uploader.upload(
      `data:image/png;base64,${aiImage}`,
      {
        folder: "shopgenie-products",
      }
    );

    const imageUrl = uploadResult.secure_url;

    // ---------------- SHOPIFY PRODUCT CREATE ----------------
    const response = await admin.graphql(
      `#graphql
      mutation productCreate($input: ProductInput!) {
        productCreate(input: $input) {
          product {
            id
            title
            descriptionHtml
            status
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
            title: safeTitle,
            descriptionHtml: `<p>${safeDesc}</p>`,
            status: "ACTIVE",
            tags: ["AI", "Auto Generated"],

            // ✅ FIX: IMAGE ADDED HERE
            images: [
              {
                src: imageUrl
              }
            ],
          },
        },
      }
    );

    const result = await response.json();

    const errors = result.data?.productCreate?.userErrors;

    if (errors && errors.length > 0) {
      return Response.json({ error: errors }, { status: 400 });
    }

    return Response.json({
      ai: product,
      image: imageUrl,
      shopify: result.data.productCreate.product,
    });

  } catch (error) {
    console.error("ERROR:", error);

    return Response.json(
      { error: error.message },
      { status: 500 }
    );
  }
};
