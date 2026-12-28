/**
 * TeesZone Branded Mockup Generator & Downloader
 * Generates high-resolution PNG presentation containing:
 * - Mandatory Row 1: FRONT VIEW | BACK VIEW
 * - Conditional Row 2: LEFT HAND VIEW / RIGHT HAND VIEW (ONLY when customized)
 * - TeesZone logo in top-right corner
 * - Product, colour, print type & tipping summary in top-left
 * - Deep burgundy (#80011F) footer contact bar (75500 67723 | teeszone.in)
 */

import { assetUrl } from "@/lib/site";

export interface BrandedMockupOptions {
  productName: string;
  frontImageUrl: string;
  backImageUrl?: string;
  leftImageUrl?: string | null;
  rightImageUrl?: string | null;
  colorName?: string;
  companyName?: string;
  printSummary?: string;
}

function loadImageSafe(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      const fallbackImg = new Image();
      fallbackImg.onload = () => resolve(fallbackImg);
      fallbackImg.onerror = reject;
      fallbackImg.src = src;
    };
    img.src = src;
  });
}

export async function generateAndDownloadBrandedMockup(
  options: BrandedMockupOptions
): Promise<{ dataUrl: string; fileName: string }> {
  const hasLeft = Boolean(options.leftImageUrl);
  const hasRight = Boolean(options.rightImageUrl);
  const hasSideViews = hasLeft || hasRight;
  const width = 2400;
  const height = hasSideViews ? 2280 : 1400;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas context not available");
  }

  // 1. Premium Light Cream Background
  ctx.fillStyle = "#FAF8F5";
  ctx.fillRect(0, 0, width, height);

  // Subtle Top Burgundy Accent Stripe
  ctx.fillStyle = "#80011F";
  ctx.fillRect(0, 0, width, 6);

  // 2. Top-Left Header: Product & Customization Title
  ctx.fillStyle = "#231F20";
  ctx.font = "bold 42px Montserrat, Poppins, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const displayTitle = options.companyName
    ? `${options.companyName} — ${options.productName}`
    : options.productName;
  ctx.fillText(displayTitle.slice(0, 62), 90, 46);

  // Subtitle
  ctx.fillStyle = "#736A6E";
  ctx.font = "600 22px Poppins, sans-serif";
  const colorText = options.colorName ? `Colour: ${options.colorName} • ` : "";
  const printText = options.printSummary ? ` • ${options.printSummary}` : "";
  const viewCount = 2 + (hasLeft ? 1 : 0) + (hasRight ? 1 : 0);
  ctx.fillText(
    `${colorText}${viewCount}-View Customised Mockup Presentation${printText}`,
    90,
    102
  );

  // 3. Top-Right Header: TeesZone Logo Branding
  try {
    const logoImg = await loadImageSafe(assetUrl("/logo.webp"));
    const logoRatio = logoImg.width / logoImg.height;
    const logoH = 68;
    const logoW = Math.round(logoH * logoRatio);
    ctx.drawImage(logoImg, width - 90 - logoW, 44, logoW, logoH);
  } catch {
    ctx.fillStyle = "#80011F";
    ctx.font = "900 38px Montserrat, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("TEESZONE", width - 90, 48);
  }

  const contentTop = 160;
  const viewWidth = 1040;
  const viewHeight = hasSideViews ? 860 : 980;
  const leftColX = 100;
  const rightColX = 1260;

  const drawContainedGarmentWithLabel = async (
    imgUrl: string,
    label: string,
    boxX: number,
    boxY: number
  ) => {
    try {
      const img = await loadImageSafe(imgUrl);
      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;

      const scale = Math.min(viewWidth / imgW, viewHeight / imgH) * 0.94;
      const renderW = Math.round(imgW * scale);
      const renderH = Math.round(imgH * scale);

      const renderX = boxX + Math.round((viewWidth - renderW) / 2);
      const renderY = boxY + Math.round((viewHeight - renderH) / 2);

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.08)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 14;
      ctx.drawImage(img, renderX, renderY, renderW, renderH);
      ctx.restore();
    } catch {
      ctx.fillStyle = "#EAE5DE";
      ctx.fillRect(boxX + 100, boxY + 100, viewWidth - 200, viewHeight - 200);
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const centerX = boxX + viewWidth / 2;
    const badgeY = boxY + viewHeight + 22;

    ctx.fillStyle = "rgba(128, 1, 31, 0.08)";
    drawRoundedRect(ctx, centerX - 130, badgeY - 18, 260, 36, 18);
    ctx.fill();

    ctx.fillStyle = "#80011F";
    ctx.font = "bold 18px Poppins, sans-serif";
    ctx.fillText(label, centerX, badgeY);
    ctx.restore();
  };

  const frontSrc = options.frontImageUrl || "/products/polo-black-front-3d.png";
  const backSrc =
    options.backImageUrl ||
    (options.frontImageUrl.includes("back") ? options.frontImageUrl : "/products/polo-black-back-3d.png");

  // Mandatory Views: Front View (Left) & Back View (Right)
  await drawContainedGarmentWithLabel(frontSrc, "FRONT VIEW", leftColX, contentTop);
  await drawContainedGarmentWithLabel(backSrc, "BACK VIEW", rightColX, contentTop);

  // Conditional Row 2: Draw ONLY side views that actually contain customization elements
  if (hasLeft || hasRight) {
    const row2Top = contentTop + viewHeight + 90;
    if (hasLeft && hasRight) {
      await drawContainedGarmentWithLabel(options.leftImageUrl!, "LEFT HAND VIEW", leftColX, row2Top);
      await drawContainedGarmentWithLabel(options.rightImageUrl!, "RIGHT HAND VIEW", rightColX, row2Top);
    } else if (hasLeft) {
      const centerColX = Math.round((width - viewWidth) / 2);
      await drawContainedGarmentWithLabel(options.leftImageUrl!, "LEFT HAND VIEW", centerColX, row2Top);
    } else if (hasRight) {
      const centerColX = Math.round((width - viewWidth) / 2);
      await drawContainedGarmentWithLabel(options.rightImageUrl!, "RIGHT HAND VIEW", centerColX, row2Top);
    }
  }

  // Bottom Deep Burgundy Contact Bar
  const footerHeight = 90;
  const footerY = height - footerHeight;

  ctx.fillStyle = "#80011F";
  ctx.fillRect(0, footerY, width, footerHeight);

  ctx.fillStyle = "#FFF8F2";
  ctx.font = "600 24px Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const contactText = "📞  75500 67723          🌐  teeszone.in          ✨  Custom Corporate Apparel & Uniforms";
  ctx.fillText(contactText, width / 2, footerY + footerHeight / 2);

  const dataUrl = canvas.toDataURL("image/png");
  const safeFilename = `${options.productName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-custom-mockup.png`;
  const link = document.createElement("a");
  link.download = safeFilename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { dataUrl, fileName: safeFilename };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
