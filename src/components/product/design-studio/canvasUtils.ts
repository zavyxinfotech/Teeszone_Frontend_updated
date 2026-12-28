/**
 * Design Studio Canvas Utilities
 * High-performance, pixel-accurate HTML5 Canvas & AI image processing utilities for:
 * 1. AI-Powered Background Removal (via backend Apache-2.0 ORMBG ONNX / optional remove.bg API)
 * 2. Luminance-Preserving 12-Colour Logo Recolouring (Canvas pixel manipulation + safe SVG support)
 * 3. Precision Image Cropping with PNG Transparency
 * 4. Composite Garment Image Generation (Garment + Front/Back Design Layers)
 */

import {
  buildTippingSvgString,
  tippingSvgToDataUrl,
  type CustomerTippingConfig,
  type TippingGeometryOffsets,
} from "./tippingRenderer";
import { ensureFontLoaded } from "@/lib/fontLoader";

const CLIENT_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";

export interface PublicTippingColorDTO {
  id: number;
  color_name: string;
  color_code: string;
  allow_collar: boolean;
  allow_sleeve: boolean;
  display_order: number;
}

export interface PublicTippingConfigPayload {
  global: {
    tipping_enabled: boolean;
    single_tipping_enabled: boolean;
    double_tipping_enabled: boolean;
    allow_custom_colors: boolean;
    allow_independent_sleeves: boolean;
    allow_independent_front_back: boolean;
    allow_independent_double_colors: boolean;
    allow_customer_thickness: boolean;
    allow_customer_spacing: boolean;
    default_thickness: number;
    default_spacing: number;
    default_collar_color: string;
    default_left_sleeve_color: string;
    default_right_sleeve_color: string;
    embroidery_enabled?: boolean;
    embroidery_min_qty?: number;
    shared_mockup_config?: {
      use_shared_model_set: boolean;
      default_color_slug: string;
      front_model_url: string | null;
      back_model_url: string | null;
      left_model_url: string | null;
      right_model_url: string | null;
    };
  };
  productConfig: {
    tipping_enabled: boolean;
    single_tipping_enabled: boolean;
    double_tipping_enabled: boolean;
    collar_tipping_enabled: boolean;
    collar_tipping_type: "none" | "single" | "double";
    collar_tipping_colour: string;
    collar_stripe_thickness: number;
    collar_stripe_spacing: number;
    left_sleeve_tipping_enabled: boolean;
    left_sleeve_tipping_type: "none" | "single" | "double";
    left_sleeve_tipping_colour: string;
    left_sleeve_stripe_thickness: number;
    left_sleeve_stripe_spacing: number;
    right_sleeve_tipping_enabled: boolean;
    right_sleeve_tipping_type: "none" | "single" | "double";
    right_sleeve_tipping_colour: string;
    right_sleeve_stripe_thickness: number;
    right_sleeve_stripe_spacing: number;
    sync_both_sleeves: boolean;
    sync_front_back: boolean;
    allowed_color_ids?: number[] | null;
    geometry_config?: TippingGeometryOffsets | null;
    overlay_assets?: Record<string, string | null> | null;
    logo_config?: {
      logo_enabled: boolean;
      bg_removal_enabled: boolean;
      crop_enabled: boolean;
      allowed_formats: string[];
      max_resolution_px: number;
      max_file_size_mb: number;
      embroidery_enabled: boolean;
      printing_enabled: boolean;
    } | null;
    embroidery_min_qty_override?: number | null;
    mockup_override_config?: {
      use_override: boolean;
      front_model_url: string | null;
      back_model_url: string | null;
      left_model_url: string | null;
      right_model_url: string | null;
    } | null;
    thickness_min?: number;
    thickness_max?: number;
  } | null;
  colors: PublicTippingColorDTO[];
}

