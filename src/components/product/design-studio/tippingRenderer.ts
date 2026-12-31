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
  printType?: string;
  tippingType?: TippingStyleType;
  tippingColor?: string;
  tippingColorName?: string;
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

export const FRONT_COLLAR_CLIP_PATH =
  "M 366,26 L 410,26 L 474,126 L 395,172 L 362,92 Z M 634,26 L 590,26 L 526,126 L 605,172 L 638,92 Z";

/**
 * Generates contoured SVG paths inside 1000x1000 canonical garment space matching actual garment collar & cuff seams.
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
    view === "front" ? 835 : view === "back" ? 170 : 555,
    435
  );
  const rightTf = transformAttr(
    geometry?.rightSleeveOffsetX || 0,
    geometry?.rightSleeveOffsetY || 0,
    geometry?.sleeveScale || 1,
    view === "front" ? 165 : view === "back" ? 830 : 445,
    435
  );

  if (view === "front") {
    if (effective.collar.type !== "none") {
      // Left collar flap + right collar flap hugging lower leaf edge & outer collar fold strictly within collar knit
      const cLeftOuter = "M 384,38 Q 373,92 396,160 Q 434,145 470,129";
      const cLeftInner = `M ${384 + collarGap * 0.68},${38 + collarGap * 0.45} Q ${373 + collarGap * 0.72},92 ${397 + collarGap * 0.45},${160 - collarGap * 0.9} Q 434,${145 - collarGap * 0.85} ${469 - collarGap * 0.28},${129 - collarGap * 0.78}`;
      const cRightOuter = "M 616,38 Q 627,92 604,160 Q 566,145 530,129";
      const cRightInner = `M ${616 - collarGap * 0.68},${38 + collarGap * 0.45} Q ${627 - collarGap * 0.72},92 ${603 - collarGap * 0.45},${160 - collarGap * 0.9} Q 566,${145 - collarGap * 0.85} ${531 + collarGap * 0.28},${129 - collarGap * 0.78}`;

      collarMarkup = `<g ${collarTf} clip-path="url(#tz-clip-front-collar)">${renderStrokePaths(
        cLeftOuter,
        cLeftInner,
        effective.collar
      )}${renderStrokePaths(cRightOuter, cRightInner, effective.collar)}</g>`;
    }

    // Front View: Wearer's RIGHT sleeve is viewer's LEFT; Wearer's LEFT sleeve is viewer's RIGHT
    if (effective.rightSleeve.type !== "none") {
      const rOuter = "M 88,420 Q 165,442 242,450";
      const rInner = `M 92,${420 - rightGap} Q 167,${442 - rightGap} 244,${450 - rightGap}`;
      rightSleeveMarkup = `<g ${rightTf}>${renderStrokePaths(rOuter, rInner, effective.rightSleeve)}</g>`;
    }
    if (effective.leftSleeve.type !== "none") {
      const lOuter = "M 912,420 Q 835,442 758,450";
      const lInner = `M 908,${420 - leftGap} Q 833,${442 - leftGap} 756,${450 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lOuter, lInner, effective.leftSleeve)}</g>`;
    }
  } else if (view === "back") {
    if (effective.collar.type !== "none") {
      const bCollarOuter = "M 386,38 Q 500,28 614,38";
      const bCollarInner = `M 388,${38 + collarGap} Q 500,${28 + collarGap} 612,${38 + collarGap}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(bCollarOuter, bCollarInner, effective.collar)}</g>`;
    }
    // Back View: Wearer's LEFT sleeve is viewer's LEFT; Wearer's RIGHT sleeve is viewer's RIGHT
    if (effective.leftSleeve.type !== "none") {
      const lOuter = "M 96,422 Q 170,442 242,448";
      const lInner = `M 100,${422 - leftGap} Q 172,${442 - leftGap} 244,${448 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lOuter, lInner, effective.leftSleeve)}</g>`;
    }
    if (effective.rightSleeve.type !== "none") {
      const rOuter = "M 904,422 Q 830,442 758,448";
      const rInner = `M 900,${422 - rightGap} Q 828,${442 - rightGap} 756,${448 - rightGap}`;
      rightSleeveMarkup = `<g ${rightTf}>${renderStrokePaths(rOuter, rInner, effective.rightSleeve)}</g>`;
    }
  } else if (view === "left") {
    if (effective.collar.type !== "none") {
      const lCollarOuter = "M 548,54 Q 483,100 422,152";
      const lCollarInner = `M ${548 - collarGap * 0.45},${54 - collarGap * 0.85} Q ${483 - collarGap * 0.45},${100 - collarGap * 0.85} ${422 - collarGap * 0.45},${152 - collarGap * 0.85}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(lCollarOuter, lCollarInner, effective.collar)}</g>`;
    }
    if (effective.leftSleeve.type !== "none") {
      const lCuffOuter = "M 480,444 Q 556,434 630,442";
      const lCuffInner = `M 480,${444 - leftGap} Q 556,${434 - leftGap} 630,${442 - leftGap}`;
      leftSleeveMarkup = `<g ${leftTf}>${renderStrokePaths(lCuffOuter, lCuffInner, effective.leftSleeve)}</g>`;
    }
  } else if (view === "right") {
    if (effective.collar.type !== "none") {
      const rCollarOuter = "M 452,54 Q 517,100 578,152";
      const rCollarInner = `M ${452 + collarGap * 0.45},${54 - collarGap * 0.85} Q ${517 + collarGap * 0.45},${100 - collarGap * 0.85} ${578 + collarGap * 0.45},${152 - collarGap * 0.85}`;
      collarMarkup = `<g ${collarTf}>${renderStrokePaths(rCollarOuter, rCollarInner, effective.collar)}</g>`;
    }
    if (effective.rightSleeve.type !== "none") {
      const rCuffOuter = "M 370,442 Q 444,434 520,444";
      const rCuffInner = `M 370,${442 - rightGap} Q 444,${434 - rightGap} 520,${444 - rightGap}`;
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
        <path d="${FRONT_COLLAR_CLIP_PATH}" />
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
