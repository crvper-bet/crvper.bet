// Fast, mobile-safe client-side image validation & compression helper.
// Shrinks multi-MB phone camera screenshots/QRs cleanly while preserving aspect ratio
// so uploads succeed reliably on 3G/4G/5G without hitting storage quotas.

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateImageFile(file, { maxSizeBytes = 10 * 1024 * 1024 } = {}) {
  if (!file) throw new Error('No image file selected.');

  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  const hasValidMime = type ? ALLOWED_MIME_TYPES.has(type) : false;
  const hasValidExt = name ? ALLOWED_EXTENSIONS.test(name) : false;

  if (!hasValidMime && !hasValidExt) {
    throw new Error('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.');
  }
  if (type && !ALLOWED_MIME_TYPES.has(type)) {
    throw new Error('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.');
  }
  if (file.size > maxSizeBytes) {
    throw new Error(`Image is too large (${formatBytes(file.size)}). Maximum allowed size is ${formatBytes(maxSizeBytes)}.`);
  }
}

function readAsDataUrl(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (ev) => {
      if (ev.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(45, Math.round((ev.loaded / ev.total) * 45));
        onProgress(pct);
      }
    };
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
  {
    maxWidth = 1024,
    maxHeight = 1280,
    quality = 0.78,
    maxOutputChars = 360000,
    maxSizeBytes = 10 * 1024 * 1024,
    onProgress
  } = {}
) {
  validateImageFile(file, { maxSizeBytes });
  onProgress?.(10);

  const rawDataUrl = await readAsDataUrl(file, onProgress);
  onProgress?.(55);

  if (typeof document === 'undefined' || (rawDataUrl.length <= 160000 && /image\/(jpeg|webp|png)/.test(file.type || ''))) {
    onProgress?.(100);
    return rawDataUrl;
  }

  try {
    const img = await loadImage(rawDataUrl);
    onProgress?.(70);
    let { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) {
      onProgress?.(100);
      return rawDataUrl;
    }

    const scale = Math.min(1, maxWidth / w, maxHeight / h);
    let targetW = Math.max(1, Math.round(w * scale));
    let targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onProgress?.(100);
      return rawDataUrl;
    }

    let q = quality;
    let output = rawDataUrl;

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

    onProgress?.(100);
    return output;
  } catch {
    if (rawDataUrl.length > 900000) {
      throw new Error('Could not optimize this image format on your device. Please upload a JPG or PNG screenshot.');
    }
    onProgress?.(100);
    return rawDataUrl;
  }
}

// Optimize Admin QR upload without adding any border/padding or cropping original aspect ratio
export async function optimizeQrImageToDataUrl(file) {
  validateImageFile(file, { maxSizeBytes: 10 * 1024 * 1024 });
  const rawDataUrl = await readAsDataUrl(file);
  if (typeof document === 'undefined' || rawDataUrl.length <= 320000) {
    return rawDataUrl;
  }

  const img = await loadImage(rawDataUrl);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) return rawDataUrl;

  const scale = Math.min(1, 900 / Math.max(w, h));
  let targetW = Math.max(1, Math.round(w * scale));
  let targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  // Keep PNG for crisp QR edges when it fits; fallback to high-quality WebP/JPEG if needed
  canvas.width = targetW;
  canvas.height = targetH;
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let out = canvas.toDataURL('image/png');
  if (out.length <= 360000) return out;

  for (const q of [0.9, 0.8, 0.68]) {
    out = canvas.toDataURL('image/webp', q);
    if (out.length <= 360000) return out;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.85);
}
