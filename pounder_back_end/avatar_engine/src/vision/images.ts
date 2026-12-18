import sharp from 'sharp';
import { createRequire } from 'node:module';

export class UserError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const maxPixels = 36_000_000;
const photoFormats = ['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif'];
const candidateFormats = ['jpeg', 'png', 'webp'];
const require = createRequire(import.meta.url);

function dimensions(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 128 || height < 128) {
    throw new UserError('Use an image at least 128 pixels wide and high.');
  }
  if (width * height > maxPixels) throw new UserError('This photo has too many pixels. Choose a smaller copy.');
}

type HeifImage = {
  get_width(): number;
  get_height(): number;
  free(): void;
  display(target: HeifTarget, callback: (result: HeifTarget | null) => void): void;
};
type HeifTarget = { data: Uint8ClampedArray; width: number; height: number };
async function heifImage(bytes: Buffer) {
  const codec = await require('libheif-js/wasm-bundle.js') as { HeifDecoder: new () => { decode(bytes: Buffer): HeifImage[] } };
  const images = new codec.HeifDecoder().decode(bytes);
  try {
    const first = images[0];
    if (!first) throw new Error('HEIF has no primary image');
    const width = first.get_width(), height = first.get_height();
    dimensions(width, height);
    const target = { data: new Uint8ClampedArray(width * height * 4), width, height };
    const decoded = await new Promise<HeifTarget>((resolve, reject) => {
      first.display(target, result => result ? resolve(result) : reject(new Error('HEIF frame could not be decoded')));
    });
    const pixels = Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength);
    return sharp(pixels, { raw: { width, height, channels: 4 } });
  } finally {
    for (const image of images) image.free();
  }
}

function bitmapImage(bytes: Buffer) {
  if (bytes.length < 54 || bytes.readUInt32LE(14) < 40) throw new Error('Incomplete bitmap header');
  const start = bytes.readUInt32LE(10);
  const width = bytes.readInt32LE(18), signedHeight = bytes.readInt32LE(22);
  const height = Math.abs(signedHeight), depth = bytes.readUInt16LE(28);
  dimensions(width, height);
  if (bytes.readUInt16LE(26) !== 1 || bytes.readUInt32LE(30) !== 0 || ![24, 32].includes(depth)) {
    throw new UserError('Save this BMP as JPEG or PNG and choose it again.');
  }
  const stride = Math.ceil(width * depth / 32) * 4;
  if (start < 14 + bytes.readUInt32LE(14) || start + stride * height > bytes.length) throw new Error('Incomplete bitmap pixels');
  const rgb = Buffer.alloc(width * height * 3);
  const pixelBytes = depth / 8;
  for (let row = 0; row < height; row++) {
    const input = start + (signedHeight < 0 ? row : height - row - 1) * stride;
    for (let column = 0; column < width; column++) {
      const source = input + column * pixelBytes, target = (row * width + column) * 3;
      rgb[target] = bytes[source + 2];
      rgb[target + 1] = bytes[source + 1];
      rgb[target + 2] = bytes[source];
    }
  }
  return sharp(rgb, { raw: { width, height, channels: 3 } });
}

export async function validateImage(bytes: Buffer, candidate = false): Promise<Buffer> {
  if (!bytes.length) throw new UserError('This photo is empty. Choose a saved copy.');
  if (bytes.length > MAX_IMAGE_BYTES) throw new UserError('Choose an image smaller than 10 MB.');
  try {
    let image = sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning', pages: 1 });
    if (!candidate && bytes.toString('ascii', 0, 2) === 'BM') {
      image = bitmapImage(bytes);
    } else {
      const meta = await image.metadata();
      const valid = candidate ? candidateFormats : photoFormats;
      if (!valid.includes(meta.format ?? '')) throw new UserError(candidate ? 'Use a single-frame PNG, JPEG or WebP.' :
        'Choose a JPEG, PNG, WebP, HEIC, AVIF, GIF, TIFF or BMP photo.');
      dimensions(meta.width ?? 0, meta.pageHeight ?? meta.height ?? 0);
      if (candidate && ((meta.pages ?? 1) !== 1 || meta.width !== 1024 || meta.height !== 1024)) {
        throw new UserError('Candidates must be a single 1024 × 1024 image.');
      }
      if (meta.format === 'heif' && meta.compression === 'hevc') image = await heifImage(bytes);
    }
    // Keep one still, upright in sRGB. Strip metadata before storage and analysis.
    image = image.rotate().toColourspace('srgb');
    if (!candidate) image = image.resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true });
    return await image.png().toBuffer();
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError('This photo could not be decoded. Save a JPEG or PNG copy and choose it again.');
  }
}
export function decodeUpload(value: unknown): Buffer {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0 || value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw new UserError('Invalid image upload.');
  return Buffer.from(value, 'base64');
}
