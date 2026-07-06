import OpenAI from "openai";
import { json } from "@remix-run/node";

export const action = async ({ request }) => {
  try {
    const formData = await request.formData();
    const title = formData.get("title");

    if (!title || typeof title !== "string") {
      return json({ error: "Title required" }, { status: 400 });
    }

    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const ai = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "Return ONLY valid JSON. No markdown. No explanation.",
        },
        {
          role: "user",
          content: `
You are a Shopify product generator.

Create a real-world eCommerce product from this title:
${title}

Return ONLY valid JSON.

Schema:
{
  "title": "string",
  "description": "string",
  "features": ["string", "string", "string"],
  "seo_title": "string",
  "seo_description": "string",
  "seo_tags": ["string", "string", "string", "string", "string"],
  "base_price": number,
  "variants": [
    {
      "name": "string",
      "size": "S | M | L",
      "color": "string",
      "price": number,
      "image_prompt": "detailed AI image prompt"
    }
  ]
}
          `,
        },
      ],
      temperature: 0.7,
    });

    const raw = ai.choices?.[0]?.message?.content;

    if (!raw) {
      return json({ error: "Empty AI response" }, { status: 500 });
    }

    let product;

    try {
      product = JSON.parse(raw);
    } catch (err) {
      return json({ error: "Invalid JSON from AI", raw }, { status: 500 });
    }

    // ================= IMAGE GENERATION FIXED =================
    for (const variant of product.variants || []) {
      try {
        const img = await openai.images.generate({
          model: "gpt-image-1",
          prompt: variant.image_prompt,
          size: "1024x1024",
        });

        // ✅ FIX: proper base64 format
        variant.image = img.data?.[0]?.b64_json
          ? `data:image/png;base64,${img.data[0].b64_json}`
          : null;
      } catch (imgErr) {
        variant.image = null;
      }
    }

    return json({ product });
  } catch (error) {
    return json(
      { error: error.message || "Server error" },
      { status: 500 }
    );
  }
};
