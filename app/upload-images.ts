'use client';

import { imageMime } from '@/lib/image-format';

type Decoded = { image: CanvasImageSource; width: number; height: number; close: () => void };
function bitmap(image: ImageBitmap): Decoded {
  return { image, width: image.width, height: image.height, close: () => image.close() };
}

async function nativeImage(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try { return bitmap(await createImageBitmap(file, { imageOrientation: 'from-image' })); }
    catch { /* Some photo types are available to the browser's image element only. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('浏览器未能读取图片'));
      image.src = url;
    });
    return { image, width: image.naturalWidth, height: image.naturalHeight,
      close: () => { image.removeAttribute('src'); URL.revokeObjectURL(url); } };
  } catch (error) { URL.revokeObjectURL(url); throw error; }
}

async function decode(file: File): Promise<Decoded> {
  const mime = imageMime(new Uint8Array(await file.slice(0, 4096).arrayBuffer()));
  if (!mime) throw new Error('请选择 JPEG、PNG、WebP 或 HEIC / HEIF 照片');
  const original = file.type === mime ? file : file.slice(0, file.size, mime);
  try { return await nativeImage(original); }
  catch {
    if (mime !== 'image/heic') throw new Error('图片无法解码，请检查文件是否完整');
    try {
      const { heicTo } = await import('heic-to/csp');
      return bitmap(await heicTo({ blob: original, type: 'bitmap' }));
    } catch { throw new Error('此 HEIC 未能解码。可单独重试，或从相册导出 JPEG 上传。'); }
  }
}

async function resized(source: Decoded, edge: number, quality: number) {
  const ratio = Math.min(1, edge / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * ratio));
  canvas.height = Math.max(1, Math.round(source.height * ratio));
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('设备无法创建展示图，可单独重试');
    ctx.drawImage(source.image, 0, 0, canvas.width, canvas.height);
    const encode = (mime: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, mime, quality));
    const webp = await encode('image/webp');
    if (webp?.type === 'image/webp') return webp;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = await encode('image/jpeg');
    if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('设备未能生成展示图，可单独重试');
    return jpeg;
  } finally { canvas.width = canvas.height = 1; }
}

export async function derivatives(file: File) {
  if (file.size > 30 * 1024 * 1024) throw new Error('单张图片不能超过 30 MB');
  const decoded = await decode(file);
  try {
    if (!decoded.width || !decoded.height || decoded.width * decoded.height > 80_000_000)
      throw new Error('图片像素过大或尺寸无效，单张最多 8000 万像素');
    const display = await resized(decoded, 2400, .9);
    const thumb = await resized(decoded, 640, .8);
    return { display, thumb, width: decoded.width, height: decoded.height };
  } finally { decoded.close(); }
}

