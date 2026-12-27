import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Check,
  CreditCard,
  FileText,
  FlipHorizontal2,
  IdCard,
  Maximize2,
  Plus,
  RotateCcw,
  RotateCw,
  ScanLine,
  Scissors,
  Sparkles,
  Trash2,
  UserSquare2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import {
  CROP_PRESETS,
  FULL_CROP,
  detectDocumentBounds,
  exportPrintReadyFile,
  fitCropToAspect,
  loadImageFromFile,
  renderRotatedCanvas,
  type NormalizedCrop,
  type PresetId,
  type PrintLayoutMode,
  type ScanFilterMode,
} from "@/lib/imageCropUtils";

interface SideState {
  file: File;
  img: HTMLImageElement;
  rotation: number;
  canvas: HTMLCanvasElement;
  previewDataUrl: string;
  crop: NormalizedCrop;
  autoDetected: boolean;
}

type DragMode =
  | "move"
  | "nw"
  | "ne"
  | "sw"
  | "se"
  | "n"
  | "s"
  | "e"
  | "w";

interface DragSession {
  mode: DragMode;
  startX: number;
  startY: number;
  startCrop: NormalizedCrop;
  rectWidth: number;
  rectHeight: number;
  imgAspect: number;
}

export interface ImageCropResult {
  file: File;
  previewUrl: string;
  summaryLabel: string;
}

interface ImageCropModalProps {
  open: boolean;
  sourceFile: File | null;
  onOpenChange: (open: boolean) => void;
  onUseOriginal: (file: File) => void;
  onApply: (result: ImageCropResult) => void;
}

