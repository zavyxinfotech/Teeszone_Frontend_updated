"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  buildTippingSvgPaths,
  type CustomerTippingConfig,
  type TippingGeometryOffsets,
} from "./tippingRenderer";

// Cache verified alpha-capable data-URL masks in memory so switching colours/views is instant
const verifiedMaskCache = new Map<string, string | null>();

function resolveSafeAlphaMask(primaryUrl?: string | null, fallbackUrl?: string | null): Promise<string | null> {
  const candidates = [fallbackUrl, primaryUrl].filter(
    (u): u is string => typeof u === "string" && u.trim().length > 0
  );
  if (candidates.length === 0) return Promise.resolve(null);

  const cacheKey = candidates.join("|");
  if (verifiedMaskCache.has(cacheKey)) {
    return Promise.resolve(verifiedMaskCache.get(cacheKey) ?? null);
  }

  const tryOne = (url: string): Promise<string | null> =>
    new Promise((resolve) => {
      if (url.startsWith("data:")) {
        resolve(url);
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const w = 128;
          const h = 128;
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          // Only use as CSS alpha mask if garment image genuinely has transparent perimeter pixels
          const corners = [
            data[3],
            data[(w - 1) * 4 + 3],
            data[((h - 1) * w) * 4 + 3],
            data[(w * h - 1) * 4 + 3],
          ];
          const hasAlpha = corners.some((a) => a < 240);
          if (!hasAlpha) {
            resolve(null);
            return;
          }
          // Same-origin or CORS-enabled URL works safely for CSS mask-image
          const isSameOrigin =
            typeof window !== "undefined" &&
            (url.startsWith("/") || url.startsWith(window.location.origin));
          if (isSameOrigin) {
            resolve(url);
            return;
          }
          // For cross-origin CORS-enabled proxy URLs, produce a same-origin data URL mask cleanly
          const fullW = Math.min(512, img.naturalWidth || 512);
          const fullH = Math.min(512, img.naturalHeight || 512);
          const c2 = document.createElement("canvas");
          c2.width = fullW;
          c2.height = fullH;
          const ctx2 = c2.getContext("2d");
          if (!ctx2) {
            resolve(null);
            return;
          }
          ctx2.drawImage(img, 0, 0, fullW, fullH);
          resolve(c2.toDataURL("image/png"));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });

  return (async () => {
    for (const url of candidates) {
      const res = await tryOne(url);
      if (res) {
        verifiedMaskCache.set(cacheKey, res);
        return res;
      }
    }
    verifiedMaskCache.set(cacheKey, null);
    return null;
  })();
}

export function TippingOverlaySvg({
  view,
  tipping,
  geometry,
  garmentMaskUrl,
  maskFallbackUrl,
}: {
  view: "front" | "back" | "left" | "right";
  tipping?: CustomerTippingConfig | null;
  geometry?: TippingGeometryOffsets;
  garmentMaskUrl?: string | null;
  maskFallbackUrl?: string | null;
}) {
  const { collarMarkup, leftSleeveMarkup, rightSleeveMarkup, hasAnyTipping } = useMemo(
    () => buildTippingSvgPaths(view, tipping, geometry),
    [view, tipping, geometry]
  );

  const [resolvedMaskUrl, setResolvedMaskUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    resolveSafeAlphaMask(garmentMaskUrl, maskFallbackUrl).then((url) => {
      if (active) setResolvedMaskUrl(url);
    });
    return () => {
      active = false;
    };
  }, [garmentMaskUrl, maskFallbackUrl]);

  if (!hasAnyTipping) return null;

  const maskStyle: React.CSSProperties | undefined = resolvedMaskUrl
    ? {
        WebkitMaskImage: `url("${resolvedMaskUrl}")`,
        maskImage: `url("${resolvedMaskUrl}")`,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
      }
    : undefined;

  return (
    <svg
      viewBox="0 0 1000 1000"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-10 h-full w-full"
      style={maskStyle}
    >
      <defs>
        <clipPath id="tz-clip-front-collar">
          <path d="M 342,10 L 658,10 L 665,92 L 606,178 L 500,138 L 394,178 L 335,92 Z" />
        </clipPath>
      </defs>
      <g
        dangerouslySetInnerHTML={{
          __html: `${collarMarkup}${leftSleeveMarkup}${rightSleeveMarkup}`,
        }}
      />
    </svg>
  );
}
