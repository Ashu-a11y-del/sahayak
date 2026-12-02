export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function dataUrlBytes(dataUrl) {
  if (!dataUrl) return 0;
  const base64 = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function dataUrlToBlob(dataUrl) {
  const separator = dataUrl.indexOf(',');
  const header = separator >= 0 ? dataUrl.slice(0, separator) : '';
  const base64 = separator >= 0 ? dataUrl.slice(separator + 1) : dataUrl;
  const mimeMatch = header.match(/data:([^;,]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function blobToDataUrl(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + chunkSize)));
  }
  return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
}

async function loadBitmap(dataUrl) {
  const blob = dataUrlToBlob(dataUrl);
  return createImageBitmap(blob);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export async function resizeImage(dataUrl, maxWidth, maxHeight, quality = 0.8) {
  let bitmap;
  try {
    bitmap = await loadBitmap(dataUrl);
  } catch {
    return dataUrl;
  }

  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let currentQuality = quality;
  let blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: currentQuality });
  let result = await blobToDataUrl(blob);

  while (dataUrlBytes(result) > MAX_IMAGE_BYTES && currentQuality > 0.3) {
    currentQuality -= 0.1;
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: currentQuality });
    result = await blobToDataUrl(blob);
  }

  return result;
}

export async function cropImage(dataUrl, region, viewport) {
  let bitmap;
  try {
    bitmap = await loadBitmap(dataUrl);
  } catch {
    return dataUrl;
  }

  const viewportWidth = viewport?.width || bitmap.width;
  const viewportHeight = viewport?.height || bitmap.height;
  const scaleX = bitmap.width / viewportWidth;
  const scaleY = bitmap.height / viewportHeight;

  const x = clamp(Math.round(region.x * scaleX), 0, bitmap.width - 1);
  const y = clamp(Math.round(region.y * scaleY), 0, bitmap.height - 1);
  const width = clamp(Math.round(region.width * scaleX), 1, bitmap.width - x);
  const height = clamp(Math.round(region.height * scaleY), 1, bitmap.height - y);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
  bitmap.close?.();

  return blobToDataUrl(await canvas.convertToBlob({ type: 'image/png' }));
}
