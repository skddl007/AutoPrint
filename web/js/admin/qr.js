adminNav("qr");

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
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

async function buildPosterBlob(shop, qrImg, shopUrl) {
  const W = 900;
  const H = 1120;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  let logoImg = null;
  try { logoImg = await loadImage("../images/logo-icon.png"); } catch {}

  // Top brand pill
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

  // Shop name
  ctx.font = `700 42px ${font}`;
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "center";
  const nameLines = wrapLines(ctx, shop.name, W - 120, 2);
  let y = 160;
  for (const line of nameLines) {
    ctx.fillText(line, W / 2, y);
    y += 50;
  }

  // Scan instruction
  ctx.font = `400 21px ${font}`;
  ctx.fillStyle = "#64748b";
  ctx.fillText("Scan with your phone camera to upload & print instantly", W / 2, y + 8);

  // QR frame enclosing QR bitmap + tightly attached Powered by ScantoAutoPrint lockup
  const qrSize = 480;
  const pad = 22;
  const lockupGap = 14;
  const pillH = 42;
  const boxW = qrSize + pad * 2;
  const boxH = pad + qrSize + lockupGap + pillH + 18;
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

  // ScantoAutoPrint mention tightly inside QR frame just below QR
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

  // URL + supported formats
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
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png");
  });
}

function triggerDownload(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

API.me().then(s => {
  $("#name").textContent = s.name;
  const shopUrl = s.slug ? `${location.origin}/s/${s.slug}` : "";
  if (shopUrl) {
    $("#url").textContent = shopUrl;
    $("#copy-url").textContent = shopUrl;
    $("#open-shop").href = `/s/${encodeURIComponent(s.slug)}`;
    $("#open-shop").classList.remove("hide");
  }

  $("#copy-btn").onclick = async () => {
    if (!shopUrl) return;
    try {
      await navigator.clipboard.writeText(shopUrl);
      $("#copy-btn").textContent = "Copied!";
      setTimeout(() => { $("#copy-btn").textContent = "Copy link"; }, 1800);
    } catch {
      prompt("Copy your shop link:", shopUrl);
    }
  };

  const img = new Image();
  img.src = "/admin/qr";
  img.width = 240;
  img.alt = "Shop QR code";
  $("#qr").appendChild(img);

  const slug = (s.slug || "shop").replace(/[^a-z0-9_-]/gi, "-");
  $("#download").onclick = async () => {
    const btn = $("#download");
    btn.disabled = true;
    try {
      const readyImg = img.complete && img.naturalWidth > 0 ? img : await loadImage("/admin/qr");
      const blob = await buildPosterBlob(s, readyImg, shopUrl);
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${slug}-scantoautoprint-qr.png`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      triggerDownload("/admin/qr", `${slug}-qr.png`);
    } finally {
      btn.disabled = false;
    }
  };
});
