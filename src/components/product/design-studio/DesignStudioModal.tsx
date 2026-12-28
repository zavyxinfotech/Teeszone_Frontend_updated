"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Image from "next/image";
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Bold,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  Italic,
  Layers,
  Loader2,
  Lock,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Scan,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import type { Product, ProductColor } from "@/lib/types";
import {
  CropArea,
  LogoColorOption,
  PRINTABLE_PHYSICAL_CM,
  PublicTippingConfigPayload,
  TshirtView,
  cropImageCanvas,
  fetchActiveLogoColors,
  fetchActiveTshirtColors,
  fetchPublicTippingConfig,
  pctToPhysicalCm,
  physicalCmToPct,
  removeBackgroundAI,
  recolorLogoImage,
  resolveApiMediaUrl,
  saveFinalLogoToBackend,
  uploadOriginalLogoToBackend,
  enhanceLogoCanvas,
  generateCompositeGarment,
} from "./canvasUtils";
import {
  createDefaultTippingConfig,
  type CustomerTippingConfig,
  type TippingGeometryOffsets,
} from "./tippingRenderer";
import { TippingOverlaySvg } from "./TippingOverlay";
import { TippingControlsPanel } from "./TippingControlsPanel";
import { useAuth } from "@/lib/auth";
import { generateAndDownloadBrandedMockup } from "@/lib/mockupDownload";
import { logCustomerActivity } from "@/lib/activity";
import { assetUrl } from "@/lib/site";
import type { CropDimensions } from "@/lib/customizationPersistence";
import {
  STATIC_FONT_LIBRARY,
  fetchActiveFonts,
  loadFontsOnDemand,
  ensureFontLoaded,
  getFontCssStack,
  type CustomizationFontOption,
  type FontCategory,
} from "@/lib/fontLoader";

export interface StudioElement {
  id: string;
  type: "logo" | "text" | "shape" | "image";
  name: string;
  // Position as percentage of printable area (0 - 100)
  x: number;
  y: number;
  width: number;
  height: number;
  widthCm?: number;
  heightCm?: number;
  aspectLocked?: boolean;
  rotation: number; // degrees
  opacity: number; // 0 - 1
  locked: boolean;
  visible: boolean;
  // Logo & Image specific
  imageUrl?: string;
  rawUploadedUrl?: string;
  bgRemovedUrl?: string;
  logoColorHex?: string | null;
  hasRemovedBg?: boolean;
  isEnhanced?: boolean;
  printType?: "Embroidery" | "Printing";
  // Text specific
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  isCurved?: boolean;
  curvature?: number; // -60 to +60
  // Shape specific
  shapeType?: "square" | "rounded-rect" | "circle" | "circle-outline" | "triangle" | "line" | "rect";
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

export interface CustomDesignResult {
  draftUuid?: string;
  productId: string;
  productSlug: string;
  productName: string;
  colorName: string;
  colorHex: string;
  garmentImageFront: string;
  garmentImageBack: string;
  garmentImageLeft?: string;
  garmentImageRight?: string;
  frontPreviewUrl: string;
  backPreviewUrl: string;
  leftPreviewUrl?: string | null;
  rightPreviewUrl?: string | null;
  frontLogoUrl?: string | null;
  backLogoUrl?: string | null;
  leftLogoUrl?: string | null;
  rightLogoUrl?: string | null;
  originalLogoUrl?: string | null;
  originalLogoName?: string;
  bgRemovedLogoUrl?: string | null;
  logoColorHex?: string | null;
  selectedColorId?: number | null;
  logoAssetId?: number | null;
  logoAssetSecret?: string | null;
  croppedLogoUrl?: string | null;
  cropArea?: CropArea | null;
  cropDimensions?: CropDimensions | null;
  autoRemoveBg?: boolean;
  companyName?: string;
  customText?: string;
  activeSide?: TshirtView;
  frontPositionPreset: "Left Chest" | "Right Chest" | "Center Chest";
  backPositionPreset: "Upper Back" | "Center Back" | "Full Back" | "None";
  printType: "Embroidery" | "Printing" | string;
  isCompleted?: boolean;
  requiredMockupViews?: string[];
  generatedMockupUrl?: string | null;
  frontElements: StudioElement[];
  backElements: StudioElement[];
  leftElements?: StudioElement[];
  rightElements?: StudioElement[];
  customization?: {
    views: {
      front: { layers: StudioElement[] };
      back: { layers: StudioElement[] };
      left: { layers: StudioElement[] };
      right: { layers: StudioElement[] };
    };
  };
  tipping?: CustomerTippingConfig | null;
  tippingGeometry?: TippingGeometryOffsets | null;
  totalQty?: number;
  calculatedPricePerPiece?: number;
}

export interface StudioDraftSnapshot {
  studioStep: "upload" | "crop" | "studio";
  rawUploadedLogo: string | null;
  uploadedLogoName: string;
  bgRemovedLogoUrl: string | null;
  logoColorHex: string | null;
  selectedColorId?: number | null;
  logoAssetId?: number | null;
  logoAssetSecret?: string | null;
  croppedLogoUrl: string | null;
  cropArea: CropArea;
  cropDimensions?: CropDimensions | null;
  autoRemoveBgInCrop: boolean;
  companyNameInput: string;
  additionalTextInput: string;
  colorName: string;
  colorHex: string;
  activeSide: TshirtView;
  frontPreset: "Left Chest" | "Right Chest" | "Center Chest";
  backPreset: "Upper Back" | "Center Back" | "Full Back" | "None";
  printType: "Embroidery" | "Printing" | string;
  frontElements: StudioElement[];
  backElements: StudioElement[];
  leftElements?: StudioElement[];
  rightElements?: StudioElement[];
  customization?: {
    views: {
      front: { layers: StudioElement[] };
      back: { layers: StudioElement[] };
      left: { layers: StudioElement[] };
      right: { layers: StudioElement[] };
    };
  };
  tipping?: CustomerTippingConfig | null;
  tippingGeometry?: TippingGeometryOffsets | null;
}

interface DesignStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product;
  initialColorIdx?: number;
  totalQuantity?: number;
  onSaveCustomization: (result: CustomDesignResult) => void;
  initialCustomization?: CustomDesignResult | null;
  onDraftChange?: (snapshot: StudioDraftSnapshot) => void;
}

type StudioStep = "upload" | "crop" | "loading" | "studio";

const FONT_FILTER_CATEGORIES: Array<"All" | FontCategory> = [
  "All",
  "Sans-serif",
  "Serif",
  "Display",
  "Script",
  "Monospace",
];

const TEXT_COLOR_PALETTE = [
  "#FFFFFF",
  "#000000",
  "#80011F",
  "#1E3A8A",
  "#047857",
  "#D97706",
  "#DC2626",
  "#4B5563",
  "#F59E0B",
  "#6366F1",
];

// Printable Area boundaries per view (Percentage of garment preview canvas)
const FRONT_PRINTABLE_BOUNDS = { leftPct: 26, topPct: 16, widthPct: 48, heightPct: 60 };
const BACK_PRINTABLE_BOUNDS = { leftPct: 24, topPct: 16, widthPct: 52, heightPct: 62 };
const LEFT_PRINTABLE_BOUNDS = { leftPct: 36, topPct: 24, widthPct: 28, heightPct: 46 };
const RIGHT_PRINTABLE_BOUNDS = { leftPct: 36, topPct: 24, widthPct: 28, heightPct: 46 };

import customizationColorsData from "@/data/customizationColors.json";

// Specific 3D Garment Models for Customization (seed/fallback synced with backend /api/tshirt-colors)
export const SPREADSHEET_3D_COLORS: ProductColor[] = (customizationColorsData as Array<{
  name: string;
  slug: string;
  hex: string;
  frontModelUrl: string;
  backModelUrl: string;
  leftModelUrl?: string;
  rightModelUrl?: string;
  s3FrontUrl: string;
  s3BackUrl: string;
  s3LeftUrl?: string;
  s3RightUrl?: string;
}>).map((c) => ({
  name: c.name,
  hex: c.hex,
  image: assetUrl(c.frontModelUrl || c.s3FrontUrl),
  backImage: assetUrl(c.backModelUrl || c.s3BackUrl),
  leftImage: c.leftModelUrl ? assetUrl(c.leftModelUrl) : c.s3LeftUrl || undefined,
  rightImage: c.rightModelUrl ? assetUrl(c.rightModelUrl) : c.s3RightUrl || undefined,
}));

export const POLO_3D_COLORS = SPREADSHEET_3D_COLORS;
export const AEROSOFT_3D_COLORS = SPREADSHEET_3D_COLORS;

export function getPolo3DModel(colorName?: string, colorHex?: string): { front: string; back: string; left?: string; right?: string } {
  const name = (colorName || "").toLowerCase().trim();
  const hex = (colorHex || "").toLowerCase().trim();

  // 1. Direct match by exact or partial name in spreadsheet colors
  const byName = SPREADSHEET_3D_COLORS.find(
    (c) =>
      c.name.toLowerCase() === name ||
      (name.length > 2 && c.name.toLowerCase().includes(name)) ||
      (name.length > 2 && name.includes(c.name.toLowerCase()))
  );
  if (byName) {
    return {
      front: assetUrl(byName.image),
      back: assetUrl(byName.backImage || byName.image),
      left: byName.leftImage ? assetUrl(byName.leftImage) : undefined,
      right: byName.rightImage ? assetUrl(byName.rightImage) : undefined,
    };
  }

  // 2. Direct match by HEX code
  const byHex = SPREADSHEET_3D_COLORS.find((c) => c.hex.toLowerCase() === hex);
  if (byHex) {
    return {
      front: assetUrl(byHex.image),
      back: assetUrl(byHex.backImage || byHex.image),
      left: byHex.leftImage ? assetUrl(byHex.leftImage) : undefined,
      right: byHex.rightImage ? assetUrl(byHex.rightImage) : undefined,
    };
  }

  // 3. Fallbacks
  if (name.includes("white") || hex === "#ffffff" || hex === "#f1f2f4") {
    return {
      front: assetUrl("/customization/tshirts/white/front.png"),
      back: assetUrl("/customization/tshirts/white/back.png"),
    };
  }
  if (name.includes("navy") || hex === "#3f5277" || hex === "#1e3a5f" || hex === "#28334a") {
    return {
      front: assetUrl("/customization/tshirts/navy-melange/front.png"),
      back: assetUrl("/customization/tshirts/navy-melange/back.png"),
    };
  }
  if (name.includes("grey") || name.includes("gray") || hex === "#cccac9" || hex === "#767873") {
    return {
      front: assetUrl("/customization/tshirts/light-grey-melange/front.png"),
      back: assetUrl("/customization/tshirts/light-grey-melange/back.png"),
    };
  }

  return {
    front: assetUrl("/customization/tshirts/black/front.png"),
    back: assetUrl("/customization/tshirts/black/back.png"),
  };
}

function measureCropDimensions(
  sourceUrl: string,
  area: CropArea
): Promise<CropDimensions | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const naturalWidth = img.naturalWidth || img.width;
      const naturalHeight = img.naturalHeight || img.height;
      const pixelX = Math.round((Math.max(0, area.x) / 100) * naturalWidth);
      const pixelY = Math.round((Math.max(0, area.y) / 100) * naturalHeight);
      const pixelWidth = Math.max(
        1,
        Math.min(naturalWidth - pixelX, Math.round((area.width / 100) * naturalWidth))
      );
      const pixelHeight = Math.max(
        1,
        Math.min(naturalHeight - pixelY, Math.round((area.height / 100) * naturalHeight))
      );
      resolve({ naturalWidth, naturalHeight, pixelX, pixelY, pixelWidth, pixelHeight });
    };
    img.onerror = () => resolve(null);
    img.src = sourceUrl;
  });
}

