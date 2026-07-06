import cloudinary from "./cloudinary.server.js";

export const uploadBase64ToCloudinary = async (base64) => {
  console.log("📥 Function called");

  if (!base64) {
    console.log("⚠️ No base64 received");
    return null;
  }

  console.log("📥 Base64 type:", typeof base64);
  console.log("📥 Preview:", base64.slice(0, 80));

  try {
    let file = base64;

    if (!base64.startsWith("data:image")) {
      file = `data:image/png;base64,${base64}`;
      console.log("🛠️ Prefix added");
    }

    console.log("🚀 Uploading...");

    const res = await cloudinary.uploader.upload(file, {
      folder: "shopgenie/products",
      resource_type: "image",
    });

    console.log("✅ Upload success:", res.secure_url);

    return res.secure_url;
  } catch (err) {
    console.log("❌ Upload failed");
    console.log(err);
    return null;
  }
};
