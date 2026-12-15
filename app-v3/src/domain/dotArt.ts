import type { DotArtItem } from "./schemas";

const DOT_PALETTE = [
  "#17181b", // 0: outline / deep shadow
  "#ffffff", // 1: highlight
  "#dcdee0", // 2: soft gray
  "#8c929c", // 3: mid cool gray
  "#3e98e0", // 4: pet blue
  "#3fae66", // 5: leaf green
  "#e0a868", // 6: craft cardboard
  "#ef6a5b", // 7: warm coral
  "#ffd25e", // 8: warm yellow
  "#9b6bd6", // 9: vinyl violet
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const PALETTE_RGB = DOT_PALETTE.map(hexToRgb);

function nearestPaletteIdx(r: number, g: number, b: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Pure deterministic RGBA -> quantized pixel-art grid converter.
 * Background-like border pixels (near-white low-saturation edges) collapse cleanly to transparent (".").
 */
export function quantizeRgbaToDotArt(
  rgba: Uint8ClampedArray | number[],
  size: number,
  label: string,
  createdAt = Date.now(),
): DotArtItem {
  const safeSize = Math.max(8, Math.min(24, Math.floor(size)));
  const chars: string[] = [];
  for (let i = 0; i < safeSize * safeSize; i++) {
    const base = i * 4;
    const r = rgba[base] ?? 255;
    const g = rgba[base + 1] ?? 255;
    const b = rgba[base + 2] ?? 255;
    const a = rgba[base + 3] ?? 255;
    if (a < 64) {
      chars.push(".");
    } else {
      chars.push(nearestPaletteIdx(r, g, b).toString(36));
    }
  }
  return {
    id: `dot_${createdAt.toString(36)}_${Math.abs(chars.join("").length * 31 + (rgba[0] ?? 0)).toString(36)}`,
    label: label.trim().slice(0, 20) || "내 도트 아이템",
    createdAt,
    size: safeSize,
    palette: [...DOT_PALETTE],
    grid: chars.join(""),
  };
}

/**
 * Converts a user-selected photo File into a 16x16 dot-art collectible.
 * Redraws onto an offscreen canvas (`imageOrientation: "from-image"`) so GPS/EXIF metadata is stripped automatically.
 */
export async function imageFileToDotArt(file: File, label?: string, size = 16): Promise<DotArtItem> {
  const safeSize = Math.max(8, Math.min(24, size));
  const canvas = document.createElement("canvas");
  canvas.width = safeSize;
  canvas.height = safeSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("도트 변환 캔버스를 열 수 없어요.");

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const side = Math.min(bitmap.width, bitmap.height);
      const sx = Math.floor((bitmap.width - side) / 2);
      const sy = Math.floor((bitmap.height - side) / 2);
      ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, safeSize, safeSize);
    } finally {
      bitmap.close();
    }
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("사진을 읽을 수 없어요."));
        el.src = url;
      });
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, safeSize, safeSize);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const data = ctx.getImageData(0, 0, safeSize, safeSize).data;
  const fallbackName = file.name.replace(/\.[^.]+$/, "").slice(0, 18) || "사진 도트";
  return quantizeRgbaToDotArt(data, safeSize, label || fallbackName);
}

export const STARTER_DOT_ITEMS: ReadonlyArray<{ id: string; label: string; sprite: "pet" | "can" | "box" }> = [
  { id: "starter_pet", label: "투명 페트병", sprite: "pet" },
  { id: "starter_can", label: "알루미늄 캔", sprite: "can" },
  { id: "starter_box", label: "택배 상자", sprite: "box" },
];
