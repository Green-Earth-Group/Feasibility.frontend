import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

export interface Comparison {
  oldSize: { width: number; height: number };
  newSize: { width: number; height: number };
  diffPixels: number;
  ratio: number;
  diff: Buffer;
}

/** Pads an image with white to the given size, so pages of different heights can still be compared. */
function pad(img: PNG, width: number, height: number): PNG {
  if (img.width === width && img.height === height) return img;
  const out = new PNG({ width, height });
  out.data.fill(255);
  PNG.bitblt(img, out, 0, 0, img.width, img.height, 0, 0);
  return out;
}

/** Pixel diff of two PNG screenshots. A height difference counts as differing pixels. */
export function comparePngs(oldPng: Buffer, newPng: Buffer): Comparison {
  const a = PNG.sync.read(oldPng);
  const b = PNG.sync.read(newPng);
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const pa = pad(a, width, height);
  const pb = pad(b, width, height);
  const diff = new PNG({ width, height });
  const diffPixels = pixelmatch(pa.data, pb.data, diff.data, width, height, { threshold: 0.1 });
  return {
    oldSize: { width: a.width, height: a.height },
    newSize: { width: b.width, height: b.height },
    diffPixels,
    ratio: diffPixels / (width * height),
    diff: PNG.sync.write(diff),
  };
}
