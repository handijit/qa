import { deflateSync, inflateSync } from "node:zlib";

/** An RGBA image, 4 bytes per pixel, row by row. */
type RgbaImage = { width: number; height: number; data: Uint8Array };

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
// Bytes per pixel of the 8-bit colour types: grey, RGB, grey + alpha, RGBA.
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const paeth = (left: number, up: number, upLeft: number): number => {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  return pb <= pc ? up : upLeft;
};

/**
 * Decodes an 8-bit, non-interlaced PNG (what browsers write for screenshots) to RGBA. Other
 * PNGs (palette, 16-bit, interlaced) throw: a baseline must be a screenshot of this tool.
 */
const decodePng = (file: Uint8Array): RgbaImage => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (!SIGNATURE.every((byte, index) => file[index] === byte)) {
    throw new TypeError("decodePng: not a PNG file");
  }
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Uint8Array[] = [];
  for (let at = 8; at + 8 <= file.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8));
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const [depth, colour, , , interlace] = body.subarray(8, 13);
      channels = CHANNELS[colour as number] ?? 0;
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new TypeError(
          `decodePng: only 8-bit, non-interlaced grey or RGB(A) PNGs are read (depth ${depth}, colour type ${colour}, interlace ${interlace})`
        );
      }
    } else if (type === "IDAT") {
      parts.push(body);
    }
    at += 12 + length;
  }
  if (channels === 0) throw new TypeError("decodePng: no IHDR chunk");

  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const left =
        x >= channels ? (pixels[y * stride + x - channels] as number) : 0;
      const up = y > 0 ? (pixels[(y - 1) * stride + x] as number) : 0;
      const upLeft =
        y > 0 && x >= channels
          ? (pixels[(y - 1) * stride + x - channels] as number)
          : 0;
      const value = line[x] as number;
      const predictor = [
        0,
        left,
        up,
        (left + up) >> 1,
        paeth(left, up, upLeft),
      ][filter as number];
      if (predictor === undefined) {
        throw new TypeError(`decodePng: unknown filter ${filter} on row ${y}`);
      }
      pixels[y * stride + x] = (value + predictor) & 0xff;
    }
  }

  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const source = i * channels;
    const grey = channels <= 2;
    data[i * 4] = pixels[source] as number;
    data[i * 4 + 1] = pixels[grey ? source : source + 1] as number;
    data[i * 4 + 2] = pixels[grey ? source : source + 2] as number;
    data[i * 4 + 3] =
      channels === 4
        ? (pixels[source + 3] as number)
        : channels === 2
          ? (pixels[source + 1] as number)
          : 255;
  }
  return { width, height, data };
};

const chunk = (type: string, body: Uint8Array): Uint8Array => {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  out.set(Buffer.from(type, "latin1"), 4);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
};

/** Encodes an RGBA image as a PNG (no filtering: the diff images are small and rare). */
const encodePng = ({ width, height, data }: RgbaImage): Uint8Array => {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw.set(
      data.subarray(y * width * 4, (y + 1) * width * 4),
      y * (width * 4 + 1) + 1
    );
  }
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array(0)),
  ]);
};

/** The result of comparing two images. */
type ImageDiff = {
  /** Pixels that differ by more than the tolerance in any channel. */
  differing: number;
  /** `differing` over the pixel count (1 when the sizes differ). */
  ratio: number;
  /** The current image greyed, differing pixels red; null when the sizes differ. */
  image: RgbaImage | null;
};

/** Compares two images pixel by pixel. */
const diffImages = (
  baseline: RgbaImage,
  current: RgbaImage,
  tolerance: number
): ImageDiff => {
  if (baseline.width !== current.width || baseline.height !== current.height) {
    return { differing: current.width * current.height, ratio: 1, image: null };
  }
  const data = new Uint8Array(current.data.length);
  let differing = 0;
  for (let i = 0; i < data.length; i += 4) {
    let changed = false;
    for (let c = 0; c < 4; c += 1) {
      if (
        Math.abs(
          (baseline.data[i + c] as number) - (current.data[i + c] as number)
        ) > tolerance
      ) {
        changed = true;
      }
    }
    const grey = Math.round(
      ((current.data[i] as number) +
        (current.data[i + 1] as number) +
        (current.data[i + 2] as number)) /
        3
    );
    if (changed) differing += 1;
    data.set(changed ? [220, 30, 30, 255] : [grey, grey, grey, 96], i);
  }
  const pixels = current.width * current.height;
  return {
    differing,
    ratio: pixels === 0 ? 0 : differing / pixels,
    image: { width: current.width, height: current.height, data },
  };
};

export type { ImageDiff, RgbaImage };
export { decodePng, diffImages, encodePng };
