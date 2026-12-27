export type PresetId =
  | "auto"
  | "aadhaar"
  | "pan"
  | "dl"
  | "passport"
  | "a4"
  | "free";

export type PrintLayoutMode = "card" | "passport" | "full";
export type ScanFilterMode = "original" | "enhance" | "bw";

export interface NormalizedCrop {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export interface CropPreset {
  id: PresetId;
  label: string;
  shortLabel: string;
  /** Width / Height ratio in landscape or natural orientation. Null means freeform. */
  aspect: number | null;
  defaultLayout: PrintLayoutMode;
  hint: string;
}

export const CROP_PRESETS: CropPreset[] = [
  {
    id: "auto",
    label: "Auto Detect",
    shortLabel: "Auto Detect",
    aspect: null,
    defaultLayout: "card",
    hint: "Automatically detects card or document borders",
  },
  {
    id: "aadhaar",
    label: "Aadhaar Card",
    shortLabel: "Aadhaar",
    aspect: 85.6 / 54,
    defaultLayout: "card",
    hint: "Standard Aadhaar size (85.6 × 54 mm)",
  },
  {
    id: "pan",
    label: "PAN Card",
    shortLabel: "PAN",
    aspect: 85.6 / 54,
    defaultLayout: "card",
    hint: "Standard PAN size (85.6 × 54 mm)",
  },
  {
    id: "dl",
    label: "Driving / Voter ID",
    shortLabel: "Driving / ID",
    aspect: 85.6 / 54,
    defaultLayout: "card",
    hint: "Standard DL / Voter ID (85.6 × 54 mm)",
  },
  {
    id: "passport",
    label: "Passport Photo",
    shortLabel: "Passport",
    aspect: 35 / 45,
    defaultLayout: "passport",
    hint: "Standard 35 × 45 mm photo",
  },
  {
    id: "a4",
    label: "A4 Document",
    shortLabel: "A4 Doc",
    aspect: 210 / 297,
    defaultLayout: "full",
    hint: "Full A4 paper proportion",
  },
  {
    id: "free",
    label: "Free Crop",
    shortLabel: "Free",
    aspect: null,
    defaultLayout: "full",
    hint: "Drag any corner or side freely",
  },
];

export const FULL_CROP: NormalizedCrop = { x: 0, y: 0, width: 1, height: 1 };

const MAX_CANVAS_SIDE = 3000;
const A4_250_DPI_W = 2067; // 210 mm at 250 DPI
const A4_250_DPI_H = 2923; // 297 mm at 250 DPI

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not load image file"));
    });
    if (typeof img.decode === "function") {
      await img.decode().catch(() => {});
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Draws the image rotated by 0 | 90 | 180 | 270 degrees into an offscreen canvas,
 * capping the longest side to avoid mobile browser canvas memory limits.
 */
export function renderRotatedCanvas(
  img: HTMLImageElement,
  rotationDeg: number
): HTMLCanvasElement {
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swap = normRot === 90 || normRot === 270;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, MAX_CANVAS_SIDE / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = swap ? drawH : drawW;
  canvas.height = swap ? drawW : drawH;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  return canvas;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Adjusts a crop rectangle to match a target aspect ratio (width / height in pixels)
 * while staying centered on the previous crop and clamped inside [0, 1].
 */
export function fitCropToAspect(
  current: NormalizedCrop,
  targetAspectRatio: number,
  imageWidth: number,
  imageHeight: number
): NormalizedCrop {
  if (!imageWidth || !imageHeight || targetAspectRatio <= 0) return current;
  const imageAspect = imageWidth / imageHeight;
  // Normalized ratio = (normW / normH) = targetAspectRatio / imageAspect
  const normRatio = targetAspectRatio / imageAspect;

  const cx = current.x + current.width / 2;
  const cy = current.y + current.height / 2;

  let w = current.width;
  let h = w / normRatio;

  if (h > 0.96) {
    h = 0.92;
    w = h * normRatio;
  }
  if (w > 0.96) {
    w = 0.92;
    h = w / normRatio;
  }

  // Ensure reasonable minimum size
  if (w < 0.12) {
    w = Math.min(0.92, 0.25);
    h = w / normRatio;
  }
  if (h < 0.12) {
    h = Math.min(0.92, 0.25);
    w = h * normRatio;
  }

  const x = clamp(cx - w / 2, 0, 1 - w);
  const y = clamp(cy - h / 2, 0, 1 - h);

  return { x, y, width: w, height: h };
}

export interface AutoDetectResult {
  crop: NormalizedCrop;
  confidence: "high" | "medium" | "low";
  detectedCardLike: boolean;
}

function medianOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Client-side document / ID-card boundary detector.
 * Combines outer-border color distance, Sobel edge energy, and edge-line snapping.
 */
export function detectDocumentBounds(sourceCanvas: HTMLCanvasElement): AutoDetectResult {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW < 20 || srcH < 20) {
    return { crop: FULL_CROP, confidence: "low", detectedCardLike: false };
  }

  const maxSide = 260;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { crop: FULL_CROP, confidence: "low", detectedCardLike: false };
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const total = w * h;
  const lum = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    lum[i] = 0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2];
  }

  // Sample outer 5% border ring to estimate background color & spread
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  const borderLum: number[] = [];
  const bw = Math.max(2, Math.round(w * 0.05));
  const bh = Math.max(2, Math.round(h * 0.05));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < bw || x >= w - bw || y < bh || y >= h - bh) {
        const i = y * w + x;
        const p = i * 4;
        borderR.push(imgData[p]);
        borderG.push(imgData[p + 1]);
        borderB.push(imgData[p + 2]);
        borderLum.push(lum[i]);
      }
    }
  }

  const bgR = medianOf(borderR);
  const bgG = medianOf(borderG);
  const bgB = medianOf(borderB);
  const bgL = medianOf(borderLum);
  const bgMad = medianOf(borderLum.map((v) => Math.abs(v - bgL)));

  // Box-blurred luminance (3x3) for noise-resistant Sobel gradients
  const smooth = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      smooth[i] =
        (lum[i - w - 1] +
          lum[i - w] +
          lum[i - w + 1] +
          lum[i - 1] +
          lum[i] +
          lum[i + 1] +
          lum[i + w - 1] +
          lum[i + w] +
          lum[i + w + 1]) /
        9;
    }
  }

  const gxMap = new Float32Array(total);
  const gyMap = new Float32Array(total);
  const edgeMap = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx =
        -smooth[i - w - 1] +
        smooth[i - w + 1] -
        2 * smooth[i - 1] +
        2 * smooth[i + 1] -
        smooth[i + w - 1] +
        smooth[i + w + 1];
      const gy =
        -smooth[i - w - 1] -
        2 * smooth[i - w] -
        smooth[i - w + 1] +
        smooth[i + w - 1] +
        2 * smooth[i + w] +
        smooth[i + w + 1];
      gxMap[i] = Math.abs(gx);
      gyMap[i] = Math.abs(gy);
      edgeMap[i] = Math.abs(gx) + Math.abs(gy);
    }
  }

  // Foreground confidence per pixel: color difference from background OR local edge density
  const colorThresh = Math.max(38, bgMad * 3.5 + 22);
  const fg = new Uint8Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const p = i * 4;
      const colorDist =
        Math.abs(imgData[p] - bgR) +
        Math.abs(imgData[p + 1] - bgG) +
        Math.abs(imgData[p + 2] - bgB);
      if (colorDist > colorThresh || edgeMap[i] > 72) {
        fg[i] = 1;
      }
    }
  }

  // Row and column foreground projections
  const rowCounts = new Float32Array(h);
  const colCounts = new Float32Array(w);
  let totalFg = 0;
  for (let y = 0; y < h; y++) {
    let rc = 0;
    for (let x = 0; x < w; x++) {
      const v = fg[y * w + x];
      rc += v;
      colCounts[x] += v;
    }
    rowCounts[y] = rc / w;
    totalFg += rc;
  }
  for (let x = 0; x < w; x++) {
    colCounts[x] /= h;
  }

  const fgRatio = totalFg / total;
  // If almost the entire image is uniform or full-frame foreground, keep a clean 2% margin
  if (fgRatio < 0.05) {
    return {
      crop: { x: 0.04, y: 0.04, width: 0.92, height: 0.92 },
      confidence: "low",
      detectedCardLike: false,
    };
  }

  // Find bounding span where projection exceeds a modest threshold
  const rowThresh = 0.08;
  const colThresh = 0.08;

  let top = 0;
  while (top < h - 1 && rowCounts[top] < rowThresh) top++;
  let bottom = h - 1;
  while (bottom > top + 1 && rowCounts[bottom] < rowThresh) bottom--;

  let left = 0;
  while (left < w - 1 && colCounts[left] < colThresh) left++;
  let right = w - 1;
  while (right > left + 1 && colCounts[right] < colThresh) right--;

  // Refine each side by snapping to the peak perpendicular gradient line within ±8%
  const snapRangeY = Math.max(4, Math.round(h * 0.08));
  const snapRangeX = Math.max(4, Math.round(w * 0.08));

  const refineHorizontal = (approxY: number): number => {
    let bestY = approxY;
    let bestScore = -1;
    const minY = Math.max(1, approxY - snapRangeY);
    const maxY = Math.min(h - 2, approxY + snapRangeY);
    for (let y = minY; y <= maxY; y++) {
      let score = 0;
      for (let x = left; x <= right; x++) {
        score += gyMap[y * w + x];
      }
      if (score > bestScore) {
        bestScore = score;
        bestY = y;
      }
    }
    return bestY;
  };

  const refineVertical = (approxX: number): number => {
    let bestX = approxX;
    let bestScore = -1;
    const minX = Math.max(1, approxX - snapRangeX);
    const maxX = Math.min(w - 2, approxX + snapRangeX);
    for (let x = minX; x <= maxX; x++) {
      let score = 0;
      for (let y = top; y <= bottom; y++) {
        score += gxMap[y * w + x];
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
      }
    }
    return bestX;
  };

  top = refineHorizontal(top);
  bottom = refineHorizontal(bottom);
  left = refineVertical(left);
  right = refineVertical(right);

  let nx = left / w;
  let ny = top / h;
  let nw = (right - left) / w;
  let nh = (bottom - top) / h;

  // Guard against collapsed or degenerate boxes
  if (nw < 0.16 || nh < 0.14) {
    return {
      crop: { x: 0.08, y: 0.1, width: 0.84, height: 0.8 },
      confidence: "low",
      detectedCardLike: false,
    };
  }

  // Slight 0.6% outer breathing room so card corners aren't clipped
  const pad = 0.006;
  nx = clamp(nx - pad, 0, 0.9);
  ny = clamp(ny - pad, 0, 0.9);
  nw = clamp(nw + pad * 2, 0.15, 1 - nx);
  nh = clamp(nh + pad * 2, 0.15, 1 - ny);

  const areaFrac = nw * nh;
  const pixelAspect = (nw * srcW) / (nh * srcH);
  const cardRatio = 85.6 / 54;
  const isCardAspect =
    Math.abs(pixelAspect - cardRatio) < 0.35 ||
    Math.abs(pixelAspect - 1 / cardRatio) < 0.2;

  return {
    crop: { x: nx, y: ny, width: nw, height: nh },
    confidence: areaFrac < 0.9 ? "high" : "medium",
    detectedCardLike: isCardAspect,
  };
}

