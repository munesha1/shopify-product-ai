import prisma from "../db.server";

export async function action({ request }) {
  try {
    const body = await request.json();

    const draft = await prisma.productDraft.create({
      data: {
        title: body.title,
        description: body.description,
        features: body.features,
        seoTitle: body.seo_title,
        seoDescription: body.seo_description,
        seoTags: body.seo_tags,
        variants: body.variants,
      },
    });

    return Response.json({ draft });
  } catch (err) {
    return Response.json(
      { error: err.message },
      { status: 500 }
    );
  }
}
