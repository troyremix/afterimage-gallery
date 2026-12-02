const hevcBrands = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs']);
const four = (bytes: Uint8Array, start: number) => String.fromCharCode(...bytes.subarray(start, start + 4));

export function imageMime(bytes: Uint8Array): string | null {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return 'image/png';
  if (four(bytes, 0) === 'RIFF' && four(bytes, 8) === 'WEBP') return 'image/webp';
  if (bytes.length < 16 || four(bytes, 4) !== 'ftyp') return null;
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  if (size < 16 || size > Math.min(4096, bytes.length) || size % 4) return null;
  const brands = [four(bytes, 8)];
  for (let offset = 16; offset < size; offset += 4) brands.push(four(bytes, offset));
  if (brands.includes('avif') || brands.includes('avis')) return null;
  return brands.some(brand => hevcBrands.has(brand)) ? 'image/heic' : null;
}

