import { json } from "@remix-run/node";
import { prisma } from "../db.server";

export const action = async ({ request }) => {
  try {
    // NOTE: the frontend uses useFetcher().submit(...) which sends FormData,
    // not JSON — request.json() was the wrong parser and could silently
    // return undefined for id/field/value.
    const formData = await request.formData();
    const id = formData.get("id");
    const field = formData.get("field");
    const value = formData.get("value");

    if (!id || !field) {
      return json({ success: false, error: "Missing id or field" }, { status: 400 });
    }

    const draft = await prisma.productDraft.findUnique({ where: { id } });

    if (!draft) {
      return json({ success: false, error: "Draft not found" }, { status: 404 });
    }

    let dataToUpdate;

    // Handle nested paths like "variants.0.price"
    if (field.startsWith("variants.")) {
      const [, indexStr, key] = field.split(".");
      const index = Number(indexStr);

      const variants = [...(draft.variants || [])];

      if (!variants[index]) {
        return json({ success: false, error: `Variant at index ${index} not found` }, { status: 400 });
      }

      // Convert to number for numeric fields like price
      const parsedValue = key === "price" ? Number(value) : value;

      variants[index] = {
        ...variants[index],
        [key]: parsedValue,
      };

      dataToUpdate = { variants };
    } else {
      // Top-level fields like "title" or "description"
      dataToUpdate = { [field]: value };
    }

    const updated = await prisma.productDraft.update({
      where: { id },
      data: dataToUpdate,
    });

    return json({
      success: true,
      draft: updated,
    });
  } catch (error) {
    console.error("product-draft update error:", error);
    return json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
};
