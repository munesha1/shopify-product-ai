import prisma from "../db.server";
import { json } from "@remix-run/node";

export const loader = async ({ params }) => {
  try {
    if (!params.id) {
      return json({ error: "Missing ID" }, { status: 400 });
    }

    const product = await prisma.productDraft.findUnique({
      where: { id: params.id },
    });

    if (!product) {
      return json({ error: "Not found" }, { status: 404 });
    }

    return json({ product });
  } catch (err) {
    console.log("LOADER ERROR:", err);

    return json(
      { error: err.message },
      { status: 500 }
    );
  }
};