function applyScanFilter(canvas: HTMLCanvasElement, filter: ScanFilterMode): void {
  if (filter === "original") return;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;

  // Sample percentiles for clean auto-levels without clipping text
  const hist = new Uint32Array(256);
  const step = Math.max(1, Math.floor((d.length / 4) / 25000));
  for (let i = 0; i < d.length; i += 4 * step) {
    const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    hist[l]++;
  }
  const sampleTotal = hist.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  let low = 0;
  let high = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc / sampleTotal < 0.02) low = i;
    if (acc / sampleTotal < 0.94) high = i;
  }
  if (high - low < 30) {
    low = 0;
    high = 255;
  }
  const span = high - low;

  for (let i = 0; i < d.length; i += 4) {
    if (filter === "bw") {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Boost whites for crisp paper scan and darken ink slightly
      let v = ((l - low) / span) * 255;
      v = v > 205 ? 255 : v < 45 ? v * 0.75 : v;
      const c = clamp(Math.round(v), 0, 255);
      d[i] = c;
      d[i + 1] = c;
      d[i + 2] = c;
    } else {
      // "enhance": clear color contrast + slight white lift
      d[i] = clamp(Math.round(((d[i] - low) / span) * 255), 0, 255);
      d[i + 1] = clamp(Math.round(((d[i + 1] - low) / span) * 255), 0, 255);
      d[i + 2] = clamp(Math.round(((d[i + 2] - low) / span) * 255), 0, 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function cropToCanvas(
  source: HTMLCanvasElement,
  crop: NormalizedCrop,
  filter: ScanFilterMode
): HTMLCanvasElement {
  const sx = Math.max(0, Math.round(crop.x * source.width));
  const sy = Math.max(0, Math.round(crop.y * source.height));
  const sw = Math.max(10, Math.round(crop.width * source.width));
  const sh = Math.max(10, Math.round(crop.height * source.height));

  const out = document.createElement("canvas");
  out.width = Math.min(sw, source.width - sx);
  out.height = Math.min(sh, source.height - sy);

  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, sx, sy, out.width, out.height, 0, 0, out.width, out.height);

  applyScanFilter(out, filter);
  return out;
}

function drawCutBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
  ctx.restore();
}

export interface ExportPrintOptions {
  frontCanvas: HTMLCanvasElement;
  frontCrop: NormalizedCrop;
  backCanvas?: HTMLCanvasElement | null;
  backCrop?: NormalizedCrop | null;
  layout: PrintLayoutMode;
  filter: ScanFilterMode;
  showCutGuide: boolean;
  passportCopies?: 1 | 4 | 8;
  originalFileName: string;
}

export async function exportPrintReadyFile(
  opts: ExportPrintOptions
): Promise<{ file: File; previewUrl: string }> {
  const frontCropped = cropToCanvas(opts.frontCanvas, opts.frontCrop, opts.filter);
  const backCropped =
    opts.backCanvas && opts.backCrop
      ? cropToCanvas(opts.backCanvas, opts.backCrop, opts.filter)
      : null;

  let finalCanvas: HTMLCanvasElement;

  if (opts.layout === "full" && !backCropped) {
    finalCanvas = frontCropped;
  } else {
    // Compose onto an exact A4 sheet at 250 DPI so SumatraPDF / img2pdf keeps real-world sizes
    finalCanvas = document.createElement("canvas");
    finalCanvas.width = A4_250_DPI_W;
    finalCanvas.height = A4_250_DPI_H;
    const ctx = finalCanvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, A4_250_DPI_W, A4_250_DPI_H);

    if (opts.layout === "card") {
      // Standard CR80 ID card (85.6 × 54 mm) at 250 DPI = 843 × 531 px
      const baseW = Math.round((85.6 / 25.4) * 250);
      const baseH = Math.round((54.0 / 25.4) * 250);

      const drawCard = (card: HTMLCanvasElement, centerY: number) => {
        const isPortrait = card.height > card.width * 1.1;
        const boxW = isPortrait ? baseH : baseW;
        const boxH = isPortrait ? baseW : baseH;
        const scale = Math.min(boxW / card.width, boxH / card.height);
        const drawW = Math.round(card.width * scale);
        const drawH = Math.round(card.height * scale);
        const dx = Math.round((A4_250_DPI_W - drawW) / 2);
        const dy = Math.round(centerY);
        ctx.drawImage(card, dx, dy, drawW, drawH);
        if (opts.showCutGuide) {
          drawCutBorder(ctx, dx, dy, drawW, drawH);
        }
        return drawH;
      };

      const topY = 260;
      const frontH = drawCard(frontCropped, topY);
      if (backCropped) {
        drawCard(backCropped, topY + frontH + 140);
      }
    } else if (opts.layout === "passport") {
      // Standard 35 × 45 mm passport photo at 250 DPI = 344 × 443 px
      const photoW = Math.round((35 / 25.4) * 250);
      const photoH = Math.round((45 / 25.4) * 250);
      const count = opts.passportCopies ?? 4;
      const cols = count === 1 ? 1 : 4;
      const gapX = 75;
      const gapY = 90;
      const gridW = cols * photoW + (cols - 1) * gapX;
      const startX = Math.round((A4_250_DPI_W - gridW) / 2);
      const startY = 220;

      for (let i = 0; i < count; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const dx = startX + col * (photoW + gapX);
        const dy = startY + row * (photoH + gapY);

        // Cover-fit inside 35×45 mm box
        const scale = Math.max(photoW / frontCropped.width, photoH / frontCropped.height);
        const sw = photoW / scale;
        const sh = photoH / scale;
        const sx = (frontCropped.width - sw) / 2;
        const sy = (frontCropped.height - sh) / 2;
        ctx.drawImage(frontCropped, sx, sy, sw, sh, dx, dy, photoW, photoH);
        if (opts.showCutGuide) {
          drawCutBorder(ctx, dx, dy, photoW, photoH);
        }
      }
    } else {
      // Full A4 fallback if both front + back exist
      const margin = 100;
      const availW = A4_250_DPI_W - margin * 2;
      const availH = (A4_250_DPI_H - margin * 3) / 2;
      const drawHalf = (card: HTMLCanvasElement, yStart: number) => {
        const scale = Math.min(availW / card.width, availH / card.height);
        const dw = Math.round(card.width * scale);
        const dh = Math.round(card.height * scale);
        const dx = Math.round((A4_250_DPI_W - dw) / 2);
        ctx.drawImage(card, dx, yStart, dw, dh);
      };
      drawHalf(frontCropped, margin);
      if (backCropped) {
        drawHalf(backCropped, margin * 2 + availH);
      }
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    finalCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode cropped image"))),
      "image/jpeg",
      0.92
    );
  });

  const baseName = opts.originalFileName.replace(/\.(jpe?g|png)$/i, "") || "document";
  const file = new File([blob], `${baseName}-print.jpg`, { type: "image/jpeg" });
  const previewUrl = URL.createObjectURL(blob);
  return { file, previewUrl };
}
