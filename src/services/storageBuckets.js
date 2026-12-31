import { supabase } from './supabase.js';

/**
 * Object Storage Upload Helper (#23).
 * Uploads payment proofs / UPI QR codes into Supabase Storage buckets
 * (`payment-proofs` private, `payment-qr` public) instead of storing raw
 * base64 images directly in database text columns.
 * Falls back cleanly to dataUrl if bucket permissions aren't provisioned yet.
 */
function dataUrlToBlob(dataUrl) {
  const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mime }), mime };
}

export async function uploadProofToBucket({ bucket = 'payment-proofs', path, dataUrl }) {
  if (!supabase || !dataUrl || !String(dataUrl).startsWith('data:image/')) {
    return { url: dataUrl, storagePath: null, provider: 'inline_fallback' };
  }
  const parsed = dataUrlToBlob(dataUrl);
  if (!parsed) {
    return { url: dataUrl, storagePath: null, provider: 'inline_fallback' };
  }

  const ext = parsed.mime.includes('png') ? 'png' : parsed.mime.includes('webp') ? 'webp' : 'jpg';
  const objectPath = path || `proofs/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(objectPath, parsed.blob, {
        contentType: parsed.mime,
        upsert: false,
        cacheControl: bucket === 'payment-qr' ? '3600' : '300'
      });
    if (error) {
      return { url: dataUrl, storagePath: null, provider: 'inline_fallback' };
    }
    if (bucket === 'payment-qr') {
      const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
      return { url: data?.publicUrl || dataUrl, storagePath: objectPath, provider: 'supabase_storage' };
    }
    const { data: signed } = await supabase.storage
      .from(bucket)
      .createSignedUrl(objectPath, 300);
    return {
      url: signed?.signedUrl || `bucket://${bucket}/${objectPath}`,
      storagePath: objectPath,
      provider: 'supabase_storage'
    };
  } catch {
    return { url: dataUrl, storagePath: null, provider: 'inline_fallback' };
  }
}
