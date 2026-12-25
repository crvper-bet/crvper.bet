// Fast, mobile-safe client-side image compression helper.
// Shrinks multi-MB phone camera screenshots/QRs down to ~60-140 KB JPEG data URLs
// so uploads succeed quickly on 3G/4G/5G without hanging or hitting storage quotas.

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

export async function compressImageToDataUrl(
  file,
  { maxWidth = 1024, maxHeight = 1024, quality = 0.72, maxOutputChars = 420000 } = {}
) {
  if (!file) throw new Error('No image file selected.');
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large (max 15 MB). Please take a screenshot or choose a smaller file.');
  }

  const rawDataUrl = await readAsDataUrl(file);

  // If running outside a browser canvas environment or already tiny JPEG/WebP, return directly
  if (typeof document === 'undefined' || (rawDataUrl.length < 140000 && /image\/(jpeg|webp)/.test(file.type || ''))) {
    return rawDataUrl;
  }

  try {
    const img = await loadImage(rawDataUrl);
    let { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return rawDataUrl;

    const scale = Math.min(1, maxWidth / w, maxHeight / h);
    let targetW = Math.max(1, Math.round(w * scale));
    let targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    let q = quality;
    let output = rawDataUrl;

    // Try up to 4 progressive compression passes if a high-res screenshot is still large
    for (let pass = 0; pass < 4; pass++) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      output = canvas.toDataURL('image/jpeg', q);
      if (output.length <= maxOutputChars) break;
      q = Math.max(0.45, q - 0.12);
      targetW = Math.max(480, Math.round(targetW * 0.8));
      targetH = Math.max(480, Math.round(targetH * 0.8));
    }

    return output;
  } catch {
    // Fallback if canvas compression fails on unusual mobile image formats
    if (rawDataUrl.length > 900000) {
      throw new Error('Could not optimize this image format on your device. Please upload a JPG or PNG screenshot.');
    }
    return rawDataUrl;
  }
}
