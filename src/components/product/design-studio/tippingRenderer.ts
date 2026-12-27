/**
 * Realistic Garment-Contoured Polo Tipping SVG Geometry & Composite Renderer
 * Coordinates target our normalized 1000x1000 studio space (mapped 1:1 to 1254x1254 PNG assets).
 */

export type TippingStyleType = "none" | "single" | "double";

export interface TippingAreaSetting {
  type: TippingStyleType;
  colorHex: string;
  colorName?: string;
  secondaryColorHex?: string | null;
  thickness: number; // 1..12 (default 4)
  spacing: number; // 2..24 (default 8)
}

export interface CustomerTippingConfig {
  collar: TippingAreaSetting;
  backCollar?: TippingAreaSetting;
  leftSleeve: TippingAreaSetting;
  rightSleeve: TippingAreaSetting;
  backLeftSleeve?: TippingAreaSetting;
  backRightSleeve?: TippingAreaSetting;
  syncBothSleeves: boolean;
  syncFrontBack: boolean;
}

export interface TippingGeometryOffsets {
  collarOffsetX?: number;
  collarOffsetY?: number;
  collarScale?: number;
  leftSleeveOffsetX?: number;
  leftSleeveOffsetY?: number;
  rightSleeveOffsetX?: number;
  rightSleeveOffsetY?: number;
  sleeveScale?: number;
}

export function createDefaultTippingConfig(defaults?: {
  collarColor?: string;
  leftColor?: string;
  rightColor?: string;
  thickness?: number;
  spacing?: number;
  collarType?: TippingStyleType;
  leftType?: TippingStyleType;
  rightType?: TippingStyleType;
  syncBothSleeves?: boolean;
  syncFrontBack?: boolean;
}): CustomerTippingConfig {
  const t = defaults?.thickness ?? 4;
  const s = defaults?.spacing ?? 8;
  return {
    collar: {
      type: defaults?.collarType || "none",
      colorHex: defaults?.collarColor || "#FFFFFF",
      thickness: t,
      spacing: s,
    },
    leftSleeve: {
      type: defaults?.leftType || "none",
      colorHex: defaults?.leftColor || "#FFFFFF",
      thickness: t,
      spacing: s,
    },
    rightSleeve: {
      type: defaults?.rightType || "none",
      colorHex: defaults?.rightColor || "#FFFFFF",
      thickness: t,
      spacing: s,
    },
    syncBothSleeves: defaults?.syncBothSleeves ?? false,
    syncFrontBack: defaults?.syncFrontBack ?? true,
  };
}

export function resolveEffectiveTippingForView(
  config: CustomerTippingConfig | undefined | null,
  view: "front" | "back" | "left" | "right"
): {
  collar: TippingAreaSetting;
  leftSleeve: TippingAreaSetting;
  rightSleeve: TippingAreaSetting;
} {
  const safe = config || createDefaultTippingConfig();
  const baseLeft = safe.leftSleeve;
  const baseRight = safe.syncBothSleeves ? { ...baseLeft } : safe.rightSleeve;

  if (view === "back" && !safe.syncFrontBack) {
    const bLeft = safe.backLeftSleeve || baseLeft;
    const bRight = safe.syncBothSleeves ? { ...bLeft } : safe.backRightSleeve || baseRight;
    return {
      collar: safe.backCollar || safe.collar,
      leftSleeve: bLeft,
      rightSleeve: bRight,
    };
  }

  return {
    collar: safe.collar,
    leftSleeve: baseLeft,
    rightSleeve: baseRight,
  };
}

function escapeXmlColor(hex: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.toUpperCase() : "#FFFFFF";
}

function transformAttr(ox = 0, oy = 0, scale = 1, pivotX = 500, pivotY = 200): string {
  if (!ox && !oy && (!scale || scale === 1)) return "";
  return `transform="translate(${ox}, ${oy}) translate(${pivotX}, ${pivotY}) scale(${scale}) translate(${-pivotX}, ${-pivotY})"`;
}