export async function fetchPublicTippingConfig(
  productIdOrSlug?: string
): Promise<PublicTippingConfigPayload | null> {
  try {
    const q = productIdOrSlug
      ? `?productSlug=${encodeURIComponent(productIdOrSlug)}`
      : "";
    const res = await fetch(`${CLIENT_API_URL}/tipping/config${q}`, {
      method: "GET",
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.data) return null;
    return json.data as PublicTippingConfigPayload;
  } catch {
    return null;
  }
}

export type TshirtView = "front" | "back" | "left" | "right";

export const PRINTABLE_PHYSICAL_CM: Record<
  TshirtView,
  { widthCm: number; heightCm: number }
> = {
  front: { widthCm: 28.0, heightCm: 35.0 },
  back: { widthCm: 30.0, heightCm: 37.5 },
  left: { widthCm: 11.0, heightCm: 18.0 },
  right: { widthCm: 11.0, heightCm: 18.0 },
};

export function pctToPhysicalCm(
  widthPct: number,
  heightPct: number,
  view: TshirtView
): { widthCm: number; heightCm: number } {
  const area = PRINTABLE_PHYSICAL_CM[view] || PRINTABLE_PHYSICAL_CM.front;
  return {
    widthCm: Number(((widthPct / 100) * area.widthCm).toFixed(1)),
    heightCm: Number(((heightPct / 100) * area.heightCm).toFixed(1)),
  };
}

export function physicalCmToPct(
  widthCm: number,
  heightCm: number,
  view: TshirtView
): { width: number; height: number } {
  const area = PRINTABLE_PHYSICAL_CM[view] || PRINTABLE_PHYSICAL_CM.front;
  return {
    width: Math.max(5, Math.min(95, Number(((widthCm / area.widthCm) * 100).toFixed(2)))),
    height: Math.max(5, Math.min(95, Number(((heightCm / area.heightCm) * 100).toFixed(2)))),
  };
}

export interface DynamicTshirtColorDTO {
  id: number;
  color_name: string;
  color_slug: string;
  color_code: string;
  display_order: number;
  views: Record<TshirtView, string | null>;
  view_proxies: Record<TshirtView, string | null>;
}

export async function fetchActiveTshirtColors(): Promise<DynamicTshirtColorDTO[]> {
  const res = await fetch(`${CLIENT_API_URL}/tshirt-colors`, {
    method: "GET",
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(json?.data)) {
    throw new Error(json?.message || "Failed to fetch T-shirt colours.");
  }
  return json.data;
}

export function resolveApiMediaUrl(urlOrPath: string): string {
  if (!urlOrPath) return "";
  if (urlOrPath.startsWith("/api/")) {
    const base = CLIENT_API_URL.replace(/\/api\/?$/, "");
    return `${base}${urlOrPath}`;
  }
  return urlOrPath;
}

export interface LogoColorOption {
  id?: number;
  name: string;
  hex: string;
  displayOrder?: number;
}

export async function fetchActiveLogoColors(): Promise<LogoColorOption[]> {
  const res = await fetch(`${CLIENT_API_URL}/logo-colors`, {
    method: "GET",
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(json?.data)) {
    throw new Error(json?.message || "Failed to fetch active logo colours.");
  }
  return json.data.map(
    (item: {
      id: number;
      color_name: string;
      color_code: string;
      display_order?: number;
    }) => ({
      id: Number(item.id),
      name: String(item.color_name),
      hex: String(item.color_code).toUpperCase(),
      displayOrder:
        typeof item.display_order === "number" ? item.display_order : 0,
    })
  );
}

export interface CropArea {
  x: number; // percentage 0 - 100
  y: number; // percentage 0 - 100
  width: number; // percentage 0 - 100
  height: number; // percentage 0 - 100
}

/**
 * Converts a non-data URL (e.g., same-origin media proxy or blob URL) to a PNG data URL
 * so it can be cleanly sent to the backend AI background removal endpoint.
 */
async function ensureDataUrl(sourceUrl: string): Promise<string> {
  if (sourceUrl.startsWith("data:")) return sourceUrl;

  const img = await loadImage(sourceUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/png");
}

/**
 * Uploads the original customer logo to the backend S3 private asset service + MySQL logo_assets table.
 */
export async function uploadOriginalLogoToBackend(
  dataUrl: string,
  options: {
    fileName?: string;
    draftUuid?: string | null;
    token?: string | null;
  } = {}
): Promise<{
  id: number;
  guest_secret?: string;
  original_url?: string | null;
} | null> {
  try {
    const res = await fetch(`${CLIENT_API_URL}/logo/upload-original`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: JSON.stringify({
        dataUrl,
        fileName: options.fileName || "logo.png",
        ...(options.draftUuid ? { draftUuid: options.draftUuid } : {}),
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.data?.id) return null;
    return json.data;
  } catch {
    return null;
  }
}

/**
 * Persists the final cropped & recoloured logo asset to private S3 + MySQL logo_assets table.
 * Only called on final save / Crop & Use, never during temporary colour browsing.
 */
export async function saveFinalLogoToBackend(
  logoAssetId: number,
  finalDataUrl: string,
  options: {
    selectedColorId?: number | null;
    backgroundRemoved?: boolean;
    draftUuid?: string | null;
    guestSecret?: string | null;
    token?: string | null;
  } = {}
): Promise<boolean> {
  try {
    const res = await fetch(`${CLIENT_API_URL}/logo/${logoAssetId}/final`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.guestSecret ? { "x-logo-secret": options.guestSecret } : {}),
      },
      body: JSON.stringify({
        dataUrl: finalDataUrl,
        ...(options.selectedColorId !== undefined
          ? { selectedColorId: options.selectedColorId }
          : {}),
        ...(options.backgroundRemoved !== undefined
          ? { backgroundRemoved: options.backgroundRemoved }
          : {}),
        ...(options.draftUuid ? { draftUuid: options.draftUuid } : {}),
        ...(options.guestSecret ? { guestSecret: options.guestSecret } : {}),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Calls the backend AI background removal service (Apache-2.0 ORMBG ONNX / optional remove.bg).
 * Returns a transparent PNG data URL at full original resolution.
 */
export async function removeBackgroundAI(
  sourceUrl: string,
  options: {
    fileName?: string;
    signal?: AbortSignal;
    logoAssetId?: number | null;
    guestSecret?: string | null;
    token?: string | null;
    draftUuid?: string | null;
  } = {}
): Promise<{
  imageDataUrl: string;
  provider: string;
  cached: boolean;
  logoAsset?: { id: number; processed_url?: string | null } | null;
}> {
  const isInternalMedia =
    sourceUrl.includes("/api/upload/media/") || sourceUrl.startsWith("teeszone/");

  const payload = {
    ...(isInternalMedia
      ? { imageUrl: sourceUrl }
      : { dataUrl: await ensureDataUrl(sourceUrl) }),
    fileName: options.fileName || "logo.png",
    ...(options.logoAssetId ? { logoAssetId: options.logoAssetId } : {}),
    ...(options.guestSecret ? { guestSecret: options.guestSecret } : {}),
    ...(options.draftUuid ? { draftUuid: options.draftUuid } : {}),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 50_000);
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener("abort", abortFromCaller);

  try {
    const res = await fetch(`${CLIENT_API_URL}/logo/remove-background`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.guestSecret ? { "x-logo-secret": options.guestSecret } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.data?.imageDataUrl) {
      throw new Error(
        json?.description ||
          json?.message ||
          `AI background removal failed (${res.status}).`
      );
    }

    return {
      imageDataUrl: json.data.imageDataUrl as string,
      provider: String(json.data.provider || "ormbg-onnx"),
      cached: Boolean(json.data.cached),
      logoAsset: json.data.logoAsset || null,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Background removal timed out or was cancelled. Please try again.");
    }
    throw err instanceof Error
      ? err
      : new Error("Could not complete AI background removal.");
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function recolorSvgSafe(svgText: string, targetHex: string): string | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    if (doc.querySelector("parsererror")) return null;
    const svgEl = doc.documentElement;
    if (!svgEl || svgEl.tagName.toLowerCase() !== "svg") return null;

    // Strip any unsafe nodes/attributes defensively
    doc.querySelectorAll("script, foreignObject").forEach((n) => n.remove());

    const shapeSelector =
      "path, circle, rect, polygon, polyline, line, ellipse, text, tspan, g";
    const elements = [svgEl, ...Array.from(doc.querySelectorAll(shapeSelector))];

    for (const el of elements) {
      // Remove any inline event attributes defensively
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith("on")) {
          el.removeAttribute(attr.name);
        }
      }

      const fill = el.getAttribute("fill");
      if (
        fill &&
        fill.toLowerCase() !== "none" &&
        fill.toLowerCase() !== "transparent" &&
        !fill.startsWith("url(")
      ) {
        el.setAttribute("fill", targetHex);
      }

      const stroke = el.getAttribute("stroke");
      if (
        stroke &&
        stroke.toLowerCase() !== "none" &&
        stroke.toLowerCase() !== "transparent" &&
        !stroke.startsWith("url(")
      ) {
        el.setAttribute("stroke", targetHex);
      }

      const style = el.getAttribute("style");
      if (style) {
        const updatedStyle = style
          .replace(
            /(^|;)\s*fill\s*:\s*(?!none|transparent|url\()[^;]+/gi,
            `$1fill:${targetHex}`
          )
          .replace(
            /(^|;)\s*stroke\s*:\s*(?!none|transparent|url\()[^;]+/gi,
            `$1stroke:${targetHex}`
          );
        el.setAttribute("style", updatedStyle);
      }
    }

    // If root SVG had no fill attribute, default shapes inherit black -> set root fill
    if (!svgEl.getAttribute("fill")) {
      svgEl.setAttribute("fill", targetHex);
    }

    const serialized = new XMLSerializer().serializeToString(svgEl);
    const encoded = btoa(unescape(encodeURIComponent(serialized)));
    return `data:image/svg+xml;base64,${encoded}`;
  } catch {
    return null;
  }
}

/**
 * Luminance-preserving logo colour replacement.
 * Always operates on the base image (original or background-removed), never on a previously
 * recoloured output, preventing cumulative quality degradation across repeated colour switches.
 * Preserves transparent backgrounds, alpha channel, antialiasing, and relative shading.
 */
export async function recolorLogoImage(
  baseSourceUrl: string,
  targetHex: string
): Promise<string> {
  if (!baseSourceUrl || !targetHex) return baseSourceUrl;

  // Safe SVG-aware colour replacement when the base asset is an SVG
  if (
    baseSourceUrl.startsWith("data:image/svg+xml") ||
    baseSourceUrl.toLowerCase().split("?")[0].endsWith(".svg")
  ) {
    try {
      let svgText = "";
      if (baseSourceUrl.startsWith("data:image/svg+xml")) {
        const commaIdx = baseSourceUrl.indexOf(",");
        const header = baseSourceUrl.slice(0, commaIdx).toLowerCase();
        const body = baseSourceUrl.slice(commaIdx + 1);
        svgText = header.includes(";base64")
          ? decodeURIComponent(escape(atob(body)))
          : decodeURIComponent(body);
      } else {
        const res = await fetch(baseSourceUrl);
        if (res.ok) svgText = await res.text();
      }
      if (svgText) {
        const recoloredSvg = recolorSvgSafe(svgText, targetHex);
        if (recoloredSvg) return recoloredSvg;
      }
    } catch {
      // Fall back to raster canvas recolouring below
    }
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      if (!ctx) {
        resolve(baseSourceUrl);
        return;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const len = data.length;

      // Pass 1: Measure dynamic luminance range on interior pixels (a >= 180)
      let minLuma = 1;
      let maxLuma = 0;
      let coreCount = 0;

      for (let i = 0; i < len; i += 4) {
        const a = data[i + 3];
        if (a < 180) continue;
        const luma =
          (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        if (luma < minLuma) minLuma = luma;
        if (luma > maxLuma) maxLuma = luma;
        coreCount++;
      }

      // Fallback pass if logo is very thin/soft with few pixels >= 180 alpha
      if (coreCount === 0) {
        for (let i = 0; i < len; i += 4) {
          const a = data[i + 3];
          if (a < 24) continue;
          const luma =
            (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          if (luma < minLuma) minLuma = luma;
          if (luma > maxLuma) maxLuma = luma;
          coreCount++;
        }
      }

      if (coreCount === 0) {
        resolve(baseSourceUrl);
        return;
      }

      const lumaSpan = maxLuma - minLuma;
      const hasShading = lumaSpan > 0.08;
      const { r: tr, g: tg, b: tb } = parseHexColor(targetHex);
      const isTargetBlack = tr === 0 && tg === 0 && tb === 0;
      const isTargetWhite = tr === 255 && tg === 255 && tb === 255;

      // Pass 2: Luminance-preserving recolouring without modifying alpha or bleeding into transparent areas
      for (let i = 0; i < len; i += 4) {
        const a = data[i + 3];
        if (a === 0) continue;

        let t = 0.5;
        if (hasShading) {
          // For semi-transparent antialiased edge pixels (0 < a < 180), bias toward midtone
          // to prevent residual edge-fringe brightness from creating halos.
          if (a < 180) {
            t = 0.5;
          } else {
            const luma =
              (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
            t = Math.max(0, Math.min(1, (luma - minLuma) / lumaSpan));
          }
        }

        let nr: number;
        let ng: number;
        let nb: number;

        if (isTargetBlack) {
          if (!hasShading) {
            nr = 0;
            ng = 0;
            nb = 0;
          } else {
            // Preserve highlights/shading up to dark charcoal (#555555) while remaining distinctly Black
            const v = Math.round(t * 85);
            nr = v;
            ng = v;
            nb = v;
          }
        } else if (isTargetWhite) {
          if (!hasShading) {
            nr = 255;
            ng = 255;
            nb = 255;
          } else {
            // Preserve shadow definition in light silver while remaining distinctly White
            const v = Math.round(175 + t * 80);
            nr = v;
            ng = v;
            nb = v;
          }
        } else if (!hasShading) {
          nr = tr;
          ng = tg;
          nb = tb;
        } else if (t <= 0.5) {
          // Darker shaded regions: preserve depth down to 42% of target colour
          const factor = 0.42 + (t / 0.5) * 0.58;
          nr = Math.round(tr * factor);
          ng = Math.round(tg * factor);
          nb = Math.round(tb * factor);
        } else {
          // Brighter highlight regions: lift up to 35% toward white to preserve specular shading
          const lift = ((t - 0.5) / 0.5) * 0.35;
          nr = Math.round(tr + (255 - tr) * lift);
          ng = Math.round(tg + (255 - tg) * lift);
          nb = Math.round(tb + (255 - tb) * lift);
        }

        data[i] = Math.max(0, Math.min(255, nr));
        data[i + 1] = Math.max(0, Math.min(255, ng));
        data[i + 2] = Math.max(0, Math.min(255, nb));
        // data[i + 3] (alpha) preserved verbatim
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };

    img.onerror = () => resolve(baseSourceUrl);
    img.src = baseSourceUrl;
  });
}

/**
 * Automatically removes plain white or light solid backgrounds from uploaded logos.
 * Uses edge-based flood-fill starting from all 4 corners and borders inward,
 * ensuring that interior white text, white logos, and interior elements are NOT removed!
 */
export function removeBackgroundCanvas(
  sourceUrl: string,
  tolerance: number = 32
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve(sourceUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // Sample 4 corners to find background reference color
      const sampleCorner = (x: number, y: number) => {
        const idx = (y * w + x) * 4;
        return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
      };

      const c1 = sampleCorner(0, 0);
      const c2 = sampleCorner(w - 1, 0);
      const c3 = sampleCorner(0, h - 1);
      const c4 = sampleCorner(w - 1, h - 1);

      // Average corner RGB
      const refR = Math.round((c1.r + c2.r + c3.r + c4.r) / 4);
      const refG = Math.round((c1.g + c2.g + c3.g + c4.g) / 4);
      const refB = Math.round((c1.b + c2.b + c3.b + c4.b) / 4);

      // If the image already has transparent corners, it already is a transparent PNG
      if (c1.a < 100 || c2.a < 100 || c3.a < 100 || c4.a < 100) {
        resolve(sourceUrl);
        return;
      }

      // Check if reference color is light or solid
      const isMatch = (r: number, g: number, b: number) => {
        const diffR = Math.abs(r - refR);
        const diffG = Math.abs(g - refG);
        const diffB = Math.abs(b - refB);
        return diffR <= tolerance && diffG <= tolerance && diffB <= tolerance;
      };

      // Breadth-First-Search (BFS) Flood-fill from borders only
      const visited = new Uint8Array(w * h);
      const queue: number[] = [];

      // Seed all border pixels that match the reference background
      for (let x = 0; x < w; x++) {
        // top edge
        const topIdx = x;
        if (!visited[topIdx]) {
          const p = topIdx * 4;
          if (isMatch(data[p], data[p + 1], data[p + 2])) {
            visited[topIdx] = 1;
            queue.push(topIdx);
          }
        }
        // bottom edge
        const btmIdx = (h - 1) * w + x;
        if (!visited[btmIdx]) {
          const p = btmIdx * 4;
          if (isMatch(data[p], data[p + 1], data[p + 2])) {
            visited[btmIdx] = 1;
            queue.push(btmIdx);
          }
        }
      }

      for (let y = 0; y < h; y++) {
        // left edge
        const leftIdx = y * w;
        if (!visited[leftIdx]) {
          const p = leftIdx * 4;
          if (isMatch(data[p], data[p + 1], data[p + 2])) {
            visited[leftIdx] = 1;
            queue.push(leftIdx);
          }
        }
        // right edge
        const rightIdx = y * w + (w - 1);
        if (!visited[rightIdx]) {
          const p = rightIdx * 4;
          if (isMatch(data[p], data[p + 1], data[p + 2])) {
            visited[rightIdx] = 1;
            queue.push(rightIdx);
          }
        }
      }

      // Process flood fill
      let head = 0;
      while (head < queue.length) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = Math.floor(curr / w);

        // Turn this background pixel completely transparent
        const p = curr * 4;
        data[p + 3] = 0;

        // 4-neighborhood
        const neighbors = [
          cx > 0 ? curr - 1 : -1,
          cx < w - 1 ? curr + 1 : -1,
          cy > 0 ? curr - w : -1,
          cy < h - 1 ? curr + w : -1,
        ];

        for (const n of neighbors) {
          if (n !== -1 && !visited[n]) {
            const np = n * 4;
            if (isMatch(data[np], data[np + 1], data[np + 2])) {
              visited[n] = 1;
              queue.push(n);
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };

    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}

/**
 * Pixel-accurate HTML5 Canvas cropper that outputs transparent PNG
 */
export function cropImageCanvas(
  sourceUrl: string,
  cropArea: CropArea
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;

      const pixelX = Math.round((Math.max(0, cropArea.x) / 100) * naturalW);
      const pixelY = Math.round((Math.max(0, cropArea.y) / 100) * naturalH);
      const pixelW = Math.max(1, Math.min(naturalW - pixelX, Math.round((cropArea.width / 100) * naturalW)));
      const pixelH = Math.max(1, Math.min(naturalH - pixelY, Math.round((cropArea.height / 100) * naturalH)));

      const canvas = document.createElement("canvas");
      canvas.width = pixelW;
      canvas.height = pixelH;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve(sourceUrl);
        return;
      }

      ctx.clearRect(0, 0, pixelW, pixelH);
      ctx.drawImage(img, pixelX, pixelY, pixelW, pixelH, 0, 0, pixelW, pixelH);

      resolve(canvas.toDataURL("image/png"));
    };

    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}

/**
 * Generates an enhanced high-contrast / sharpened version of a logo.
 */
export function enhanceLogoCanvas(sourceUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(sourceUrl);
        return;
      }

      ctx.filter = "contrast(1.15) brightness(1.02) saturate(1.05)";
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}

export interface RenderLayerItem {
  type: "logo" | "text" | "shape" | "image";
  x: number; // percentage of printable area (0 - 100)
  y: number;
  width: number; // percentage of printable area
  height: number;
  rotation?: number;
  opacity?: number;
  imageUrl?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  isCurved?: boolean;
  curvature?: number;
  shapeType?: "square" | "rounded-rect" | "circle" | "circle-outline" | "triangle" | "line" | "rect";
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

/**
 * Composite function that renders garment + printable layers into a final PNG preview.
 */
export async function generateCompositeGarment(
  garmentImageUrl: string,
  printableArea: { leftPct: number; topPct: number; widthPct: number; heightPct: number },
  layers: RenderLayerItem[],
  fallbackProxyUrl?: string,
  tippingOverlay?: {
    view: TshirtView;
    tipping?: CustomerTippingConfig | null;
    geometry?: TippingGeometryOffsets | null;
    customMaskUrl?: string | null;
  }
): Promise<string> {
  const runForSrc = (src: string) =>
    new Promise<string>((resolve, reject) => {
      const garmentImg = new Image();
      garmentImg.crossOrigin = "anonymous";

      garmentImg.onload = async () => {
        try {
          const w = garmentImg.naturalWidth || 800;
          const h = garmentImg.naturalHeight || 900;

          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");

          if (!ctx) {
            resolve(src);
            return;
          }

          // 1. Draw base garment
          ctx.drawImage(garmentImg, 0, 0, w, h);

          // 1b. Draw contoured collar & sleeve tipping clipped tightly to garment alpha (source-atop)
          if (tippingOverlay?.tipping) {
            const tippingSvg = buildTippingSvgString(
              tippingOverlay.view,
              tippingOverlay.tipping,
              tippingOverlay.geometry || undefined
            );
            if (tippingSvg) {
              try {
                const tippingImg = await loadImage(tippingSvgToDataUrl(tippingSvg));
                ctx.save();
                ctx.globalCompositeOperation = "source-atop";
                ctx.drawImage(tippingImg, 0, 0, w, h);
                ctx.restore();
              } catch {
                // Skip SVG draw error silently
              }
            }
          }
          if (tippingOverlay?.customMaskUrl) {
            try {
              const maskImg = await loadImage(resolveApiMediaUrl(tippingOverlay.customMaskUrl));
              ctx.save();
              ctx.globalCompositeOperation = "source-atop";
              ctx.drawImage(maskImg, 0, 0, w, h);
              ctx.restore();
            } catch {
              // Skip missing mask
            }
          }

          // Printable area coordinates on the full garment canvas
          const printX = (printableArea.leftPct / 100) * w;
          const printY = (printableArea.topPct / 100) * h;
          const printW = (printableArea.widthPct / 100) * w;
          const printH = (printableArea.heightPct / 100) * h;

          // 2. Render each layer in order
          for (const item of layers) {
            ctx.save();
            const itemX = printX + (item.x / 100) * printW;
            const itemY = printY + (item.y / 100) * printH;
            const itemW = (item.width / 100) * printW;
            const itemH = (item.height / 100) * printH;

            ctx.globalAlpha = item.opacity ?? 1;

            // Handle rotation around element center
            if (item.rotation) {
              ctx.translate(itemX + itemW / 2, itemY + itemH / 2);
              ctx.rotate((item.rotation * Math.PI) / 180);
              ctx.translate(-(itemX + itemW / 2), -(itemY + itemH / 2));
            }

            if ((item.type === "logo" || item.type === "image") && item.imageUrl) {
              try {
                const logoImg = await loadImage(item.imageUrl);
                ctx.drawImage(logoImg, itemX, itemY, itemW, itemH);
              } catch {}
            } else if (item.type === "text" && item.text) {
              const fontWeight = item.bold ? "bold" : "normal";
              const fontStyle = item.italic ? "italic" : "normal";
              const fontSize = Math.max(14, Math.round((item.fontSize || 24) * (w / 800)));
              const fontFamily = await ensureFontLoaded(item.fontFamily || "Poppins");

              ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
              ctx.fillStyle = item.color || "#FFFFFF";

              if (item.isCurved) {
                // Render text along an arc
                const text = item.text;
                const curvature = item.curvature ?? 35;
                const radius = Math.max(itemW * 0.9, 120);
                const centerX = itemX + itemW / 2;
                const centerY = curvature >= 0 ? itemY + radius : itemY + itemH - radius;
                const totalAngle = Math.min(Math.PI, (text.length * fontSize * 0.55) / radius);
                const startAngle = curvature >= 0 ? -Math.PI / 2 - totalAngle / 2 : Math.PI / 2 - totalAngle / 2;

                ctx.textAlign = "center";
                ctx.textBaseline = "middle";

                for (let i = 0; i < text.length; i++) {
                  const char = text[i];
                  const charAngle = startAngle + (i / Math.max(1, text.length - 1)) * totalAngle;
                  const charX = centerX + radius * Math.cos(charAngle);
                  const charY = centerY + (curvature >= 0 ? 1 : -1) * radius * Math.sin(charAngle);

                  ctx.save();
                  ctx.translate(charX, charY);
                  ctx.rotate(charAngle + (curvature >= 0 ? Math.PI / 2 : -Math.PI / 2));
                  ctx.fillText(char, 0, 0);
                  ctx.restore();
                }
              } else {
                ctx.textAlign = item.align || "center";
                ctx.textBaseline = "middle";

                const textX = item.align === "left" ? itemX : item.align === "right" ? itemX + itemW : itemX + itemW / 2;
                const textY = itemY + itemH / 2;

                ctx.fillText(item.text, textX, textY);
                if (item.underline) {
                  const metrics = ctx.measureText(item.text);
                  const lineX = textX - (item.align === "center" ? metrics.width / 2 : item.align === "right" ? metrics.width : 0);
                  ctx.fillRect(lineX, textY + fontSize / 2, metrics.width, 2);
                }
              }
            } else if (item.type === "shape") {
              ctx.fillStyle = item.fillColor || "#80011F";
              ctx.strokeStyle = item.strokeColor || item.fillColor || "#80011F";
              ctx.lineWidth = item.strokeWidth || 4;

              if (item.shapeType === "circle") {
                ctx.beginPath();
                ctx.ellipse(itemX + itemW / 2, itemY + itemH / 2, itemW / 2, itemH / 2, 0, 0, Math.PI * 2);
                ctx.fill();
              } else if (item.shapeType === "circle-outline") {
                ctx.beginPath();
                ctx.ellipse(itemX + itemW / 2, itemY + itemH / 2, Math.max(2, itemW / 2 - 2), Math.max(2, itemH / 2 - 2), 0, 0, Math.PI * 2);
                ctx.stroke();
              } else if (item.shapeType === "rounded-rect") {
                const r = Math.min(itemW, itemH) * 0.18;
                ctx.beginPath();
                ctx.moveTo(itemX + r, itemY);
                ctx.arcTo(itemX + itemW, itemY, itemX + itemW, itemY + itemH, r);
                ctx.arcTo(itemX + itemW, itemY + itemH, itemX, itemY + itemH, r);
                ctx.arcTo(itemX, itemY + itemH, itemX, itemY, r);
                ctx.arcTo(itemX, itemY, itemX + itemW, itemY, r);
                ctx.closePath();
                ctx.fill();
              } else if (item.shapeType === "triangle") {
                ctx.beginPath();
                ctx.moveTo(itemX + itemW / 2, itemY);
                ctx.lineTo(itemX + itemW, itemY + itemH);
                ctx.lineTo(itemX, itemY + itemH);
                ctx.closePath();
                ctx.fill();
              } else if (item.shapeType === "line") {
                ctx.beginPath();
                ctx.moveTo(itemX, itemY + itemH / 2);
                ctx.lineTo(itemX + itemW, itemY + itemH / 2);
                ctx.stroke();
              } else {
                // square / rect
                ctx.fillRect(itemX, itemY, itemW, itemH);
              }
            }

            ctx.restore();
          }

          resolve(canvas.toDataURL("image/png"));
        } catch (err) {
          reject(err);
        }
      };

      garmentImg.onerror = () => reject(new Error("Garment image load failed"));
      garmentImg.src = src;
    });

  try {
    return await runForSrc(garmentImageUrl);
  } catch {
    if (fallbackProxyUrl && fallbackProxyUrl !== garmentImageUrl) {
      try {
        return await runForSrc(resolveApiMediaUrl(fallbackProxyUrl));
      } catch {
        // fallback below
      }
    }
    return garmentImageUrl;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

