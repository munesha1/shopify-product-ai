import { json } from "@remix-run/node";
import { prisma } from "../db.server";

export const loader = async () => {
  try {
    const products = await prisma.productDraft.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return json({
      success: true,
      data: products,
    });
  } catch (error) {
    return json(
      {
        success: false,
        error: error?.message || "Failed to fetch products",
      },
      { status: 500 }
    );
  }
};