function renderStrokePaths(
  outerPath: string,
  innerPath: string,
  setting: TippingAreaSetting
): string {
  if (!setting || setting.type === "none") return "";
  const primary = escapeXmlColor(setting.colorHex);
  const secondary = escapeXmlColor(setting.secondaryColorHex || setting.colorHex);
  const w = Math.max(1.5, Math.min(12, Number(setting.thickness || 4)));

  if (setting.type === "single") {
    return `<path d="${outerPath}" fill="none" stroke="${primary}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="0.93" />`;
  }

  // Double tipping: outer stripe + inner parallel stripe
  return [
    `<path d="${outerPath}" fill="none" stroke="${primary}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="0.93" />`,
    `<path d="${innerPath}" fill="none" stroke="${secondary}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="0.93" />`,
  ].join("");
}

/**
 * Generates contoured SVG paths inside 1000x1000 space matching actual garment collar & cuff seams.
 * Note: SVG stroke offset adapts to `spacing` cleanly along inward normals.
 */
export function buildTippingSvgPaths(
  view: "front" | "back" | "left" | "right",
  config: CustomerTippingConfig | undefined | null,
  geometry?: TippingGeometryOffsets
): {
  collarMarkup: string;
  leftSleeveMarkup: string;
  rightSleeveMarkup: string;
  hasAnyTipping: boolean;
} {
  const effective = resolveEffectiveTippingForView(config, view);
  const collarGap = Math.max(4, Math.min(18, Number(effective.collar.spacing || 8) + Number(effective.collar.thickness || 4) * 0.6));
  const leftGap = Math.max(4, Math.min(18, Number(effective.leftSleeve.spacing || 8) + Number(effective.leftSleeve.thickness || 4) * 0.6));
  const rightGap = Math.max(4, Math.min(18, Number(effective.rightSleeve.spacing || 8) + Number(effective.rightSleeve.thickness || 4) * 0.6));

  let collarMarkup = "";
  let leftSleeveMarkup = "";
  let rightSleeveMarkup = "";

  const collarTf = transformAttr(
    geometry?.collarOffsetX || 0,
    geometry?.collarOffsetY || 0,
    geometry?.collarScale || 1,
    500,
    100
  );
  const leftTf = transformAttr(
    geometry?.leftSleeveOffsetX || 0,
    geometry?.leftSleeveOffsetY || 0,
    geometry?.sleeveScale || 1,
    view === "front" ? 825 : view === "back" ? 185 : 520,
    430
  );
  const rightTf = transformAttr(
    geometry?.rightSleeveOffsetX || 0,
    geometry?.rightSleeveOffsetY || 0,
    geometry?.sleeveScale || 1,
    view === "front" ? 175 : view === "back" ? 815 : 478,
    430
  );

  if (view === "front") {
    if (effective.collar.type !== "none") {
      // Left collar flap + right collar flap (contoured to V-neck & outer shoulder fold)
      const cLeftOuter = "M 398,32 Q 380,75 403,159 Q 449,142 491,126";
      const cLeftInner = `M ${398 + collarGap * 0.65},${32 + collarGap * 0.55} Q ${380 + collarGap * 0.85},76 ${404 + collarGap * 0.45},${159 - collarGap * 0.92} Q 449,${142 - collarGap * 0.82} ${490 - collarGap * 0.25},${126 - collarGap * 0.72}`;
      const cRightOuter = "M 599,32 Q 619,75 597,159 Q 551,142 509,126";
      const cRightInner = `M ${599 - collarGap * 0.65},${32 + collarGap * 0.55} Q ${619 - collarGap * 0.85},76 ${596 - collarGap * 0.45},${159 - collarGap * 0.92} Q 551,${142 - collarGap * 0.82} ${510 + collarGap * 0.25},${126 - collarGap * 0.72}`;

      collarMarkup = `<g ${collarTf} clip-path="url(#tz-clip-front-collar)">${renderStrokePaths(
        cLeftOuter,
        cLeftInner,
        effective.collar
      )}${renderStrokePaths(cRightOuter, cRightInner, effective.collar)}</g>`;
    }

    // Front View: Wearer's RIGHT sleeve is viewer's LEFT; Wearer's LEFT sleeve is viewer's RIGHT
    if (effective.rightSleeve.type !== "none") {
      const rOuter = "M 92,414 Q 165,431 240,427";
      const rInner = `M 95,${414 - rightGap} Q 165,${431 - rightGap} 241,${427 - rightGap}`;
      rightSleeveMarkup = `<g ${rightTf}>${renderStrokePaths(rOuter, rInner, effective.rightSleeve)}</g>`;
    }
    if (effective.leftSleeve.type !== "none") {
      const lOuter = "M 908,414 Q 835,431 760,427";
      const lInner = `M 905,${414 - leftGap} Q 835,${431 - leftGap} 759,${427 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lOuter, lInner, effective.leftSleeve)}</g>`;
    }
  } else if (view === "back") {
    if (effective.collar.type !== "none") {
      const bCollarOuter = "M 374,56 Q 500,46 626,57";
      const bCollarInner = `M 377,${56 - collarGap} Q 500,${46 - collarGap} 623,${57 - collarGap}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(bCollarOuter, bCollarInner, effective.collar)}</g>`;
    }
    // Back View: Wearer's LEFT sleeve is viewer's LEFT; Wearer's RIGHT sleeve is viewer's RIGHT
    if (effective.leftSleeve.type !== "none") {
      const lOuter = "M 98,415 Q 170,432 243,428";
      const lInner = `M 101,${415 - leftGap} Q 170,${432 - leftGap} 244,${428 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lOuter, lInner, effective.leftSleeve)}</g>`;
    }
    if (effective.rightSleeve.type !== "none") {
      const rOuter = "M 902,415 Q 830,432 757,428";
      const rInner = `M 899,${415 - rightGap} Q 830,${432 - rightGap} 756,${428 - rightGap}`;
      rightSleeveMarkup = `<g ${rightTf}>${renderStrokePaths(rOuter, rInner, effective.rightSleeve)}</g>`;
    }
  } else if (view === "left") {
    if (effective.collar.type !== "none") {
      const lCollarOuter = "M 575,55 Q 492,102 411,158";
      const lCollarInner = `M ${575 - collarGap * 0.45},${55 - collarGap * 0.85} Q ${492 - collarGap * 0.45},${102 - collarGap * 0.85} ${411 - collarGap * 0.45},${158 - collarGap * 0.85}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(lCollarOuter, lCollarInner, effective.collar)}</g>`;
    }
    if (effective.leftSleeve.type !== "none") {
      const lCuffOuter = "M 476,422 Q 554,412 632,424";
      const lCuffInner = `M 477,${422 - leftGap} Q 554,${412 - leftGap} 631,${424 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lCuffOuter, lCuffInner, effective.leftSleeve)}</g>`;
    }
  } else if (view === "right") {
    if (effective.collar.type !== "none") {
      const rCollarOuter = "M 418,52 Q 505,100 584,155";
      const rCollarInner = `M ${418 + collarGap * 0.45},${52 - collarGap * 0.85} Q ${505 + collarGap * 0.45},${100 - collarGap * 0.85} ${584 + collarGap * 0.45},${155 - collarGap * 0.85}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(rCollarOuter, rCollarInner, effective.collar)}</g>`;
    }
    if (effective.rightSleeve.type !== "none") {
      const rCuffOuter = "M 368,424 Q 446,412 524,422";
      const rCuffInner = `M 369,${424 - rightGap} Q 446,${412 - rightGap} 523,${422 - rightGap}`;
      rightSleeveMarkup = `<g ${rightTf}>${renderStrokePaths(rCuffOuter, rCuffInner, effective.rightSleeve)}</g>`;
    }
  }

  return {
    collarMarkup,
    leftSleeveMarkup,
    rightSleeveMarkup,
    hasAnyTipping: Boolean(collarMarkup || leftSleeveMarkup || rightSleeveMarkup),
  };
}

export function buildTippingSvgString(
  view: "front" | "back" | "left" | "right",
  config: CustomerTippingConfig | undefined | null,
  geometry?: TippingGeometryOffsets
): string | null {
  const { collarMarkup, leftSleeveMarkup, rightSleeveMarkup, hasAnyTipping } =
    buildTippingSvgPaths(view, config, geometry);
  if (!hasAnyTipping) return null;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
    <defs>
      <clipPath id="tz-clip-front-collar">
        <path d="M 395,20 L 605,20 L 640,85 L 602,182 L 500,136 L 398,182 L 360,85 Z" />
      </clipPath>
    </defs>
    ${collarMarkup}
    ${leftSleeveMarkup}
    ${rightSleeveMarkup}
  </svg>`;
}

export function tippingSvgToDataUrl(svgString: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
}
