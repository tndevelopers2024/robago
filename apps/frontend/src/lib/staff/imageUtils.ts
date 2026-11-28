// src/lib/staff/imageUtils.ts
// Phone cameras produce 3–8 MB photos. Shrinking them in the browser before upload keeps the
// database small and the staff list fast, with no visible loss for an ID photo or a card scan.

/** Scale an image down to `maxDim` px on its longest side and re-encode it as JPEG. */
export async function compressImage(file: Blob, maxDim: number, quality: number): Promise<Blob> {
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
        throw new Error("Couldn't read this image. Please use a JPG or PNG file.");
    }
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process this image.");
    ctx.fillStyle = "#fff"; // JPEG has no transparency; PNGs with a clear background would go black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new Error("Couldn't process this image.");
    return blob;
}