const MIN_CROP_FRAC = 0.08;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function presetIcon(id: PresetId) {
  switch (id) {
    case "auto":
      return <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />;
    case "aadhaar":
    case "dl":
      return <IdCard className="h-3.5 w-3.5" aria-hidden="true" />;
    case "pan":
      return <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />;
    case "passport":
      return <UserSquare2 className="h-3.5 w-3.5" aria-hidden="true" />;
    case "a4":
      return <FileText className="h-3.5 w-3.5" aria-hidden="true" />;
    case "free":
      return <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function ImageCropModal({
  open,
  sourceFile,
  onOpenChange,
  onUseOriginal,
  onApply,
}: ImageCropModalProps) {
  const [activeSide, setActiveSide] = useState<"front" | "back">("front");
  const [frontSide, setFrontSide] = useState<SideState | null>(null);
  const [backSide, setBackSide] = useState<SideState | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadErr, setLoadErr] = useState("");

  const [presetId, setPresetId] = useState<PresetId>("auto");
  const [portraitRatio, setPortraitRatio] = useState(false);
  const [layout, setLayout] = useState<PrintLayoutMode>("card");
  const [filter, setFilter] = useState<ScanFilterMode>("original");
  const [showCutGuide, setShowCutGuide] = useState(true);
  const [passportCopies, setPassportCopies] = useState<1 | 4 | 8>(4);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const backInputRef = useRef<HTMLInputElement>(null);

  const currentSide = activeSide === "back" && backSide ? backSide : frontSide;

  const setCurrentSide = useCallback(
    (updater: (prev: SideState) => SideState) => {
      if (activeSide === "back") {
        setBackSide((prev) => (prev ? updater(prev) : prev));
      } else {
        setFrontSide((prev) => (prev ? updater(prev) : prev));
      }
    },
    [activeSide]
  );

  const initSideFromFile = useCallback(async (file: File): Promise<SideState> => {
    const img = await loadImageFromFile(file);
    const canvas = renderRotatedCanvas(img, 0);
    const detection = detectDocumentBounds(canvas);
    const previewDataUrl = canvas.toDataURL("image/jpeg", 0.88);
    return {
      file,
      img,
      rotation: 0,
      canvas,
      previewDataUrl,
      crop: detection.crop,
      autoDetected: detection.confidence !== "low",
    };
  }, []);

  // Load initial image whenever modal opens for a new source file
  useEffect(() => {
    if (!open || !sourceFile) return;
    let cancelled = false;
    setLoadingImg(true);
    setLoadErr("");
    setActiveSide("front");
    setBackSide(null);
    setPresetId("auto");
    setPortraitRatio(false);
    setFilter("original");

    initSideFromFile(sourceFile)
      .then((side) => {
        if (cancelled) return;
        setFrontSide(side);
        // Smart default layout based on detected shape
        const cw = side.crop.width * side.canvas.width;
        const ch = side.crop.height * side.canvas.height;
        const ratio = cw / Math.max(1, ch);
        const looksLikeCard =
          Math.abs(ratio - 85.6 / 54) < 0.4 || Math.abs(ratio - 54 / 85.6) < 0.25;
        setLayout(looksLikeCard ? "card" : "full");
      })
      .catch((e) => {
        if (!cancelled) {
          setLoadErr(e instanceof Error ? e.message : "Could not open image");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingImg(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, sourceFile, initSideFromFile]);

  const activePreset = useMemo(
    () => CROP_PRESETS.find((p) => p.id === presetId) ?? CROP_PRESETS[0],
    [presetId]
  );

  const lockedAspect = useMemo(() => {
    if (!activePreset.aspect) return null;
    return portraitRatio ? 1 / activePreset.aspect : activePreset.aspect;
  }, [activePreset, portraitRatio]);

  function handleSelectPreset(id: PresetId) {
    setPresetId(id);
    const preset = CROP_PRESETS.find((p) => p.id === id);
    if (!preset || !currentSide) return;

    setLayout(preset.defaultLayout);

    if (id === "auto") {
      const det = detectDocumentBounds(currentSide.canvas);
      setCurrentSide((s) => ({ ...s, crop: det.crop, autoDetected: true }));
      return;
    }

    if (preset.aspect) {
      // Auto-pick landscape or portrait based on image orientation for A4, landscape default for ID cards
      const usePortrait =
        id === "a4"
          ? currentSide.canvas.height >= currentSide.canvas.width
          : id === "passport"
            ? false
            : false;
      setPortraitRatio(usePortrait);
      const targetAspect = usePortrait ? 1 / preset.aspect : preset.aspect;
      setCurrentSide((s) => ({
        ...s,
        crop: fitCropToAspect(s.crop, targetAspect, s.canvas.width, s.canvas.height),
        autoDetected: false,
      }));
    }
  }

  function handleFlipRatio() {
    if (!activePreset.aspect || !currentSide) return;
    const nextPortrait = !portraitRatio;
    setPortraitRatio(nextPortrait);
    const targetAspect = nextPortrait ? 1 / activePreset.aspect : activePreset.aspect;
    setCurrentSide((s) => ({
      ...s,
      crop: fitCropToAspect(s.crop, targetAspect, s.canvas.width, s.canvas.height),
    }));
  }

  function handleRotate(delta: number) {
    if (!currentSide) return;
    const nextRot = ((currentSide.rotation + delta) % 360 + 360) % 360;
    const canvas = renderRotatedCanvas(currentSide.img, nextRot);
    const previewDataUrl = canvas.toDataURL("image/jpeg", 0.88);
    const det = detectDocumentBounds(canvas);
    const nextCrop = lockedAspect
      ? fitCropToAspect(det.crop, lockedAspect, canvas.width, canvas.height)
      : det.crop;
    setCurrentSide((s) => ({
      ...s,
      rotation: nextRot,
      canvas,
      previewDataUrl,
      crop: nextCrop,
      autoDetected: !lockedAspect && det.confidence !== "low",
    }));
  }

  function handleRunAutoDetect() {
    if (!currentSide) return;
    setPresetId("auto");
    const det = detectDocumentBounds(currentSide.canvas);
    setCurrentSide((s) => ({
      ...s,
      crop: det.crop,
      autoDetected: true,
    }));
  }

  function handleResetFull() {
    if (!currentSide) return;
    setPresetId("free");
    setCurrentSide((s) => ({ ...s, crop: FULL_CROP, autoDetected: false }));
  }

  async function handleBackFilePicked(f: File | undefined) {
    if (!f) return;
    if (!/\.(jpe?g|png)$/i.test(f.name)) {
      setLoadErr("Back side must be a JPG or PNG image");
      return;
    }
    setLoadingImg(true);
    setLoadErr("");
    try {
      const side = await initSideFromFile(f);
      if (lockedAspect) {
        side.crop = fitCropToAspect(side.crop, lockedAspect, side.canvas.width, side.canvas.height);
      }
      setBackSide(side);
      setActiveSide("back");
      setLayout("card");
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "Could not load back side image");
    } finally {
      setLoadingImg(false);
    }
  }

  // Pointer drag handlers for moving & resizing crop box
  function startDrag(mode: DragMode, e: React.PointerEvent) {
    if (!currentSide || !stageRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...currentSide.crop },
      rectWidth: rect.width,
      rectHeight: rect.height,
      imgAspect: currentSide.canvas.width / currentSide.canvas.height,
    };
  }

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      const session = dragRef.current;
      if (!session) return;

      const dx = (e.clientX - session.startX) / session.rectWidth;
      const dy = (e.clientY - session.startY) / session.rectHeight;
      const s = session.startCrop;
      let next: NormalizedCrop = { ...s };

      if (session.mode === "move") {
        next.x = clamp(s.x + dx, 0, 1 - s.width);
        next.y = clamp(s.y + dy, 0, 1 - s.height);
      } else if (!lockedAspect) {
        // Free-form 8-handle resize
        let left = s.x;
        let top = s.y;
        let right = s.x + s.width;
        let bottom = s.y + s.height;

        if (session.mode.includes("w")) left = clamp(s.x + dx, 0, right - MIN_CROP_FRAC);
        if (session.mode.includes("e")) right = clamp(s.x + s.width + dx, left + MIN_CROP_FRAC, 1);
        if (session.mode.includes("n")) top = clamp(s.y + dy, 0, bottom - MIN_CROP_FRAC);
        if (session.mode.includes("s")) bottom = clamp(s.y + s.height + dy, top + MIN_CROP_FRAC, 1);

        next = { x: left, y: top, width: right - left, height: bottom - top };
      } else {
        // Aspect-ratio locked resize
        const normRatio = lockedAspect / session.imgAspect; // normWidth / normHeight

        const sRight = s.x + s.width;
        const sBottom = s.y + s.height;

        if (session.mode === "e" || session.mode === "w") {
          const rawW =
            session.mode === "e"
              ? clamp(s.width + dx, MIN_CROP_FRAC, 1 - s.x)
              : clamp(s.width - dx, MIN_CROP_FRAC, sRight);
          const cy = s.y + s.height / 2;
          let w = rawW;
          let h = w / normRatio;
          if (h > 1) {
            h = 1;
            w = h * normRatio;
          }
          const x = session.mode === "e" ? s.x : clamp(sRight - w, 0, 1 - w);
          const y = clamp(cy - h / 2, 0, 1 - h);
          next = { x, y, width: w, height: h };
        } else if (session.mode === "n" || session.mode === "s") {
          const rawH =
            session.mode === "s"
              ? clamp(s.height + dy, MIN_CROP_FRAC, 1 - s.y)
              : clamp(s.height - dy, MIN_CROP_FRAC, sBottom);
          const cx = s.x + s.width / 2;
          let h = rawH;
          let w = h * normRatio;
          if (w > 1) {
            w = 1;
            h = w / normRatio;
          }
          const y = session.mode === "s" ? s.y : clamp(sBottom - h, 0, 1 - h);
          const x = clamp(cx - w / 2, 0, 1 - w);
          next = { x, y, width: w, height: h };
        } else {
          // Corner handles: anchor opposite corner
          const anchorRight = session.mode.includes("w");
          const anchorBottom = session.mode.includes("n");
          const anchorX = anchorRight ? sRight : s.x;
          const anchorY = anchorBottom ? sBottom : s.y;

          const candW = anchorRight ? s.width - dx : s.width + dx;
          const candH = anchorBottom ? s.height - dy : s.height + dy;

          let w = Math.abs(dx) >= Math.abs(dy) ? candW : candH * normRatio;
          w = Math.max(MIN_CROP_FRAC, w);
          let h = w / normRatio;
          if (h < MIN_CROP_FRAC) {
            h = MIN_CROP_FRAC;
            w = h * normRatio;
          }

          const maxW = anchorRight ? anchorX : 1 - anchorX;
          const maxH = anchorBottom ? anchorY : 1 - anchorY;
          if (w > maxW) {
            w = maxW;
            h = w / normRatio;
          }
          if (h > maxH) {
            h = maxH;
            w = h * normRatio;
          }

          next = {
            x: anchorRight ? anchorX - w : anchorX,
            y: anchorBottom ? anchorY - h : anchorY,
            width: w,
            height: h,
          };
        }
      }

      setCurrentSide((prev) => ({ ...prev, crop: next, autoDetected: false }));
    }

    function onPointerUp() {
      dragRef.current = null;
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [lockedAspect, setCurrentSide]);

  async function handleConfirmApply() {
    if (!frontSide) return;
    setExporting(true);
    setLoadErr("");
    try {
      const effectiveLayout: PrintLayoutMode = backSide && layout === "full" ? "card" : layout;
      const { file, previewUrl } = await exportPrintReadyFile({
        frontCanvas: frontSide.canvas,
        frontCrop: frontSide.crop,
        backCanvas: backSide?.canvas ?? null,
        backCrop: backSide?.crop ?? null,
        layout: effectiveLayout,
        filter,
        showCutGuide,
        passportCopies,
        originalFileName: frontSide.file.name,
      });

      const presetName =
        presetId === "auto"
          ? effectiveLayout === "card"
            ? "Auto ID Size"
            : "Auto Cropped"
          : activePreset.shortLabel;
      const sidesText = backSide ? "Front + Back" : "Cropped";
      const sizeText =
        effectiveLayout === "card"
          ? "85.6×54mm on A4"
          : effectiveLayout === "passport"
            ? `${passportCopies}× Passport on A4`
            : "Full A4 fit";

      onApply({
        file,
        previewUrl,
        summaryLabel: `${presetName} · ${sidesText} · ${sizeText}`,
      });
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "Could not prepare cropped image");
    } finally {
      setExporting(false);
    }
  }

  const imageCssFilter =
    filter === "bw"
      ? "grayscale(1) contrast(1.28) brightness(1.04)"
      : filter === "enhance"
        ? "contrast(1.16) brightness(1.04) saturate(1.06)"
        : "none";

  const cropPercent = currentSide
    ? {
        left: `${currentSide.crop.x * 100}%`,
        top: `${currentSide.crop.y * 100}%`,
        width: `${currentSide.crop.width * 100}%`,
        height: `${currentSide.crop.height * 100}%`,
      }
    : null;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-white text-slate-900 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-h-[92vh] sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-elevated focus:outline-none overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:py-3 sm:px-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogPrimitive.Title className="font-display text-base font-bold text-slate-950 sm:text-lg truncate">
                  Crop &amp; Prepare for Print
                </DialogPrimitive.Title>
                {currentSide?.autoDetected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Sparkles className="h-3 w-3" />
                    Auto-detected
                  </span>
                )}
              </div>
              <DialogPrimitive.Description className="text-xs text-slate-500 truncate">
                {activePreset.hint}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              aria-label="Close crop dialog"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>

          {/* Preset Pills */}
          <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 sm:px-5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {CROP_PRESETS.map((p) => {
                const selected = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                      selected
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    {presetIcon(p.id)}
                    <span>{p.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Front / Back Tabs when ID card mode or back side present */}
            {(layout === "card" || backSide) && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveSide("front")}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                      activeSide === "front"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Front Side
                  </button>
                  {backSide ? (
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => setActiveSide("back")}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                          activeSide === "back"
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        )}
                      >
                        Back Side
                      </button>
                      <button
                        type="button"
                        title="Remove back side"
                        onClick={() => {
                          setBackSide(null);
                          setActiveSide("front");
                        }}
                        className="ml-0.5 rounded-md p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => backInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Back Side (2-in-1 A4)
                    </button>
                  )}
                </div>
                <input
                  ref={backInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  onChange={(e) => {
                    handleBackFilePicked(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
              </div>
            )}
          </div>

          {/* Interactive Crop Stage */}
          <div className="relative flex-1 min-h-[260px] flex items-center justify-center bg-slate-950 p-3 sm:p-4 overflow-hidden select-none">
            {loadingImg && (
              <div className="text-sm font-medium text-slate-300 animate-pulse">
                Loading &amp; detecting document area…
              </div>
            )}

            {!loadingImg && loadErr && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-950/70 px-4 py-3 text-xs text-rose-200">
                {loadErr}
              </div>
            )}

            {!loadingImg && currentSide && cropPercent && (
              <div
                ref={stageRef}
                className="relative inline-block max-h-[46vh] sm:max-h-[48vh] max-w-full overflow-hidden rounded-lg shadow-2xl touch-none"
                style={{
                  aspectRatio: `${currentSide.canvas.width} / ${currentSide.canvas.height}`,
                }}
              >
                <img
                  src={currentSide.previewDataUrl}
                  alt="Crop preview"
                  draggable={false}
                  className="block h-full w-full object-contain pointer-events-none"
                  style={{ filter: imageCssFilter }}
                />

                {/* Crop Box + Outer Dim Mask */}
                <div
                  onPointerDown={(e) => startDrag("move", e)}
                  style={{
                    ...cropPercent,
                    boxShadow: "0 0 0 9999px rgba(3, 7, 18, 0.62)",
                  }}
                  className="absolute cursor-move border-2 border-white shadow-[inset_0_0_0_1px_rgba(79,70,229,0.7)]"
                >
                  {/* Rule of thirds grid */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    <div className="border-r border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-b border-white/25" />
                    <div className="border-r border-white/25" />
                    <div className="border-r border-white/25" />
                    <div />
                  </div>

                  {/* Corner Handles */}
                  {(
                    [
                      { m: "nw", cls: "-left-3 -top-3 cursor-nwse-resize", dot: "left-2 top-2" },
                      { m: "ne", cls: "-right-3 -top-3 cursor-nesw-resize", dot: "right-2 top-2" },
                      { m: "sw", cls: "-left-3 -bottom-3 cursor-nesw-resize", dot: "left-2 bottom-2" },
                      { m: "se", cls: "-right-3 -bottom-3 cursor-nwse-resize", dot: "right-2 bottom-2" },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.m}
                      onPointerDown={(e) => startDrag(h.m, e)}
                      className={cn("absolute h-7 w-7 touch-none", h.cls)}
                    >
                      <span
                        className={cn(
                          "absolute h-3.5 w-3.5 rounded-full border-2 border-indigo-600 bg-white shadow",
                          h.dot
                        )}
                      />
                    </div>
                  ))}

                  {/* Edge Handles */}
                  <div
                    onPointerDown={(e) => startDrag("n", e)}
                    className="absolute -top-2.5 left-1/2 h-5 w-10 -translate-x-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-1 w-6 rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => startDrag("s", e)}
                    className="absolute -bottom-2.5 left-1/2 h-5 w-10 -translate-x-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-1 w-6 rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => startDrag("w", e)}
                    className="absolute -left-2.5 top-1/2 h-10 w-5 -translate-y-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-6 w-1 rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => startDrag("e", e)}
                    className="absolute -right-2.5 top-1/2 h-10 w-5 -translate-y-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-6 w-1 rounded-full bg-white shadow" />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Image Tools + Print Layout Bar */}
          <div className="space-y-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            {/* Transform & Scan Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRotate(-90)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRotate(90)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>+90°</span>
                </button>
                {activePreset.aspect && (
                  <button
                    type="button"
                    onClick={handleFlipRatio}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    <span>Flip Ratio</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunAutoDetect}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  <span>Auto Detect</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetFull}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <span>Full</span>
                </button>
              </div>

              {/* Scan Filter Selector */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "original", label: "Original" },
                    { id: "enhance", label: "Clear Scan" },
                    { id: "bw", label: "B&W Crisp" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      "rounded-md px-2 py-1 font-semibold transition-colors",
                      filter === f.id
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Print Sheet Size Options */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                  Print Size:
                </span>
                <button
                  type="button"
                  onClick={() => setLayout("card")}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                    layout === "card"
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Actual ID Size on A4
                </button>
                <button
                  type="button"
                  onClick={() => setLayout("passport")}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                    layout === "passport"
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Passport on A4
                </button>
                <button
                  type="button"
                  disabled={Boolean(backSide)}
                  onClick={() => setLayout("full")}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-40",
                    layout === "full"
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Fit Full A4
                </button>
              </div>

              <div className="flex items-center gap-3">
                {layout === "passport" && (
                  <div className="inline-flex items-center gap-1 text-xs">
                    {([1, 4, 8] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setPassportCopies(cnt)}
                        className={cn(
                          "rounded-md border px-2 py-0.5 font-mono font-semibold",
                          passportCopies === cnt
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 text-slate-600"
                        )}
                      >
                        {cnt}×
                      </button>
                    ))}
                  </div>
                )}

                {layout !== "full" && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={showCutGuide}
                      onChange={(e) => setShowCutGuide(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <Scissors className="h-3.5 w-3.5 text-slate-400" />
                    <span>Cut outline</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:py-3 sm:px-5">
            <Button
              variant="outline"
              className="min-h-[44px] touch-manipulation"
              onClick={() => {
                if (sourceFile) onUseOriginal(sourceFile);
              }}
              disabled={!sourceFile || exporting}
            >
              Use Original (Skip)
            </Button>
            <Button
              className="min-h-[44px] touch-manipulation"
              onClick={handleConfirmApply}
              disabled={!frontSide || loadingImg || exporting}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{exporting ? "Preparing print sheet…" : "Apply & Ready to Print"}</span>
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
