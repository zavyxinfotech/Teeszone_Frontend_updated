"use client";

import React, { useMemo } from "react";
import {
  buildTippingSvgPaths,
  type CustomerTippingConfig,
  type TippingGeometryOffsets,
} from "./tippingRenderer";

export function TippingOverlaySvg({
  view,
  tipping,
  geometry,
  garmentMaskUrl,
}: {
  view: "front" | "back" | "left" | "right";
  tipping?: CustomerTippingConfig | null;
  geometry?: TippingGeometryOffsets;
  garmentMaskUrl?: string | null;
}) {
  const { collarMarkup, leftSleeveMarkup, rightSleeveMarkup, hasAnyTipping } = useMemo(
    () => buildTippingSvgPaths(view, tipping, geometry),
    [view, tipping, geometry]
  );

  if (!hasAnyTipping) return null;

  const innerHtml = `
    <defs>
      <clipPath id="tz-clip-front-collar">
        <path d="M 395,20 L 605,20 L 640,85 L 602,182 L 500,136 L 398,182 L 360,85 Z" />
      </clipPath>
    </defs>
    ${collarMarkup}
    ${leftSleeveMarkup}
    ${rightSleeveMarkup}
  `;

  const maskStyle: React.CSSProperties | undefined = garmentMaskUrl
    ? {
        WebkitMaskImage: `url("${garmentMaskUrl}")`,
        maskImage: `url("${garmentMaskUrl}")`,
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
      className="pointer-events-none select-none absolute inset-0 h-full w-full"
      style={maskStyle}
      dangerouslySetInnerHTML={{ __html: innerHtml }}
    />
  );
}