export function DesignStudioModal({
  isOpen,
  onClose,
  product,
  initialColorIdx = 0,
  totalQuantity = 0,
  onSaveCustomization,
  initialCustomization,
  onDraftChange,
}: DesignStudioModalProps) {
  const { token } = useAuth();
  const initialDraftUuid = initialCustomization?.draftUuid || null;

  const [dynamicTshirtColors, setDynamicTshirtColors] = useState<ProductColor[] | null>(null);
  const [publicTippingMeta, setPublicTippingMeta] = useState<PublicTippingConfigPayload | null>(null);
  const [fontLibrary, setFontLibrary] = useState<CustomizationFontOption[]>(STATIC_FONT_LIBRARY);
  const [fontCategoryFilter, setFontCategoryFilter] = useState<"All" | FontCategory>("All");
  const [fontSearchQuery, setFontSearchQuery] = useState<string>("");
  const [tippingConfig, setTippingConfig] = useState<CustomerTippingConfig>(
    () => initialCustomization?.tipping || createDefaultTippingConfig()
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchPublicTippingConfig(product.slug)
      .then((meta) => {
        if (!active || !meta) return;
        setPublicTippingMeta(meta);
        if (!initialCustomization?.tipping && meta.productConfig) {
          const pc = meta.productConfig;
          const g = meta.global;
          setTippingConfig(
            createDefaultTippingConfig({
              collarType: pc.collar_tipping_enabled ? pc.collar_tipping_type : "none",
              collarColor: pc.collar_tipping_colour || g.default_collar_color,
              leftType: pc.left_sleeve_tipping_enabled ? pc.left_sleeve_tipping_type : "none",
              leftColor: pc.left_sleeve_tipping_colour || g.default_left_sleeve_color,
              rightType: pc.right_sleeve_tipping_enabled ? pc.right_sleeve_tipping_type : "none",
              rightColor: pc.right_sleeve_tipping_colour || g.default_right_sleeve_color,
              thickness: pc.collar_stripe_thickness || g.default_thickness || 4,
              spacing: pc.collar_stripe_spacing || g.default_spacing || 8,
              syncBothSleeves: g.allow_independent_sleeves ? pc.sync_both_sleeves : true,
              syncFrontBack: g.allow_independent_front_back ? pc.sync_front_back : true,
            })
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, product.slug, initialCustomization?.tipping]);

  const tippingGeometry: TippingGeometryOffsets | undefined =
    publicTippingMeta?.productConfig?.geometry_config ||
    initialCustomization?.tippingGeometry ||
    undefined;

  const productLogoConfig = publicTippingMeta?.productConfig?.logo_config || null;
  const logoUploadEnabled = productLogoConfig ? productLogoConfig.logo_enabled : true;
  const bgRemovalEnabled = productLogoConfig ? productLogoConfig.bg_removal_enabled : true;
  const cropEnabled = productLogoConfig ? productLogoConfig.crop_enabled : true;
  const embroideryGloballyEnabled = publicTippingMeta?.global?.embroidery_enabled ?? true;
  const embroideryEnabled =
    embroideryGloballyEnabled && (productLogoConfig ? productLogoConfig.embroidery_enabled : true);
  const effectiveEmbroideryThreshold =
    publicTippingMeta?.productConfig?.embroidery_min_qty_override !== null &&
    publicTippingMeta?.productConfig?.embroidery_min_qty_override !== undefined
      ? Number(publicTippingMeta.productConfig.embroidery_min_qty_override)
      : Number(publicTippingMeta?.global?.embroidery_min_qty ?? 100);
  const embroideryEligibleByQty =
    embroideryEnabled && totalQuantity > effectiveEmbroideryThreshold;
  const sharedMockupConfig = publicTippingMeta?.global?.shared_mockup_config || null;
  const productMockupOverride = publicTippingMeta?.productConfig?.mockup_override_config || null;
  const useSharedModelSet =
    productMockupOverride?.use_override
      ? false
      : sharedMockupConfig?.use_shared_model_set ?? true;

  // Fetch active customization fonts once studio opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchActiveFonts()
      .then((fonts) => {
        if (active && fonts.length > 0) {
          setFontLibrary(fonts);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchActiveTshirtColors()
      .then((rows) => {
        if (!active || !rows.length) return;
        const mapped: ProductColor[] = rows.map((row) => ({
          tshirtColorId: row.id,
          name: row.color_name,
          hex: row.color_code,
          image: row.views.front || assetUrl(`/customization/tshirts/${row.color_slug}/front.png`),
          backImage: row.views.back || assetUrl(`/customization/tshirts/${row.color_slug}/back.png`),
          leftImage: row.views.left || undefined,
          rightImage: row.views.right || undefined,
          proxyFront: row.view_proxies?.front ? resolveApiMediaUrl(row.view_proxies.front) : undefined,
          proxyBack: row.view_proxies?.back ? resolveApiMediaUrl(row.view_proxies.back) : undefined,
          proxyLeft: row.view_proxies?.left ? resolveApiMediaUrl(row.view_proxies.left) : undefined,
          proxyRight: row.view_proxies?.right ? resolveApiMediaUrl(row.view_proxies.right) : undefined,
        }));
        setDynamicTshirtColors(mapped);
      })
      .catch(() => {
        // Retain static seed fallback silently if API unavailable
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // All customizable products share the same curated AeroSoft model image set inside the editor unless a product override is active
  const availableColors: ProductColor[] = useMemo(() => {
    const sharedSet =
      dynamicTshirtColors && dynamicTshirtColors.length > 0
        ? dynamicTshirtColors
        : SPREADSHEET_3D_COLORS;

    if (productMockupOverride?.use_override) {
      const ovFront = productMockupOverride.front_model_url
        ? resolveApiMediaUrl(productMockupOverride.front_model_url)
        : undefined;
      const ovBack = productMockupOverride.back_model_url
        ? resolveApiMediaUrl(productMockupOverride.back_model_url)
        : undefined;
      const ovLeft = productMockupOverride.left_model_url
        ? resolveApiMediaUrl(productMockupOverride.left_model_url)
        : undefined;
      const ovRight = productMockupOverride.right_model_url
        ? resolveApiMediaUrl(productMockupOverride.right_model_url)
        : undefined;
      const baseList =
        product.colors && product.colors.length > 0 ? product.colors : sharedSet;
      return baseList.map((c) => ({
        ...c,
        image: ovFront || c.image,
        backImage: ovBack || c.backImage || ovFront || c.image,
        leftImage: ovLeft || c.leftImage,
        rightImage: ovRight || c.rightImage,
      }));
    }

    if (useSharedModelSet) {
      return sharedSet;
    }

    if (product.colors && product.colors.length > 0) {
      return product.colors;
    }
    return sharedSet;
  }, [dynamicTshirtColors, product.colors, productMockupOverride, useSharedModelSet]);

  // Step state
  const [currentStep, setCurrentStep] = useState<StudioStep>(() => {
    if (initialCustomization?.frontPreviewUrl || (initialCustomization?.frontElements?.length || 0) > 0) {
      return "studio";
    }
    if (initialCustomization?.originalLogoUrl) {
      return "crop";
    }
    return "upload";
  });

  // Selected Garment Color (matches exact name, partial/alias, or closest RGB distance against shared model set)
  const [selectedColorIdx, setSelectedColorIdx] = useState<number>(() => {
    const matchFromList = (targetName?: string, targetHex?: string): number => {
      const n = (targetName || "").toLowerCase().trim();
      const h = (targetHex || "").toLowerCase().trim();
      const byExact = availableColors.findIndex(
        (c) =>
          (n && c.name.toLowerCase() === n) ||
          (h && c.hex.toLowerCase() === h) ||
          (n.length > 2 && (n.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(n)))
      );
      if (byExact !== -1) return byExact;

      if (h.startsWith("#") && h.length === 7) {
        const parseHex = (s: string) => [
          parseInt(s.slice(1, 3), 16) || 0,
          parseInt(s.slice(3, 5), 16) || 0,
          parseInt(s.slice(5, 7), 16) || 0,
        ];
        const [tr, tg, tb] = parseHex(h);
        let bestIdx = -1;
        let bestDist = Infinity;
        availableColors.forEach((c, idx) => {
          if (!c.hex.startsWith("#") || c.hex.length !== 7) return;
          const [cr, cg, cb] = parseHex(c.hex);
          const dist = (tr - cr) ** 2 + (tg - cg) ** 2 + (tb - cb) ** 2;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        if (bestIdx !== -1) return bestIdx;
      }
      return -1;
    };

    if (initialCustomization?.colorName) {
      const idx = matchFromList(initialCustomization.colorName, initialCustomization.colorHex);
      if (idx !== -1) return idx;
    }
    const selectedProdColor = product.colors?.[initialColorIdx ?? 0];
    if (selectedProdColor) {
      const idx = matchFromList(selectedProdColor.name, selectedProdColor.hex);
      if (idx !== -1) return idx;
    }
    const blackFallback = availableColors.findIndex((c) => c.name.toLowerCase() === "black");
    return blackFallback !== -1 ? blackFallback : 0;
  });
  const activeColor: ProductColor = availableColors[selectedColorIdx] || availableColors[0];

  // Upload Step State
  const [rawUploadedLogo, setRawUploadedLogo] = useState<string | null>(
    () =>
      initialCustomization?.originalLogoUrl ||
      initialCustomization?.frontElements?.find((e) => e.type === "logo")?.rawUploadedUrl ||
      initialCustomization?.frontLogoUrl ||
      null
  );
  const [uploadedLogoName, setUploadedLogoName] = useState<string>(
    () => initialCustomization?.originalLogoName || initialCustomization?.companyName || ""
  );
  const [croppedLogoUrl, setCroppedLogoUrl] = useState<string | null>(
    () => initialCustomization?.croppedLogoUrl || initialCustomization?.frontLogoUrl || null
  );
  const [cropDimensions, setCropDimensions] = useState<CropDimensions | null>(
    () => initialCustomization?.cropDimensions || null
  );
  const [companyNameInput, setCompanyNameInput] = useState<string>(
    () => initialCustomization?.companyName || ""
  );
  const [additionalTextInput, setAdditionalTextInput] = useState<string>(
    () => initialCustomization?.customText || ""
  );
  const [isDragOverDropzone, setIsDragOverDropzone] = useState(false);
  const [uploadTargetSide, setUploadTargetSide] = useState<"both" | TshirtView>("both");

  // User feedback toast notification
  const [studioFeedbackToast, setStudioFeedbackToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showFeedback = useCallback((message: string, type: "success" | "error" = "success") => {
    setStudioFeedbackToast({ message, type });
    setTimeout(() => {
      setStudioFeedbackToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  // Crop Step State (4 separate image stages: original -> bgRemoved -> recoloured -> cropped)
  const [autoRemoveBgInCrop, setAutoRemoveBgInCrop] = useState<boolean>(
    () => initialCustomization?.autoRemoveBg ?? true
  );
  const [bgRemovedLogo, setBgRemovedLogo] = useState<string | null>(
    () => initialCustomization?.bgRemovedLogoUrl || null
  );
  const [bgRemovedSourceRef, setBgRemovedSourceRef] = useState<string | null>(
    () =>
      initialCustomization?.bgRemovedLogoUrl
        ? initialCustomization?.originalLogoUrl || null
        : null
  );
  const [selectedLogoColor, setSelectedLogoColor] = useState<string | null>(
    () => initialCustomization?.logoColorHex || null
  );
  const [recoloredLogoUrl, setRecoloredLogoUrl] = useState<string | null>(null);
  const [isRecoloringLogo, setIsRecoloringLogo] = useState<boolean>(false);
  const [colorDropdownOpen, setColorDropdownOpen] = useState<boolean>(false);
  const [logoColors, setLogoColors] = useState<LogoColorOption[]>([]);
  const [isLoadingColors, setIsLoadingColors] = useState<boolean>(false);
  const [colorLoadError, setColorLoadError] = useState<string | null>(null);
  const [logoAssetId, setLogoAssetId] = useState<number | null>(
    () => initialCustomization?.logoAssetId ?? null
  );
  const [logoAssetSecret, setLogoAssetSecret] = useState<string | null>(
    () => initialCustomization?.logoAssetSecret ?? null
  );
  const [bgRemovalError, setBgRemovalError] = useState<string | null>(null);
  const [cropBox, setCropBox] = useState<CropArea>(
    () => initialCustomization?.cropArea || { x: 5, y: 5, width: 90, height: 90 }
  );
  const [isProcessingBg, setIsProcessingBg] = useState(false);

  const bgAbortRef = useRef<AbortController | null>(null);
  const bgRemovePromiseRef = useRef<Promise<string | null> | null>(null);
  const logoUploadPromiseRef = useRef<Promise<{ id: number; guest_secret?: string | null } | null> | null>(null);
  const [instantCropBlobUrl, setInstantCropBlobUrl] = useState<string | null>(null);
  const instantCropBlobRef = useRef<string | null>(null);
  const colorDropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileColorDropdownRef = useRef<HTMLDivElement | null>(null);

  // Studio Step State (4 independent views: front, back, left, right)
  const [activeSide, setActiveSide] = useState<TshirtView>(
    () => (initialCustomization?.activeSide as TshirtView) || "front"
  );
  const [canvasZoom, setCanvasZoom] = useState<number>(100);
  const [activeNavTab, setActiveNavTab] = useState<"product" | "text" | "logo" | "layers">("product");

  // Mobile Bottom Sheet State
  const [mobileActiveTab, setMobileActiveTab] = useState<"product" | "tipping" | "logo" | "text" | "layers">("product");

  // Independent Layer Elements per View (supports both flat arrays and structured customization.views)
  const [frontElements, setFrontElements] = useState<StudioElement[]>(() => {
    const viewLayers = initialCustomization?.customization?.views?.front?.layers;
    if (viewLayers && viewLayers.length > 0) return viewLayers;
    if (initialCustomization?.frontElements && initialCustomization.frontElements.length > 0) {
      return initialCustomization.frontElements;
    }
    return [];
  });

  const [backElements, setBackElements] = useState<StudioElement[]>(() => {
    const viewLayers = initialCustomization?.customization?.views?.back?.layers;
    if (viewLayers && viewLayers.length > 0) return viewLayers;
    if (initialCustomization?.backElements && initialCustomization.backElements.length > 0) {
      return initialCustomization.backElements;
    }
    return [];
  });

  const [leftElements, setLeftElements] = useState<StudioElement[]>(() => {
    const viewLayers = initialCustomization?.customization?.views?.left?.layers;
    if (viewLayers && viewLayers.length > 0) return viewLayers;
    if (initialCustomization?.leftElements && initialCustomization.leftElements.length > 0) {
      return initialCustomization.leftElements;
    }
    return [];
  });

  const [rightElements, setRightElements] = useState<StudioElement[]>(() => {
    const viewLayers = initialCustomization?.customization?.views?.right?.layers;
    if (viewLayers && viewLayers.length > 0) return viewLayers;
    if (initialCustomization?.rightElements && initialCustomization.rightElements.length > 0) {
      return initialCustomization.rightElements;
    }
    return [];
  });

  // Selected element ID & Right-Side Collapsible Accordions
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [rightAccordions, setRightAccordions] = useState<{
    color: boolean;
    logo: boolean;
    text: boolean;
    shape: boolean;
    print: boolean;
    layers: boolean;
  }>({
    color: true,
    logo: false,
    text: false,
    shape: false,
    print: false,
    layers: false,
  });

  const toggleRightAccordion = (key: keyof typeof rightAccordions) => {
    setRightAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectElementAndOpenPanel = useCallback((el: StudioElement | null) => {
    if (!el) {
      setSelectedElementId(null);
      return;
    }
    setSelectedElementId(el.id);
    setRightAccordions((prev) => ({
      ...prev,
      logo: el.type === "logo" || el.type === "image" ? true : prev.logo,
      text: el.type === "text" ? true : prev.text,
      shape: el.type === "shape" ? true : prev.shape,
    }));
  }, []);

  // Presets
  const [frontPreset, setFrontPreset] = useState<"Left Chest" | "Right Chest" | "Center Chest">(
    () => initialCustomization?.frontPositionPreset || "Left Chest"
  );
  const [backPreset, setBackPreset] = useState<"Upper Back" | "Center Back" | "Full Back" | "None">(
    () => initialCustomization?.backPositionPreset || "Upper Back"
  );
  const [sidePreset, setSidePreset] = useState<"Sleeve" | "Upper Side" | "Side Center">("Sleeve");
  const [printType, setPrintType] = useState<"Embroidery" | "Printing">(() =>
    initialCustomization?.printType === "Embroidery" ? "Embroidery" : "Printing"
  );
  const enabledLogoPrintTypes: Array<"Embroidery" | "Printing"> = useMemo(() => {
    // Dynamic Print Type Rule: Embroidery appears ONLY when selected quantity exceeds configured threshold
    return embroideryEligibleByQty ? ["Embroidery"] : [];
  }, [embroideryEligibleByQty]);
  const selectedLogoPrintTypeFallback = useCallback((): "Embroidery" | "Printing" => {
    return embroideryEligibleByQty ? "Embroidery" : "Printing";
  }, [embroideryEligibleByQty]);

  // Auto-clear Embroidery selection asynchronously whenever quantity drops to or below threshold
  useEffect(() => {
    if (embroideryEligibleByQty) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (printType === "Embroidery") {
        setPrintType("Printing");
      }
      const stripEmb = (list: StudioElement[]) =>
        list.some((el) => el.type === "logo" && el.printType === "Embroidery")
          ? list.map((el) =>
              el.type === "logo" && el.printType === "Embroidery"
                ? { ...el, printType: "Printing" as const }
                : el
            )
          : list;
      setFrontElements(stripEmb);
      setBackElements(stripEmb);
      setLeftElements(stripEmb);
      setRightElements(stripEmb);
    });
    return () => {
      active = false;
    };
  }, [embroideryEligibleByQty, printType]);

  // Undo / Redo History across all 4 views
  const [history, setHistory] = useState<
    Array<{
      front: StudioElement[];
      back: StudioElement[];
      left: StudioElement[];
      right: StudioElement[];
    }>
  >([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [garmentImgStatus, setGarmentImgStatus] = useState<"loading" | "ready" | "error">("ready");
  const [garmentFallbackSrc, setGarmentFallbackSrc] = useState<string | null>(null);

  // Refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customImageInputRef = useRef<HTMLInputElement | null>(null);
  const cropImageRef = useRef<HTMLDivElement | null>(null);
  const printableAreaRef = useRef<HTMLDivElement | null>(null);
  const isDraggingHandleRef = useRef<string | null>(null);

  // Active elements strictly isolated by view
  const currentElements =
    activeSide === "front"
      ? frontElements
      : activeSide === "back"
        ? backElements
        : activeSide === "left"
          ? leftElements
          : rightElements;

  const setCurrentElements = useCallback(
    (updater: (prev: StudioElement[]) => StudioElement[]) => {
      if (activeSide === "front") {
        setFrontElements(updater);
      } else if (activeSide === "back") {
        setBackElements(updater);
      } else if (activeSide === "left") {
        setLeftElements(updater);
      } else {
        setRightElements(updater);
      }
    },
    [activeSide]
  );

  // Active selected element
  const selectedElement = useMemo(
    () => currentElements.find((el) => el.id === selectedElementId) || null,
    [currentElements, selectedElementId]
  );

  const fallbackProductColor = useMemo(
    () => availableColors.find((c) => Boolean(c.image)) || null,
    [availableColors]
  );

  // Determine Garment Images (Shared AeroSoft model set across all customizable products unless overridden)
  const frontGarmentImage = useMemo(() => {
    if (productMockupOverride?.use_override && productMockupOverride.front_model_url) {
      return resolveApiMediaUrl(productMockupOverride.front_model_url);
    }
    if (activeColor?.image) return activeColor.image;
    const sharedModel = getPolo3DModel(activeColor?.name, activeColor?.hex);
    if (sharedModel.front) return sharedModel.front;
    if (sharedMockupConfig?.front_model_url) {
      return resolveApiMediaUrl(sharedMockupConfig.front_model_url);
    }
    return fallbackProductColor?.image || "";
  }, [activeColor, fallbackProductColor, productMockupOverride, sharedMockupConfig]);

  const backGarmentImage = useMemo(() => {
    if (productMockupOverride?.use_override && productMockupOverride.back_model_url) {
      return resolveApiMediaUrl(productMockupOverride.back_model_url);
    }
    if (activeColor?.backImage) return activeColor.backImage;
    if (activeColor?.image) return activeColor.image;
    const sharedModel = getPolo3DModel(activeColor?.name, activeColor?.hex);
    if (sharedModel.back) return sharedModel.back;
    if (sharedMockupConfig?.back_model_url) {
      return resolveApiMediaUrl(sharedMockupConfig.back_model_url);
    }
    return fallbackProductColor?.backImage || fallbackProductColor?.image || "";
  }, [activeColor, fallbackProductColor, productMockupOverride, sharedMockupConfig]);

  const leftGarmentImage = useMemo(() => {
    if (productMockupOverride?.use_override && productMockupOverride.left_model_url) {
      return resolveApiMediaUrl(productMockupOverride.left_model_url);
    }
    if (activeColor?.leftImage) return activeColor.leftImage;
    const sharedModel = getPolo3DModel(activeColor?.name, activeColor?.hex);
    if (sharedModel.left) return sharedModel.left;
    if (sharedMockupConfig?.left_model_url && useSharedModelSet) {
      return resolveApiMediaUrl(sharedMockupConfig.left_model_url);
    }
    return null;
  }, [activeColor, productMockupOverride, sharedMockupConfig, useSharedModelSet]);

  const rightGarmentImage = useMemo(() => {
    if (productMockupOverride?.use_override && productMockupOverride.right_model_url) {
      return resolveApiMediaUrl(productMockupOverride.right_model_url);
    }
    if (activeColor?.rightImage) return activeColor.rightImage;
    const sharedModel = getPolo3DModel(activeColor?.name, activeColor?.hex);
    if (sharedModel.right) return sharedModel.right;
    if (sharedMockupConfig?.right_model_url && useSharedModelSet) {
      return resolveApiMediaUrl(sharedMockupConfig.right_model_url);
    }
    return null;
  }, [activeColor, productMockupOverride, sharedMockupConfig, useSharedModelSet]);

  // Preload/lazy-cache non-selected view images cleanly whenever active color changes
  useEffect(() => {
    if (!isOpen) return;
    const urls = [frontGarmentImage, backGarmentImage, leftGarmentImage, rightGarmentImage].filter(
      (u): u is string => Boolean(u)
    );
    urls.forEach((src) => {
      const preload = new window.Image();
      preload.src = src;
    });
  }, [isOpen, frontGarmentImage, backGarmentImage, leftGarmentImage, rightGarmentImage]);

  const currentGarmentImage = useMemo(() => {
    if (activeSide === "front") return frontGarmentImage;
    if (activeSide === "back") return backGarmentImage;
    if (activeSide === "left") return leftGarmentImage || frontGarmentImage;
    return rightGarmentImage || backGarmentImage || frontGarmentImage;
  }, [activeSide, frontGarmentImage, backGarmentImage, leftGarmentImage, rightGarmentImage]);

  const currentGarmentProxyFallback = useMemo(() => {
    if (activeSide === "front") return activeColor?.proxyFront || null;
    if (activeSide === "back") return activeColor?.proxyBack || null;
    if (activeSide === "left") return activeColor?.proxyLeft || null;
    return activeColor?.proxyRight || null;
  }, [activeSide, activeColor]);

  const currentViewMissingSideAsset =
    (activeSide === "left" && !leftGarmentImage) ||
    (activeSide === "right" && !rightGarmentImage);

  const currentPrintableBounds =
    activeSide === "front"
      ? FRONT_PRINTABLE_BOUNDS
      : activeSide === "back"
        ? BACK_PRINTABLE_BOUNDS
        : activeSide === "left"
          ? LEFT_PRINTABLE_BOUNDS
          : RIGHT_PRINTABLE_BOUNDS;

  // Push History
  const recordHistory = useCallback(
    (
      newFront: StudioElement[],
      newBack: StudioElement[],
      newLeft: StudioElement[] = leftElements,
      newRight: StudioElement[] = rightElements
    ) => {
      setHistory((prev) => {
        const slice = prev.slice(0, historyIndex + 1);
        return [...slice, { front: newFront, back: newBack, left: newLeft, right: newRight }].slice(-20);
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [historyIndex, leftElements, rightElements]
  );

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      setFrontElements(prev.front);
      setBackElements(prev.back);
      setLeftElements(prev.left || []);
      setRightElements(prev.right || []);
      setHistoryIndex((i) => i - 1);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      setFrontElements(next.front);
      setBackElements(next.back);
      setLeftElements(next.left || []);
      setRightElements(next.right || []);
      setHistoryIndex((i) => i + 1);
    }
  };

  // Base image in Crop step = AI background-removed version (if enabled & ready) else instant preview / original image
  const cropBaseLogoUrl = useMemo(() => {
    const fallbackSrc = rawUploadedLogo || instantCropBlobUrl;
    if (!fallbackSrc) return null;
    if (autoRemoveBgInCrop && bgRemovedLogo && bgRemovedSourceRef === rawUploadedLogo) {
      return bgRemovedLogo;
    }
    return instantCropBlobUrl || fallbackSrc;
  }, [rawUploadedLogo, instantCropBlobUrl, autoRemoveBgInCrop, bgRemovedLogo, bgRemovedSourceRef]);

  // Active image displayed inside Crop preview & passed into Crop & Use
  const activeCropPreviewUrl = useMemo(() => {
    if (!cropBaseLogoUrl) return null;
    if (selectedLogoColor && recoloredLogoUrl) {
      return recoloredLogoUrl;
    }
    return cropBaseLogoUrl;
  }, [cropBaseLogoUrl, selectedLogoColor, recoloredLogoUrl]);

  const loadLogoColors = useCallback(async () => {
    setIsLoadingColors(true);
    setColorLoadError(null);
    try {
      const colors = await fetchActiveLogoColors();
      setLogoColors(colors);
    } catch (err) {
      setColorLoadError(
        err instanceof Error ? err.message : "Could not load logo colours."
      );
    } finally {
      setIsLoadingColors(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchActiveLogoColors()
      .then((colors) => {
        if (!active) return;
        setLogoColors(colors);
        setColorLoadError(null);
        setIsLoadingColors(false);
      })
      .catch((err) => {
        if (!active) return;
        setColorLoadError(
          err instanceof Error ? err.message : "Could not load logo colours."
        );
        setIsLoadingColors(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const selectedLogoColorObj = useMemo(
    () =>
      selectedLogoColor
        ? logoColors.find(
            (c) => c.hex.toUpperCase() === selectedLogoColor.toUpperCase()
          ) || null
        : null,
    [selectedLogoColor, logoColors]
  );

  // Close Logo Colour dropdown on outside click
  useEffect(() => {
    if (!colorDropdownOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inDesktop = colorDropdownRef.current?.contains(target);
      const inMobile = mobileColorDropdownRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setColorDropdownOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [colorDropdownOpen]);

  // Run AI background removal in parallel without blocking S3 upload or crop UI handles
  const triggerAiBackgroundRemoval = useCallback(
    async (sourceUrl: string, fileName?: string) => {
      if (!sourceUrl) return null;
      if (bgRemovedLogo && bgRemovedSourceRef === sourceUrl) {
        return bgRemovedLogo;
      }

      if (bgAbortRef.current) {
        bgAbortRef.current.abort();
      }
      const controller = new AbortController();
      bgAbortRef.current = controller;

      setIsProcessingBg(true);
      setBgRemovalError(null);
      const task = (async () => {
        try {
          const res = await removeBackgroundAI(sourceUrl, {
            fileName: fileName || uploadedLogoName || "logo.png",
            signal: controller.signal,
            logoAssetId,
            guestSecret: logoAssetSecret,
            token,
            draftUuid: initialDraftUuid,
          });
          if (controller.signal.aborted) return null;
          setBgRemovedLogo(res.imageDataUrl);
          setBgRemovedSourceRef(sourceUrl);
          return res.imageDataUrl;
        } catch (err) {
          if (controller.signal.aborted) return null;
          const msg =
            err instanceof Error
              ? err.message
              : "AI background removal failed. Restored original image.";
          setBgRemovalError(msg);
          setAutoRemoveBgInCrop(false);
          showFeedback(msg, "error");
          return null;
        } finally {
          if (bgAbortRef.current === controller) {
            bgAbortRef.current = null;
            bgRemovePromiseRef.current = null;
            setIsProcessingBg(false);
          }
        }
      })();
      bgRemovePromiseRef.current = task;
      return task;
    },
    [
      bgRemovedLogo,
      bgRemovedSourceRef,
      uploadedLogoName,
      showFeedback,
      logoAssetId,
      logoAssetSecret,
      token,
      initialDraftUuid,
    ]
  );

  // Load filtered font category stylesheets on demand cleanly without blocking initial mount
  const filteredFontLibrary = useMemo(() => {
    const q = fontSearchQuery.trim().toLowerCase();
    return fontLibrary.filter((f) => {
      if (!f.is_active) return false;
      if (fontCategoryFilter !== "All" && f.category !== fontCategoryFilter) return false;
      if (q && !f.font_name.toLowerCase().includes(q) && !f.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [fontLibrary, fontCategoryFilter, fontSearchQuery]);

  useEffect(() => {
    if (!isOpen || currentStep !== "studio") return;
    if (filteredFontLibrary.length > 0) {
      loadFontsOnDemand(filteredFontLibrary.slice(0, 16));
    }
    for (const el of [...frontElements, ...backElements, ...leftElements, ...rightElements]) {
      if (el.type === "text" && el.fontFamily) {
        void ensureFontLoaded(el.fontFamily, fontLibrary);
      }
    }
  }, [isOpen, currentStep, filteredFontLibrary, frontElements, backElements, leftElements, rightElements, fontLibrary]);

  // Re-generate recoloured preview ALWAYS from the clean base image (never from previously recoloured output)
  useEffect(() => {
    if (!cropBaseLogoUrl || !selectedLogoColor) {
      return;
    }
    let cancelled = false;
    recolorLogoImage(cropBaseLogoUrl, selectedLogoColor)
      .then((recolored) => {
        if (!cancelled) {
          setRecoloredLogoUrl(recolored);
          setIsRecoloringLogo(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsRecoloringLogo(false);
          showFeedback("Could not apply colour to this logo.", "error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cropBaseLogoUrl, selectedLogoColor, showFeedback]);

  // Auto-persist studio draft changes (debounced) so mid-design state survives refresh/auth
  const hasActiveTipping =
    tippingConfig.collar.type !== "none" ||
    tippingConfig.leftSleeve.type !== "none" ||
    tippingConfig.rightSleeve.type !== "none";

  useEffect(() => {
    if (!isOpen || !onDraftChange || currentStep === "loading") return;
    if (
      !rawUploadedLogo &&
      frontElements.length === 0 &&
      backElements.length === 0 &&
      leftElements.length === 0 &&
      rightElements.length === 0 &&
      !hasActiveTipping &&
      !companyNameInput.trim() &&
      !additionalTextInput.trim()
    ) {
      return;
    }
    const timer = setTimeout(() => {
      onDraftChange({
        studioStep: currentStep,
        rawUploadedLogo,
        uploadedLogoName,
        bgRemovedLogoUrl: bgRemovedLogo,
        logoColorHex: selectedLogoColor,
        selectedColorId: selectedLogoColorObj?.id ?? initialCustomization?.selectedColorId ?? null,
        logoAssetId,
        logoAssetSecret,
        croppedLogoUrl,
        cropArea: cropBox,
        cropDimensions,
        autoRemoveBgInCrop,
        companyNameInput,
        additionalTextInput,
        colorName: activeColor.name,
        colorHex: activeColor.hex,
        activeSide,
        frontPreset,
        backPreset,
        printType,
        frontElements,
        backElements,
        leftElements,
        rightElements,
        customization: {
          views: {
            front: { layers: frontElements },
            back: { layers: backElements },
            left: { layers: leftElements },
            right: { layers: rightElements },
          },
        },
        tipping: tippingConfig,
        tippingGeometry: tippingGeometry || null,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    onDraftChange,
    currentStep,
    rawUploadedLogo,
    uploadedLogoName,
    bgRemovedLogo,
    selectedLogoColor,
    selectedLogoColorObj?.id,
    initialCustomization?.selectedColorId,
    logoAssetId,
    logoAssetSecret,
    croppedLogoUrl,
    cropBox,
    cropDimensions,
    autoRemoveBgInCrop,
    companyNameInput,
    additionalTextInput,
    activeColor,
    activeSide,
    frontPreset,
    backPreset,
    printType,
    frontElements,
    backElements,
    leftElements,
    rightElements,
    hasActiveTipping,
    tippingConfig,
    tippingGeometry,
  ]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Keyboard shortcut listener for Delete & Arrows
  useEffect(() => {
    if (!isOpen || currentStep !== "studio" || !selectedElementId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        setCurrentElements((prev) => prev.filter((el) => el.id !== selectedElementId));
        setSelectedElementId(null);
      } else if (e.key === "ArrowLeft") {
        setCurrentElements((prev) =>
          prev.map((el) => (el.id === selectedElementId ? { ...el, x: Math.max(0, el.x - 1) } : el))
        );
      } else if (e.key === "ArrowRight") {
        setCurrentElements((prev) =>
          prev.map((el) => (el.id === selectedElementId ? { ...el, x: Math.min(100 - el.width, el.x + 1) } : el))
        );
      } else if (e.key === "ArrowUp") {
        setCurrentElements((prev) =>
          prev.map((el) => (el.id === selectedElementId ? { ...el, y: Math.max(0, el.y - 1) } : el))
        );
      } else if (e.key === "ArrowDown") {
        setCurrentElements((prev) =>
          prev.map((el) => (el.id === selectedElementId ? { ...el, y: Math.min(100 - el.height, el.y + 1) } : el))
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentStep, selectedElementId, setCurrentElements]);

  // ========================================================
  // STEP 1: Upload Handling
  // ========================================================
  const handleFileUpload = (file: File) => {
    if (!file) return;
    if (!logoUploadEnabled) {
      showFeedback("Logo uploads are disabled for this product.", "error");
      return;
    }
    const allowedFormats = (productLogoConfig?.allowed_formats || ["PNG", "JPG", "JPEG", "WEBP", "SVG"]).map((f) =>
      f.toLowerCase()
    );
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeOk =
      ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/svg+xml"].includes(file.type) &&
      (allowedFormats.includes(ext) ||
        (file.type === "image/png" && allowedFormats.includes("png")) ||
        (file.type === "image/jpeg" && (allowedFormats.includes("jpg") || allowedFormats.includes("jpeg"))) ||
        (file.type === "image/webp" && allowedFormats.includes("webp")) ||
        (file.type === "image/svg+xml" && allowedFormats.includes("svg")));
    if (!mimeOk && !allowedFormats.includes(ext)) {
      showFeedback(`Allowed logo formats: ${allowedFormats.join(", ").toUpperCase()}.`, "error");
      return;
    }
    const maxMb = productLogoConfig?.max_file_size_mb || 25;
    if (file.size > maxMb * 1024 * 1024) {
      showFeedback(`File size exceeds ${maxMb} MB limit. Please choose a smaller logo.`, "error");
      return;
    }

    if (bgAbortRef.current) {
      bgAbortRef.current.abort();
      bgAbortRef.current = null;
    }

    // Open Crop page immediately (<50ms) via synchronous object URL without waiting for FileReader or BG removal
    if (instantCropBlobRef.current) {
      try {
        URL.revokeObjectURL(instantCropBlobRef.current);
      } catch {}
    }
    const quickBlobUrl = URL.createObjectURL(file);
    instantCropBlobRef.current = quickBlobUrl;
    setInstantCropBlobUrl(quickBlobUrl);
    setUploadedLogoName(file.name);
    setBgRemovedLogo(null);
    setBgRemovedSourceRef(null);
    setBgRemovalError(null);
    setSelectedLogoColor(null);
    setRecoloredLogoUrl(null);
    setLogoAssetId(null);
    setLogoAssetSecret(null);
    setColorDropdownOpen(false);
    setCropBox({ x: 5, y: 5, width: 90, height: 90 });
    setCurrentStep("crop");

    const detectAlreadyTransparent = (imgUrl: string): Promise<boolean> =>
      new Promise((resolve) => {
        if (ext === "svg" || file.type === "image/svg+xml") {
          resolve(true);
          return;
        }
        const img = new window.Image();
        img.onload = () => {
          try {
            const c = document.createElement("canvas");
            c.width = 24;
            c.height = 24;
            const ctx = c.getContext("2d");
            if (!ctx) return resolve(false);
            ctx.drawImage(img, 0, 0, 24, 24);
            const data = ctx.getImageData(0, 0, 24, 24).data;
            let transparentCorners = 0;
            for (const [px, py] of [[1, 1], [22, 1], [1, 22], [22, 22]]) {
              if (data[(py * 24 + px) * 4 + 3] < 20) transparentCorners++;
            }
            resolve(transparentCorners >= 3);
          } catch {
            resolve(false);
          }
        };
        img.onerror = () => resolve(false);
        img.src = imgUrl;
      });

    const reader = new FileReader();
    reader.onload = async (e) => {
      if (e.target?.result) {
        const uploadedDataUrl = e.target.result as string;
        setRawUploadedLogo(uploadedDataUrl);

        // Fire S3 original upload in parallel without blocking background removal or crop handles
        const uploadPromise = uploadOriginalLogoToBackend(uploadedDataUrl, {
          fileName: file.name,
          draftUuid: initialCustomization?.draftUuid || null,
          token,
        }).then((uploadedMeta) => {
          if (uploadedMeta?.id) {
            setLogoAssetId(uploadedMeta.id);
            setLogoAssetSecret(uploadedMeta.guest_secret || null);
          }
          return uploadedMeta;
        });
        logoUploadPromiseRef.current = uploadPromise;

        if (autoRemoveBgInCrop && bgRemovalEnabled) {
          const alreadyTransparent = await detectAlreadyTransparent(quickBlobUrl);
          if (alreadyTransparent) {
            setBgRemovedLogo(uploadedDataUrl);
            setBgRemovedSourceRef(uploadedDataUrl);
          } else {
            void triggerAiBackgroundRemoval(uploadedDataUrl, file.name);
          }
        } else if (!bgRemovalEnabled) {
          setAutoRemoveBgInCrop(false);
        }

        logCustomerActivity({
          activityType: "LOGO_UPLOAD",
          productId: product.slug,
          productName: product.name,
          details: { fileName: file.name, fileSize: file.size },
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverDropzone(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file);
  };

  // ========================================================
  // STEP 2: Crop & Background Removal Handling
  // ========================================================
  const handleStartCropDrag = (
    handle: "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r" | "move",
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const target = e.currentTarget;
    if (target && "setPointerCapture" in target) {
      try {
        target.setPointerCapture(e.pointerId);
      } catch { }
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initialBox = { ...cropBox };

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!cropImageRef.current) return;
      const rect = cropImageRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const pointerX = Math.max(0, Math.min(100, ((moveEvt.clientX - rect.left) / rect.width) * 100));
      const pointerY = Math.max(0, Math.min(100, ((moveEvt.clientY - rect.top) / rect.height) * 100));
      const deltaX = ((moveEvt.clientX - startX) / rect.width) * 100;
      const deltaY = ((moveEvt.clientY - startY) / rect.height) * 100;

      const minSize = 10;

      setCropBox(() => {
        let { x, y, width: w, height: h } = initialBox;

        if (handle === "move") {
          x = Math.max(0, Math.min(100 - w, initialBox.x + deltaX));
          y = Math.max(0, Math.min(100 - h, initialBox.y + deltaY));
          return { x, y, width: w, height: h };
        }

        if (handle === "tl" || handle === "t" || handle === "tr") {
          const maxY = initialBox.y + initialBox.height - minSize;
          y = Math.max(0, Math.min(maxY, pointerY));
          h = initialBox.y + initialBox.height - y;
        }
        if (handle === "bl" || handle === "b" || handle === "br") {
          const minY = initialBox.y + minSize;
          const targetY = Math.max(minY, Math.min(100, pointerY));
          h = targetY - initialBox.y;
        }
        if (handle === "tl" || handle === "l" || handle === "bl") {
          const maxX = initialBox.x + initialBox.width - minSize;
          x = Math.max(0, Math.min(maxX, pointerX));
          w = initialBox.x + initialBox.width - x;
        }
        if (handle === "tr" || handle === "r" || handle === "br") {
          const minX = initialBox.x + minSize;
          const targetX = Math.max(minX, Math.min(100, pointerX));
          w = targetX - initialBox.x;
        }

        return {
          x: Math.max(0, Math.min(100 - minSize, x)),
          y: Math.max(0, Math.min(100 - minSize, y)),
          width: Math.max(minSize, Math.min(100 - x, w)),
          height: Math.max(minSize, Math.min(100 - y, h)),
        };
      });
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      if (target && "releasePointerCapture" in target) {
        try {
          target.releasePointerCapture(upEvt.pointerId);
        } catch { }
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  // Handle Remove Background toggle in Crop modal (responsive even if mid-flight)
  const handleToggleCropBgRemoval = async () => {
    if (!bgRemovalEnabled) {
      showFeedback("Background removal is disabled for this product.", "error");
      return;
    }
    const sourceTarget = rawUploadedLogo || instantCropBlobUrl;
    if (!sourceTarget) return;
    const nextEnabled = !autoRemoveBgInCrop;
    setAutoRemoveBgInCrop(nextEnabled);
    setBgRemovalError(null);

    if (!nextEnabled) {
      if (bgAbortRef.current) {
        bgAbortRef.current.abort();
        bgAbortRef.current = null;
      }
      setIsProcessingBg(false);
      return;
    }

    if (rawUploadedLogo && (!bgRemovedLogo || bgRemovedSourceRef !== rawUploadedLogo)) {
      await triggerAiBackgroundRemoval(rawUploadedLogo, uploadedLogoName);
    }
  };

  const handleSelectLogoColor = (hex: string | null) => {
    if (hex && cropBaseLogoUrl) {
      setIsRecoloringLogo(true);
    } else {
      setIsRecoloringLogo(false);
      setRecoloredLogoUrl(null);
    }
    setSelectedLogoColor(hex);
    setColorDropdownOpen(false);
  };

  // Confirm Crop & Proceed to Step 3 (Loading)
  const handleConfirmCropAndUse = async () => {
    const fallbackImg = rawUploadedLogo || instantCropBlobUrl;
    if (!fallbackImg) return;

    setCurrentStep("loading");

    try {
      // 1. Wait for in-flight BG removal ONLY if customer left Remove Background enabled
      let baseSource = fallbackImg;
      if (autoRemoveBgInCrop && bgRemovalEnabled) {
        if (bgRemovedLogo && (!rawUploadedLogo || bgRemovedSourceRef === rawUploadedLogo)) {
          baseSource = bgRemovedLogo;
        } else if (bgRemovePromiseRef.current) {
          const inFlight = await bgRemovePromiseRef.current.catch(() => null);
          if (inFlight) baseSource = inFlight;
        } else if (rawUploadedLogo) {
          const processedBg = await triggerAiBackgroundRemoval(rawUploadedLogo, uploadedLogoName);
          if (processedBg) baseSource = processedBg;
        }
      }

      // 2. Apply selected colour on top of the clean base image (if a colour was chosen)
      let sourceForCrop = baseSource;
      if (selectedLogoColor) {
        sourceForCrop = await recolorLogoImage(baseSource, selectedLogoColor);
        setRecoloredLogoUrl(sourceForCrop);
      }

      // 3. Crop at full natural resolution preserving transparency and colour
      const activeCropArea = cropEnabled ? cropBox : { x: 0, y: 0, width: 100, height: 100 };
      const [croppedUrl, measuredDims] = await Promise.all([
        cropImageCanvas(sourceForCrop, activeCropArea),
        measureCropDimensions(sourceForCrop, activeCropArea),
      ]);
      setCropDimensions(measuredDims);
      setCroppedLogoUrl(croppedUrl);

      let activeAssetId = logoAssetId;
      let activeAssetSecret = logoAssetSecret;
      if (!activeAssetId && logoUploadPromiseRef.current) {
        const uploadedMeta = await logoUploadPromiseRef.current.catch(() => null);
        if (uploadedMeta?.id) {
          activeAssetId = uploadedMeta.id;
          activeAssetSecret = uploadedMeta.guest_secret || activeAssetSecret;
        }
      }
      if (activeAssetId) {
        void saveFinalLogoToBackend(activeAssetId, croppedUrl, {
          selectedColorId:
            selectedLogoColorObj?.id ??
            initialCustomization?.selectedColorId ??
            null,
          backgroundRemoved: autoRemoveBgInCrop,
          draftUuid: initialCustomization?.draftUuid || null,
          guestSecret: activeAssetSecret,
          token,
        });
      }

      // 4. Append a brand-new independent logo element onto the target view (NEVER overwrite existing logos)
      const makeSideLogoEl = (sideName: TshirtView, ts: number, existingOnView: StudioElement[]): StudioElement => {
        const existingLogosCount = existingOnView.filter((el) => el.type === "logo").length;
        const baseWidthPct =
          sideName === "front" ? 22 : sideName === "back" ? 46 : 48;
        const imgAspect =
          measuredDims && measuredDims.pixelHeight > 0
            ? Math.max(0.25, Math.min(4, measuredDims.pixelWidth / measuredDims.pixelHeight))
            : 1;
        const physArea = PRINTABLE_PHYSICAL_CM[sideName] || PRINTABLE_PHYSICAL_CM.front;
        const calcWidthCm = (baseWidthPct / 100) * physArea.widthCm;
        const calcHeightCm = calcWidthCm / imgAspect;
        const rawHeightPct = (calcHeightCm / physArea.heightCm) * 100;
        const boundedHeightPct = Math.max(8, Math.min(75, Number(rawHeightPct.toFixed(2))));

        // Upper-chest symmetrical default on Front, staggered cleanly when adding Logo #2, #3, ...
        let defaultX = sideName === "front" ? 59 : sideName === "back" ? 27 : 26;
        let defaultY = sideName === "front" ? 12 : sideName === "back" ? 14 : 16;

        if (sideName === "front") {
          if (existingLogosCount === 1) {
            defaultX = 19; // Second front logo auto-places on symmetrical Right Chest
            defaultY = 12;
          } else if (existingLogosCount >= 2) {
            defaultX = Math.min(68, 28 + ((existingLogosCount - 2) % 4) * 6);
            defaultY = Math.min(70, 26 + ((existingLogosCount - 2) % 4) * 6);
          }
        } else if (existingLogosCount > 0) {
          defaultX = Math.min(70, defaultX + (existingLogosCount % 4) * 6);
          defaultY = Math.min(70, defaultY + (existingLogosCount % 4) * 8);
        }

        const phys = pctToPhysicalCm(baseWidthPct, boundedHeightPct, sideName);
        return {
          id: `logo_${sideName}_${ts}_${Math.random().toString(36).slice(2, 6)}`,
          type: "logo",
          name: uploadedLogoName || `Logo ${existingLogosCount + 1}`,
          x: defaultX,
          y: defaultY,
          width: baseWidthPct,
          height: boundedHeightPct,
          widthCm: phys.widthCm,
          heightCm: phys.heightCm,
          aspectLocked: true,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          imageUrl: croppedUrl,
          rawUploadedUrl: rawUploadedLogo || fallbackImg,
          bgRemovedUrl: autoRemoveBgInCrop ? baseSource : undefined,
          logoColorHex: selectedLogoColor,
          hasRemovedBg: autoRemoveBgInCrop,
          isEnhanced: false,
          printType: selectedLogoPrintTypeFallback(),
        };
      };

      const ts = Date.now();
      const targetSide: TshirtView =
        uploadTargetSide === "both" ? activeSide : uploadTargetSide;

      const newFront = [...frontElements];
      const newBack = [...backElements];
      const newLeft = [...leftElements];
      const newRight = [...rightElements];

      const existingTargetArr =
        targetSide === "back"
          ? newBack
          : targetSide === "left"
            ? newLeft
            : targetSide === "right"
              ? newRight
              : newFront;

      const logoEl = makeSideLogoEl(targetSide, ts, existingTargetArr);
      existingTargetArr.push(logoEl);
      selectElementAndOpenPanel(logoEl);

      // Add company name / custom slogan to target view when entered in Step 1
      const targetArr =
        targetSide === "back"
          ? newBack
          : targetSide === "left"
            ? newLeft
            : targetSide === "right"
              ? newRight
              : newFront;

      if (
        companyNameInput.trim() &&
        !targetArr.some((e) => e.type === "text" && e.name === "Company Name")
      ) {
        targetArr.push({
          id: `text_${ts + 1}`,
          type: "text",
          name: "Company Name",
          x: 20,
          y: 65,
          width: 60,
          height: 18,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: companyNameInput.trim(),
          fontFamily: "Poppins",
          fontSize: 22,
          color: "#FFFFFF",
          bold: true,
          align: "center",
        });
      }

      if (
        additionalTextInput.trim() &&
        !targetArr.some((e) => e.type === "text" && e.name === "Custom Text")
      ) {
        targetArr.push({
          id: `text_slogan_${ts + 2}`,
          type: "text",
          name: "Custom Text",
          x: 18,
          y: companyNameInput.trim() ? 80 : 65,
          width: 64,
          height: 16,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: additionalTextInput.trim(),
          fontFamily: "Poppins",
          fontSize: 18,
          color: "#FFFFFF",
          bold: false,
          align: "center",
        });
      }

      setFrontElements(newFront);
      setBackElements(newBack);
      setLeftElements(newLeft);
      setRightElements(newRight);
      recordHistory(newFront, newBack, newLeft, newRight);

      setTimeout(() => {
        setCurrentStep("studio");
      }, 900);
    } catch {
      setCurrentStep("studio");
    }
  };

  // Strict 4-view switching preserving independent elements per view
  const handleSwitchSide = useCallback((targetSide: TshirtView) => {
    setActiveSide(targetSide);
    setSelectedElementId(null);
    setGarmentFallbackSrc(null);
    setGarmentImgStatus("loading");
  }, []);

  const applySidePreset = (preset: "Sleeve" | "Upper Side" | "Side Center") => {
    setSidePreset(preset);
    const setter = activeSide === "left" ? setLeftElements : setRightElements;
    const coords =
      preset === "Sleeve"
        ? { x: 24, y: 10, width: 52, height: 34 }
        : preset === "Upper Side"
          ? { x: 22, y: 26, width: 56, height: 36 }
          : { x: 20, y: 46, width: 60, height: 38 };

    setter((prev) =>
      prev.map((el) => (el.type === "logo" ? { ...el, ...coords } : el))
    );
  };

  // ========================================================
  // STEP 4 & 5: Quick Design Presets
  // ========================================================
  const applyFrontPreset = (preset: "Left Chest" | "Right Chest" | "Center Chest") => {
    setFrontPreset(preset);
    // Move ONLY the currently selected front logo, or the latest front logo if none selected
    const selectedFrontLogoIdx = selectedElementId
      ? frontElements.findIndex((el) => el.id === selectedElementId && (el.type === "logo" || el.type === "image"))
      : -1;
    let logoIndex = selectedFrontLogoIdx;
    if (logoIndex === -1) {
      for (let i = frontElements.length - 1; i >= 0; i--) {
        if (frontElements[i].type === "logo" || frontElements[i].type === "image") {
          logoIndex = i;
          break;
        }
      }
    }
    if (logoIndex === -1) return;

    // Symmetrical upper-chest coordinates matching real polo chest placement
    let targetX = 59;
    let targetY = 12;
    let targetW = 22;
    let targetH = 18;

    if (preset === "Right Chest") {
      targetX = 19;
      targetY = 12;
      targetW = 22;
      targetH = 18;
    } else if (preset === "Center Chest") {
      targetX = 28;
      targetY = 20;
      targetW = 44;
      targetH = 32;
    }

    const phys = pctToPhysicalCm(targetW, targetH, "front");
    setFrontElements((prev) =>
      prev.map((el, i) =>
        i === logoIndex
          ? { ...el, x: targetX, y: targetY, width: targetW, height: targetH, widthCm: phys.widthCm, heightCm: phys.heightCm }
          : el
      )
    );
  };

  const applyBackPreset = (preset: "Upper Back" | "Center Back" | "Full Back" | "None") => {
    setBackPreset(preset);
    if (preset === "None") {
      setBackElements((prev) => prev.filter((el) => el.type !== "logo"));
      return;
    }

    let targetX = 27;
    let targetY = 14;
    let targetW = 46;
    let targetH = 26;

    if (preset === "Center Back") {
      targetX = 20;
      targetY = 30;
      targetW = 60;
      targetH = 36;
    } else if (preset === "Full Back") {
      targetX = 12;
      targetY = 14;
      targetW = 76;
      targetH = 68;
    }

    const phys = pctToPhysicalCm(targetW, targetH, "back");
    // Move ONLY selected back logo or latest back logo; clone front logo if back has none
    setBackElements((prev) => {
      const selIdx = selectedElementId
        ? prev.findIndex((el) => el.id === selectedElementId && (el.type === "logo" || el.type === "image"))
        : -1;
      let targetIdx = selIdx;
      if (targetIdx === -1) {
        for (let i = prev.length - 1; i >= 0; i--) {
          if (prev[i].type === "logo" || prev[i].type === "image") {
            targetIdx = i;
            break;
          }
        }
      }
      if (targetIdx !== -1) {
        return prev.map((el, i) =>
          i === targetIdx
            ? { ...el, x: targetX, y: targetY, width: targetW, height: targetH, widthCm: phys.widthCm, heightCm: phys.heightCm }
            : el
        );
      }

      const frontLogo = frontElements.find((el) => el.type === "logo");
      if (frontLogo) {
        const cloned: StudioElement = {
          ...frontLogo,
          id: `logo_back_${Date.now()}`,
          x: targetX,
          y: targetY,
          width: targetW,
          height: targetH,
          widthCm: phys.widthCm,
          heightCm: phys.heightCm,
        };
        return [...prev, cloned];
      }
      return prev;
    });
  };

  // Add a new Text element
  const handleAddNewText = (initialString: string = "Your Text") => {
    if (!initialString.trim()) {
      showFeedback("Please enter your text.", "error");
      return;
    }
    const newText: StudioElement = {
      id: `text_${Date.now()}`,
      type: "text",
      name: `Text: ${initialString}`,
      x: 25,
      y: 45,
      width: 50,
      height: 18,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      text: initialString,
      fontFamily: "Poppins",
      fontSize: 24,
      color: "#FFFFFF",
      bold: true,
      italic: false,
      underline: false,
      align: "center",
      isCurved: false,
    };

    setCurrentElements((prev) => [...prev, newText]);
    selectElementAndOpenPanel(newText);
    showFeedback("Text element added to canvas!", "success");
  };

  // Add Preset Text element (Heading, Normal, Small, Dots, Phone, Web)
  const handleAddPresetText = (
    presetText: string,
    fontSize: number,
    bold: boolean,
    isPhoneOrWeb?: boolean
  ) => {
    if (!presetText.trim()) {
      showFeedback("Please enter your text.", "error");
      return;
    }
    const isDots = presetText.includes("•");
    const newText: StudioElement = {
      id: `text_${Date.now()}`,
      type: "text",
      name: presetText.length > 18 ? presetText.slice(0, 18) + "..." : presetText,
      x: 18,
      y: isDots ? 52 : 36,
      width: 64,
      height: Math.max(14, Math.round(fontSize * 0.7)),
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      text: presetText,
      fontFamily: "Poppins",
      fontSize,
      color: "#FFFFFF",
      bold,
      italic: false,
      underline: false,
      align: "center",
      isCurved: false,
    };

    setCurrentElements((prev) => [...prev, newText]);
    selectElementAndOpenPanel(newText);
    showFeedback(
      isPhoneOrWeb ? `Added editable ${presetText} to canvas!` : `Added "${presetText}" to design!`,
      "success"
    );
  };

  // Add Curved Text
  const handleAddCurvedText = (
    initialText: string = "Curved Brand Text",
    fontSize: number = 22,
    curvature: number = 35
  ) => {
    const newCurved: StudioElement = {
      id: `curved_${Date.now()}`,
      type: "text",
      name: "Curved Text",
      x: 15,
      y: 20,
      width: 70,
      height: 30,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      text: initialText,
      fontFamily: "Poppins",
      fontSize,
      color: "#FFFFFF",
      bold: true,
      italic: false,
      underline: false,
      align: "center",
      isCurved: true,
      curvature,
    };

    setCurrentElements((prev) => [...prev, newCurved]);
    selectElementAndOpenPanel(newCurved);
    showFeedback("Added Curved Text along arc!", "success");
  };

  // Add a shape (Square, Rounded rect, Circle, Outline circle, Triangle, Horizontal line)
  const handleAddShape = (
    shapeType: "square" | "rounded-rect" | "circle" | "circle-outline" | "triangle" | "line"
  ) => {
    const isLine = shapeType === "line";
    const label =
      shapeType === "square"
        ? "Square"
        : shapeType === "rounded-rect"
          ? "Rounded Rect"
          : shapeType === "circle"
            ? "Circle"
            : shapeType === "circle-outline"
              ? "Outline Circle"
              : shapeType === "triangle"
                ? "Triangle"
                : "Line";

    const newShape: StudioElement = {
      id: `shape_${Date.now()}`,
      type: "shape",
      name: `${label} Shape`,
      x: 35,
      y: isLine ? 48 : 36,
      width: isLine ? 36 : 24,
      height: isLine ? 5 : 24,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      shapeType,
      fillColor: "#80011F",
      strokeColor: "#80011F",
      strokeWidth: 4,
    };

    setCurrentElements((prev) => [...prev, newShape]);
    selectElementAndOpenPanel(newShape);
    showFeedback(`Added ${label} shape to design!`, "success");
  };

  // Duplicate element
  const handleDuplicateElement = useCallback(
    (elementId: string) => {
      const target = currentElements.find((e) => e.id === elementId);
      if (!target) return;
      const cloned: StudioElement = {
        ...target,
        id: `${target.type}_copy_${currentElements.length + 1}_${target.id.slice(-4)}`,
        name: `${target.name} (Copy)`,
        x: Math.min(80, target.x + 4),
        y: Math.min(80, target.y + 4),
      };
      setCurrentElements((prev) => [...prev, cloned]);
      selectElementAndOpenPanel(cloned);
      showFeedback("Element duplicated!", "success");
    },
    [currentElements, selectElementAndOpenPanel, setCurrentElements, showFeedback]
  );

  // Layer Reordering
  const handleMoveLayer = (elementId: string, direction: "up" | "down") => {
    setCurrentElements((prev) => {
      const idx = prev.findIndex((e) => e.id === elementId);
      if (idx === -1) return prev;
      if (direction === "up" && idx < prev.length - 1) {
        const copy = [...prev];
        const temp = copy[idx];
        copy[idx] = copy[idx + 1];
        copy[idx + 1] = temp;
        return copy;
      }
      if (direction === "down" && idx > 0) {
        const copy = [...prev];
        const temp = copy[idx];
        copy[idx] = copy[idx - 1];
        copy[idx - 1] = temp;
        return copy;
      }
      return prev;
    });
  };

  // Handle Custom Artwork / Image Upload
  const handleCustomImageUpload = (file: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showFeedback("Please upload an image under the allowed 10 MB file size.", "error");
      return;
    }
    const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/svg+xml", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase()) && !file.name.match(/\.(png|jpe?g|svg|webp)$/i)) {
      showFeedback("This file format is not supported. Please use PNG, JPG, or SVG.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = ev.target?.result as string;
      const imgEl: StudioElement = {
        id: `image_${Date.now()}`,
        type: "image",
        name: file.name.replace(/\.[^/.]+$/, "") || "Custom Artwork",
        imageUrl: url,
        rawUploadedUrl: url,
        x: 35,
        y: 35,
        width: 30,
        height: 30,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
      };
      setCurrentElements((prev) => [...prev, imgEl]);
      selectElementAndOpenPanel(imgEl);
      showFeedback("Custom image added to design canvas!", "success");
    };
    reader.readAsDataURL(file);
  };

  // Interactive Drag on Garment Canvas
  const handleElementPointerDown = (elementId: string, e: React.PointerEvent) => {
    if (isDraggingHandleRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const el = currentElements.find((item) => item.id === elementId) || null;
    selectElementAndOpenPanel(el);
    if (!el || el.locked) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = el.x;
    const initialY = el.y;

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!printableAreaRef.current) return;
      const rect = printableAreaRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const deltaX = ((moveEvt.clientX - startX) / rect.width) * 100;
      const deltaY = ((moveEvt.clientY - startY) / rect.height) * 100;

      const newX = Math.max(0, Math.min(100 - el.width, initialX + deltaX));
      const newY = Math.max(0, Math.min(100 - el.height, initialY + deltaY));

      setCurrentElements((prev) =>
        prev.map((item) => (item.id === elementId ? { ...item, x: newX, y: newY } : item))
      );
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  // Interactive Corner Resize Handle on Garment Canvas
  const handleResizeHandleDown = (
    elementId: string,
    corner: "tl" | "tr" | "bl" | "br",
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingHandleRef.current = corner;

    const el = currentElements.find((item) => item.id === elementId);
    if (!el || el.locked) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const initialBox = { x: el.x, y: el.y, width: el.width, height: el.height };

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!printableAreaRef.current) return;
      const rect = printableAreaRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const deltaX = ((moveEvt.clientX - startX) / rect.width) * 100;
      const deltaY = ((moveEvt.clientY - startY) / rect.height) * 100;

      setCurrentElements((prev) =>
        prev.map((item) => {
          if (item.id !== elementId) return item;

          let { x, y, width: w, height: h } = initialBox;
          const minW = 12;
          const minH = 10;

          if (corner === "br") {
            w = Math.max(minW, Math.min(100 - x, initialBox.width + deltaX));
            h = Math.max(minH, Math.min(100 - y, initialBox.height + deltaY));
          } else if (corner === "bl") {
            const newX = Math.max(0, Math.min(initialBox.x + initialBox.width - minW, initialBox.x + deltaX));
            w = initialBox.x + initialBox.width - newX;
            h = Math.max(minH, Math.min(100 - y, initialBox.height + deltaY));
            x = newX;
          } else if (corner === "tr") {
            const newY = Math.max(0, Math.min(initialBox.y + initialBox.height - minH, initialBox.y + deltaY));
            w = Math.max(minW, Math.min(100 - x, initialBox.width + deltaX));
            h = initialBox.y + initialBox.height - newY;
            y = newY;
          } else if (corner === "tl") {
            const newX = Math.max(0, Math.min(initialBox.x + initialBox.width - minW, initialBox.x + deltaX));
            const newY = Math.max(0, Math.min(initialBox.y + initialBox.height - minH, initialBox.y + deltaY));
            w = initialBox.x + initialBox.width - newX;
            h = initialBox.y + initialBox.height - newY;
            x = newX;
            y = newY;
          }

          return {
            ...item,
            x,
            y,
            width: w,
            height: h,
            ...pctToPhysicalCm(w, h, activeSide),
          };
        })
      );
    };

    const onPointerUp = () => {
      isDraggingHandleRef.current = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  // D-Pad Position Controls
  const nudgeSelectedElement = (direction: "up" | "down" | "left" | "right" | "center") => {
    if (!selectedElementId) return;
    setCurrentElements((prev) =>
      prev.map((el) => {
        if (el.id !== selectedElementId) return el;
        const step = 3;
        if (direction === "up") return { ...el, y: Math.max(0, el.y - step) };
        if (direction === "down") return { ...el, y: Math.min(100 - el.height, el.y + step) };
        if (direction === "left") return { ...el, x: Math.max(0, el.x - step) };
        if (direction === "right") return { ...el, x: Math.min(100 - el.width, el.x + step) };
        if (direction === "center") return { ...el, x: Math.round((100 - el.width) / 2) };
        return el;
      })
    );
  };

  // Toggle Background Removal for Selected Logo inside Studio (uses AI + preserves colour & crop)
  const handleToggleBgRemoval = async (elementId: string) => {
    const el = currentElements.find((item) => item.id === elementId);
    if (!el || el.type !== "logo" || !el.imageUrl) return;

    setIsProcessingBg(true);
    try {
      const origUrl = el.rawUploadedUrl || el.imageUrl;
      if (el.hasRemovedBg) {
        // Restore original (re-applying crop & colour if applicable)
        let restored = origUrl;
        if (el.logoColorHex) {
          restored = await recolorLogoImage(restored, el.logoColorHex);
        }
        const cropped = await cropImageCanvas(restored, cropBox);
        setAutoRemoveBgInCrop(false);
        setCurrentElements((prev) =>
          prev.map((item) =>
            item.id === elementId ? { ...item, imageUrl: cropped, hasRemovedBg: false } : item
          )
        );
      } else {
        const bgRemoved =
          el.bgRemovedUrl ||
          (bgRemovedLogo && bgRemovedSourceRef === origUrl
            ? bgRemovedLogo
            : await triggerAiBackgroundRemoval(origUrl, el.name));
        if (!bgRemoved) return;
        let nextBase = bgRemoved;
        if (el.logoColorHex) {
          nextBase = await recolorLogoImage(nextBase, el.logoColorHex);
        }
        const cropped = await cropImageCanvas(nextBase, cropBox);
        setAutoRemoveBgInCrop(true);
        setCurrentElements((prev) =>
          prev.map((item) =>
            item.id === elementId
              ? { ...item, imageUrl: cropped, bgRemovedUrl: bgRemoved, hasRemovedBg: true }
              : item
          )
        );
      }
    } catch (err) {
      showFeedback(
        err instanceof Error ? err.message : "Could not toggle AI background removal.",
        "error"
      );
    } finally {
      setIsProcessingBg(false);
    }
  };

  // Toggle Enhance Quality for Selected Logo
  const handleToggleEnhance = async (elementId: string) => {
    const el = currentElements.find((item) => item.id === elementId);
    if (!el || el.type !== "logo" || !el.imageUrl) return;

    if (el.isEnhanced) {
      setCurrentElements((prev) =>
        prev.map((item) => (item.id === elementId ? { ...item, isEnhanced: false } : item))
      );
    } else {
      const enhancedUrl = await enhanceLogoCanvas(el.imageUrl);
      setCurrentElements((prev) =>
        prev.map((item) =>
          item.id === elementId ? { ...item, imageUrl: enhancedUrl, isEnhanced: true } : item
        )
      );
    }
  };

  // ========================================================
  // Download Mockup Feature
  // ========================================================
  const [isDownloadingMockup, setIsDownloadingMockup] = useState(false);

  const handleStudioDownloadMockup = async () => {
    setIsDownloadingMockup(true);
    try {
      const overlayAssets = publicTippingMeta?.productConfig?.overlay_assets;
      const visibleFront = frontElements.filter((el) => el.visible);
      const visibleBack = backElements.filter((el) => el.visible);
      const visibleLeft = leftElements.filter((el) => el.visible);
      const visibleRight = rightElements.filter((el) => el.visible);
      const hasLeftCustom = visibleLeft.length > 0;
      const hasRightCustom = visibleRight.length > 0;

      const [frontComposite, backComposite, leftComposite, rightComposite] = await Promise.all([
        generateCompositeGarment(
          frontGarmentImage,
          FRONT_PRINTABLE_BOUNDS,
          visibleFront,
          activeColor?.proxyFront,
          { view: "front", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.frontCollarMaskUrl || overlayAssets?.frontMockupUrl || null }
        ),
        generateCompositeGarment(
          backGarmentImage,
          BACK_PRINTABLE_BOUNDS,
          visibleBack,
          activeColor?.proxyBack,
          { view: "back", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.backCollarMaskUrl || overlayAssets?.backMockupUrl || null }
        ),
        hasLeftCustom && leftGarmentImage
          ? generateCompositeGarment(
              leftGarmentImage,
              LEFT_PRINTABLE_BOUNDS,
              visibleLeft,
              activeColor?.proxyLeft,
              { view: "left", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.leftSleeveMaskUrl || null }
            )
          : Promise.resolve(null),
        hasRightCustom && rightGarmentImage
          ? generateCompositeGarment(
              rightGarmentImage,
              RIGHT_PRINTABLE_BOUNDS,
              visibleRight,
              activeColor?.proxyRight,
              { view: "right", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.rightSleeveMaskUrl || null }
            )
          : Promise.resolve(null),
      ]);

      const logoPrintTypes = Array.from(
        new Set(
          [...visibleFront, ...visibleBack, ...visibleLeft, ...visibleRight]
            .filter((el) => el.type === "logo")
            .map((el) => el.printType || printType)
        )
      );

      await generateAndDownloadBrandedMockup({
        productName: product.name,
        frontImageUrl: frontComposite,
        backImageUrl: backComposite,
        leftImageUrl: leftComposite,
        rightImageUrl: rightComposite,
        colorName: activeColor.name,
        companyName: companyNameInput || visibleFront.find((el) => el.type === "text")?.text || "",
        printSummary: logoPrintTypes.length > 0 ? `Logo: ${logoPrintTypes.join(" & ")}` : undefined,
      });
    } catch {
      alert("Could not generate mockup. Please try again.");
    } finally {
      setIsDownloadingMockup(false);
    }
  };

  // ========================================================
  // STEP 7: Save & Done Action
  // ========================================================
  const [isSavingDone, setIsSavingDone] = useState(false);

  const handleDoneAndSave = async () => {
    setIsSavingDone(true);
    try {
      const overlayAssets = publicTippingMeta?.productConfig?.overlay_assets;
      const visibleFront = frontElements.filter((el) => el.visible);
      const visibleBack = backElements.filter((el) => el.visible);
      const visibleLeft = leftElements.filter((el) => el.visible);
      const visibleRight = rightElements.filter((el) => el.visible);
      const hasLeftCustom = visibleLeft.length > 0;
      const hasRightCustom = visibleRight.length > 0;

      const [frontComposite, backComposite, leftComposite, rightComposite] = await Promise.all([
        generateCompositeGarment(
          frontGarmentImage,
          FRONT_PRINTABLE_BOUNDS,
          visibleFront,
          activeColor?.proxyFront,
          { view: "front", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.frontCollarMaskUrl || overlayAssets?.frontMockupUrl || null }
        ),
        generateCompositeGarment(
          backGarmentImage,
          BACK_PRINTABLE_BOUNDS,
          visibleBack,
          activeColor?.proxyBack,
          { view: "back", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.backCollarMaskUrl || overlayAssets?.backMockupUrl || null }
        ),
        hasLeftCustom && leftGarmentImage
          ? generateCompositeGarment(
              leftGarmentImage,
              LEFT_PRINTABLE_BOUNDS,
              visibleLeft,
              activeColor?.proxyLeft,
              { view: "left", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.leftSleeveMaskUrl || null }
            )
          : Promise.resolve(null),
        hasRightCustom && rightGarmentImage
          ? generateCompositeGarment(
              rightGarmentImage,
              RIGHT_PRINTABLE_BOUNDS,
              visibleRight,
              activeColor?.proxyRight,
              { view: "right", tipping: tippingConfig, geometry: tippingGeometry, customMaskUrl: overlayAssets?.rightSleeveMaskUrl || null }
            )
          : Promise.resolve(null),
      ]);

      const frontLogoItem = frontElements.find((el) => el.type === "logo");
      const backLogoItem = backElements.find((el) => el.type === "logo");
      const leftLogoItem = leftElements.find((el) => el.type === "logo");
      const rightLogoItem = rightElements.find((el) => el.type === "logo");

      const requiredMockupViews = [
        "front",
        "back",
        ...(hasLeftCustom ? ["left"] : []),
        ...(hasRightCustom ? ["right"] : []),
      ];

      const result: CustomDesignResult = {
        draftUuid: initialCustomization?.draftUuid,
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        colorName: activeColor.name,
        colorHex: activeColor.hex,
        garmentImageFront: frontGarmentImage,
        garmentImageBack: backGarmentImage,
        garmentImageLeft: leftGarmentImage || undefined,
        garmentImageRight: rightGarmentImage || undefined,
        frontPreviewUrl: frontComposite,
        backPreviewUrl: backComposite,
        leftPreviewUrl: leftComposite,
        rightPreviewUrl: rightComposite,
        frontLogoUrl: frontLogoItem?.imageUrl || null,
        backLogoUrl: backLogoItem?.imageUrl || null,
        leftLogoUrl: leftLogoItem?.imageUrl || null,
        rightLogoUrl: rightLogoItem?.imageUrl || null,
        originalLogoUrl:
          rawUploadedLogo ||
          frontLogoItem?.rawUploadedUrl ||
          backLogoItem?.rawUploadedUrl ||
          leftLogoItem?.rawUploadedUrl ||
          rightLogoItem?.rawUploadedUrl ||
          null,
        originalLogoName: uploadedLogoName || frontLogoItem?.name || undefined,
        bgRemovedLogoUrl: bgRemovedLogo || frontLogoItem?.bgRemovedUrl || null,
        logoColorHex: selectedLogoColor ?? frontLogoItem?.logoColorHex ?? null,
        selectedColorId:
          selectedLogoColorObj?.id ?? initialCustomization?.selectedColorId ?? null,
        logoAssetId,
        logoAssetSecret,
        croppedLogoUrl: croppedLogoUrl || frontLogoItem?.imageUrl || null,
        cropArea: cropBox,
        cropDimensions,
        autoRemoveBg: autoRemoveBgInCrop,
        companyName: companyNameInput || frontElements.find((el) => el.type === "text")?.text || "",
        customText: additionalTextInput || "",
        activeSide,
        frontPositionPreset: frontPreset,
        backPositionPreset: backPreset,
        printType:
          frontLogoItem?.printType ||
          backLogoItem?.printType ||
          leftLogoItem?.printType ||
          rightLogoItem?.printType ||
          printType,
        isCompleted: true,
        requiredMockupViews,
        frontElements,
        backElements,
        leftElements,
        rightElements,
        customization: {
          views: {
            front: { layers: frontElements },
            back: { layers: backElements },
            left: { layers: leftElements },
            right: { layers: rightElements },
          },
        },
        tipping: tippingConfig,
        tippingGeometry: tippingGeometry || null,
      };

      await Promise.resolve(onSaveCustomization(result));
      onClose();
    } catch {
      onClose();
    } finally {
      setIsSavingDone(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Hidden file input for logo */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileUpload(file);
          e.target.value = "";
        }}
      />

      {/* Hidden file input for custom artwork/image upload */}
      <input
        ref={customImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleCustomImageUpload(file);
          e.target.value = "";
        }}
      />

      {/* Subtle notification toast for studio feedback */}
      {studioFeedbackToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 rounded-xl bg-[#231F20] text-white px-4 py-2.5 shadow-2xl border border-white/10 animate-in fade-in duration-200">
          {studioFeedbackToast.type === "error" ? (
            <AlertCircle size={16} className="text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-semibold">{studioFeedbackToast.message}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 1: START CUSTOMIZATION MODAL                        */}
      {/* ======================================================== */}
      {currentStep === "upload" && (
        <div className="relative flex flex-col w-full max-w-xl max-h-[88vh] rounded-3xl bg-white shadow-2xl overflow-hidden border border-rose-100 animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-rose-100 px-5 sm:px-6 py-3.5 bg-[#FFF9FA]">
            <div className="flex items-center gap-3">
              <Image
                src={assetUrl("/logo.webp")}
                alt="TeesZone"
                width={168}
                height={33}
                className="h-6 sm:h-7 w-auto object-contain"
                priority
              />
              <span className="hidden sm:inline-block h-4 w-px bg-rose-200" />
              <span className="hidden sm:inline-block text-xs font-medium text-[#80011F] tracking-wide uppercase">
                Custom Apparel Studio
              </span>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-gray-500 hover:text-black hover:bg-rose-50 border border-rose-100 transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          {/* Single Column Body - Clean, balanced, fits within screen height */}
          <div className="p-5 sm:p-7 space-y-4 overflow-y-auto">
            <div>
              <h2 className="text-xl sm:text-2xl font-medium text-[#231F20] tracking-tight leading-snug">
                Design Your Custom {product.name.toLowerCase().includes("polo") ? "Polo T-Shirt" : "T-Shirt"}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm font-normal text-[#80011F] leading-relaxed break-words">
                {product.name}
              </p>
              <p className="mt-1 text-xs sm:text-sm font-normal text-gray-500">
                Upload your logo, add text and customize it your way.
              </p>
            </div>

            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOverDropzone(true);
              }}
              onDragLeave={() => setIsDragOverDropzone(false)}
              onDrop={handleDropFile}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center cursor-pointer transition-all ${isDragOverDropzone
                ? "border-[#80011F] bg-rose-50/80 scale-[1.01]"
                : "border-rose-200/90 bg-[#FFFDFC] hover:border-[#80011F] hover:bg-rose-50/50"
                }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-[#80011F] shadow-xs">
                <CloudUpload size={24} className="stroke-[2]" />
              </div>
              <div>
                <h4 className="text-sm font-medium text-gray-900">Upload Your Logo</h4>
                <p className="mt-0.5 text-xs text-gray-500 font-normal">PNG, JPG, JPEG, SVG (Max 10 MB)</p>
              </div>
              <button
                type="button"
                className="mt-0.5 rounded-xl bg-white border border-rose-200 px-4 py-1.5 text-xs font-medium text-[#80011F] shadow-xs hover:bg-rose-50"
              >
                Browse Files
              </button>
            </div>

            {/* Company / Brand Name Input */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">Company / Brand Name (Optional)</label>
              <input
                type="text"
                value={companyNameInput}
                onChange={(e) => setCompanyNameInput(e.target.value)}
                placeholder="e.g. Acme Corporation"
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-xs sm:text-sm font-normal text-gray-900 placeholder:text-gray-400 focus:border-[#80011F] focus:outline-hidden"
              />
            </div>

            {/* Add Slogan / Text Option */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-700">Add Text / Slogan (Optional)</label>
              <input
                type="text"
                value={additionalTextInput}
                onChange={(e) => setAdditionalTextInput(e.target.value)}
                placeholder="e.g. Team Leadership 2026"
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-xs sm:text-sm font-normal text-gray-900 placeholder:text-gray-400 focus:border-[#80011F] focus:outline-hidden"
              />
            </div>

            {/* Action Button */}
            <button
              type="button"
              onClick={() => {
                if (rawUploadedLogo) {
                  setCurrentStep("crop");
                  if (autoRemoveBgInCrop && (!bgRemovedLogo || bgRemovedSourceRef !== rawUploadedLogo)) {
                    void triggerAiBackgroundRemoval(rawUploadedLogo, uploadedLogoName);
                  }
                } else if (companyNameInput.trim() || additionalTextInput.trim()) {
                  // Directly initialize studio with text
                  if (companyNameInput.trim()) handleAddNewText(companyNameInput.trim());
                  if (additionalTextInput.trim()) handleAddNewText(additionalTextInput.trim());
                  setCurrentStep("studio");
                } else {
                  fileInputRef.current?.click();
                }
              }}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#80011F] hover:bg-[#680119] py-3 text-sm sm:text-base font-medium text-white shadow-md hover:shadow-lg transition-all cursor-pointer mt-2"
            >
              <span>Create My Design</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 2: CROP LOGO & AUTOMATIC BACKGROUND REMOVAL MODAL   */}
      {/* ======================================================== */}
      {currentStep === "crop" && (
        <div className="relative flex flex-col w-full max-w-4xl max-h-[96vh] rounded-3xl bg-white shadow-2xl overflow-hidden border border-rose-100 animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-rose-100 px-5 sm:px-6 py-4 bg-[#FFF9FA]">
            <div className="flex items-center gap-3">
              <Image
                src={assetUrl("/logo.webp")}
                alt="TeesZone"
                width={168}
                height={33}
                className="h-6 sm:h-7 w-auto object-contain"
                priority
              />
              <span className="hidden sm:inline-block h-4 w-px bg-rose-200" />
              <span className="text-xs font-medium text-[#80011F] tracking-wide uppercase">Crop Your Logo</span>
            </div>
            <button
              onClick={() => setCurrentStep("upload")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-gray-500 hover:text-black border border-rose-100 cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          {/* Subheader */}
          <div className="px-5 sm:px-8 pt-4 sm:pt-5 pb-3">
            <h2 className="text-xl sm:text-2xl font-medium text-gray-900 leading-snug">Crop Your Logo</h2>
            <p className="mt-1 text-xs sm:text-sm font-normal text-[#80011F] leading-relaxed break-words">
              {product.name}
            </p>
            <p className="mt-0.5 text-xs font-normal text-gray-500">
              Drag the corners or edges to crop your logo as needed.
            </p>
          </div>

          {/* Body */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 px-5 sm:px-8 py-2 overflow-y-auto">
            {/* Left 3 Info Badges (Desktop) */}
            <div className="hidden md:flex flex-col gap-3 justify-center">
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#80011F] shadow-xs shrink-0">
                  <Scan size={16} />
                </span>
                <div>
                  <h4 className="text-xs font-medium text-gray-900">Crop &amp; Adjust</h4>
                  <p className="text-[11px] font-normal text-gray-500">Drag corners or edges freely</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#80011F] shadow-xs shrink-0">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <h4 className="text-xs font-medium text-gray-900">Keep It Clear</h4>
                  <p className="text-[11px] font-normal text-gray-500">High-resolution logo (PNG/JPG)</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#80011F] shadow-xs shrink-0">
                  <Sparkles size={16} />
                </span>
                <div>
                  <h4 className="text-xs font-medium text-gray-900">Best Results</h4>
                  <p className="text-[11px] font-normal text-gray-500">Auto background removal enabled</p>
                </div>
              </div>

              {/* Auto Background Removal Toggle */}
              {bgRemovalEnabled && (
              <div className="mt-1 flex items-center justify-between p-3.5 rounded-2xl bg-white border border-rose-200/80 shadow-xs">
                <div className="pr-2">
                  <p className="text-xs font-medium text-gray-900">Remove Background</p>
                  <p className="text-[10px] font-normal text-gray-500">
                    {isProcessingBg
                      ? "AI is removing background..."
                      : "AI removes solid & coloured backgrounds"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoRemoveBgInCrop}
                  aria-label="Remove Background"
                  disabled={isProcessingBg}
                  onClick={handleToggleCropBgRemoval}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${autoRemoveBgInCrop ? "bg-[#80011F]" : "bg-gray-300"
                    }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${autoRemoveBgInCrop ? "translate-x-6" : "translate-x-1"
                      }`}
                  />
                </button>
              </div>
              )}

              {bgRemovalError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-[#80011F]">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span className="leading-snug">{bgRemovalError}</span>
                </div>
              )}

              {/* Compact Logo Colour Dropdown (12 Predefined Colours in 4x3 Grid) */}
              <div ref={colorDropdownRef} className="relative">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-rose-200/80 shadow-xs">
                  <div>
                    <p className="text-xs font-medium text-gray-900">Logo Colour</p>
                    <p className="text-[10px] font-normal text-gray-500">
                      {selectedLogoColorObj ? selectedLogoColorObj.name : "Original colours"}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-expanded={colorDropdownOpen}
                    aria-label="Select Logo Colour"
                    onClick={() => setColorDropdownOpen((prev) => !prev)}
                    className="flex items-center gap-2 rounded-xl border border-rose-200/90 bg-[#FFF9FA] hover:bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-gray-800 transition-colors cursor-pointer"
                  >
                    {selectedLogoColorObj ? (
                      <span
                        className="h-4 w-4 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: selectedLogoColorObj.hex }}
                      />
                    ) : (
                      <span
                        className="h-4 w-4 rounded-full border border-gray-300 shrink-0"
                        style={{
                          background:
                            "conic-gradient(#B00020, #FF9800, #FFC107, #008000, #00BCD4, #1565C0, #800080, #B00020)",
                        }}
                      />
                    )}
                    <span className="max-w-[68px] truncate text-[11px]">
                      {selectedLogoColorObj ? selectedLogoColorObj.name : "Original"}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`text-gray-500 transition-transform ${colorDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>

                {colorDropdownOpen && (
                  <div className="absolute left-0 right-0 bottom-full mb-2 z-40 rounded-2xl border border-rose-200 bg-white p-3 shadow-xl animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium text-gray-700">
                        Choose Logo Colour
                      </span>
                      {selectedLogoColor && (
                        <button
                          type="button"
                          onClick={() => handleSelectLogoColor(null)}
                          className="text-[10px] font-medium text-[#80011F] hover:underline cursor-pointer"
                        >
                          Restore Original
                        </button>
                      )}
                    </div>
                    {isLoadingColors && logoColors.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 py-4 text-[11px] text-gray-500">
                        <Loader2 size={14} className="animate-spin text-[#80011F]" />
                        <span>Loading colours…</span>
                      </div>
                    ) : colorLoadError && logoColors.length === 0 ? (
                      <div className="py-3 text-center space-y-2">
                        <p className="text-[11px] text-[#80011F]">{colorLoadError}</p>
                        <button
                          type="button"
                          onClick={() => void loadLogoColors()}
                          className="text-[11px] font-medium text-[#80011F] underline cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    ) : logoColors.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-gray-500">
                        No active logo colours configured.
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 place-items-center py-1 max-h-44 overflow-y-auto">
                        {logoColors.map((c) => {
                          const isSelected =
                            selectedLogoColor?.toUpperCase() === c.hex.toUpperCase();
                          return (
                            <button
                              key={c.id ?? c.hex}
                              type="button"
                              title={`${c.name} (${c.hex})`}
                              aria-label={`${c.name} (${c.hex})`}
                              onClick={() => handleSelectLogoColor(c.hex)}
                              className={`relative flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                                isSelected
                                  ? "border-[#80011F] ring-2 ring-[#80011F] ring-offset-2 scale-105"
                                  : c.hex === "#FFFFFF"
                                    ? "border-gray-300"
                                    : "border-black/15"
                              }`}
                              style={{ backgroundColor: c.hex }}
                            >
                              {isSelected && (
                                <Check
                                  size={12}
                                  className={
                                    ["#FFFFFF", "#FFC107", "#00BCD4"].includes(c.hex)
                                      ? "text-gray-900"
                                      : "text-white"
                                  }
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Center: Interactive Crop Workspace with Checkerboard Background */}
            <div className="col-span-1 md:col-span-2 flex flex-col items-center justify-center gap-3">
              <div
                className="relative w-full h-[260px] sm:h-[350px] rounded-2xl overflow-hidden border border-gray-300 shadow-inner flex items-center justify-center select-none"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg, #f0f0f0 25%, transparent 25%), linear-gradient(-45deg, #f0f0f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f0f0f0 75%), linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)",
                  backgroundSize: "16px 16px",
                  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                }}
              >
                {activeCropPreviewUrl && (
                  <div
                    ref={cropImageRef}
                    className="relative max-h-[85%] max-w-[85%] inline-flex items-center justify-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeCropPreviewUrl}
                      alt="Crop Source"
                      className="max-h-[220px] sm:max-h-[300px] w-auto object-contain pointer-events-none"
                    />

                    {/* Draggable Crop Selection Box */}
                    {cropEnabled && (
                    <div
                      onPointerDown={(e) => handleStartCropDrag("move", e)}
                      style={{
                        left: `${cropBox.x}%`,
                        top: `${cropBox.y}%`,
                        width: `${cropBox.width}%`,
                        height: `${cropBox.height}%`,
                      }}
                      className="absolute border-2 border-[#80011F] bg-[#80011F]/10 cursor-move"
                    >
                      {/* Corner Handles */}
                      <span
                        onPointerDown={(e) => handleStartCropDrag("tl", e)}
                        className="absolute -top-2.5 -left-2.5 h-5 w-5 rounded-full bg-white border-2 border-[#80011F] cursor-nwse-resize shadow-md"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("tr", e)}
                        className="absolute -top-2.5 -right-2.5 h-5 w-5 rounded-full bg-white border-2 border-[#80011F] cursor-nesw-resize shadow-md"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("bl", e)}
                        className="absolute -bottom-2.5 -left-2.5 h-5 w-5 rounded-full bg-white border-2 border-[#80011F] cursor-nesw-resize shadow-md"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("br", e)}
                        className="absolute -bottom-2.5 -right-2.5 h-5 w-5 rounded-full bg-white border-2 border-[#80011F] cursor-nwse-resize shadow-md"
                      />

                      {/* Edge Handles */}
                      <span
                        onPointerDown={(e) => handleStartCropDrag("t", e)}
                        className="absolute -top-1.5 left-1/2 -translate-x-1/2 h-3 w-8 rounded-full bg-white border border-[#80011F] cursor-ns-resize"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("b", e)}
                        className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-3 w-8 rounded-full bg-white border border-[#80011F] cursor-ns-resize"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("l", e)}
                        className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-8 rounded-full bg-white border border-[#80011F] cursor-ew-resize"
                      />
                      <span
                        onPointerDown={(e) => handleStartCropDrag("r", e)}
                        className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-8 rounded-full bg-white border border-[#80011F] cursor-ew-resize"
                      />
                    </div>
                    )}
                  </div>
                )}

                {/* Non-blocking status pill for background processing (never blocks crop handles or controls) */}
                {(isProcessingBg || isRecoloringLogo) && (
                  <div className="pointer-events-none absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 rounded-full bg-white/95 border border-rose-200 px-3 py-1 shadow-sm">
                    <Loader2 size={13} className="animate-spin text-[#80011F]" />
                    <span className="text-[11px] font-medium text-gray-800">
                      {isProcessingBg ? "Refining background..." : "Applying colour..."}
                    </span>
                  </div>
                )}
              </div>

              {/* Mobile Controls Strip (< md) so Remove Background & Logo Colour work on mobile too */}
              <div className="w-full md:hidden flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  {/* Mobile Remove Background Toggle */}
                  {bgRemovalEnabled && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200/80 bg-white px-3 py-2">
                    <span className="text-[11px] font-medium text-gray-800">Remove BG</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoRemoveBgInCrop}
                      aria-label="Remove Background"
                      disabled={isProcessingBg}
                      onClick={handleToggleCropBgRemoval}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                        autoRemoveBgInCrop ? "bg-[#80011F]" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          autoRemoveBgInCrop ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  )}

                  {/* Mobile Logo Colour Dropdown */}
                  <div ref={mobileColorDropdownRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={colorDropdownOpen}
                      aria-label="Select Logo Colour"
                      onClick={() => setColorDropdownOpen((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-1.5 rounded-xl border border-rose-200/80 bg-white px-3 py-2 text-[11px] font-medium text-gray-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {selectedLogoColorObj ? (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: selectedLogoColorObj.hex }}
                          />
                        ) : (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-gray-300 shrink-0"
                            style={{
                              background:
                                "conic-gradient(#B00020, #FF9800, #FFC107, #008000, #00BCD4, #1565C0, #800080, #B00020)",
                            }}
                          />
                        )}
                        <span className="truncate">
                          {selectedLogoColorObj ? selectedLogoColorObj.name : "Colour"}
                        </span>
                      </span>
                      <ChevronDown
                        size={13}
                        className={`text-gray-500 shrink-0 transition-transform ${
                          colorDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {colorDropdownOpen && (
                      <div className="absolute right-0 bottom-full mb-2 w-56 z-40 rounded-2xl border border-rose-200 bg-white p-3 shadow-xl">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-medium text-gray-700">
                            Logo Colour
                          </span>
                          {selectedLogoColor && (
                            <button
                              type="button"
                              onClick={() => handleSelectLogoColor(null)}
                              className="text-[10px] font-medium text-[#80011F] hover:underline cursor-pointer"
                            >
                              Original
                            </button>
                          )}
                        </div>
                        {isLoadingColors && logoColors.length === 0 ? (
                          <div className="flex items-center justify-center gap-2 py-3 text-[11px] text-gray-500">
                            <Loader2 size={14} className="animate-spin text-[#80011F]" />
                            <span>Loading…</span>
                          </div>
                        ) : colorLoadError && logoColors.length === 0 ? (
                          <div className="py-2 text-center space-y-1.5">
                            <p className="text-[11px] text-[#80011F]">{colorLoadError}</p>
                            <button
                              type="button"
                              onClick={() => void loadLogoColors()}
                              className="text-[11px] font-medium text-[#80011F] underline cursor-pointer"
                            >
                              Retry
                            </button>
                          </div>
                        ) : logoColors.length === 0 ? (
                          <p className="py-2 text-center text-[11px] text-gray-500">
                            No active colours configured.
                          </p>
                        ) : (
                          <div className="grid grid-cols-4 gap-2 place-items-center py-1 max-h-44 overflow-y-auto">
                            {logoColors.map((c) => {
                              const isSelected =
                                selectedLogoColor?.toUpperCase() === c.hex.toUpperCase();
                              return (
                                <button
                                  key={c.id ?? c.hex}
                                  type="button"
                                  title={`${c.name} (${c.hex})`}
                                  aria-label={`${c.name} (${c.hex})`}
                                  onClick={() => handleSelectLogoColor(c.hex)}
                                  className={`relative flex h-7 w-7 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                                    isSelected
                                      ? "border-[#80011F] ring-2 ring-[#80011F] ring-offset-2"
                                      : c.hex === "#FFFFFF"
                                        ? "border-gray-300"
                                        : "border-black/15"
                                  }`}
                                  style={{ backgroundColor: c.hex }}
                                >
                                  {isSelected && (
                                    <Check
                                      size={12}
                                      className={
                                        ["#FFFFFF", "#FFC107", "#00BCD4"].includes(c.hex)
                                          ? "text-gray-900"
                                          : "text-white"
                                      }
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {bgRemovalError && (
                  <p className="text-[11px] text-[#80011F] px-1">{bgRemovalError}</p>
                )}
              </div>
            </div>
          </div>

          {/* Footer Controls: [ Replace Logo ] & [ Crop & Use -> ] */}
          <div className="flex items-center justify-between border-t border-rose-100 px-5 sm:px-8 py-4 bg-[#FFF9FA]">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2.5 text-xs sm:text-sm font-medium text-gray-700 shadow-xs cursor-pointer"
            >
              <Upload size={15} />
              <span>Replace Logo</span>
            </button>

            <button
              type="button"
              disabled={isRecoloringLogo}
              onClick={handleConfirmCropAndUse}
              className="flex items-center gap-2 rounded-xl bg-[#80011F] hover:bg-[#680119] disabled:opacity-60 disabled:cursor-not-allowed px-6 py-2.5 text-xs sm:text-sm font-medium text-white shadow-md hover:shadow-lg transition-all cursor-pointer"
            >
              <span>Crop &amp; Use</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 3: TEESZONE BRANDED LOADING ANIMATION               */}
      {/* ======================================================== */}
      {currentStep === "loading" && (
        <div className="relative flex flex-col items-center justify-center w-full max-w-md sm:max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-2xl text-center border border-rose-100 animate-in zoom-in-95 duration-200">
          {/* Authentic Logo */}
          <div className="mb-6">
            <Image
              src={assetUrl("/logo.webp")}
              alt="TeesZone"
              width={168}
              height={33}
              className="h-7 w-auto object-contain mx-auto"
              priority
            />
          </div>

          {/* Subtle Burgundy Circular Spinner */}
          <div className="relative flex items-center justify-center my-4">
            <div className="h-20 w-20 rounded-full border-4 border-rose-100 border-t-[#80011F] animate-spin" />
            <div className="absolute flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-[#80011F]">
              <Sparkles size={22} className="stroke-[2] animate-pulse" />
            </div>
          </div>

          <h3 className="mt-4 text-base sm:text-lg font-medium leading-relaxed text-gray-900 break-words">
            Designing your {product.name}
          </h3>
          <p className="mt-1.5 text-xs font-normal text-gray-500">
            Placing your logo on the product and preparing preview.
          </p>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 4 & 5: MAIN DESIGN STUDIO (FRONT & BACK VIEWS)      */}
      {/* ======================================================== */}
      {currentStep === "studio" && (
        <div className="relative flex flex-col w-full h-full sm:h-[94vh] sm:max-w-7xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-rose-100 animate-in zoom-in-95 duration-200">
          {/* ======================================================== */}
          {/* TOP TOOLBAR                                              */}
          {/* ======================================================== */}
          <div className="flex items-center justify-between gap-2 border-b border-rose-100 px-3 sm:px-6 py-2.5 bg-[#FFF9FA] shrink-0">
            {/* Left: Back Navigation & TeesZone Logo */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (rawUploadedLogo) {
                    setCurrentStep("crop");
                  } else {
                    onClose();
                  }
                }}
                className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-[#80011F] cursor-pointer shrink-0"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Back</span>
              </button>
              <span className="hidden sm:inline-block h-4 w-px bg-rose-200 shrink-0" />
              <Image
                src={assetUrl("/logo.webp")}
                alt="TeesZone"
                width={168}
                height={33}
                className="h-5 sm:h-6 w-auto object-contain shrink-0"
                priority
              />
            </div>

            {/* Center: Full Product Name Horizontally Centered */}
            <div className="flex-1 min-w-0 px-2 sm:px-4 text-center">
              <span className="hidden md:block text-xs lg:text-[13px] font-medium text-gray-800 leading-snug break-words mx-auto max-w-xl">
                {product.name}
              </span>
            </div>

            {/* Right: Undo/Redo, Transparent Icon-Only Download, Live Price & Done */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden sm:flex items-center gap-1 bg-white border border-rose-200/80 rounded-xl p-1 shadow-xs">
                <button
                  type="button"
                  onClick={handleUndo}
                  title="Undo"
                  className="p-1 rounded text-gray-600 hover:bg-rose-50 hover:text-[#80011F] cursor-pointer"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  title="Redo"
                  className="p-1 rounded text-gray-600 hover:bg-rose-50 hover:text-[#80011F] cursor-pointer"
                >
                  <RotateCw size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleStudioDownloadMockup}
                disabled={isDownloadingMockup}
                title="Download Mockup"
                aria-label="Download Mockup"
                className="p-1.5 text-gray-700 hover:text-[#80011F] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDownloadingMockup ? (
                  <Loader2 size={18} className="animate-spin text-[#80011F]" />
                ) : (
                  <Download size={18} />
                )}
              </button>

              <div className="hidden sm:flex flex-col text-right">
                <span className="text-[11px] font-semibold text-gray-500">2 pcs • ₹724.50 ea</span>
                <span className="text-sm font-extrabold text-[#80011F]">₹1,449</span>
              </div>

              <button
                type="button"
                onClick={handleDoneAndSave}
                disabled={isSavingDone}
                className="flex items-center gap-1.5 rounded-xl bg-[#80011F] hover:bg-[#680119] px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
              >
                {isSavingDone ? (
                  <span>Saving...</span>
                ) : (
                  <>
                    <Check size={16} />
                    <span>Done</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ======================================================== */}
          {/* DESKTOP 3-PANEL BODY                                     */}
          {/* ======================================================== */}
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* ---------------------------------------------------- */}
            {/* LEFT PANEL: Navigation & Quick Design                */}
            {/* ---------------------------------------------------- */}
            <div className="hidden md:flex flex-col w-[280px] lg:w-[310px] border-r border-rose-100 bg-[#FFFDFE] p-4 overflow-y-auto space-y-4">
              {/* Tab Selector: Product vs Text & Add */}
              <div className="flex items-center rounded-xl bg-rose-50/70 p-1 border border-rose-200/60">
                <button
                  type="button"
                  onClick={() => setActiveNavTab("product")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${activeNavTab === "product" ? "bg-white text-[#80011F] shadow-xs" : "text-gray-600 hover:text-black"
                    }`}
                >
                  <Palette size={14} />
                  <span>Product</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNavTab("text")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${activeNavTab === "text" ? "bg-white text-[#80011F] shadow-xs" : "text-gray-600 hover:text-black"
                    }`}
                >
                  <Type size={14} />
                  <span>Text &amp; Add</span>
                </button>
              </div>

              {activeNavTab === "product" && (
                <>
                  {/* T-Shirt Colour Swatches */}
                  <div>
                    <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center justify-between">
                      <span>T-shirt Colour</span>
                      <span className="text-[11px] font-semibold text-[#80011F] normal-case truncate max-w-[150px]">
                        {activeColor.name}
                      </span>
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2.5 max-h-[160px] overflow-y-auto p-1.5 pt-2.5 pb-2">
                      {availableColors.map((c, i) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setSelectedColorIdx(i)}
                          title={`${c.name} (${c.hex})`}
                          className={`relative flex h-7 w-7 items-center justify-center rounded-full border transition-all hover:scale-110 cursor-pointer ${selectedColorIdx === i
                              ? "border-[#80011F] ring-2 ring-[#80011F] ring-offset-2 shadow-xs"
                              : "border-black/15 opacity-80 hover:opacity-100"
                            }`}
                          style={{ backgroundColor: c.hex }}
                        >
                          {selectedColorIdx === i && (
                            <Check
                              size={12}
                              className={["#FFFFFF", "#F1F2F4", "#FFA700", "#CCCAC9", "#848789", "#3EB489"].includes(c.hex.toUpperCase()) ? "text-black" : "text-white"}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Design Section */}
                  <div className="space-y-3 pt-2 border-t border-rose-100">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-gray-800 uppercase tracking-wider">
                        Quick Design
                      </span>
                      <span className="text-[10px] font-bold text-[#80011F] bg-rose-100 px-2 py-0.5 rounded-full">
                        {activeSide === "left"
                          ? "LEFT HAND"
                          : activeSide === "right"
                            ? "RIGHT HAND"
                            : activeSide.toUpperCase()}
                      </span>
                    </div>

                    {/* Position Presets per Active View */}
                    {activeSide === "front" ? (
                      <div>
                        <label className="text-[11px] font-bold text-gray-600">Front Position</label>
                        <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                          {(["Left Chest", "Right Chest", "Center Chest"] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => applyFrontPreset(pos)}
                              className={`rounded-xl border py-2 text-[11px] font-bold transition-all cursor-pointer ${frontPreset === pos
                                ? "bg-[#80011F] text-white border-[#80011F] shadow-xs"
                                : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                                }`}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : activeSide === "back" ? (
                      <div>
                        <label className="text-[11px] font-bold text-gray-600">Back Position</label>
                        <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                          {(["Upper Back", "Center Back", "Full Back", "None"] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => applyBackPreset(pos)}
                              className={`rounded-xl border py-2 text-[11px] font-bold transition-all cursor-pointer ${backPreset === pos
                                ? "bg-[#80011F] text-white border-[#80011F] shadow-xs"
                                : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                                }`}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="text-[11px] font-bold text-gray-600">
                          {activeSide === "left" ? "Left Hand Position" : "Right Hand Position"}
                        </label>
                        <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                          {(["Sleeve", "Upper Side", "Side Center"] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => applySidePreset(pos)}
                              className={`rounded-xl border py-2 text-[11px] font-bold transition-all cursor-pointer ${
                                sidePreset === pos
                                  ? "bg-[#80011F] text-white border-[#80011F] shadow-xs"
                                  : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                              }`}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quick Add Elements */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-600">Add Quick Element</label>
                      <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTargetSide(activeSide);
                            fileInputRef.current?.click();
                          }}
                          className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white hover:bg-rose-50/50 p-2 text-[11px] font-bold text-gray-700 cursor-pointer"
                        >
                          <Upload size={14} className="text-[#80011F]" />
                          <span>Logo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddShape("square")}
                          className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white hover:bg-rose-50/50 p-2 text-[11px] font-bold text-gray-700 cursor-pointer"
                        >
                          <Scan size={14} className="text-[#80011F]" />
                          <span>Shape</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddNewText("Your Text")}
                          className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white hover:bg-rose-50/50 p-2 text-[11px] font-bold text-gray-700 cursor-pointer"
                        >
                          <Type size={14} className="text-[#80011F]" />
                          <span>Text</span>
                        </button>
                      </div>
                    </div>

                    {/* Tipping Customization Section (Desktop) */}
                    <TippingControlsPanel
                      tippingConfig={tippingConfig}
                      onChange={setTippingConfig}
                      publicMeta={publicTippingMeta}
                      activeSide={activeSide}
                    />
                  </div>
                </>
              )}

              {/* Text & Add Tab Controls */}
              {activeNavTab === "text" && (
                <div className="space-y-5">
                  {/* 1. TEXT PRESETS (Image 1 reference) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                        Text Presets
                      </label>
                      <span className="text-[10px] text-gray-400 font-semibold">Tap to add</span>
                    </div>

                    <div className="space-y-2">
                      {/* Add a Heading */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add a Heading", 30, true)}
                        className="w-full text-left rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-2.5 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-base sm:text-lg font-bold text-[#1E293B] group-hover:text-[#80011F] block">
                          Add a Heading
                        </span>
                      </button>

                      {/* Add Text */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add Text", 22, false)}
                        className="w-full text-left rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-2 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-sm font-normal text-[#1E293B] group-hover:text-[#80011F] block">
                          Add Text
                        </span>
                      </button>

                      {/* Add Small Text */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add Small Text", 15, false)}
                        className="w-full text-left rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-1.5 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-xs text-gray-600 group-hover:text-[#80011F] block">
                          Add Small Text
                        </span>
                      </button>

                      {/* TMT • CEMENT • MATERIAL */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("TMT • CEMENT • MATERIAL", 17, true)}
                        className="w-full text-left rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-2 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-xs font-bold tracking-wider text-[#1E293B] group-hover:text-[#80011F] block">
                          TMT • CEMENT • MATERIAL
                        </span>
                      </button>

                      {/* +91 98765 43210 */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("+91 98765 43210", 17, true, true)}
                        className="w-full flex items-center justify-between rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-2 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-xs font-bold text-[#1E293B] group-hover:text-[#80011F]">
                          +91 98765 43210
                        </span>
                        <span className="text-[10px] font-semibold text-gray-400 group-hover:text-[#80011F]">
                          Phone
                        </span>
                      </button>

                      {/* www.yourbrand.com */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("www.yourbrand.com", 16, true, true)}
                        className="w-full flex items-center justify-between rounded-xl border border-gray-200/90 bg-[#FFFDFE] hover:border-[#80011F] hover:bg-rose-50/50 p-2 transition-all cursor-pointer shadow-2xs group"
                      >
                        <span className="text-xs font-bold text-[#1E293B] group-hover:text-[#80011F]">
                          www.yourbrand.com
                        </span>
                        <span className="text-[10px] font-semibold text-gray-400 group-hover:text-[#80011F]">
                          Website
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* 2. ADD ELEMENTS SECTION (Image 1 reference: Logo, Company Name, Curved Text, Upload Image) */}
                  <div>
                    <label className="text-xs font-bold text-gray-800 uppercase tracking-wider block mb-2">
                      Add Elements
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {/* 1. Logo */}
                      <button
                        type="button"
                        onClick={() => {
                          setUploadTargetSide(activeSide);
                          fileInputRef.current?.click();
                        }}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/50 p-2.5 text-center transition-all cursor-pointer shadow-2xs group"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-[#80011F] group-hover:bg-[#80011F] group-hover:text-white transition-colors">
                          <Upload size={15} />
                        </div>
                        <span className="text-xs font-bold text-gray-800 group-hover:text-[#80011F]">Logo</span>
                        <span className="text-[9px] text-gray-400">Company Logo</span>
                      </button>

                      {/* 2. Company Name */}
                      <button
                        type="button"
                        onClick={() => handleAddPresetText(companyNameInput.trim() || "Your Company Name", 24, true)}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/50 p-2.5 text-center transition-all cursor-pointer shadow-2xs group"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-[#80011F] group-hover:bg-[#80011F] group-hover:text-white transition-colors">
                          <Type size={15} />
                        </div>
                        <span className="text-xs font-bold text-gray-800 group-hover:text-[#80011F]">Company Name</span>
                        <span className="text-[9px] text-gray-400">Brand Title</span>
                      </button>

                      {/* 3. Curved Text */}
                      <button
                        type="button"
                        onClick={() => handleAddCurvedText("Curved Brand Text", 22, 35)}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/50 p-2.5 text-center transition-all cursor-pointer shadow-2xs group"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-[#80011F] group-hover:bg-[#80011F] group-hover:text-white transition-colors">
                          <Sparkles size={15} />
                        </div>
                        <span className="text-xs font-bold text-gray-800 group-hover:text-[#80011F]">Curved Text</span>
                        <span className="text-[9px] text-gray-400">Arc Path</span>
                      </button>

                      {/* 4. Upload Image */}
                      <button
                        type="button"
                        onClick={() => customImageInputRef.current?.click()}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/50 p-2.5 text-center transition-all cursor-pointer shadow-2xs group"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-[#80011F] group-hover:bg-[#80011F] group-hover:text-white transition-colors">
                          <Scan size={15} />
                        </div>
                        <span className="text-xs font-bold text-gray-800 group-hover:text-[#80011F]">Upload Image</span>
                        <span className="text-[9px] text-gray-400">Custom Art</span>
                      </button>
                    </div>
                  </div>

                  {/* 3. SHAPES SECTION (Image 1 reference: Square, Rounded rect, Circle, Outline circle, Triangle, Line) */}
                  <div>
                    <label className="text-xs font-bold text-gray-800 uppercase tracking-wider block mb-2">
                      Shapes
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {/* Square */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("square")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Square"
                      >
                        <div className="h-5 w-5 rounded-xs bg-[#80011F]/85 group-hover:bg-[#80011F]" />
                        <span className="text-[10px] font-bold text-gray-600">Square</span>
                      </button>

                      {/* Rounded rectangle */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("rounded-rect")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Rounded Rectangle"
                      >
                        <div className="h-5 w-7 rounded-lg bg-[#80011F]/85 group-hover:bg-[#80011F]" />
                        <span className="text-[10px] font-bold text-gray-600">Rounded</span>
                      </button>

                      {/* Circle */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("circle")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Circle"
                      >
                        <div className="h-5 w-5 rounded-full bg-[#80011F]/85 group-hover:bg-[#80011F]" />
                        <span className="text-[10px] font-bold text-gray-600">Circle</span>
                      </button>

                      {/* Outline circle */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("circle-outline")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Outline Circle"
                      >
                        <div className="h-5 w-5 rounded-full border-2 border-[#80011F]" />
                        <span className="text-[10px] font-bold text-gray-600">Outline</span>
                      </button>

                      {/* Triangle */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("triangle")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Triangle"
                      >
                        <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#80011F] fill-current">
                          <polygon points="12,3 22,21 2,21" />
                        </svg>
                        <span className="text-[10px] font-bold text-gray-600">Triangle</span>
                      </button>

                      {/* Horizontal line */}
                      <button
                        type="button"
                        onClick={() => handleAddShape("line")}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white hover:border-[#80011F] hover:bg-rose-50/40 p-2 transition-all cursor-pointer shadow-2xs group"
                        title="Horizontal Line"
                      >
                        <div className="h-1 w-6 rounded-full bg-[#80011F] my-2" />
                        <span className="text-[10px] font-bold text-gray-600">Line</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ---------------------------------------------------- */}
            {/* CENTER PANEL: Perfectly Centered Uncropped 4-View Canvas */}
            {/* ---------------------------------------------------- */}
            <div className="flex-1 flex flex-col items-center justify-center p-2 pb-14 sm:p-4 sm:pb-16 bg-gradient-to-b from-[#FAF5F6] to-[#F5ECEE] relative overflow-hidden select-none min-h-0">
              {/* Compact Zoom Controls at Top-Right Corner of Preview Section */}
              <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-white/95 border border-rose-200/80 rounded-xl px-2 py-1 text-xs font-medium text-gray-700 shadow-xs backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setCanvasZoom((z) => Math.max(70, z - 10))}
                  title="Zoom Out"
                  aria-label="Zoom Out"
                  className="p-0.5 text-gray-500 hover:text-[#80011F] cursor-pointer"
                >
                  <Minus size={13} />
                </button>
                <span className="w-9 text-center font-mono text-[11px]">{canvasZoom}%</span>
                <button
                  type="button"
                  onClick={() => setCanvasZoom((z) => Math.min(130, z + 10))}
                  title="Zoom In"
                  aria-label="Zoom In"
                  className="p-0.5 text-gray-500 hover:text-[#80011F] cursor-pointer"
                >
                  <Plus size={13} />
                </button>
              </div>

              {/* Container-query square viewport wrapper: fits 100% of available width & height uniformly without clipping */}
              <div
                style={{ containerType: "size" }}
                className="relative flex-1 w-full h-full flex items-center justify-center min-h-0"
              >
                <div
                  style={{
                    width: "min(100cqw, 100cqh)",
                    height: "min(100cqw, 100cqh)",
                    transform: `scale(${canvasZoom / 100})`,
                    transformOrigin: "center center",
                    transition: "transform 150ms ease-out",
                  }}
                  className="relative flex items-center justify-center shrink-0"
                >
                  {/* Garment Base Image + Realistic Garment-Contoured Tipping SVG Overlay */}
                  <div className="relative h-full w-full flex items-center justify-center pointer-events-none select-none p-1">
                    {currentGarmentImage ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={garmentFallbackSrc || currentGarmentImage}
                        alt={`${product.name} ${activeSide}`}
                        onLoad={(e) => {
                          setGarmentImgStatus("ready");
                          const img = e.currentTarget;
                          if (img.naturalWidth > 0 && img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight > 1.35) {
                            img.style.transform = "scale(1.25)";
                          } else {
                            img.style.transform = "";
                          }
                        }}
                        onError={() => {
                          if (currentGarmentProxyFallback && garmentFallbackSrc !== currentGarmentProxyFallback) {
                            setGarmentFallbackSrc(currentGarmentProxyFallback);
                          } else {
                            setGarmentImgStatus("error");
                          }
                        }}
                        className="w-full h-full object-contain filter drop-shadow-xl pointer-events-none select-none"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center p-6 rounded-2xl border border-dashed border-rose-200 bg-white/80 text-xs text-gray-500">
                        <Scan size={28} className="text-rose-300" />
                        <span className="mt-2 font-medium">Upload product view image in Admin → Products</span>
                      </div>
                    )}
                    <TippingOverlaySvg
                      view={activeSide}
                      tipping={tippingConfig}
                      geometry={tippingGeometry}
                      garmentMaskUrl={garmentFallbackSrc || currentGarmentImage}
                      maskFallbackUrl={
                        currentGarmentProxyFallback
                          ? resolveApiMediaUrl(currentGarmentProxyFallback)
                          : undefined
                      }
                    />
                  {(() => {
                    const assets = publicTippingMeta?.productConfig?.overlay_assets;
                    const maskUrl =
                      activeSide === "front"
                        ? assets?.frontCollarMaskUrl || assets?.frontMockupUrl
                        : activeSide === "back"
                          ? assets?.backCollarMaskUrl || assets?.backMockupUrl
                          : activeSide === "left"
                            ? assets?.leftSleeveMaskUrl
                            : assets?.rightSleeveMaskUrl;
                    return maskUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={resolveApiMediaUrl(maskUrl)}
                        alt=""
                        className="pointer-events-none select-none absolute inset-0 h-full w-full object-contain"
                      />
                    ) : null;
                  })()}
                </div>
                {garmentImgStatus === "loading" && (
                  <div className="pointer-events-none absolute top-3 right-3 z-10 flex items-center gap-1.5 rounded-full bg-white/90 border border-rose-200 px-2.5 py-1 text-[11px] text-gray-700 shadow-xs">
                    <Loader2 size={12} className="animate-spin text-[#80011F]" />
                    <span>Loading view…</span>
                  </div>
                )}
                {currentViewMissingSideAsset && (
                  <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-amber-50/95 border border-amber-200 px-2.5 py-1 text-[11px] text-amber-800 shadow-xs">
                    Side image not uploaded for {activeColor.name}; upload in Admin → T-Shirt Colours
                  </div>
                )}

                {/* Printable Boundary Area (dashed editing guide) */}
                <div
                  ref={printableAreaRef}
                  style={{
                    left: `${currentPrintableBounds.leftPct}%`,
                    top: `${currentPrintableBounds.topPct}%`,
                    width: `${currentPrintableBounds.widthPct}%`,
                    height: `${currentPrintableBounds.heightPct}%`,
                  }}
                  className="absolute border border-dashed border-[#80011F]/50 rounded-lg pointer-events-auto"
                >
                  {/* Render Layers on Garment */}
                  {currentElements.map((el) => {
                    if (!el.visible) return null;
                    const isSelected = el.id === selectedElementId;

                    return (
                      <div
                        key={el.id}
                        onPointerDown={(e) => handleElementPointerDown(el.id, e)}
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.width}%`,
                          height: `${el.height}%`,
                          opacity: el.opacity,
                          transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                        }}
                        className={`absolute flex items-center justify-center cursor-move transition-shadow ${isSelected
                          ? "ring-2 ring-[#80011F] ring-offset-1 bg-[#80011F]/5 shadow-lg rounded"
                          : "hover:ring-1 hover:ring-[#80011F]/50"
                          }`}
                      >
                        {/* Logo & Image Layers */}
                        {(el.type === "logo" || el.type === "image") && el.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={el.imageUrl}
                            alt={el.name}
                            className="max-h-full max-w-full object-contain pointer-events-none select-none drop-shadow-sm"
                          />
                        )}

                        {/* Curved Text Layer */}
                        {el.type === "text" && el.isCurved && (
                          <svg viewBox="0 0 300 120" className="w-full h-full overflow-visible pointer-events-none select-none">
                            <defs>
                              <path
                                id={`path_${el.id}`}
                                d={
                                  (el.curvature ?? 35) >= 0
                                    ? `M 15 85 Q 150 ${85 - (el.curvature ?? 35) * 1.4} 285 85`
                                    : `M 15 35 Q 150 ${35 - (el.curvature ?? 35) * 1.4} 285 35`
                                }
                                fill="none"
                              />
                            </defs>
                            <text
                              fill={el.color || "#FFFFFF"}
                              fontSize={Math.max(16, (el.fontSize || 22) * 1.25)}
                              fontFamily={getFontCssStack(el.fontFamily, fontLibrary)}
                              fontWeight={el.bold ? "bold" : "normal"}
                              fontStyle={el.italic ? "italic" : "normal"}
                              textAnchor="middle"
                              className="filter drop-shadow-sm"
                            >
                              <textPath href={`#path_${el.id}`} startOffset="50%">
                                {el.text}
                              </textPath>
                            </text>
                          </svg>
                        )}

                        {/* Normal Text Layer */}
                        {el.type === "text" && !el.isCurved && (
                          <span
                            style={{
                              fontFamily: getFontCssStack(el.fontFamily, fontLibrary),
                              fontWeight: el.bold ? "bold" : "normal",
                              fontStyle: el.italic ? "italic" : "normal",
                              textDecoration: el.underline ? "underline" : "none",
                              color: el.color || "#FFFFFF",
                              fontSize: `${Math.max(12, Math.round((el.fontSize || 22) * 0.85))}px`,
                              textAlign: el.align || "center",
                            }}
                            className="select-none leading-tight truncate px-1 text-center drop-shadow-sm w-full block"
                          >
                            {el.text}
                          </span>
                        )}

                        {/* Shape Layers */}
                        {el.type === "shape" && (
                          <div className="w-full h-full flex items-center justify-center pointer-events-none">
                            {el.shapeType === "circle" && (
                              <div
                                style={{ backgroundColor: el.fillColor || "#80011F" }}
                                className="w-full h-full rounded-full shadow-xs"
                              />
                            )}
                            {el.shapeType === "circle-outline" && (
                              <div
                                style={{
                                  borderColor: el.strokeColor || el.fillColor || "#80011F",
                                  borderWidth: `${el.strokeWidth || 4}px`,
                                }}
                                className="w-full h-full rounded-full border-solid bg-transparent shadow-xs"
                              />
                            )}
                            {el.shapeType === "rounded-rect" && (
                              <div
                                style={{ backgroundColor: el.fillColor || "#80011F" }}
                                className="w-full h-full rounded-2xl shadow-xs"
                              />
                            )}
                            {el.shapeType === "triangle" && (
                              <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-xs">
                                <polygon points="50,5 95,95 5,95" fill={el.fillColor || "#80011F"} />
                              </svg>
                            )}
                            {el.shapeType === "line" && (
                              <div
                                style={{
                                  backgroundColor: el.fillColor || "#80011F",
                                  height: `${el.strokeWidth || 4}px`,
                                }}
                                className="w-full my-auto rounded-full shadow-2xs"
                              />
                            )}
                            {(!el.shapeType || el.shapeType === "square" || el.shapeType === "rect") && (
                              <div
                                style={{ backgroundColor: el.fillColor || "#80011F" }}
                                className="w-full h-full rounded-sm shadow-xs"
                              />
                            )}
                          </div>
                        )}

                        {/* Selection Corner Handles (visible when selected) */}
                        {isSelected && !el.locked && (
                          <>
                            <span
                              onPointerDown={(e) => handleResizeHandleDown(el.id, "tl", e)}
                              className="absolute -top-1.5 -left-1.5 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#80011F] cursor-nwse-resize shadow"
                            />
                            <span
                              onPointerDown={(e) => handleResizeHandleDown(el.id, "tr", e)}
                              className="absolute -top-1.5 -right-1.5 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#80011F] cursor-nesw-resize shadow"
                            />
                            <span
                              onPointerDown={(e) => handleResizeHandleDown(el.id, "bl", e)}
                              className="absolute -bottom-1.5 -left-1.5 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#80011F] cursor-nesw-resize shadow"
                            />
                            <span
                              onPointerDown={(e) => handleResizeHandleDown(el.id, "br", e)}
                              className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#80011F] cursor-nwse-resize shadow"
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                </div>
              </div>

              {/* Bottom Four-Side View Selector */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white/95 border border-rose-200/90 rounded-2xl p-1 shadow-lg backdrop-blur-sm z-20 max-w-[95%] overflow-x-auto">
                {(
                  [
                    { key: "front", label: "FRONT" },
                    { key: "back", label: "BACK" },
                    { key: "left", label: "LEFT HAND" },
                    { key: "right", label: "RIGHT HAND" },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => handleSwitchSide(v.key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      activeSide === v.key
                        ? "bg-[#80011F] text-white shadow-xs"
                        : "text-gray-700 hover:bg-rose-50"
                    }`}
                  >
                    <span>{v.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* ---------------------------------------------------- */}
            {/* RIGHT PANEL: 6 Collapsible Property & Layer Accordions */}
            {/* ---------------------------------------------------- */}
            <div className="hidden md:flex flex-col w-[290px] lg:w-[330px] border-l border-rose-100 bg-[#FFFDFE] p-3.5 overflow-y-auto space-y-2.5">
              {/* 1. T-Shirt Colour (Expanded by default) */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("color")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    T-Shirt Colour
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[11px] text-[#80011F] truncate max-w-[110px]">
                      {activeColor.name}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`text-gray-500 transition-transform duration-200 ${rightAccordions.color ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.color ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-1 border-t border-rose-100/70">
                      <div className="flex flex-wrap gap-2 pt-1.5">
                        {availableColors.map((c, i) => (
                          <button
                            key={`right-col-${c.name}`}
                            type="button"
                            onClick={() => setSelectedColorIdx(i)}
                            title={`${c.name} (${c.hex})`}
                            className={`relative flex h-6.5 w-6.5 items-center justify-center rounded-full border transition-all hover:scale-110 cursor-pointer ${
                              selectedColorIdx === i
                                ? "border-[#80011F] ring-2 ring-[#80011F] ring-offset-1 shadow-xs"
                                : "border-black/15 opacity-85 hover:opacity-100"
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {selectedColorIdx === i && (
                              <Check
                                size={11}
                                className={
                                  ["#FFFFFF", "#F1F2F4", "#FFA700", "#CCCAC9", "#848789", "#3EB489"].includes(
                                    c.hex.toUpperCase()
                                  )
                                    ? "text-black"
                                    : "text-white"
                                }
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Logo Properties */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("logo")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    Logo Properties
                  </span>
                  <span className="flex items-center gap-2">
                    {selectedElement && (selectedElement.type === "logo" || selectedElement.type === "image") && (
                      <span className="text-[10px] font-medium text-[#80011F]">
                        {(() => {
                          const cm = pctToPhysicalCm(selectedElement.width, selectedElement.height, activeSide);
                          return `${cm.widthCm.toFixed(1)}×${cm.heightCm.toFixed(1)} cm`;
                        })()}
                      </span>
                    )}
                    <ChevronDown
                      size={14}
                      className={`text-gray-500 transition-transform duration-200 ${rightAccordions.logo ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.logo ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-2 border-t border-rose-100/70 space-y-3">
                      <button
                        type="button"
                        onClick={() => {
                          setUploadTargetSide(activeSide);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#80011F]/40 bg-rose-50/70 hover:bg-rose-100/70 py-1.5 text-xs font-medium text-[#80011F] cursor-pointer"
                      >
                        <Upload size={13} />
                        <span>Add Logo to {activeSide === "left" ? "Left Hand" : activeSide === "right" ? "Right Hand" : activeSide.toUpperCase()}</span>
                      </button>

                      {selectedElement && (selectedElement.type === "logo" || selectedElement.type === "image") ? (
                        (() => {
                          const areaCm = PRINTABLE_PHYSICAL_CM[activeSide] || PRINTABLE_PHYSICAL_CM.front;
                          const currCm = pctToPhysicalCm(selectedElement.width, selectedElement.height, activeSide);
                          const locked = selectedElement.aspectLocked !== false;
                          const ratio =
                            currCm.heightCm > 0 ? Math.max(0.2, Math.min(5, currCm.widthCm / currCm.heightCm)) : 1;

                          return (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-gray-700 truncate max-w-[160px]">
                                  {selectedElement.name}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateElement(selectedElement.id)}
                                    className="text-gray-500 hover:text-[#80011F] p-1 rounded hover:bg-rose-50 cursor-pointer"
                                    title="Duplicate Logo"
                                  >
                                    <Copy size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCurrentElements((prev) => prev.filter((el) => el.id !== selectedElement.id));
                                      setSelectedElementId(null);
                                    }}
                                    className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 cursor-pointer"
                                    title="Delete Logo"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              {/* Physical Size Measurements in CM */}
                              <div className="rounded-lg bg-rose-50/60 border border-rose-100 p-2 space-y-2">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-gray-700">Size / Scale</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCurrentElements((prev) =>
                                        prev.map((el) =>
                                          el.id === selectedElement.id ? { ...el, aspectLocked: !locked } : el
                                        )
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-1.5 py-0.5 text-[10px] text-gray-700 cursor-pointer"
                                    title={locked ? "Aspect ratio locked" : "Independent width & height"}
                                  >
                                    {locked ? <Lock size={10} className="text-[#80011F]" /> : <Unlock size={10} />}
                                    <span>{locked ? "Locked" : "Free"}</span>
                                  </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-[11px]">
                                  <div className="rounded bg-white border border-gray-200 px-2 py-1">
                                    <span className="text-[10px] text-gray-500 block">Width</span>
                                    <span className="font-semibold text-gray-900">{currCm.widthCm.toFixed(1)} cm</span>
                                  </div>
                                  <div className="rounded bg-white border border-gray-200 px-2 py-1">
                                    <span className="text-[10px] text-gray-500 block">Height</span>
                                    <span className="font-semibold text-gray-900">{currCm.heightCm.toFixed(1)} cm</span>
                                  </div>
                                </div>
                                <input
                                  type="range"
                                  min={2}
                                  max={Number(areaCm.widthCm.toFixed(1))}
                                  step={0.2}
                                  value={currCm.widthCm}
                                  onChange={(e) => {
                                    const nextWcm = parseFloat(e.target.value);
                                    const nextHcm = locked ? nextWcm / ratio : currCm.heightCm;
                                    const pcts = physicalCmToPct(nextWcm, nextHcm, activeSide);
                                    setCurrentElements((prev) =>
                                      prev.map((el) =>
                                        el.id === selectedElement.id
                                          ? {
                                              ...el,
                                              width: pcts.width,
                                              height: pcts.height,
                                              widthCm: Number(nextWcm.toFixed(1)),
                                              heightCm: Number(nextHcm.toFixed(1)),
                                            }
                                          : el
                                      )
                                    );
                                  }}
                                  className="w-full accent-[#80011F]"
                                />
                                {!locked && (
                                  <div>
                                    <div className="flex justify-between text-[10px] text-gray-600">
                                      <span>Height (cm)</span>
                                      <span>{currCm.heightCm.toFixed(1)} cm</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={2}
                                      max={Number(areaCm.heightCm.toFixed(1))}
                                      step={0.2}
                                      value={currCm.heightCm}
                                      onChange={(e) => {
                                        const nextHcm = parseFloat(e.target.value);
                                        const pcts = physicalCmToPct(currCm.widthCm, nextHcm, activeSide);
                                        setCurrentElements((prev) =>
                                          prev.map((el) =>
                                            el.id === selectedElement.id
                                              ? {
                                                  ...el,
                                                  height: pcts.height,
                                                  heightCm: Number(nextHcm.toFixed(1)),
                                                }
                                              : el
                                          )
                                        );
                                      }}
                                      className="w-full accent-[#80011F]"
                                    />
                                  </div>
                                )}
                              </div>

                              {/* Rotation */}
                              <div>
                                <div className="flex justify-between text-[11px] font-medium text-gray-700">
                                  <span>Rotation</span>
                                  <span>{selectedElement.rotation}°</span>
                                </div>
                                <input
                                  type="range"
                                  min="-180"
                                  max="180"
                                  value={selectedElement.rotation}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    setCurrentElements((prev) =>
                                      prev.map((el) => (el.id === selectedElement.id ? { ...el, rotation: val } : el))
                                    );
                                  }}
                                  className="w-full accent-[#80011F] mt-1"
                                />
                              </div>

                              {/* Position D-Pad */}
                              <div>
                                <label className="text-[11px] font-medium text-gray-700">Position</label>
                                <div className="mt-1.5 flex flex-col items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => nudgeSelectedElement("up")}
                                    className="h-6.5 w-8 rounded bg-gray-100 hover:bg-rose-100 text-gray-700 text-xs cursor-pointer"
                                  >
                                    ▲
                                  </button>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => nudgeSelectedElement("left")}
                                      className="h-6.5 w-8 rounded bg-gray-100 hover:bg-rose-100 text-gray-700 text-xs cursor-pointer"
                                    >
                                      ◀
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => nudgeSelectedElement("center")}
                                      className="h-6.5 px-2.5 rounded bg-rose-50 border border-rose-200 text-[#80011F] text-[10px] font-medium cursor-pointer"
                                    >
                                      Center
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => nudgeSelectedElement("right")}
                                      className="h-6.5 w-8 rounded bg-gray-100 hover:bg-rose-100 text-gray-700 text-xs cursor-pointer"
                                    >
                                      ▶
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => nudgeSelectedElement("down")}
                                    className="h-6.5 w-8 rounded bg-gray-100 hover:bg-rose-100 text-gray-700 text-xs cursor-pointer"
                                  >
                                    ▼
                                  </button>
                                </div>
                              </div>

                              {/* Dynamic Logo Print Type: Embroidery shows ONLY when quantity exceeds threshold */}
                              {selectedElement.type === "logo" && (
                                <div className="pt-2 border-t border-rose-100">
                                  <span className="text-[11px] font-medium text-gray-800 block mb-1.5">
                                    Print Type (Selected Logo)
                                  </span>
                                  {embroideryEligibleByQty ? (
                                    <div className="grid grid-cols-1 gap-1.5">
                                      {enabledLogoPrintTypes.map((pt) => {
                                        const activePt = (selectedElement.printType || printType) === pt;
                                        return (
                                          <button
                                            key={`logo-pt-${pt}`}
                                            type="button"
                                            onClick={() => {
                                              setPrintType(pt);
                                              setCurrentElements((prev) =>
                                                prev.map((el) =>
                                                  el.id === selectedElement.id ? { ...el, printType: pt } : el
                                                )
                                              );
                                            }}
                                            className={`rounded-lg border py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                                              activePt
                                                ? "bg-[#80011F] text-white border-[#80011F]"
                                                : "bg-white text-gray-700 border-gray-200 hover:border-rose-300"
                                            }`}
                                          >
                                            {pt}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-gray-500 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-2.5 py-2 leading-snug">
                                      {embroideryEnabled
                                        ? `Standard printing active. Embroidery unlocks above ${effectiveEmbroideryThreshold} pcs (current qty: ${totalQuantity} pcs).`
                                        : "Standard printing active for this product."}
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Remove BG & Enhance */}
                              {selectedElement.type === "logo" && (
                                <div className="space-y-2 pt-2 border-t border-rose-100">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-medium text-gray-800">Remove Background</span>
                                    <button
                                      type="button"
                                      disabled={isProcessingBg}
                                      onClick={() => handleToggleBgRemoval(selectedElement.id)}
                                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                                        selectedElement.hasRemovedBg ? "bg-[#80011F]" : "bg-gray-300"
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                          selectedElement.hasRemovedBg ? "translate-x-4.5" : "translate-x-0.5"
                                        }`}
                                      />
                                    </button>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-medium text-gray-800">Enhance Quality</span>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleEnhance(selectedElement.id)}
                                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                                        selectedElement.isEnhanced ? "bg-[#80011F]" : "bg-gray-300"
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                          selectedElement.isEnhanced ? "translate-x-4.5" : "translate-x-0.5"
                                        }`}
                                      />
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Opacity */}
                              <div>
                                <div className="flex justify-between text-[11px] font-medium text-gray-700">
                                  <span>Opacity</span>
                                  <span>{Math.round(selectedElement.opacity * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="0.2"
                                  max="1"
                                  step="0.05"
                                  value={selectedElement.opacity}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    setCurrentElements((prev) =>
                                      prev.map((el) => (el.id === selectedElement.id ? { ...el, opacity: val } : el))
                                    );
                                  }}
                                  className="w-full accent-[#80011F] mt-1"
                                />
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <p className="text-[11px] text-gray-500 text-center py-1">
                          Select a logo layer or upload a new logo to edit dimensions in cm.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Text Properties */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("text")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    Text Properties
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-gray-500 transition-transform duration-200 ${rightAccordions.text ? "rotate-180" : ""}`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.text ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-2 border-t border-rose-100/70 space-y-3">
                      {selectedElement && selectedElement.type === "text" ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-gray-700">Edit Text</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDuplicateElement(selectedElement.id)}
                                className="text-gray-500 hover:text-[#80011F] p-1 rounded hover:bg-rose-50 cursor-pointer"
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentElements((prev) => prev.filter((el) => el.id !== selectedElement.id));
                                  setSelectedElementId(null);
                                }}
                                className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={selectedElement.text || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCurrentElements((prev) =>
                                prev.map((el) => (el.id === selectedElement.id ? { ...el, text: val } : el))
                              );
                            }}
                            className="w-full rounded-xl border border-gray-300 px-3 py-1.5 text-xs focus:border-[#80011F] focus:outline-hidden"
                          />
                          {selectedElement.isCurved && (
                            <div>
                              <div className="flex justify-between text-[11px] text-gray-600">
                                <span>Arc Curvature</span>
                                <span>{selectedElement.curvature ?? 35}</span>
                              </div>
                              <input
                                type="range"
                                min="-60"
                                max="60"
                                value={selectedElement.curvature ?? 35}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  setCurrentElements((prev) =>
                                    prev.map((el) => (el.id === selectedElement.id ? { ...el, curvature: val } : el))
                                  );
                                }}
                                className="w-full accent-[#80011F]"
                              />
                            </div>
                          )}
                          {/* Comprehensive Searchable Font Styles Library */}
                          <div className="space-y-2 rounded-xl border border-rose-100 bg-[#FFFDFE] p-2">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-medium text-gray-700">Font Styles ({filteredFontLibrary.length})</span>
                              <span className="text-[10px] font-medium text-[#80011F] truncate max-w-[110px]">
                                {selectedElement.fontFamily || "Poppins"}
                              </span>
                            </div>
                            <div className="relative">
                              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                              <input
                                type="text"
                                value={fontSearchQuery}
                                onChange={(e) => setFontSearchQuery(e.target.value)}
                                placeholder="Search fonts..."
                                className="w-full rounded-lg border border-gray-200 bg-white pl-7 pr-2.5 py-1 text-[11px] focus:border-[#80011F] focus:outline-hidden"
                              />
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {FONT_FILTER_CATEGORIES.map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setFontCategoryFilter(cat)}
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium border cursor-pointer transition-colors ${
                                    fontCategoryFilter === cat
                                      ? "bg-[#80011F] text-white border-[#80011F]"
                                      : "bg-white text-gray-600 border-gray-200 hover:border-rose-200"
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                            <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                              {filteredFontLibrary.map((f) => {
                                const isSelFont =
                                  (selectedElement.fontFamily || "Poppins").toLowerCase() ===
                                  f.font_name.toLowerCase();
                                return (
                                  <button
                                    key={f.font_name}
                                    type="button"
                                    onClick={() => {
                                      void ensureFontLoaded(f.font_name, fontLibrary);
                                      setCurrentElements((prev) =>
                                        prev.map((item) =>
                                          item.id === selectedElement.id
                                            ? { ...item, fontFamily: f.font_name }
                                            : item
                                        )
                                      );
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                                      isSelFont
                                        ? "border-[#80011F] bg-rose-50/70"
                                        : "border-gray-100 bg-white hover:border-rose-200"
                                    }`}
                                  >
                                    <span
                                      style={{ fontFamily: f.css_stack }}
                                      className="text-xs text-gray-900 truncate"
                                    >
                                      {f.font_name}
                                    </span>
                                    <span className="text-[9px] text-gray-400 shrink-0 flex items-center gap-1">
                                      {f.category}
                                      {isSelFont && <Check size={11} className="text-[#80011F]" />}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id ? { ...item, bold: !item.bold } : item
                                    )
                                  )
                                }
                                className={`flex-1 rounded-lg border py-1 text-xs ${selectedElement.bold ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"}`}
                              >
                                <Bold size={12} className="mx-auto" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id ? { ...item, italic: !item.italic } : item
                                    )
                                  )
                                }
                                className={`flex-1 rounded-lg border py-1 text-xs ${selectedElement.italic ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"}`}
                              >
                                <Italic size={12} className="mx-auto" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id ? { ...item, underline: !item.underline } : item
                                    )
                                  )
                                }
                                className={`flex-1 rounded-lg border py-1 text-xs ${selectedElement.underline ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"}`}
                              >
                                <Underline size={12} className="mx-auto" />
                              </button>
                            </div>
                            <div className="flex gap-1">
                              {(["left", "center", "right"] as const).map((al) => (
                                <button
                                  key={al}
                                  type="button"
                                  onClick={() =>
                                    setCurrentElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedElement.id ? { ...item, align: al } : item
                                      )
                                    )
                                  }
                                  className={`flex-1 rounded-lg border py-1 text-xs ${
                                    (selectedElement.align || "center") === al
                                      ? "bg-[#80011F] text-white border-[#80011F]"
                                      : "bg-white text-gray-700"
                                  }`}
                                >
                                  {al === "left" ? (
                                    <AlignLeft size={12} className="mx-auto" />
                                  ) : al === "center" ? (
                                    <AlignCenter size={12} className="mx-auto" />
                                  ) : (
                                    <AlignRight size={12} className="mx-auto" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {TEXT_COLOR_PALETTE.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  setCurrentElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id ? { ...item, color: hex } : item
                                    )
                                  )
                                }
                                className={`h-5 w-5 rounded-full border cursor-pointer ${
                                  selectedElement.color === hex ? "ring-2 ring-[#80011F]" : ""
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="text-center space-y-2 py-1">
                          <p className="text-[11px] text-gray-500">Select a text layer or add new text.</p>
                          <button
                            type="button"
                            onClick={() => handleAddNewText("Your Text")}
                            className="rounded-xl border border-[#80011F]/40 bg-rose-50 px-3 py-1.5 text-xs font-medium text-[#80011F] cursor-pointer"
                          >
                            + Add Text
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Shape Properties */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("shape")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    Shape Properties
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-gray-500 transition-transform duration-200 ${rightAccordions.shape ? "rotate-180" : ""}`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.shape ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-2 border-t border-rose-100/70 space-y-2.5">
                      {selectedElement && selectedElement.type === "shape" ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-gray-700 capitalize">
                              {selectedElement.shapeType || "Shape"}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDuplicateElement(selectedElement.id)}
                                className="text-gray-500 hover:text-[#80011F] p-1 rounded hover:bg-rose-50 cursor-pointer"
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentElements((prev) => prev.filter((el) => el.id !== selectedElement.id));
                                  setSelectedElementId(null);
                                }}
                                className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {TEXT_COLOR_PALETTE.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  setCurrentElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id
                                        ? { ...item, fillColor: hex, strokeColor: hex }
                                        : item
                                    )
                                  )
                                }
                                className={`h-5 w-5 rounded-full border cursor-pointer ${
                                  selectedElement.fillColor === hex ? "ring-2 ring-[#80011F]" : ""
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <div>
                            <div className="flex justify-between text-[11px] text-gray-600">
                              <span>Opacity</span>
                              <span>{Math.round(selectedElement.opacity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0.2"
                              max="1"
                              step="0.05"
                              value={selectedElement.opacity}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setCurrentElements((prev) =>
                                  prev.map((el) => (el.id === selectedElement.id ? { ...el, opacity: val } : el))
                                );
                              }}
                              className="w-full accent-[#80011F]"
                            />
                          </div>
                        </>
                      ) : (
                        <div className="text-center space-y-2 py-1">
                          <p className="text-[11px] text-gray-500">Select a shape or add one.</p>
                          <div className="flex justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAddShape("square")}
                              className="rounded-lg border px-2.5 py-1 text-[11px] text-gray-700 hover:border-[#80011F] cursor-pointer"
                            >
                              + Square
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddShape("circle")}
                              className="rounded-lg border px-2.5 py-1 text-[11px] text-gray-700 hover:border-[#80011F] cursor-pointer"
                            >
                              + Circle
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. Print Settings */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("print")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    Print Settings
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] text-[#80011F]">
                      {selectedElement?.type === "logo"
                        ? selectedElement.printType || printType
                        : "Logo Only"}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`text-gray-500 transition-transform duration-200 ${rightAccordions.print ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.print ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-2 border-t border-rose-100/70 space-y-2.5">
                      <div>
                        <span className="text-[11px] font-medium text-gray-700 block mb-1">
                          Logo Print Type
                        </span>
                        {selectedElement?.type === "logo" ? (
                          embroideryEligibleByQty ? (
                            <div className="grid grid-cols-1 gap-1.5">
                              {enabledLogoPrintTypes.map((pt) => {
                                const activePt = (selectedElement.printType || printType) === pt;
                                return (
                                  <button
                                    key={`rp-${pt}`}
                                    type="button"
                                    onClick={() => {
                                      setPrintType(pt);
                                      setCurrentElements((prev) =>
                                        prev.map((el) =>
                                          el.id === selectedElement.id ? { ...el, printType: pt } : el
                                        )
                                      );
                                    }}
                                    className={`rounded-lg border py-1 text-[11px] font-medium cursor-pointer ${
                                      activePt
                                        ? "bg-[#80011F] text-white border-[#80011F]"
                                        : "bg-white text-gray-700 border-gray-200"
                                    }`}
                                  >
                                    {pt}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-gray-500 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-2.5 py-2 leading-snug">
                              {embroideryEnabled
                                ? `Embroidery unlocks above ${effectiveEmbroideryThreshold} pcs (current qty: ${totalQuantity} pcs).`
                                : "Standard printing active for this product."}
                            </p>
                          )
                        ) : (
                          <p className="text-[11px] text-gray-500 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-2.5 py-2">
                            {embroideryEligibleByQty
                              ? "Select an uploaded logo layer to choose Embroidery."
                              : "Select an uploaded logo layer to view print settings."}
                          </p>
                        )}
                      </div>
                      {activeSide === "front" && (
                        <div>
                          <span className="text-[11px] font-medium text-gray-700 block mb-1">Front Preset</span>
                          <div className="grid grid-cols-3 gap-1">
                            {(["Left Chest", "Right Chest", "Center Chest"] as const).map((pos) => (
                              <button
                                key={`rp-fp-${pos}`}
                                type="button"
                                onClick={() => applyFrontPreset(pos)}
                                className={`rounded-lg border py-1 text-[10px] font-medium cursor-pointer ${
                                  frontPreset === pos
                                    ? "bg-[#80011F] text-white border-[#80011F]"
                                    : "bg-white text-gray-700 border-gray-200"
                                }`}
                              >
                                {pos}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {activeSide === "back" && (
                        <div>
                          <span className="text-[11px] font-medium text-gray-700 block mb-1">Back Preset</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(["Upper Back", "Center Back", "Full Back", "None"] as const).map((pos) => (
                              <button
                                key={`rp-bp-${pos}`}
                                type="button"
                                onClick={() => applyBackPreset(pos)}
                                className={`rounded-lg border py-1 text-[10px] font-medium cursor-pointer ${
                                  backPreset === pos
                                    ? "bg-[#80011F] text-white border-[#80011F]"
                                    : "bg-white text-gray-700 border-gray-200"
                                }`}
                              >
                                {pos}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {(activeSide === "left" || activeSide === "right") && (
                        <div>
                          <span className="text-[11px] font-medium text-gray-700 block mb-1">
                            {activeSide === "left" ? "Left Hand Preset" : "Right Hand Preset"}
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            {(["Sleeve", "Upper Side", "Side Center"] as const).map((pos) => (
                              <button
                                key={`rp-sp-${pos}`}
                                type="button"
                                onClick={() => applySidePreset(pos)}
                                className={`rounded-lg border py-1 text-[10px] font-medium cursor-pointer ${
                                  sidePreset === pos
                                    ? "bg-[#80011F] text-white border-[#80011F]"
                                    : "bg-white text-gray-700 border-gray-200"
                                }`}
                              >
                                {pos}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 6. Layers */}
              <div className="rounded-xl border border-rose-100 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRightAccordion("layers")}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-rose-50/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-gray-800 uppercase tracking-wider">
                    Layers ({currentElements.length})
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-gray-500 transition-transform duration-200 ${rightAccordions.layers ? "rotate-180" : ""}`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-200 ease-in-out ${
                    rightAccordions.layers ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3 pb-3 pt-2 border-t border-rose-100/70 space-y-1.5">
                      {currentElements.length === 0 ? (
                        <p className="text-[11px] text-gray-500 text-center py-2">No layers on this view yet.</p>
                      ) : (
                        currentElements.map((el) => {
                          const isSelected = el.id === selectedElementId;
                          return (
                            <div
                              key={el.id}
                              onClick={() => selectElementAndOpenPanel(el)}
                              className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                                isSelected
                                  ? "bg-rose-50 border-[#80011F] font-semibold text-[#80011F]"
                                  : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                {el.type === "logo" ? (
                                  <Scan size={13} />
                                ) : el.type === "image" ? (
                                  <Upload size={13} />
                                ) : (
                                  <Type size={13} />
                                )}
                                <span className="truncate">{el.name}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveLayer(el.id, "up");
                                  }}
                                  className="p-0.5 text-gray-400 hover:text-black"
                                  title="Bring Forward"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveLayer(el.id, "down");
                                  }}
                                  className="p-0.5 text-gray-400 hover:text-black"
                                  title="Send Backward"
                                >
                                  ▼
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentElements((prev) =>
                                      prev.map((item) =>
                                        item.id === el.id ? { ...item, visible: !item.visible } : item
                                      )
                                    );
                                  }}
                                  className="p-0.5 text-gray-400 hover:text-black"
                                >
                                  {el.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentElements((prev) => prev.filter((item) => item.id !== el.id));
                                    if (selectedElementId === el.id) setSelectedElementId(null);
                                  }}
                                  className="p-0.5 text-gray-400 hover:text-red-600"
                                  title="Delete Layer"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* MOBILE RESPONSIVE BOTTOM TOOLBAR & TABS (< md)           */}
          {/* ======================================================== */}
          <div className="md:hidden flex flex-col border-t border-rose-100 bg-white shrink-0">
            {/* If Element Selected on Mobile: Sticky Inline Editor */}
            {selectedElement && (
              <div className="p-2.5 bg-rose-50/90 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-1 min-w-[150px]">
                  {selectedElement.type === "text" ? (
                    <input
                      type="text"
                      value={selectedElement.text || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCurrentElements((prev) =>
                          prev.map((el) => (el.id === selectedElement.id ? { ...el, text: val } : el))
                        );
                      }}
                      className="w-full bg-white rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-900 focus:border-[#80011F] focus:outline-hidden"
                      placeholder="Edit text..."
                    />
                  ) : (
                    <span className="text-xs font-bold text-gray-800 truncate">{selectedElement.name}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Size - / + */}
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentElements((prev) =>
                        prev.map((el) =>
                          el.id === selectedElement.id
                            ? { ...el, width: Math.max(10, el.width - 5) }
                            : el
                        )
                      )
                    }
                    className="h-7 w-7 rounded-lg bg-white border border-gray-200 text-xs font-bold flex items-center justify-center text-gray-700"
                    title="Smaller"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentElements((prev) =>
                        prev.map((el) =>
                          el.id === selectedElement.id
                            ? { ...el, width: Math.min(90, el.width + 5) }
                            : el
                        )
                      )
                    }
                    className="h-7 w-7 rounded-lg bg-white border border-gray-200 text-xs font-bold flex items-center justify-center text-gray-700"
                    title="Larger"
                  >
                    +
                  </button>

                  {/* Duplicate */}
                  <button
                    type="button"
                    onClick={() => handleDuplicateElement(selectedElement.id)}
                    className="h-7 w-7 rounded-lg bg-white border border-gray-200 text-[#80011F] flex items-center justify-center"
                    title="Duplicate"
                  >
                    <Copy size={13} />
                  </button>

                  {/* Delete */}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentElements((prev) => prev.filter((el) => el.id !== selectedElement.id));
                      setSelectedElementId(null);
                    }}
                    className="h-7 w-7 rounded-lg bg-white border border-red-200 text-red-600 flex items-center justify-center"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>

                  {/* Close Selection */}
                  <button
                    type="button"
                    onClick={() => setSelectedElementId(null)}
                    className="h-7 w-7 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center"
                    title="Deselect"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            {/* Quick Actions Drawer / Sheet based on mobile tab */}
            <div className="p-3 bg-white border-b border-rose-100 max-h-[240px] overflow-y-auto overflow-x-hidden">
              {mobileActiveTab === "tipping" && (
                <TippingControlsPanel
                  compact
                  tippingConfig={tippingConfig}
                  onChange={setTippingConfig}
                  publicMeta={publicTippingMeta}
                  activeSide={activeSide}
                />
              )}

              {mobileActiveTab === "product" && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-700 shrink-0">Colour:</span>
                      <span className="text-[10px] font-semibold text-[#80011F] truncate max-w-[160px]">
                        {activeColor.name} ({activeColor.hex})
                      </span>
                    </div>
                    <div className="flex gap-2.5 overflow-x-auto py-2 px-1.5">
                      {availableColors.map((c, i) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setSelectedColorIdx(i)}
                          className={`h-7 w-7 rounded-full border shrink-0 relative flex items-center justify-center ${selectedColorIdx === i ? "ring-2 ring-[#80011F] ring-offset-1" : "border-black/15"
                            }`}
                          style={{ backgroundColor: c.hex }}
                          title={`${c.name} (${c.hex})`}
                        >
                          {selectedColorIdx === i && (
                            <Check
                              size={11}
                              className={["#FFFFFF", "#F1F2F4", "#FFA700", "#CCCAC9", "#848789", "#3EB489"].includes(c.hex.toUpperCase()) ? "text-black" : "text-white"}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Mobile Four-Side Switcher */}
                  <div className="flex items-center justify-between pt-1 gap-2">
                    <span className="text-[11px] font-bold text-gray-700 shrink-0">Side View:</span>
                    <div className="flex items-center rounded-xl bg-gray-100 p-0.5 border border-gray-200 overflow-x-auto">
                      {(
                        [
                          { key: "front", label: "Front" },
                          { key: "back", label: "Back" },
                          { key: "left", label: "Left Hand" },
                          { key: "right", label: "Right Hand" },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => handleSwitchSide(v.key)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                            activeSide === v.key
                              ? "bg-[#80011F] text-white shadow-xs"
                              : "text-gray-700"
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Position Presets for active side */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-gray-700">
                      {activeSide === "front"
                        ? "Front"
                        : activeSide === "back"
                          ? "Back"
                          : activeSide === "left"
                            ? "Left Hand"
                            : "Right Hand"}{" "}
                      Preset:
                    </span>
                    {activeSide === "front" ? (
                      (["Left Chest", "Right Chest", "Center Chest"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => applyFrontPreset(pos)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${frontPreset === pos ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"
                            }`}
                        >
                          {pos}
                        </button>
                      ))
                    ) : activeSide === "back" ? (
                      (["Upper Back", "Center Back", "Full Back", "None"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => applyBackPreset(pos)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${backPreset === pos ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"
                            }`}
                        >
                          {pos}
                        </button>
                      ))
                    ) : (
                      (["Sleeve", "Upper Side", "Side Center"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => applySidePreset(pos)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                            sidePreset === pos
                              ? "bg-[#80011F] text-white border-[#80011F]"
                              : "bg-white text-gray-700"
                          }`}
                        >
                          {pos}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {mobileActiveTab === "logo" && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTargetSide(activeSide);
                        fileInputRef.current?.click();
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#80011F] bg-rose-50 text-xs font-bold text-[#80011F]"
                    >
                      <Upload size={14} />
                      <span>
                        Upload Logo (
                        {activeSide === "front"
                          ? "Front"
                          : activeSide === "back"
                            ? "Back"
                            : activeSide === "left"
                              ? "Left Hand"
                              : "Right Hand"}
                        )
                      </span>
                    </button>
                    {selectedElement?.type === "logo" && (
                      <>
                        {bgRemovalEnabled && (
                          <button
                            type="button"
                            onClick={() => handleToggleBgRemoval(selectedElement.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#80011F] text-white text-xs font-bold"
                          >
                            {selectedElement.hasRemovedBg ? "Restore BG" : "Remove BG"}
                          </button>
                        )}
                        {embroideryEligibleByQty ? (
                          <div className="flex items-center gap-1">
                            {enabledLogoPrintTypes.map((pt) => {
                              const activePt = (selectedElement.printType || printType) === pt;
                              return (
                                <button
                                  key={`mob-pt-${pt}`}
                                  type="button"
                                  onClick={() => {
                                    setPrintType(pt);
                                    setCurrentElements((prev) =>
                                      prev.map((el) =>
                                        el.id === selectedElement.id ? { ...el, printType: pt } : el
                                      )
                                    );
                                  }}
                                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                                    activePt
                                      ? "bg-[#80011F] text-white border-[#80011F]"
                                      : "bg-white text-gray-700 border-gray-200"
                                  }`}
                                >
                                  {pt}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[10px] text-gray-500">
                            {embroideryEnabled
                              ? `Embroidery > ${effectiveEmbroideryThreshold} pcs`
                              : "Printing"}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {mobileActiveTab === "text" && (
                <div className="space-y-3">
                  {/* Mobile Font Styles Selector when a text element is active (or choose next text font) */}
                  {selectedElement?.type === "text" && (
                    <div className="space-y-1.5 rounded-xl border border-rose-100 bg-rose-50/20 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-gray-600">Font Style</span>
                        <input
                          type="text"
                          value={fontSearchQuery}
                          onChange={(e) => setFontSearchQuery(e.target.value)}
                          placeholder="Search font..."
                          className="w-32 rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-[11px]"
                        />
                      </div>
                      <div className="flex gap-1 overflow-x-auto pb-0.5">
                        {FONT_FILTER_CATEGORIES.map((cat) => (
                          <button
                            key={`mob-cat-${cat}`}
                            type="button"
                            onClick={() => setFontCategoryFilter(cat)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-medium border shrink-0 ${
                              fontCategoryFilter === cat
                                ? "bg-[#80011F] text-white border-[#80011F]"
                                : "bg-white text-gray-600 border-gray-200"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto py-0.5">
                        {filteredFontLibrary.slice(0, 24).map((f) => {
                          const activeFont =
                            (selectedElement.fontFamily || "Poppins").toLowerCase() ===
                            f.font_name.toLowerCase();
                          return (
                            <button
                              key={`mob-f-${f.font_name}`}
                              type="button"
                              onClick={() => {
                                void ensureFontLoaded(f.font_name, fontLibrary);
                                setCurrentElements((prev) =>
                                  prev.map((item) =>
                                    item.id === selectedElement.id
                                      ? { ...item, fontFamily: f.font_name }
                                      : item
                                  )
                                );
                              }}
                              style={{ fontFamily: f.css_stack }}
                              className={`rounded-lg border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 ${
                                activeFont
                                  ? "bg-[#80011F] text-white border-[#80011F]"
                                  : "bg-white text-gray-800 border-gray-200"
                              }`}
                            >
                              {f.font_name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Text Presets horizontal / grid list */}
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider block mb-1">
                      Text Presets (Tap to Add)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add a Heading", 28, true)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-xs font-bold text-gray-900 truncate"
                      >
                        Heading
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add Text", 20, false)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-xs text-gray-900 truncate"
                      >
                        Normal Text
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("Add Small Text", 14, false)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-[11px] text-gray-700 truncate"
                      >
                        Small Text
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("TMT • CEMENT • MATERIAL", 16, true)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-[11px] font-bold text-gray-900 truncate"
                      >
                        Words with dots
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("+91 98765 43210", 16, true, true)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-[11px] font-bold text-gray-900 truncate"
                      >
                        Phone Number
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText("www.yourbrand.com", 15, true, true)}
                        className="rounded-lg border border-gray-200 bg-rose-50/30 p-1.5 text-left text-[11px] font-bold text-gray-900 truncate"
                      >
                        Website URL
                      </button>
                    </div>
                  </div>

                  {/* Add Elements 4 options */}
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider block mb-1">
                      Add Elements
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUploadTargetSide(activeSide);
                          fileInputRef.current?.click();
                        }}
                        className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 text-center"
                      >
                        <Upload size={14} className="text-[#80011F]" />
                        <span className="text-[10px] font-bold">Logo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddPresetText(companyNameInput.trim() || "Company Name", 22, true)}
                        className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 text-center"
                      >
                        <Type size={14} className="text-[#80011F]" />
                        <span className="text-[10px] font-bold">Company</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCurvedText("Curved Brand Text", 20, 35)}
                        className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 text-center"
                      >
                        <Sparkles size={14} className="text-[#80011F]" />
                        <span className="text-[10px] font-bold">Curved</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => customImageInputRef.current?.click()}
                        className="flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white p-2 text-center"
                      >
                        <Scan size={14} className="text-[#80011F]" />
                        <span className="text-[10px] font-bold">Artwork</span>
                      </button>
                    </div>
                  </div>

                  {/* Shapes 6 options */}
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider block mb-1">
                      Shapes
                    </label>
                    <div className="flex gap-2.5 overflow-x-auto py-2 px-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddShape("square")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <div className="h-3.5 w-3.5 rounded-xs bg-[#80011F]" />
                        <span>Square</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape("rounded-rect")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <div className="h-3.5 w-5 rounded-md bg-[#80011F]" />
                        <span>Rounded</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape("circle")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <div className="h-3.5 w-3.5 rounded-full bg-[#80011F]" />
                        <span>Circle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape("circle-outline")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <div className="h-3.5 w-3.5 rounded-full border-2 border-[#80011F]" />
                        <span>Outline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape("triangle")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-[#80011F] fill-current">
                          <polygon points="12,3 22,21 2,21" />
                        </svg>
                        <span>Triangle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddShape("line")}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold shrink-0"
                      >
                        <div className="h-1 w-5 rounded-full bg-[#80011F]" />
                        <span>Line</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {mobileActiveTab === "layers" && (
                <div className="flex gap-2 overflow-x-auto py-1">
                  {currentElements.map((el) => (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => setSelectedElementId(el.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${selectedElementId === el.id ? "bg-[#80011F] text-white border-[#80011F]" : "bg-white text-gray-700"
                        }`}
                    >
                      {el.name}
                    </button>
                  ))}
                  {currentElements.length === 0 && (
                    <span className="text-xs text-gray-400">No elements added yet.</span>
                  )}
                </div>
              )}
            </div>

            {/* 5 Bottom Navigation Buttons */}
            <div className="grid grid-cols-5 p-2 gap-1 bg-[#FFF9FA]">
              <button
                type="button"
                onClick={() => setMobileActiveTab("product")}
                className={`flex flex-col items-center gap-1 py-1 rounded-xl text-[10px] font-bold ${mobileActiveTab === "product" ? "text-[#80011F]" : "text-gray-500"
                  }`}
              >
                <Palette size={16} />
                <span>Product</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileActiveTab("tipping")}
                className={`flex flex-col items-center gap-1 py-1 rounded-xl text-[10px] font-bold ${mobileActiveTab === "tipping" ? "text-[#80011F]" : "text-gray-500"
                  }`}
              >
                <Sparkles size={16} />
                <span>Tipping</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileActiveTab("logo")}
                className={`flex flex-col items-center gap-1 py-1 rounded-xl text-[10px] font-bold ${mobileActiveTab === "logo" ? "text-[#80011F]" : "text-gray-500"
                  }`}
              >
                <Scan size={16} />
                <span>Logo</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileActiveTab("text")}
                className={`flex flex-col items-center gap-1 py-1 rounded-xl text-[10px] font-bold ${mobileActiveTab === "text" ? "text-[#80011F]" : "text-gray-500"
                  }`}
              >
                <Type size={16} />
                <span>Text &amp; Add</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileActiveTab("layers")}
                className={`flex flex-col items-center gap-1 py-1 rounded-xl text-[10px] font-bold ${mobileActiveTab === "layers" ? "text-[#80011F]" : "text-gray-500"
                  }`}
              >
                <Layers size={16} />
                <span>Layers ({currentElements.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
