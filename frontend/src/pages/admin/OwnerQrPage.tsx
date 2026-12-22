import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Download, ExternalLink, Link2, Printer } from "lucide-react";
import { API, fetchProtectedBlob, type SetupStatus } from "@/lib/api";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

const WEBSITE_URL = "https://scantoautoprint.shop";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = cur + " " + words[i];
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) {
        while (i + 1 < words.length && ctx.measureText(cur + " " + words[i + 1] + "…").width <= maxWidth) {
          cur += " " + words[++i];
        }
        if (i < words.length - 1) cur += "…";
        break;
      }
    }
  }
  lines.push(cur);
  return lines;
}

async function buildPosterBlob(shopName: string, qrImg: HTMLImageElement, shopUrl: string): Promise<Blob> {
  const W = 900;
  const H = 1120;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  let logoImg: HTMLImageElement | null = null;
  try {
    logoImg = await loadImage("/images/logo-icon.png");
  } catch {
    logoImg = null;
  }

  ctx.font = `700 18px ${font}`;
  const topLabel = "ScantoAutoPrint Counter QR";
  const topPillW = ctx.measureText(topLabel).width + (logoImg ? 64 : 36);
  const topPillX = (W - topPillW) / 2;
  roundRect(ctx, topPillX, 72, topPillW, 40, 20);
  ctx.fillStyle = "#eff6ff";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#bfdbfe";
  ctx.stroke();
  if (logoImg) ctx.drawImage(logoImg, topPillX + 14, 80, 24, 24);
  ctx.fillStyle = "#1e40af";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(topLabel, topPillX + (logoImg ? 46 : 18), 92);

  ctx.font = `700 42px ${font}`;
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "center";
  const nameLines = wrapLines(ctx, shopName, W - 120, 2);
  let y = 160;
  for (const line of nameLines) {
    ctx.fillText(line, W / 2, y);
    y += 50;
  }

  ctx.font = `400 21px ${font}`;
  ctx.fillStyle = "#64748b";
  ctx.fillText("Scan with your phone camera to upload & print instantly", W / 2, y + 8);

  const qrSize = 480;
  const pad = 22;
  const lockupGap = 14;
  const pillH = 42;
  const websiteGap = 10;
  const websiteH = 24;
  const boxW = qrSize + pad * 2;
  const boxH = pad + qrSize + lockupGap + pillH + websiteGap + websiteH + 16;
  const boxX = (W - boxW) / 2;
  const boxY = y + 40;
  roundRect(ctx, boxX, boxY, boxW, boxH, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, boxX + pad, boxY + pad, qrSize, qrSize);
  ctx.imageSmoothingEnabled = true;

  const pillY = boxY + pad + qrSize + lockupGap;
  const prefix = "Powered by ";
  const brand = "ScantoAutoPrint";
  ctx.font = `500 20px ${font}`;
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = `700 20px ${font}`;
  const brandW = ctx.measureText(brand).width;
  const iconW = logoImg ? 32 : 0;
  const pillW = iconW + prefixW + brandW + 38;
  const pillX = (W - pillW) / 2;
  roundRect(ctx, pillX, pillY, pillW, pillH, 21);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();
  if (logoImg) ctx.drawImage(logoImg, pillX + 16, pillY + 9, 24, 24);
  let textX = pillX + 19 + iconW;
  ctx.textAlign = "left";
  ctx.font = `500 20px ${font}`;
  ctx.fillStyle = "#334155";
  ctx.fillText(prefix, textX, pillY + 21);
  textX += prefixW;
  ctx.font = `700 20px ${font}`;
  ctx.fillStyle = "#0f172a";
  ctx.fillText(brand, textX, pillY + 21);

  ctx.textAlign = "center";
  ctx.font = `600 17px ${font}`;
  ctx.fillStyle = "#1d4ed8";
  ctx.fillText(WEBSITE_URL, W / 2, pillY + pillH + websiteGap + websiteH / 2, boxW - 40);

  ctx.textAlign = "center";
  ctx.font = `500 18px ${font}`;
  ctx.fillStyle = "#64748b";
  let metaY = boxY + boxH + 34;
  if (shopUrl) {
    ctx.fillText(shopUrl, W / 2, metaY, W - 120);
    metaY += 32;
  }
  ctx.fillText("Supports PDF, JPG & PNG · Pay via UPI or Cash", W / 2, metaY);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png");
  });
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function OwnerQrPage() {
  const [shop, setShop] = useState<SetupStatus | null>(null);
  const [qrSrc, setQrSrc] = useState<string>("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    API.me().then(setShop).catch(() => {});
    let objectUrl = "";
    let cancelled = false;
    fetchProtectedBlob("/admin/qr")
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setQrSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  const shopUrl = shop?.slug ? `${window.location.origin}/s/${shop.slug}` : "";

  async function handleDownloadPoster() {
    if (!shop) return;
    setDownloading(true);
    const slug = (shop.slug || "shop").replace(/[^a-z0-9_-]/gi, "-");
    let tempUrl = "";
    try {
      const src =
        qrSrc ||
        (() => {
          return "";
        })();
      let activeSrc = src;
      if (!activeSrc) {
        const blob = await fetchProtectedBlob("/admin/qr");
        tempUrl = URL.createObjectURL(blob);
        activeSrc = tempUrl;
      }
      const readyImg = await loadImage(activeSrc);
      const blob = await buildPosterBlob(shop.name, readyImg, shopUrl);
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${slug}-scantoautoprint-qr.png`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      if (qrSrc) triggerDownload(qrSrc, `${slug}-qr.png`);
    } finally {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      setDownloading(false);
    }
  }

  return (
    <AdminLayout active="qr">
      <div className="noprint mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">
            Shop QR &amp; counter poster
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Print or download your shop QR code for customers to upload files and pay at your counter.
          </p>
        </div>
        {shop?.slug && (
          <a
            href={`/s/${encodeURIComponent(shop.slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <span>Open customer page</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STUDIO_EASE }}
        className="grid gap-6 lg:grid-cols-2"
      >
        <Card className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-brand-50 px-3.5 py-1 text-xs font-bold text-brand-800">
            <img src="/images/logo-icon.png" alt="ScantoAutoPrint" className="h-4 w-4 rounded" />
            <span>ScantoAutoPrint Counter QR</span>
          </div>

          <h2 className="mt-4 font-display text-2xl font-bold text-zinc-950">
            {shop ? shop.name : "Loading…"}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">Scan with your phone camera to upload &amp; print instantly</p>

          <div className="mt-5 inline-flex flex-col items-center rounded-3xl border border-zinc-200 bg-white p-5 shadow-xs">
            {qrSrc ? (
              <img src={qrSrc} alt="Shop QR code" width={240} height={240} className="rounded-lg" />
            ) : (
              <div className="h-[240px] w-[240px] animate-pulse rounded-lg bg-zinc-100" aria-label="Loading QR code" />
            )}
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-paper-50 px-3.5 py-1.5 text-xs text-zinc-700">
              <img src="/images/logo-icon.png" alt="ScantoAutoPrint" className="h-4 w-4 rounded" />
              <span>
                Powered by <strong className="text-zinc-950">ScantoAutoPrint</strong>
              </span>
            </div>
            <a
              href={WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 font-mono text-xs font-semibold text-brand-700 hover:underline"
            >
              {WEBSITE_URL}
            </a>
          </div>

          {shopUrl && <p className="mt-4 break-all font-mono text-xs text-zinc-500">{shopUrl}</p>}
          <p className="mt-1.5 text-xs text-zinc-500">Supports PDF, JPG &amp; PNG · Pay via UPI or Cash</p>

          <div className="noprint mt-6 grid w-full max-w-sm grid-cols-2 gap-3">
            <Button variant="outline" onClick={handleDownloadPoster} disabled={downloading || !shop}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{downloading ? "Exporting…" : "Download PNG"}</span>
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print QR poster</span>
            </Button>
          </div>
        </Card>

        <Card className="noprint space-y-6">
          <div>
            <CardHeader>
              <CardTitle>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                </span>
                Direct upload link
              </CardTitle>
            </CardHeader>
            <p className="text-sm text-zinc-600">
              Customers can scan the QR code or open this link directly from WhatsApp or their browser.
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-paper-50 px-3 py-2.5">
              <code className="truncate font-mono text-xs text-zinc-800">{shopUrl || "Loading shop link…"}</code>
              <CopyButton value={shopUrl} label="Copy link" copiedLabel="Copied!" />
            </div>
          </div>

          <div className="border-t border-zinc-100 pt-5">
            <CardHeader>
              <CardTitle>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Printer className="h-4 w-4" aria-hidden="true" />
                </span>
                Counter setup tips
              </CardTitle>
            </CardHeader>
            <ol className="space-y-3 text-sm leading-relaxed text-zinc-600">
              <li>
                <strong className="block text-zinc-950">1. Print or export high-res PNG</strong>
                Use <em>Download PNG</em> for crisp A4/A5 printing or <em>Print QR poster</em> right from this browser.
              </li>
              <li>
                <strong className="block text-zinc-950">2. Place at eye level</strong>
                Stick it near your counter desk or shop entrance where customers normally queue to send WhatsApp/email
                files.
              </li>
              <li>
                <strong className="block text-zinc-950">3. Test before going live</strong>
                Scan with your phone camera once to verify your B&amp;W and colour rates appear properly.
              </li>
            </ol>
          </div>
        </Card>
      </motion.div>
    </AdminLayout>
  );
}
