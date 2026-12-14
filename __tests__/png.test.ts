import { deflateSync } from "node:zlib";

import { describe, expect, test } from "vitest";

import { decodePng, diffImages, encodePng } from "../lib/helpers/png.helper";
import type { RgbaImage } from "../lib/helpers/png.helper";

const image = (
  width: number,
  height: number,
  fill: (i: number) => number[]
): RgbaImage => {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set(fill(i), i * 4);
  return { width, height, data };
};

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
};

/** A PNG of raw 8-bit samples, each row with the given filter, as an encoder would write it. */
const png = (
  width: number,
  height: number,
  colour: number,
  samples: number[],
  filters: number[],
  { depth = 8, interlace = 0, header = true } = {}
): Uint8Array => {
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colour] ?? 1;
  const stride = width * channels;
  const raw: number[] = [];
  for (let y = 0; y < height; y += 1) {
    const filter = filters[y % filters.length] as number;
    raw.push(filter);
    for (let x = 0; x < stride; x += 1) {
      const value = samples[y * stride + x] as number;
      const left =
        x >= channels ? (samples[y * stride + x - channels] as number) : 0;
      const up = y > 0 ? (samples[(y - 1) * stride + x] as number) : 0;
      const upLeft =
        y > 0 && x >= channels
          ? (samples[(y - 1) * stride + x - channels] as number)
          : 0;
      const predictor = [
        0,
        left,
        up,
        (left + up) >> 1,
        paeth(left, up, upLeft),
        0,
      ][filter] as number;
      raw.push((value - predictor) & 0xff);
    }
  }
  const chunk = (type: string, body: Uint8Array): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, Buffer.from(body), Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([depth, colour, 0, 0, interlace], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ...(header ? [chunk("IHDR", ihdr)] : []),
    chunk("tEXt", Buffer.from("x")),
    chunk("IDAT", deflateSync(Buffer.from(raw))),
    chunk("IEND", new Uint8Array(0)),
  ]);
};

describe("png", () => {
  test("should round-trip an RGBA image through encode and decode", () => {
    const original = image(3, 2, (i) => [i * 10, 255 - i, i * 3, 128 + i]);
    const decoded = decodePng(encodePng(original));
    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(2);
    expect([...decoded.data]).toEqual([...original.data]);
  });

  test("should undo every filter of RGB rows", () => {
    const samples = Array.from(
      { length: 3 * 3 * 5 },
      (_, i) => (i * 37 + 11) & 0xff
    );
    const decoded = decodePng(png(3, 5, 2, samples, [0, 1, 2, 3, 4]));
    expect(decoded.data[0]).toBe(samples[0]);
    expect(decoded.data[3]).toBe(255);
    const last = 3 * 5 - 1;
    expect([...decoded.data.subarray(last * 4, last * 4 + 3)]).toEqual(
      samples.slice(last * 3, last * 3 + 3)
    );
  });

  test("should read grey and grey-with-alpha images", () => {
    expect([...decodePng(png(1, 1, 0, [90], [0])).data]).toEqual([
      90, 90, 90, 255,
    ]);
    expect([...decodePng(png(1, 1, 4, [90, 30], [0])).data]).toEqual([
      90, 90, 90, 30,
    ]);
  });

  test("should refuse what a screenshot never is", () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(
      /not a PNG/
    );
    expect(() =>
      decodePng(png(1, 1, 2, [1, 2, 3], [0], { depth: 16 }))
    ).toThrow(/only 8-bit/);
    expect(() => decodePng(png(1, 1, 3, [1], [0]))).toThrow(/colour type 3/);
    expect(() =>
      decodePng(png(1, 1, 2, [1, 2, 3], [0], { interlace: 1 }))
    ).toThrow(/interlace 1/);
    expect(() =>
      decodePng(png(1, 1, 2, [1, 2, 3], [0], { header: false }))
    ).toThrow(/no IHDR/);
    expect(() => decodePng(png(1, 1, 2, [1, 2, 3], [5]))).toThrow(
      /unknown filter 5/
    );
  });
});

describe("diffImages", () => {
  const grey = image(2, 2, () => [100, 100, 100, 255]);

  test("should count pixels past the tolerance and paint them red", () => {
    const changed = image(2, 2, (i) =>
      i === 0 ? [140, 100, 100, 255] : [105, 100, 100, 255]
    );
    const result = diffImages(grey, changed, 16);
    expect(result.differing).toBe(1);
    expect(result.ratio).toBe(0.25);
    expect([...(result.image?.data.subarray(0, 4) ?? [])]).toEqual([
      220, 30, 30, 255,
    ]);
    expect(result.image?.data[7]).toBe(96);
  });

  test("should call a size change a full difference without an image", () => {
    expect(
      diffImages(
        grey,
        image(1, 2, () => [0, 0, 0, 255]),
        0
      )
    ).toEqual({ differing: 2, ratio: 1, image: null });
  });

  test("should give an empty image a zero ratio", () => {
    const empty = image(0, 0, () => []);
    expect(diffImages(empty, empty, 0).ratio).toBe(0);
  });
});
