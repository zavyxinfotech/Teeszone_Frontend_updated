"use client"; // TeesZone Product Configurator

import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  ExternalLink,
  Heart,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Ruler,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { Product } from "@/lib/types";
import {
  DEFAULT_SIZE_PRICING_RULE,
  fetchPublicSizePricingRule,
  offPct,
  resolveExtraSizeUnitCharge,
  resolveProductPricingTiers,
  resolveUnitPriceAndTier,
  type SizePricingRule,
} from "@/lib/pricing";
import { notify } from "@/components/ui/ToastProvider";
import { useCart } from "@/lib/cart";
import { useWishlist } from "@/lib/wishlist";
import { useAuth } from "@/lib/auth";
import { mockupsApi } from "@/lib/api";
import { useWebsiteSettings } from "@/lib/websiteSettings";
import { assetUrl } from "@/lib/site";
import { logCustomerActivity } from "@/lib/activity";
import { TEESZONE_GOOGLE_REVIEWS_URL } from "@/data/ratings";
import { VERIFIED_GOOGLE_REVIEWS } from "@/lib/googleReviews";
import { CustomerReviewCard } from "@/components/reviews/CustomerReviewCard";
import type { Review } from "@/lib/types";
import { BrandDesignerModal } from "./BrandDesignerModal";
import { ManualCustomizationRequestForm } from "./ManualCustomizationRequestForm";
import {
  DesignStudioModal,
  CustomDesignResult,
  StudioDraftSnapshot,
  getPolo3DModel,
} from "./design-studio/DesignStudioModal";
import { generateAndDownloadBrandedMockup } from "@/lib/mockupDownload";
import {
  clearCustomizationDraftStorage,
  draftToCustomDesignResult,
  generateDraftUuid,
  getOrCreateProductDraftUuid,
  loadRestorableDraft,
  saveCustomizationDraft,
  type PersistedCustomizationDraft,
} from "@/lib/customizationPersistence";
import { fetchPublicTippingConfig } from "./design-studio/canvasUtils";

/**
 * Dynamically determines the customized apparel option label based on the product category.
 * e.g., "Customized Hoodies" for hoodies, "Customized Polo" for polos, "Customized Oversize", etc.
 */
export function getCustomizedApparelName(product: Product): string {
  const s = (product.slug || "").toLowerCase();
  const n = (product.name || "").toLowerCase();
  const cols = (product.collections || []).map((c) => c.toLowerCase());

  if (s.includes("hoodie") || n.includes("hoodie") || cols.some((c) => c.includes("hoodie"))) {
    return "Customized Hoodies";
  }
  if (s.includes("polo") || n.includes("polo") || cols.some((c) => c.includes("polo"))) {
    return "Customized Polo";
  }
  if (s.includes("oversize") || n.includes("oversize") || cols.some((c) => c.includes("oversize"))) {
    return "Customized Oversize";
  }
  if (s.includes("sweatshirt") || n.includes("sweatshirt") || cols.some((c) => c.includes("sweatshirt"))) {
    return "Customized Sweatshirt";
  }
  if (s.includes("kid") || n.includes("kid") || cols.some((c) => c.includes("kid"))) {
    return "Customized Kids Tees";
  }
  if (s.includes("women") || n.includes("women") || cols.some((c) => c.includes("women"))) {
    return "Customized Women Tees";
  }
  if (
    s.includes("rn-") ||
    s.includes("round-neck") ||
    n.includes("round neck") ||
    n.includes("rn ") ||
    cols.some((c) => c.includes("round-neck"))
  ) {
    return "Customized Round Neck";
  }
  if (s.includes("jacket") || n.includes("jacket") || cols.some((c) => c.includes("jacket"))) {
    return "Customized Jackets";
  }
  return "Customized Tees";
}

const LIGHT_HEXES = new Set(["#F1F2F4", "#BFD8F0", "#E3B341", "#98D7C2", "#F4A7C3", "#C8A2C8"]);

/**
 * Resolves the exact sizes and chest measurements based on the official size chart images:
 * - Hoodies (hoodie-size-chart.webp): S (40"), M (42"), L (44"), XL (46"), 2XL (48")
 * - Men's Polo & Tees (mens-polo-size-chart.webp): S (38"), M (40"), L (42"), XL (44"), 2XL (46"), 3XL (48")
 * - Women's Polo & Tees (womens-polo-size-chart.webp): S (36"), M (38"), L (40"), XL (42"), 2XL (44"), 3XL (46")
 * - Kids: 2-3Y, 4-5Y, 6-7Y, 8-9Y, 10-11Y, 12-13Y
 */
export function getProductSizeConfig(product: Product): {
  sizes: string[];
  sizeGuide: Record<string, string>;
} {
  const s = (product.slug || "").toLowerCase();
  const n = (product.name || "").toLowerCase();

  // Kids products
  if (s.includes("kid") || n.includes("kid")) {
    const kidsSizes =
      product.sizes && product.sizes.length > 0 && product.sizes[0].includes("Y")
        ? product.sizes
        : ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"];
    return {
      sizes: kidsSizes,
      sizeGuide: {},
    };
  }

  // Hoodies (based on hoodie-size-chart.webp: S 40", M 42", L 44", XL 46", 2XL 48")
  if (s.includes("hoodie") || n.includes("hoodie")) {
    return {
      sizes: ["S", "M", "L", "XL", "2XL"],
      sizeGuide: {
        S: '40"',
        M: '42"',
        L: '44"',
        XL: '46"',
        "2XL": '48"',
        XXL: '48"',
      },
    };
  }

  // Women's apparel (based on womens-polo-size-chart.webp: S 36", M 38", L 40", XL 42", 2XL 44", 3XL 46")
  if (s.includes("women") || n.includes("women")) {
    return {
      sizes: ["S", "M", "L", "XL", "2XL", "3XL"],
      sizeGuide: {
        S: '36"',
        M: '38"',
        L: '40"',
        XL: '42"',
        "2XL": '44"',
        XXL: '44"',
        "3XL": '46"',
      },
    };
  }

  // Men's / Adult Polo, Round Neck, Oversize (based on mens-polo-size-chart.webp: S 38", M 40", L 42", XL 44", 2XL 46", 3XL 48", 4XL 50")
  const has4XL = Array.isArray(product.sizes) && product.sizes.includes("4XL");
  return {
    sizes: has4XL ? product.sizes : ["S", "M", "L", "XL", "2XL", "3XL"],
    sizeGuide: {
      S: '38"',
      M: '40"',
      L: '42"',
      XL: '44"',
      "2XL": '46"',
      XXL: '46"',
      "3XL": '48"',
      "4XL": '50"',
    },
  };
}


export interface QuantityPriceTier {
  minQty: number;
  maxQty: number | null;
  label: string;
  offPct: number;
  tag: string;
}

export const PRICE_TIERS: QuantityPriceTier[] = [
  { minQty: 2, maxQty: 2, label: "2 pcs", offPct: 0, tag: "Base" },
  { minQty: 3, maxQty: 5, label: "3–5 pcs", offPct: 12, tag: "12% less" },
  { minQty: 6, maxQty: 10, label: "6–10 pcs", offPct: 24, tag: "24% less" },
  { minQty: 11, maxQty: 14, label: "11–14 pcs", offPct: 27, tag: "27% less" },
  { minQty: 15, maxQty: 19, label: "15–19 pcs", offPct: 28, tag: "28% less" },
  { minQty: 20, maxQty: 29, label: "20–29 pcs", offPct: 32, tag: "32% less" },
  { minQty: 30, maxQty: 49, label: "30–49 pcs", offPct: 35, tag: "35% less" },
  { minQty: 50, maxQty: 75, label: "50–75 pcs", offPct: 39, tag: "39% less" },
  { minQty: 76, maxQty: 100, label: "76–100 pcs", offPct: 43, tag: "43% less" },
];

export function ProductConfigurator({
  product,
}: {
  product: Product;
  initialReviews?: Review[];
}) {
  const deliveredOrdersCount = product.ordersDelivered ?? 850;
  const { user, token, ready: authReady } = useAuth();
  const { isVisible: isSectionVisible, getConfig: getSettingConfig } = useWebsiteSettings();
  const router = useRouter();
  const pathname = usePathname();
  const { sizes: productSizes, sizeGuide: sizeGuideMap } = useMemo(
    () => getProductSizeConfig(product),
    [product]
  );
  const [colorIdx, setColorIdx] = useState(0);
  const [addMoreColours, setAddMoreColours] = useState(false);
  const [selectedColorIndices, setSelectedColorIndices] = useState<number[]>([0]);
  const [multiColourNotice, setMultiColourNotice] = useState<string | null>(null);
  const fallbackColor = useMemo(
    () => product.colors.find((c) => Boolean(c.image)) ?? product.colors[0],
    [product.colors]
  );
  const color = product.colors[colorIdx] ?? fallbackColor;
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [brandDesignerOpen, setBrandDesignerOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const scrollBeforeStudioRef = useRef<number>(0);

  // User-isolated custom design storage key
  const preAuthStorageKey = `teeszone_preauth_ctx_${product.slug}`;
  const customDesignStorageKey = user?.id
    ? `teeszone_custom_design_u_${user.id}_${product.slug}`
    : `teeszone_custom_design_guest_${product.slug}`;

  const [draftUuid, setDraftUuid] = useState<string>(() =>
    typeof window !== "undefined" ? getOrCreateProductDraftUuid(product.slug) : ""
  );
  const [savedCustomDesign, setSavedCustomDesign] = useState<CustomDesignResult | null>(null);
  const [inProgressDraft, setInProgressDraft] = useState<StudioDraftSnapshot | null>(null);
  const [restoredVersion, setRestoredVersion] = useState<number>(0);
  const [restoredBanner, setRestoredBanner] = useState<boolean>(false);
  const [isRedirectingAuth, setIsRedirectingAuth] = useState<boolean>(false);

  const [flyingParticles, setFlyingParticles] = useState<
    Array<{ id: number; startX: number; startY: number; dx: number; dy: number }>
  >([]);
  const [pulsingColor, setPulsingColor] = useState<string | null>(null);
  // size split per color: color -> size -> qty
  const [qty, setQty] = useState<Record<string, Record<string, number>>>({});
  const [printText, setPrintText] = useState("");
  const [logoName, setLogoName] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [embroideryRule, setEmbroideryRule] = useState<{ enabled: boolean; threshold: number }>({
    enabled: true,
    threshold: 100,
  });

  const redirectToLoginWithContext = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(
        preAuthStorageKey,
        JSON.stringify({
          productId: product.id,
          productSlug: product.slug,
          colorIdx,
          addMoreColours,
          selectedColorIndices,
          qty,
          scrollY: window.scrollY,
        })
      );
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.set("customize", "1");
    url.searchParams.delete("studio");
    const returnUrl = url.pathname + url.search + url.hash;
    router.push(`/login?next=${encodeURIComponent(returnUrl)}`);
  }, [
    addMoreColours,
    colorIdx,
    preAuthStorageKey,
    product.id,
    product.slug,
    qty,
    router,
    selectedColorIndices,
  ]);

  // Restore saved pre-auth colour & quantity context after returning from login
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = sessionStorage.getItem(preAuthStorageKey);
        if (!raw) return;
        const ctx = JSON.parse(raw) as {
          colorIdx?: number;
          addMoreColours?: boolean;
          selectedColorIndices?: number[];
          qty?: Record<string, Record<string, number>>;
        };
        if (
          typeof ctx.colorIdx === "number" &&
          ctx.colorIdx >= 0 &&
          ctx.colorIdx < product.colors.length
        ) {
          setColorIdx(ctx.colorIdx);
        }
        if (typeof ctx.addMoreColours === "boolean") {
          setAddMoreColours(ctx.addMoreColours);
        }
        if (Array.isArray(ctx.selectedColorIndices) && ctx.selectedColorIndices.length > 0) {
          const valid = ctx.selectedColorIndices.filter(
            (i) => typeof i === "number" && i >= 0 && i < product.colors.length
          );
          if (valid.length > 0) setSelectedColorIndices(valid);
        }
        if (ctx.qty && typeof ctx.qty === "object" && Object.keys(ctx.qty).length > 0) {
          setQty(ctx.qty);
        }
        sessionStorage.removeItem(preAuthStorageKey);
      } catch {}
    });
    return () => {
      active = false;
    };
  }, [preAuthStorageKey, product.colors.length]);

  // Enforce authentication before opening customization studio or crop interface
  useEffect(() => {
    if (typeof window === "undefined" || !authReady) return;

    const checkUrlForStudio = () => {
      const params = new URLSearchParams(window.location.search);
      const isCustomize = params.get("customize") === "1" || params.get("studio") === "1";
      if (isCustomize && !user) {
        redirectToLoginWithContext();
        return;
      }
      setStudioOpen((prev) => (prev !== isCustomize ? isCustomize : prev));
    };

    checkUrlForStudio();

    const handlePopState = () => {
      checkUrlForStudio();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [authReady, redirectToLoginWithContext, user]);

  const handleOpenStudio = useCallback(() => {
    if (!authReady) return;
    if (!user) {
      redirectToLoginWithContext();
      return;
    }
    if (typeof window !== "undefined") {
      scrollBeforeStudioRef.current = window.scrollY;
    }
    setStudioOpen(true);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("customize", "1");
      window.history.pushState(null, "", url.toString());
    }
  }, [authReady, redirectToLoginWithContext, user]);

  const [selectedTierRange, setSelectedTierRange] = useState<string | null>(null);

  const openModalForTier = useCallback((tierRange: string) => {
    setSelectedTierRange(tierRange);
    setCustomizerOpen(true);
  }, []);

  const handleCloseStudio = useCallback(() => {
    setStudioOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("customize");
      url.searchParams.delete("studio");
      window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
      const savedScrollY = scrollBeforeStudioRef.current;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY, behavior: "instant" as ScrollBehavior });
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchPublicTippingConfig(product.slug)
      .then((meta) => {
        if (!active || !meta) return;
        const pc = meta.productConfig;
        const g = meta.global;
        const enabled = (g?.embroidery_enabled ?? true) && (pc?.logo_config?.embroidery_enabled ?? true);
        const threshold =
          pc?.embroidery_min_qty_override !== null && pc?.embroidery_min_qty_override !== undefined
            ? Number(pc.embroidery_min_qty_override)
            : Number(g?.embroidery_min_qty ?? 100);
        setEmbroideryRule({ enabled, threshold });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [product.slug]);

  // Restore saved customization draft (guest or authenticated) across page reloads & auth redirects
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const urlParams = new URLSearchParams(window.location.search);
    const urlDraftUuid = urlParams.get("draft");

    const restore = async () => {
      // 1. Try unified backend + IndexedDB draft restoration
      const restoredDraft = await loadRestorableDraft(
        product.slug,
        token,
        user?.id || null,
        urlDraftUuid
      );

      if (cancelled) return;

      if (restoredDraft) {
        setDraftUuid(restoredDraft.draftUuid);

        if (restoredDraft.colorName) {
          const matchedColorIdx = product.colors.findIndex(
            (c) => c.name.toLowerCase() === restoredDraft.colorName.toLowerCase()
          );
          if (matchedColorIdx !== -1) {
            setColorIdx(matchedColorIdx);
          } else if (
            typeof restoredDraft.colorIdx === "number" &&
            restoredDraft.colorIdx >= 0 &&
            restoredDraft.colorIdx < product.colors.length
          ) {
            setColorIdx(restoredDraft.colorIdx);
          }
        }

        if (
          restoredDraft.selectedSizesQty &&
          Object.keys(restoredDraft.selectedSizesQty).length > 0
        ) {
          setQty(restoredDraft.selectedSizesQty);
        }
        if (Array.isArray(restoredDraft.selectedColors) && restoredDraft.selectedColors.length > 0) {
          const matchedIndices = restoredDraft.selectedColors
            .map((sc) =>
              product.colors.findIndex(
                (c) => c.name.toLowerCase() === String(sc.colorName || "").toLowerCase()
              )
            )
            .filter((idx) => idx !== -1);
          if (matchedIndices.length > 1) {
            setAddMoreColours(true);
            setSelectedColorIndices(Array.from(new Set(matchedIndices)));
          } else if (matchedIndices.length === 1) {
            setSelectedColorIndices(matchedIndices);
          }
        }

        if (restoredDraft.printText) setPrintText(restoredDraft.printText);
        if (restoredDraft.logoName || restoredDraft.originalLogoName) {
          setLogoName(restoredDraft.logoName || restoredDraft.originalLogoName || null);
        }
        if (restoredDraft.logoPreview || restoredDraft.croppedLogoUrl || restoredDraft.originalLogoUrl) {
          setLogoPreview(
            restoredDraft.logoPreview ||
              restoredDraft.croppedLogoUrl ||
              restoredDraft.originalLogoUrl ||
              null
          );
        }

        const customResult = draftToCustomDesignResult(restoredDraft);
        if (customResult) {
          setSavedCustomDesign(customResult);
          setRestoredVersion((v) => v + 1);
          if (urlDraftUuid || restoredDraft.pendingAction) {
            setRestoredBanner(true);
            setTimeout(() => setRestoredBanner(false), 6000);
          }
        } else if (restoredDraft.originalLogoUrl || restoredDraft.companyName || restoredDraft.customText) {
          setInProgressDraft({
            studioStep: restoredDraft.studioStep || (restoredDraft.originalLogoUrl ? "crop" : "upload"),
            rawUploadedLogo: restoredDraft.originalLogoUrl || null,
            uploadedLogoName: restoredDraft.originalLogoName || restoredDraft.logoName || "",
            bgRemovedLogoUrl: restoredDraft.bgRemovedLogoUrl || null,
            logoColorHex: restoredDraft.logoColorHex || null,
            croppedLogoUrl: restoredDraft.croppedLogoUrl || null,
            cropArea: restoredDraft.cropArea || { x: 5, y: 5, width: 90, height: 90 },
            cropDimensions: restoredDraft.cropDimensions || null,
            autoRemoveBgInCrop: restoredDraft.autoRemoveBg ?? false,
            companyNameInput: restoredDraft.companyName || "",
            additionalTextInput: restoredDraft.customText || "",
            colorName: restoredDraft.colorName || color.name,
            colorHex: restoredDraft.colorHex || color.hex,
            activeSide: restoredDraft.activeSide || "front",
            frontPreset: restoredDraft.frontPositionPreset || "Left Chest",
            backPreset: restoredDraft.backPositionPreset || "Upper Back",
            printType: restoredDraft.printType || "Printing",
            frontElements: restoredDraft.frontElements || [],
            backElements: restoredDraft.backElements || [],
            leftElements: restoredDraft.leftElements || [],
            rightElements: restoredDraft.rightElements || [],
          });
          setRestoredVersion((v) => v + 1);
        }
        return;
      } else if (urlDraftUuid) {
        setDraftUuid(urlDraftUuid);
      }

      // 2. Fallback to legacy localStorage keys (guest or user-specific)
      try {
        const raw =
          localStorage.getItem(customDesignStorageKey) ||
          localStorage.getItem(`teeszone_custom_design_guest_${product.slug}`);
        if (raw) {
          const parsed = JSON.parse(raw) as CustomDesignResult;
          if (parsed && parsed.isCompleted !== false && parsed.frontPreviewUrl) {
            setSavedCustomDesign(parsed);
            return;
          }
        }
      } catch {}

      // 3. Fallback to legacy /custom-designs endpoint when authenticated
      if (token) {
        const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4010/api";
        fetch(`${backendUrl}/custom-designs/${product.slug}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((res) => res.json())
          .then((json) => {
            if (cancelled) return;
            const design = json?.data?.design;
            if (design && design.frontPreviewUrl) {
              const restored: CustomDesignResult = design.customizationData || {
                draftUuid: design.draftUuid || undefined,
                productId: design.productId || product.id,
                productSlug: design.productSlug || product.slug,
                productName: design.productName || product.name,
                colorName: design.colorName || "Black",
                colorHex: design.colorHex || "#1E1E1E",
                garmentImageFront: design.garmentImageFront || "",
                garmentImageBack: design.garmentImageBack || "",
                frontPreviewUrl: design.frontPreviewUrl,
                backPreviewUrl: design.backPreviewUrl || design.frontPreviewUrl,
                frontLogoUrl: design.frontLogoUrl || design.logoUrl,
                backLogoUrl: design.backLogoUrl,
                originalLogoUrl: design.originalLogoUrl || null,
                croppedLogoUrl: design.croppedLogoUrl || null,
                companyName: design.companyName || "",
                frontPositionPreset: design.frontPositionPreset || "Left Chest",
                backPositionPreset: design.backPositionPreset || "Upper Back",
                printType: design.printType || "Printing",
                frontElements: design.frontElements || [],
                backElements: design.backElements || [],
              };
              setSavedCustomDesign(restored);
            } else {
              setSavedCustomDesign(null);
            }
          })
          .catch(() => {
            if (!cancelled) setSavedCustomDesign(null);
          });
      } else {
        setSavedCustomDesign(null);
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [customDesignStorageKey, product.slug, token, user?.id, product.id, product.name, product.colors, color.name, color.hex]);

  const clearCustomDesign = useCallback(() => {
    const previousDraftUuid = savedCustomDesign?.draftUuid || draftUuid;
    setSavedCustomDesign(null);
    setInProgressDraft(null);
    setLogoPreview(null);
    setLogoName(null);
    setRestoredBanner(false);
    const nextUuid = generateDraftUuid();
    setDraftUuid(nextUuid);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(customDesignStorageKey);
        localStorage.removeItem(`teeszone_custom_design_guest_${product.slug}`);
      } catch {}
    }
    void clearCustomizationDraftStorage(product.slug, previousDraftUuid, token);
    if (token) {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4010/api";
      fetch(`${backendUrl}/custom-designs/${product.slug}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [customDesignStorageKey, draftUuid, product.slug, savedCustomDesign?.draftUuid, token]);
  const [justAdded, setJustAdded] = useState(false);
  const [isDownloadingMockup, setIsDownloadingMockup] = useState(false);
  const [downloadSuccessToast, setDownloadSuccessToast] = useState(false);

  const handleDownloadMockup = async () => {
    setIsDownloadingMockup(true);
    try {
      const isAerosoft = product.slug === "aerosoft-polo-200";
      const fallback3D = isAerosoft
        ? getPolo3DModel(color.name, color.hex)
        : {
            front: color.image,
            back: color.backImage || color.image,
            left: color.leftImage,
            right: color.rightImage,
          };
      const frontSrc = savedCustomDesign?.frontPreviewUrl || fallback3D.front;
      const backSrc = savedCustomDesign?.backPreviewUrl || fallback3D.back;
      const hasLeftCustom = Boolean(savedCustomDesign?.leftPreviewUrl);
      const hasRightCustom = Boolean(savedCustomDesign?.rightPreviewUrl);
      const allLogoPrintTypes = savedCustomDesign
        ? Array.from(
            new Set(
              [
                ...(savedCustomDesign.frontElements || []),
                ...(savedCustomDesign.backElements || []),
                ...(savedCustomDesign.leftElements || []),
                ...(savedCustomDesign.rightElements || []),
              ]
                .filter((el) => el.type === "logo")
                .map((el) => el.printType || savedCustomDesign.printType || "Printing")
            )
          )
        : [];

      const generated = await generateAndDownloadBrandedMockup({
        productName: product.name,
        frontImageUrl: frontSrc,
        backImageUrl: backSrc,
        leftImageUrl: hasLeftCustom ? savedCustomDesign!.leftPreviewUrl : null,
        rightImageUrl: hasRightCustom ? savedCustomDesign!.rightPreviewUrl : null,
        colorName: savedCustomDesign?.colorName || color.name,
        companyName: savedCustomDesign?.companyName,
        printSummary:
          allLogoPrintTypes.length > 0 ? `Logo: ${allLogoPrintTypes.join(" & ")}` : undefined,
      });

      if (token) {
        const activeUuid =
          savedCustomDesign?.draftUuid || draftUuid || getOrCreateProductDraftUuid(product.slug);
        await mockupsApi.recordDownload(token, activeUuid, {
          mockupDataUrl: generated.dataUrl,
          viewType: "combined",
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          colorName: savedCustomDesign?.colorName || color.name,
          colorHex: savedCustomDesign?.colorHex || color.hex,
          frontPreviewUrl: frontSrc,
          backPreviewUrl: backSrc,
          leftPreviewUrl: hasLeftCustom ? savedCustomDesign!.leftPreviewUrl : null,
          rightPreviewUrl: hasRightCustom ? savedCustomDesign!.rightPreviewUrl : null,
          customizationData: savedCustomDesign || undefined,
        });
      }

      setDownloadSuccessToast(true);
      setTimeout(() => setDownloadSuccessToast(false), 5000);
    } catch {
      notify.error("We couldn't generate your mockup right now. Please try again.");
    } finally {
      setIsDownloadingMockup(false);
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const reviewsRef = useRef<HTMLDivElement>(null);

  // Continuous auto-scroll loop for reviews with pause on hover/touch
  useEffect(() => {
    const el = reviewsRef.current;
    if (!el) return;

    let animId: number;
    let isPaused = false;

    const onEnter = () => {
      isPaused = true;
    };
    const onLeave = () => {
      isPaused = false;
    };

    el.addEventListener("mouseenter", onEnter);
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("touchstart", onEnter, { passive: true });
    el.addEventListener("touchend", onLeave, { passive: true });

    const scrollSpeed = 0.75;
    const step = () => {
      if (!isPaused && el) {
        if (el.scrollLeft >= el.scrollWidth / 2) {
          el.scrollLeft = 0;
        } else {
          el.scrollLeft += scrollSpeed;
        }
      }
      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animId);
      el.removeEventListener("mouseenter", onEnter);
      el.removeEventListener("mouseleave", onLeave);
      el.removeEventListener("touchstart", onEnter);
      el.removeEventListener("touchend", onLeave);
    };
  }, []);
  const { addItems } = useCart();
  const { has: hasWishlist, toggle: toggleWishlist } = useWishlist();
  const saved = hasWishlist(product.slug);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [isGalleryHovered, setIsGalleryHovered] = useState(false);
  const thumbnailItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Compute all available product gallery images (never mix unfinished or customized mockups into left gallery)
  const displayImages = useMemo(() => {
    const imgSource = color?.image ? color : fallbackColor;
    const angles = [
      imgSource?.image,
      imgSource?.backImage,
      imgSource?.leftImage,
      imgSource?.rightImage,
      imgSource?.chestImage,
      imgSource?.detailImage,
      imgSource?.image4,
      imgSource?.image5,
    ].filter((img): img is string => typeof img === "string" && img.trim().length > 0);

    const uniqueAngles = Array.from(new Set(angles));
    if (uniqueAngles.length > 1) {
      return uniqueAngles;
    }
    // Fallback if current color has single angle: cycle other color images
    if (product.colors.length > 1) {
      const colorImgs = product.colors.map((c) => c.image).filter(Boolean);
      const uniqueColorImgs = Array.from(new Set(colorImgs));
      if (uniqueColorImgs.length > 1) {
        return uniqueColorImgs;
      }
    }
    return uniqueAngles.length > 0 ? uniqueAngles : [imgSource?.image || "/products/polo-black.svg"];
  }, [color, fallbackColor, product.colors]);

  // 3-second auto-scroll interval (pauses when user hovers gallery)
  useEffect(() => {
    if (displayImages.length <= 1 || isGalleryHovered) return;

    const timer = setInterval(() => {
      setActiveImageIdx((prev) => (prev + 1) % displayImages.length);
    }, 3000);

    return () => clearInterval(timer);
  }, [displayImages.length, isGalleryHovered]);

  // Keep active thumbnail scrolled into view within its thumbnail container only (never scroll the window)
  useEffect(() => {
    const el = thumbnailItemRefs.current[activeImageIdx];
    const container = el?.parentElement;
    if (el && container) {
      const top = el.offsetTop - container.offsetHeight / 2 + el.offsetHeight / 2;
      container.scrollTo({ top, behavior: "smooth" });
    }
  }, [activeImageIdx]);

  const colorTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const [colorName, sizes] of Object.entries(qty)) {
      const sum = Object.values(sizes).reduce((a, b) => a + b, 0);
      if (sum > 0) totals[colorName] = sum;
    }
    return totals;
  }, [qty]);

  // Total allocated quantity across all colors and sizes
  const totalQty = useMemo(
    () => Object.values(colorTotals).reduce((a, b) => a + b, 0),
    [colorTotals],
  );

  const [sizeError, setSizeError] = useState<string | null>(null);
  const [customizationError, setCustomizationError] = useState<string | null>(null);
  const [sizePricingRule, setSizePricingRule] = useState<SizePricingRule>(
    DEFAULT_SIZE_PRICING_RULE
  );

  useEffect(() => {
    let active = true;
    fetchPublicSizePricingRule().then((rule) => {
      if (active) setSizePricingRule(rule);
    });
    return () => {
      active = false;
    };
  }, []);

  // 4-Tier Pricing Structure derived dynamically from admin-managed product pricing
  const pricingTiers = useMemo(
    () => resolveProductPricingTiers(product),
    [product]
  );

  const activeTier = useMemo(() => {
    if (totalQty >= 5) {
      return resolveUnitPriceAndTier(product, totalQty);
    }
    if (selectedTierRange) {
      const matched = pricingTiers.find((t) => t.range === selectedTierRange);
      if (matched) return matched;
    }
    return pricingTiers[0];
  }, [pricingTiers, product, selectedTierRange, totalQty]);

  const activeUnitPrice = activeTier.pricePerPc;

  const sizeTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of productSizes) totals[s] = 0;
    for (const sMap of Object.values(qty)) {
      for (const s of productSizes) {
        totals[s] = (totals[s] ?? 0) + (Number(sMap?.[s]) || 0);
      }
    }
    return totals;
  }, [productSizes, qty]);

  const extraSizeSummary = useMemo(() => {
    let extra2xlQty = 0;
    let extra3xlQty = 0;
    let extra2xlCharge = 0;
    let extra3xlCharge = 0;
    let extraSizeCharge = 0;

    for (const [sizeName, count] of Object.entries(sizeTotals)) {
      const q = Number(count) || 0;
      if (q <= 0) continue;
      const unitExtra = resolveExtraSizeUnitCharge(sizeName, sizePricingRule);
      if (unitExtra <= 0) continue;
      const norm = sizeName.trim().toUpperCase();
      const totalForSize = unitExtra * q;
      extraSizeCharge += totalForSize;
      if (norm === "2XL" || norm === "XXL") {
        extra2xlQty += q;
        extra2xlCharge += totalForSize;
      } else if (norm === "3XL") {
        extra3xlQty += q;
        extra3xlCharge += totalForSize;
      }
    }

    const baseSubtotal = activeUnitPrice * totalQty;
    const finalOrderAmount = baseSubtotal + extraSizeCharge;

    return {
      extra2xlQty,
      extra3xlQty,
      extra2xlCharge,
      extra3xlCharge,
      extraSizeCharge,
      baseSubtotal,
      finalOrderAmount,
    };
  }, [activeUnitPrice, sizePricingRule, sizeTotals, totalQty]);

  const selectedColorsSummary = useMemo(() => {
    const indices = addMoreColours ? selectedColorIndices : [colorIdx];
    return indices.map((idx) => {
      const c = product.colors[idx] ?? fallbackColor;
      const qtyBySize = qty[c.name] ?? {};
      const cTotal = Object.values(qtyBySize).reduce((a, b) => a + (Number(b) || 0), 0);
      return {
        colorName: c.name,
        colorHex: c.hex,
        qtyBySize,
        totalQty: cTotal,
      };
    });
  }, [addMoreColours, colorIdx, fallbackColor, product.colors, qty, selectedColorIndices]);

  const syncEmbroideryWithQty = useCallback(
    (nextQtyMap: Record<string, Record<string, number>>) => {
      let nextTotal = 0;
      for (const sMap of Object.values(nextQtyMap)) {
        for (const n of Object.values(sMap)) nextTotal += Number(n) || 0;
      }
      if (embroideryRule.enabled && nextTotal >= embroideryRule.threshold) return;

      const hasEmb = (arr?: { type: string; printType?: string }[]) =>
        Boolean(arr?.some((el) => el.type === "logo" && el.printType === "Embroidery"));
      const stripEmb = <T extends { type: string; printType?: string }>(arr?: T[]) =>
        arr?.map((el) =>
          el.type === "logo" && el.printType === "Embroidery"
            ? { ...el, printType: "Printing" as const }
            : el
        );
      if (
        savedCustomDesign &&
        (savedCustomDesign.printType === "Embroidery" ||
          hasEmb(savedCustomDesign.frontElements) ||
          hasEmb(savedCustomDesign.backElements) ||
          hasEmb(savedCustomDesign.leftElements) ||
          hasEmb(savedCustomDesign.rightElements))
      ) {
        setSavedCustomDesign({
          ...savedCustomDesign,
          printType:
            savedCustomDesign.printType === "Embroidery" ? "Printing" : savedCustomDesign.printType,
          frontElements: stripEmb(savedCustomDesign.frontElements) || [],
          backElements: stripEmb(savedCustomDesign.backElements) || [],
          leftElements: stripEmb(savedCustomDesign.leftElements),
          rightElements: stripEmb(savedCustomDesign.rightElements),
        });
      }
      if (
        inProgressDraft &&
        (inProgressDraft.printType === "Embroidery" ||
          hasEmb(inProgressDraft.frontElements) ||
          hasEmb(inProgressDraft.backElements) ||
          hasEmb(inProgressDraft.leftElements) ||
          hasEmb(inProgressDraft.rightElements))
      ) {
        setInProgressDraft({
          ...inProgressDraft,
          printType:
            inProgressDraft.printType === "Embroidery" ? "Printing" : inProgressDraft.printType,
          frontElements: stripEmb(inProgressDraft.frontElements) || [],
          backElements: stripEmb(inProgressDraft.backElements) || [],
          leftElements: stripEmb(inProgressDraft.leftElements),
          rightElements: stripEmb(inProgressDraft.rightElements),
        });
      }
    },
    [embroideryRule.enabled, embroideryRule.threshold, inProgressDraft, savedCustomDesign]
  );

  const setSizeQty = (size: string, value: number, targetColorName = color.name) => {
    if (sizeError) setSizeError(null);
    const sanitized = Math.max(0, Math.min(9999, value));
    const nextQtyMap = {
      ...qty,
      [targetColorName]: {
        ...(qty[targetColorName] ?? {}),
        [size]: sanitized,
      },
    };
    setQty(nextQtyMap);
    syncEmbroideryWithQty(nextQtyMap);
  };

  const triggerSwatchPulse = (colorName: string) => {
    setPulsingColor(colorName);
    setTimeout(() => {
      setPulsingColor((curr) => (curr === colorName ? null : curr));
    }, 450);
  };

  const handleIncreaseQty = (
    s: string,
    currentValue: number,
    e: React.MouseEvent<HTMLButtonElement>,
    targetColorName = color.name,
  ) => {
    setSizeQty(s, currentValue + 1, targetColorName);

    const safeColorId = `color-swatch-${targetColorName.replace(/\s+/g, "-")}`;
    const targetEl = document.getElementById(safeColorId);
    if (targetEl) {
      const targetRect = targetEl.getBoundingClientRect();
      const btnRect = e.currentTarget.getBoundingClientRect();
      const startX = btnRect.left + btnRect.width / 2;
      const startY = btnRect.top + btnRect.height / 2;
      const dx = targetRect.left + targetRect.width / 2 - startX;
      const dy = targetRect.top + targetRect.height / 2 - startY;

      const particleId = Date.now() + Math.random();
      setFlyingParticles((prev) => [
        ...prev,
        { id: particleId, startX, startY, dx, dy },
      ]);

      setTimeout(() => {
        triggerSwatchPulse(targetColorName);
        setFlyingParticles((prev) => prev.filter((p) => p.id !== particleId));
      }, 500);
    } else {
      triggerSwatchPulse(targetColorName);
    }
  };

  const handleSwatchClick = (idx: number) => {
    const clickedColor = product.colors[idx];
    if (!clickedColor) return;

    if (!addMoreColours) {
      setColorIdx(idx);
      setSelectedColorIndices([idx]);
      setActiveImageIdx(0);
      // Single-colour mode: keep only one active colour in qty map (carry existing sizes if switching single colour before any multi-select)
      setQty((prev) => {
        const existingTarget = prev[clickedColor.name];
        const prevActive = product.colors[colorIdx]?.name;
        const carry =
          existingTarget || (prevActive && prev[prevActive] ? prev[prevActive] : undefined);
        return carry ? { [clickedColor.name]: carry } : {};
      });
      return;
    }

    // Multi-colour mode
    const isAlreadySelected = selectedColorIndices.includes(idx);
    if (isAlreadySelected) {
      if (selectedColorIndices.length === 1) {
        // Keep at least one colour selected
        setColorIdx(idx);
        setActiveImageIdx(0);
        return;
      }
      const remaining = selectedColorIndices.filter((i) => i !== idx);
      setSelectedColorIndices(remaining);
      if (colorIdx === idx) {
        setColorIdx(remaining[0]);
        setActiveImageIdx(0);
      }
      setQty((prev) => {
        const next = { ...prev };
        delete next[clickedColor.name];
        syncEmbroideryWithQty(next);
        return next;
      });
    } else {
      setSelectedColorIndices((prev) => [...prev, idx]);
      setColorIdx(idx);
      setActiveImageIdx(0);
    }
  };

  const handleToggleAddMoreColours = () => {
    if (!addMoreColours) {
      setAddMoreColours(true);
      setSelectedColorIndices((prev) =>
        prev.includes(colorIdx) ? prev : [colorIdx, ...prev]
      );
      setMultiColourNotice("You can now select multiple T-shirt colours.");
      setTimeout(() => {
        setMultiColourNotice((curr) =>
          curr === "You can now select multiple T-shirt colours." ? null : curr
        );
      }, 4500);
    } else {
      const keepIdx = selectedColorIndices.includes(colorIdx)
        ? colorIdx
        : selectedColorIndices[0] ?? 0;
      const keepColor = product.colors[keepIdx] ?? fallbackColor;
      setAddMoreColours(false);
      setColorIdx(keepIdx);
      setSelectedColorIndices([keepIdx]);
      setMultiColourNotice(null);
      setQty((prev) => {
        const keptSizes = prev[keepColor.name];
        const next = keptSizes ? { [keepColor.name]: keptSizes } : {};
        syncEmbroideryWithQty(next);
        return next;
      });
    }
  };

  const onLogoChange = (file: File | undefined) => {
    if (!file) return;
    setCustomizationError(null);
    setLogoName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setLogoPreview(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearLogo = () => {
    setLogoName(null);
    setLogoPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const buildAllocatedFivePcs = useCallback((): Record<string, Record<string, number>> => {
    const currentSizes = productSizes.length > 0 ? productSizes : ["S", "M", "L", "XL", "2XL"];
    const newSizesQty: Record<string, number> = {};
    const count = 5;
    const base = Math.floor(count / currentSizes.length);
    let rem = count % currentSizes.length;
    currentSizes.forEach((s) => {
      let allocated = base;
      if (rem > 0) {
        allocated += 1;
        rem -= 1;
      }
      newSizesQty[s] = allocated;
    });
    return {
      ...qty,
      [color.name]: newSizesQty,
    };
  }, [color, productSizes, qty]);

  const buildDraftPayload = useCallback(
    (
      overrideStatus?: PersistedCustomizationDraft["status"],
      pendingAction: "buy_now" | "add_to_cart" | null = null,
      overrideQty?: Record<string, Record<string, number>>
    ) => {
      const activeUuid = savedCustomDesign?.draftUuid || draftUuid || getOrCreateProductDraftUuid(product.slug);
      return {
        draftUuid: activeUuid,
        userId: user?.id || null,
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        productVariantId: color.name,
        colorIdx,
        colorName: savedCustomDesign?.colorName || inProgressDraft?.colorName || color.name,
        colorHex: savedCustomDesign?.colorHex || inProgressDraft?.colorHex || color.hex,
        selectedColors: selectedColorsSummary,
        selectedSizesQty: overrideQty || qty,
        printText,
        logoName: logoName || savedCustomDesign?.originalLogoName || inProgressDraft?.uploadedLogoName || null,
        logoPreview,
        originalLogoUrl:
          savedCustomDesign?.originalLogoUrl ||
          inProgressDraft?.rawUploadedLogo ||
          logoPreview ||
          null,
        originalLogoName:
          savedCustomDesign?.originalLogoName ||
          inProgressDraft?.uploadedLogoName ||
          logoName ||
          null,
        bgRemovedLogoUrl:
          savedCustomDesign?.bgRemovedLogoUrl ||
          inProgressDraft?.bgRemovedLogoUrl ||
          null,
        logoColorHex:
          savedCustomDesign?.logoColorHex ??
          inProgressDraft?.logoColorHex ??
          null,
        selectedColorId:
          savedCustomDesign?.selectedColorId ??
          inProgressDraft?.selectedColorId ??
          null,
        logoAssetId:
          savedCustomDesign?.logoAssetId ??
          inProgressDraft?.logoAssetId ??
          null,
        logoAssetSecret:
          savedCustomDesign?.logoAssetSecret ??
          inProgressDraft?.logoAssetSecret ??
          null,
        croppedLogoUrl:
          savedCustomDesign?.croppedLogoUrl ||
          savedCustomDesign?.frontLogoUrl ||
          inProgressDraft?.croppedLogoUrl ||
          null,
        cropArea: savedCustomDesign?.cropArea || inProgressDraft?.cropArea || null,
        cropDimensions:
          savedCustomDesign?.cropDimensions || inProgressDraft?.cropDimensions || null,
        autoRemoveBg:
          savedCustomDesign?.autoRemoveBg ?? inProgressDraft?.autoRemoveBgInCrop ?? false,
        companyName:
          savedCustomDesign?.companyName || inProgressDraft?.companyNameInput || "",
        customText:
          savedCustomDesign?.customText || inProgressDraft?.additionalTextInput || printText || "",
        frontPositionPreset:
          savedCustomDesign?.frontPositionPreset ||
          inProgressDraft?.frontPreset ||
          "Left Chest",
        backPositionPreset:
          savedCustomDesign?.backPositionPreset ||
          inProgressDraft?.backPreset ||
          "Upper Back",
        printType:
          savedCustomDesign?.printType || inProgressDraft?.printType || "Printing",
        activeSide:
          savedCustomDesign?.activeSide || inProgressDraft?.activeSide || "front",
        frontElements:
          savedCustomDesign?.frontElements || inProgressDraft?.frontElements || [],
        backElements:
          savedCustomDesign?.backElements || inProgressDraft?.backElements || [],
        leftElements:
          savedCustomDesign?.leftElements || inProgressDraft?.leftElements || [],
        rightElements:
          savedCustomDesign?.rightElements || inProgressDraft?.rightElements || [],
        tipping: savedCustomDesign?.tipping ?? inProgressDraft?.tipping ?? null,
        tippingGeometry:
          savedCustomDesign?.tippingGeometry ?? inProgressDraft?.tippingGeometry ?? null,
        frontPreviewUrl: savedCustomDesign?.frontPreviewUrl || null,
        backPreviewUrl: savedCustomDesign?.backPreviewUrl || null,
        leftPreviewUrl: savedCustomDesign?.leftPreviewUrl || null,
        rightPreviewUrl: savedCustomDesign?.rightPreviewUrl || null,
        garmentImageFront: savedCustomDesign?.garmentImageFront || color.image,
        garmentImageBack: savedCustomDesign?.garmentImageBack || color.backImage || color.image,
        garmentImageLeft: savedCustomDesign?.garmentImageLeft || undefined,
        garmentImageRight: savedCustomDesign?.garmentImageRight || undefined,
        isCompleted: Boolean(savedCustomDesign?.isCompleted),
        studioStep: inProgressDraft?.studioStep || "studio",
        studioOpen,
        pendingAction,
        status: overrideStatus || (token ? "SAVED" : "GUEST_DRAFT"),
      } as const;
    },
    [
      color,
      colorIdx,
      draftUuid,
      inProgressDraft,
      logoName,
      logoPreview,
      printText,
      product.id,
      product.name,
      product.slug,
      qty,
      savedCustomDesign,
      selectedColorsSummary,
      studioOpen,
      token,
      user?.id,
    ]
  );

  // Auto-save customization draft whenever size split, color, or print notes change for an active customization
  useEffect(() => {
    const hasCustomization = Boolean(
      savedCustomDesign || logoPreview || (printText && printText.trim().length > 0)
    );
    if (!hasCustomization) return;
    const timer = setTimeout(() => {
      void saveCustomizationDraft(buildDraftPayload(), token);
    }, 500);
    return () => clearTimeout(timer);
  }, [savedCustomDesign, logoPreview, printText, qty, colorIdx, token, buildDraftPayload]);

  const handleQuickPreset = (count: number, targetColorName = color.name) => {
    const currentSizes = productSizes.length > 0 ? productSizes : ["S", "M", "L", "XL", "2XL"];
    const newSizesQty: Record<string, number> = {};
    const base = Math.floor(count / currentSizes.length);
    let rem = count % currentSizes.length;
    currentSizes.forEach((s) => {
      let allocated = base;
      if (rem > 0) {
        allocated += 1;
        rem -= 1;
      }
      newSizesQty[s] = allocated;
    });
    const nextQtyMap = {
      ...qty,
      [targetColorName]: newSizesQty,
    };
    setQty(nextQtyMap);
    syncEmbroideryWithQty(nextQtyMap);
  };

  const handleClearColorQty = (targetColorName = color.name) => {
    const next = { ...qty };
    delete next[targetColorName];
    setQty(next);
    syncEmbroideryWithQty(next);
  };

  const buildCartLines = useCallback(
    (qtyMap: Record<string, Record<string, number>>, designDraftUuid?: string) => {
      const lines: Parameters<typeof addItems>[0] = [];
      let combinedMapTotal = 0;
      const colorMapTotals: Record<string, number> = {};
      for (const [cn, sizes] of Object.entries(qtyMap)) {
        let cSum = 0;
        for (const s of productSizes) {
          cSum += Number(sizes?.[s]) || 0;
        }
        if (cSum > 0) {
          colorMapTotals[cn] = cSum;
          combinedMapTotal += cSum;
        }
      }
      const computedTier = resolveUnitPriceAndTier(product, combinedMapTotal || 5);
      const activeDesign = savedCustomDesign
        ? {
            ...savedCustomDesign,
            draftUuid: designDraftUuid || savedCustomDesign.draftUuid,
            selectedColors: selectedColorsSummary,
          }
        : undefined;

      for (const [cn, sizes] of Object.entries(qtyMap)) {
        const swatch = product.colors.find((c) => c.name === cn);
        if (!swatch) continue;
        for (const s of productSizes) {
          const n = sizes?.[s] ?? 0;
          if (n > 0) {
            const extraUnit = resolveExtraSizeUnitCharge(s, sizePricingRule);
            const extraTotal = extraUnit * n;
            lines.push({
              draftUuid: designDraftUuid || activeDesign?.draftUuid,
              slug: product.slug,
              name: product.name,
              image: activeDesign?.frontPreviewUrl || swatch.image,
              colorName: cn,
              colorHex: swatch.hex,
              size: s,
              qty: n,
              pricingTier: computedTier.range,
              unitPrice: computedTier.pricePerPc,
              extraSizeUnitCharge: extraUnit,
              extraSizeChargeTotal: extraTotal,
              lineTotal: computedTier.pricePerPc * n + extraTotal,
              colorTotalQty: colorMapTotals[cn] ?? n,
              combinedTotalQty: combinedMapTotal || n,
              selectedColors: selectedColorsSummary,
              frontPreviewUrl: activeDesign?.frontPreviewUrl,
              backPreviewUrl: activeDesign?.backPreviewUrl,
              frontLogoUrl: activeDesign?.frontLogoUrl,
              backLogoUrl: activeDesign?.backLogoUrl,
              customDesign: activeDesign,
            });
          }
        }
      }
      return lines;
    },
    [product, productSizes, savedCustomDesign, selectedColorsSummary, sizePricingRule]
  );

  // branding note (logo filename or print text) goes in as the cart note
  const handleAddToCart = async () => {
    if (totalQty < 5) {
      setSizeError("Minimum order quantity is 5 pcs. Please select at least 5 pcs across sizes.");
      setCustomizerOpen(true);
      return;
    }

    let resolvedDraftUuid: string | undefined = savedCustomDesign?.draftUuid;
    const hasCustomization = Boolean(
      savedCustomDesign || logoName || (printText && printText.trim().length > 0)
    );
    if (hasCustomization && token) {
      try {
        const activeDraft = await saveCustomizationDraft(
          buildDraftPayload("CART", null),
          token
        );
        resolvedDraftUuid = activeDraft.draftUuid;
      } catch {
        // Proceed cleanly using client cart state
      }
    }

    const lines = buildCartLines(qty, resolvedDraftUuid);
    if (lines.length === 0) {
      setSizeError("Please enter quantity for at least one size.");
      setCustomizerOpen(true);
      return;
    }

    const tippingSummary = (() => {
      const t = savedCustomDesign?.tipping;
      if (!t) return "";
      if (t.tippingType && t.tippingType !== "none") {
        const typeLabel = t.tippingType === "double" ? "Double Tipping" : "Single Tipping";
        const colorLabel = t.tippingColorName || t.tippingColor || "";
        return ` | Tipping: ${typeLabel}${colorLabel ? ` (${colorLabel})` : ""}`;
      }
      const bits: string[] = [];
      if (t.collar?.type !== "none") bits.push(`Collar: ${t.collar.type} (${t.collar.colorHex})`);
      if (t.leftSleeve?.type !== "none") bits.push(`L.Sleeve: ${t.leftSleeve.type} (${t.leftSleeve.colorHex})`);
      if (!t.syncBothSleeves && t.rightSleeve?.type !== "none") bits.push(`R.Sleeve: ${t.rightSleeve.type} (${t.rightSleeve.colorHex})`);
      return bits.length ? ` | Tipping: ${bits.join(", ")}` : "";
    })();
    const note = savedCustomDesign
      ? `Customized: ${savedCustomDesign.companyName || product.name} | Front: ${savedCustomDesign.frontPositionPreset} | Back: ${savedCustomDesign.backPositionPreset} | Color: ${savedCustomDesign.colorName}${tippingSummary}`
      : logoName
        ? `Customized — Logo: ${logoName}${printText ? ` | Notes: ${printText}` : ""}`
        : printText
          ? `Print notes: "${printText}"`
          : undefined;

    addItems(lines, note);
    setJustAdded(true);
    setCustomizerOpen(false);
    router.push("/cart");
  };

  const handleBuyNow = async () => {
    const isCustomized = Boolean(
      savedCustomDesign || logoName || (printText && printText.trim().length > 0)
    );
    if (!isCustomized) {
      setCustomizationError(
        "Please add your custom logo, design in 3D studio, or specify custom text/embroidery notes. TeesZone accepts only customized apparel orders (blank apparel is not available)."
      );
      setCustomizerOpen(true);
      return;
    }

    const effectiveQty = totalQty < 5 ? buildAllocatedFivePcs() : qty;
    if (totalQty < 5) {
      setQty(effectiveQty);
    }

    if (!user) {
      setIsRedirectingAuth(true);
      const saved = await saveCustomizationDraft(
        buildDraftPayload("GUEST_DRAFT", "buy_now", effectiveQty),
        null
      );
      const basePathUrl = pathname || `/products/${product.slug}`;
      const returnUrl = `${basePathUrl}?draft=${encodeURIComponent(saved.draftUuid)}`;
      router.push(`/login?next=${encodeURIComponent(returnUrl)}`);
      return;
    }

    const activeDraft = await saveCustomizationDraft(
      buildDraftPayload("CART", null, effectiveQty),
      token
    );
    const lines = buildCartLines(effectiveQty, activeDraft.draftUuid);
    if (lines.length === 0) {
      setCustomizerOpen(true);
      return;
    }

    const tippingSummary = (() => {
      const t = savedCustomDesign?.tipping;
      if (!t) return "";
      if (t.tippingType && t.tippingType !== "none") {
        const typeLabel = t.tippingType === "double" ? "Double Tipping" : "Single Tipping";
        const colorLabel = t.tippingColorName || t.tippingColor || "";
        return ` | Tipping: ${typeLabel}${colorLabel ? ` (${colorLabel})` : ""}`;
      }
      const bits: string[] = [];
      if (t.collar?.type !== "none") bits.push(`Collar: ${t.collar.type} (${t.collar.colorHex})`);
      if (t.leftSleeve?.type !== "none") bits.push(`L.Sleeve: ${t.leftSleeve.type} (${t.leftSleeve.colorHex})`);
      if (!t.syncBothSleeves && t.rightSleeve?.type !== "none") bits.push(`R.Sleeve: ${t.rightSleeve.type} (${t.rightSleeve.colorHex})`);
      return bits.length ? ` | Tipping: ${bits.join(", ")}` : "";
    })();
    const note = savedCustomDesign
      ? `Customized: ${savedCustomDesign.companyName || product.name} | Front: ${savedCustomDesign.frontPositionPreset} | Back: ${savedCustomDesign.backPositionPreset} | Color: ${savedCustomDesign.colorName}${tippingSummary}`
      : logoName
        ? `Customized — Logo: ${logoName} (will share on WhatsApp)`
        : printText
          ? `Customized — Print text: "${printText}"`
          : "Customized Apparel";
    addItems(lines, note || undefined);
    setJustAdded(true);
    setCustomizerOpen(false);
    router.push("/cart");
  };

  const handleToggleWishlist = () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(pathname || `/products/${product.slug}`)}`);
      return;
    }
    toggleWishlist(product.slug, product.name);
  };

  const showSizeGuide = productSizes.some((s) => sizeGuideMap[s]);

  // Size Chart Image resolver (High-speed local WebP / S3 media proxy)
  const sizeChartImg = useMemo(() => {
    const url = product.sizeChartImage;
    if (url) {
      if (url.includes("hoodie-size-chart.webp")) return assetUrl("/size-charts/hoodie-size-chart.webp");
      if (url.includes("womens-polo-size-chart.webp")) return assetUrl("/size-charts/womens-polo-size-chart.webp");
      if (url.includes("mens-polo-size-chart.webp")) return assetUrl("/size-charts/mens-polo-size-chart.webp");
      if (url.includes("/api/upload/media/")) {
        const idx = url.indexOf("/api/upload/media/");
        return assetUrl(url.slice(idx));
      }
      if (url.includes("teeszone-catalogue-images-2026.s3")) {
        const keyMatch = url.match(/teeszone\/.*$/);
        if (keyMatch) return assetUrl(`/api/upload/media/${keyMatch[0]}`);
      }
      return assetUrl(url);
    }
    const s = (product.slug || "").toLowerCase();
    const n = (product.name || "").toLowerCase();
    if (s.includes("hoodie") || n.includes("hoodie")) {
      return assetUrl("/size-charts/hoodie-size-chart.webp");
    }
    if (s.includes("women") || n.includes("women")) {
      return assetUrl("/size-charts/womens-polo-size-chart.webp");
    }
    return assetUrl("/size-charts/mens-polo-size-chart.webp");
  }, [product.sizeChartImage, product.slug, product.name]);

  // Close size chart modal on Escape and lock scroll
  useEffect(() => {
    if (!sizeChartOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSizeChartOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [sizeChartOpen]);

  return (
    <div className="relative grid gap-8 lg:gap-10 lg:grid-cols-2 min-w-0 w-full max-w-full">
      {/* Gallery - Sticky on desktop view */}
      <div
        className="min-w-0 w-full lg:sticky lg:top-20 self-start"
        onMouseEnter={() => setIsGalleryHovered(true)}
        onMouseLeave={() => setIsGalleryHovered(false)}
      >
        {(() => {
          const currentMainImage = displayImages[activeImageIdx] || color?.image || fallbackColor?.image || "/products/polo-black.svg";
          const isSvg = typeof currentMainImage === "string" && currentMainImage.toLowerCase().endsWith(".svg");

          return (
            <div className="flex items-start gap-2 sm:gap-3 lg:gap-3.5 w-full">
              {/* Main Product Image Container - Reduced width & height (4:5 ratio) */}
              <div className="group relative flex-1 aspect-[4/5] min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
                <Image
                  src={assetUrl(currentMainImage)}
                  alt={`${product.name} — ${color.name} (Angle ${activeImageIdx + 1})`}
                  fill
                  priority
                  sizes="(max-width: 640px) 75vw, 42vw"
                  className={`transition-all duration-500 ease-in-out ${isSvg ? "object-contain p-4 sm:p-6" : "object-cover object-top"
                    }`}
                />

                {/* Left / Right chevron navigation on image */}
                {displayImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImageIdx((prev) => (prev - 1 + displayImages.length) % displayImages.length);
                      }}
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/90 text-ink shadow-md backdrop-blur-xs transition hover:bg-white hover:scale-105 opacity-0 group-hover:opacity-100 sm:opacity-75 focus:opacity-100"
                    >
                      <ChevronLeft size={18} className="sm:w-5 sm:h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImageIdx((prev) => (prev + 1) % displayImages.length);
                      }}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/90 text-ink shadow-md backdrop-blur-xs transition hover:bg-white hover:scale-105 opacity-0 group-hover:opacity-100 sm:opacity-75 focus:opacity-100"
                    >
                      <ChevronRight size={18} className="sm:w-5 sm:h-5" />
                    </button>

                    {/* Image index counter badge */}
                    <div className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 rounded-full bg-black/60 px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-white backdrop-blur-xs">
                      {activeImageIdx + 1} / {displayImages.length}
                    </div>

                    {/* Subtle auto-scroll indicator bar */}
                    {!isGalleryHovered && (
                      <div className="absolute top-0 left-0 right-0 h-1 bg-black/10 overflow-hidden">
                        <div
                          key={activeImageIdx}
                          className="h-full bg-accent animate-pulse"
                          style={{ width: "100%", transition: "width 3000ms linear" }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Reference / Thumbnail images aligned to the right side of main image in a single column */}
              {displayImages.length > 1 && (
                <div className="flex flex-col gap-1.5 sm:gap-2 shrink-0 w-[54px] sm:w-[68px] md:w-[74px] lg:w-[80px] max-h-[360px] sm:max-h-[460px] lg:max-h-[530px] overflow-y-auto rail scrollbar-none py-0.5">
                  {displayImages.map((imgSrc, idx) => {
                    const isActive = idx === activeImageIdx;
                    const thumbIsSvg = typeof imgSrc === "string" && imgSrc.toLowerCase().endsWith(".svg");
                    return (
                      <button
                        key={idx}
                        ref={(el) => {
                          thumbnailItemRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`group relative aspect-square w-full shrink-0 overflow-hidden rounded-lg border-2 bg-surface transition-all ${isActive
                          ? "border-accent ring-2 ring-accent/30 shadow-xs scale-[1.02]"
                          : "border-line opacity-75 hover:opacity-100 hover:border-ink/40"
                          }`}
                      >
                        <Image
                          src={assetUrl(imgSrc)}
                          alt={`${product.name} view ${idx + 1}`}
                          fill
                          sizes="80px"
                          className={`h-full w-full transition-transform group-hover:scale-105 ${thumbIsSvg ? "object-contain p-1" : "object-cover object-top"
                            }`}
                        />
                        {isActive && (
                          <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Buy box */}
      <div className="min-w-0 w-full max-w-full">
        <p className="text-[11px] uppercase tracking-wider text-body">TeesZone</p>
        <div className="mt-1 flex items-start justify-between gap-3 sm:gap-4">
          <h1 className="text-base sm:text-lg lg:text-xl font-medium leading-relaxed text-ink break-words">
            {product.name}
          </h1>
          <button
            onClick={handleToggleWishlist}
            aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
            aria-pressed={saved}
            className={`mt-0.5 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full border bg-transparent transition-all hover:scale-110 ${saved
              ? "border-accent text-accent"
              : "border-line text-body hover:border-accent hover:text-accent"
              }`}
          >
            <Heart size={18} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>

        {/* Rating & Reviews + Orders Delivered (aligned below, larger, no border/bg) */}
        <div className="mt-2.5">
          <a
            href={TEESZONE_GOOGLE_REVIEWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 group/rev hover:opacity-90 transition-opacity cursor-pointer"
            title="Read TeesZone Google Ratings"
          >
            <div className="flex items-center text-amber-500">
              {[...Array(5)].map((_, i) => (
                <Star key={i} size={18} className="fill-amber-400 text-amber-400" />
              ))}
            </div>
            <span className="text-sm sm:text-base font-semibold text-body group-hover/rev:text-[#80011F] group-hover/rev:underline">
              Google Ratings
            </span>
          </a>

          <div className="mt-1 flex items-center justify-between gap-2 flex-wrap">
            <p className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>{deliveredOrdersCount}+ orders delivered</span>
            </p>
          </div>
        </div>

        {/* Single Price & MOQ Header (Matches Product Card) */}
        <div className="mt-4 flex flex-wrap items-baseline gap-2 sm:gap-3">
          {product.mrp > product.price && (
            <span className="text-sm sm:text-base text-body line-through">
              ₹{product.mrp.toLocaleString("en-IN")}
            </span>
          )}
          <span className="text-2xl sm:text-3xl font-extrabold text-accent tracking-tight">
            ₹{product.price.toLocaleString("en-IN")}
          </span>
          <span className="text-xs sm:text-sm text-body font-medium">per piece</span>
          {product.mrp > product.price && (
            <span className="inline-flex items-center rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5 text-xs font-bold">
              {product.offerPct ? `${product.offerPct}% OFF` : `${offPct(product)}% OFF`}
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700 border border-slate-200">
            MOQ: 5 pcs
          </span>
        </div>

        {/* Choose Colors */}
        <div id="section-choose-colors" className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
              Choose Colors
              <span className="normal-case font-medium text-body">
                — {addMoreColours
                  ? `${selectedColorIndices.length} selected (${selectedColorsSummary.map((c) => c.colorName).join(", ")})`
                  : color.name}
              </span>
            </p>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <span className="text-xs font-medium text-ink">Add More Colours</span>
              <button
                type="button"
                role="switch"
                aria-checked={addMoreColours}
                aria-label="Add More Colours"
                onClick={handleToggleAddMoreColours}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  addMoreColours ? "bg-[#80011F]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                    addMoreColours ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </button>
            </label>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {product.colors.map((c, i) => {
              const isSelected = addMoreColours
                ? selectedColorIndices.includes(i)
                : i === colorIdx;
              const isActivePreview = i === colorIdx;
              const isPulsing = pulsingColor === c.name;
              return (
                <button
                  key={c.name}
                  id={`color-swatch-${c.name.replace(/\s+/g, "-")}`}
                  onClick={() => handleSwatchClick(i)}
                  title={c.name}
                  aria-label={`${isSelected && addMoreColours ? "Deselect" : "Select"} ${c.name}`}
                  aria-pressed={isSelected}
                  className={`relative flex h-9 sm:h-10 w-9 sm:w-10 items-center justify-center rounded-full border transition-all duration-300 hover:scale-110 cursor-pointer ${
                    isSelected
                      ? isActivePreview
                        ? "border-ink ring-2 ring-ink ring-offset-2 shadow-sm"
                        : "border-[#80011F] ring-2 ring-[#80011F] ring-offset-2 shadow-sm"
                      : "border-ink/20 opacity-80 hover:opacity-100"
                  } ${isPulsing ? "scale-115 ring-4 ring-accent/50" : ""}`}
                  style={{ backgroundColor: c.hex }}
                >
                  {isSelected && (
                    <Check
                      size={15}
                      className={`stroke-[2.5] ${LIGHT_HEXES.has(c.hex) ? "text-ink" : "text-white"}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {multiColourNotice && (
            <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-[#80011F]">
              {multiColourNotice}
            </div>
          )}
        </div>

        {/* Quantity & Tiered Pricing Section — Click a tier to allocate colours & sizes inside modal */}
        <div className="mt-5">
          {/* Desktop Layout: 4 Horizontal Cards Side-by-Side */}
          <div className="hidden sm:grid sm:grid-cols-4 sm:gap-2.5 lg:gap-3">
            {pricingTiers.map((t) => {
              const isTierActive = activeTier.range === t.range && (Boolean(selectedTierRange) || totalQty >= 5);
              return (
                <button
                  key={t.range}
                  type="button"
                  onClick={() => openModalForTier(t.range)}
                  className={`group/tier rounded-2xl p-3.5 lg:p-4 text-center transition-all duration-200 cursor-pointer border ${
                    isTierActive
                      ? "border-[#80011F] bg-rose-50/70 ring-1 ring-[#80011F]/30 shadow-xs"
                      : "border-transparent bg-slate-50/80 hover:bg-slate-100/80 hover:border-line"
                  }`}
                >
                  <div className="text-xs lg:text-sm font-bold text-gray-900 tracking-tight">
                    {t.range}
                  </div>
                  <div className="my-2.5">
                    <span className="text-2xl lg:text-3xl font-black text-[#80011F] tracking-tight transition-transform duration-200 group-hover/tier:scale-105 inline-block">
                      ₹{t.pricePerPc}
                    </span>
                    <span className="block text-[11px] font-medium text-gray-500">
                      / piece
                    </span>
                  </div>
                  <div className="pt-1 text-[11px] lg:text-xs font-medium text-gray-600">
                    <span className="text-gray-400">Total </span>
                    <span className="font-semibold text-gray-700">{t.totalText}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Layout: 4 Compact Stacked Vertical Cards */}
          <div className="flex flex-col gap-2 sm:hidden">
            {pricingTiers.map((t) => {
              const isTierActive = activeTier.range === t.range && (Boolean(selectedTierRange) || totalQty >= 5);
              return (
                <button
                  key={t.range}
                  type="button"
                  onClick={() => openModalForTier(t.range)}
                  className={`flex items-center justify-between rounded-xl px-4 py-3 text-left transition-colors cursor-pointer border ${
                    isTierActive
                      ? "border-[#80011F] bg-rose-50/70"
                      : "border-transparent bg-slate-50/80 active:bg-slate-100/80"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-gray-900">
                      {t.range}
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <span className="text-lg font-black text-[#80011F]">
                        ₹{t.pricePerPc}
                      </span>
                      <span className="text-[11px] font-medium text-gray-500">
                        / piece
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-gray-400">
                      Total
                    </span>
                    <span className="text-xs font-bold text-gray-800">
                      {t.totalText}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {restoredBanner && savedCustomDesign && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>Your customized design has been restored. Continue editing or proceed to purchase.</span>
            </span>
            <button
              type="button"
              onClick={() => setRestoredBanner(false)}
              className="text-emerald-700 hover:text-emerald-950 p-0.5"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* ======================================================== */}
        {/* YOUR CUSTOMISED DESIGN CARD — Shown ONLY after clicking Done */}
        {isSectionVisible("custom:design-your-tshirt", true) &&
          (savedCustomDesign && savedCustomDesign.isCompleted !== false ? (
          <div className="mt-5 rounded-2xl border-2 border-[#80011F] bg-gradient-to-b from-[#FFFDFE] to-[#FFF8F9] p-4 sm:p-5 shadow-md animate-in fade-in duration-300">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#80011F] text-white shadow-xs">
                  <Sparkles size={14} className="stroke-[2.5]" />
                </span>
                <span className="text-xs font-medium uppercase tracking-wider text-[#80011F]">
                  Your Customised Design
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleDownloadMockup}
                  disabled={isDownloadingMockup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 hover:bg-[#80011F] text-[#80011F] hover:text-white border border-rose-200/90 h-8 px-2 sm:px-2.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs group/btn"
                  title="Download Mockup"
                  aria-label="Download Mockup"
                >
                  {isDownloadingMockup ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} className="transition-transform group-hover/btn:-translate-y-0.5" />
                  )}
                  <span className="hidden sm:inline">Download Mockup</span>
                </button>
                <button
                  type="button"
                  onClick={clearCustomDesign}
                  className="inline-flex items-center justify-center gap-1 text-xs font-medium text-rose-700 hover:text-white hover:bg-[#80011F] border border-transparent hover:border-[#80011F] transition-all cursor-pointer h-8 px-2 rounded-lg"
                  title="Remove Customization and return to design options"
                  aria-label="Remove Customization"
                >
                  <Trash2 size={14} />
                  <span className="hidden sm:inline">Remove Customization</span>
                </button>
              </div>
            </div>

            {/* Customized Views Grid (2x2 when side views exist) */}
            <div className="mt-3.5 grid grid-cols-2 gap-3">
              <div className="relative aspect-square rounded-xl bg-white border border-rose-100 p-2 flex flex-col items-center justify-center shadow-xs overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={savedCustomDesign.frontPreviewUrl}
                  alt="Customized Front"
                  className="max-h-full max-w-full object-contain filter drop-shadow-sm"
                />
                <span className="absolute bottom-1.5 left-2 rounded-md bg-white/95 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-gray-700 shadow-xs">
                  Front View
                </span>
              </div>

              <div className="relative aspect-square rounded-xl bg-white border border-rose-100 p-2 flex flex-col items-center justify-center shadow-xs overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={savedCustomDesign.backPreviewUrl || savedCustomDesign.frontPreviewUrl}
                  alt="Customized Back"
                  className="max-h-full max-w-full object-contain filter drop-shadow-sm"
                />
                <span className="absolute bottom-1.5 left-2 rounded-md bg-white/95 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-gray-700 shadow-xs">
                  Back View
                </span>
              </div>

              {savedCustomDesign.leftPreviewUrl && (
                <div className="relative aspect-square rounded-xl bg-white border border-rose-100 p-2 flex flex-col items-center justify-center shadow-xs overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={savedCustomDesign.leftPreviewUrl}
                    alt="Customized Left Hand"
                    className="max-h-full max-w-full object-contain filter drop-shadow-sm"
                  />
                  <span className="absolute bottom-1.5 left-2 rounded-md bg-white/95 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-gray-700 shadow-xs">
                    Left Hand
                  </span>
                </div>
              )}

              {savedCustomDesign.rightPreviewUrl && (
                <div className="relative aspect-square rounded-xl bg-white border border-rose-100 p-2 flex flex-col items-center justify-center shadow-xs overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={savedCustomDesign.rightPreviewUrl}
                    alt="Customized Right Hand"
                    className="max-h-full max-w-full object-contain filter drop-shadow-sm"
                  />
                  <span className="absolute bottom-1.5 left-2 rounded-md bg-white/95 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-gray-700 shadow-xs">
                    Right Hand
                  </span>
                </div>
              )}
            </div>

            {/* Customization Details Table */}
            <div className="mt-3.5 rounded-xl bg-white border border-rose-100 p-3 space-y-1.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="text-gray-500 font-medium shrink-0">
                  {addMoreColours && selectedColorsSummary.length > 1 ? "Colours:" : "Colour:"}
                </span>
                {addMoreColours && selectedColorsSummary.length > 1 ? (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {selectedColorsSummary.map((sc) => (
                      <span
                        key={sc.colorName}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-gray-900"
                      >
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: sc.colorHex }}
                        />
                        {sc.colorName} ({sc.totalQty})
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="flex items-center gap-1.5 font-bold text-gray-900">
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-black/10"
                      style={{ backgroundColor: savedCustomDesign.colorHex }}
                    />
                    {savedCustomDesign.colorName}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500 font-medium">Print Position:</span>
                <span className="font-bold text-[#80011F]">
                  {savedCustomDesign.frontPositionPreset}
                  {savedCustomDesign.backPositionPreset !== "None" ? ` + ${savedCustomDesign.backPositionPreset}` : ""}
                </span>
              </div>
              {(() => {
                const logos = [
                  ...(savedCustomDesign.frontElements || []).map((el) => ({ side: "Front", el })),
                  ...(savedCustomDesign.backElements || []).map((el) => ({ side: "Back", el })),
                  ...(savedCustomDesign.leftElements || []).map((el) => ({ side: "Left Hand", el })),
                  ...(savedCustomDesign.rightElements || []).map((el) => ({ side: "Right Hand", el })),
                ].filter(({ el }) => el.type === "logo");
                if (logos.length === 0) return null;
                const uniqueTypes = Array.from(
                  new Set(logos.map(({ el }) => el.printType || savedCustomDesign.printType || "Printing"))
                );
                return (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 font-medium">Logo Print Type:</span>
                    <span className="font-bold text-[#80011F] text-right">
                      {uniqueTypes.length === 1
                        ? uniqueTypes[0]
                        : logos
                            .map(({ side, el }) => `${side}: ${el.printType || "Printing"}`)
                            .join(" · ")}
                    </span>
                  </div>
                );
              })()}
              {savedCustomDesign.tipping &&
                (savedCustomDesign.tipping.tippingType === "single" ||
                  savedCustomDesign.tipping.tippingType === "double" ||
                  (savedCustomDesign.tipping.collar?.type &&
                    savedCustomDesign.tipping.collar.type !== "none")) && (() => {
                  const t = savedCustomDesign.tipping!;
                  const tType =
                    t.tippingType && t.tippingType !== "none"
                      ? t.tippingType
                      : t.collar?.type || "single";
                  const tHex = t.tippingColor || t.collar?.colorHex || "#FFFFFF";
                  const tName = t.tippingColorName || t.collar?.colorName || tHex;
                  return (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500 font-medium">Tipping:</span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#80011F] text-right">
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: tHex }}
                        />
                        {tType === "double" ? "Double Tipping" : "Single Tipping"} · {tName}
                      </span>
                    </div>
                  );
                })()}
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500 font-medium">Total Quantity:</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-900">{totalQty > 0 ? `${totalQty} pcs` : "5 pcs minimum"}</span>
                  <button
                    type="button"
                    onClick={() => setCustomizerOpen(true)}
                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#80011F] hover:bg-rose-100 cursor-pointer"
                  >
                    Edit Qty
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons: [ Customize Again ] & [ Add to Cart ] & [ Buy Now ] */}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleOpenStudio}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#80011F] hover:bg-[#680119] py-3 text-sm font-bold text-white shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                <Pencil size={15} />
                <span>Customize Again</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 py-2.5 text-xs sm:text-sm font-bold text-gray-800 shadow-xs cursor-pointer"
                >
                  <ShoppingBag size={15} />
                  <span>Add to Cart</span>
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={isRedirectingAuth}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#231F20] hover:bg-black py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <span>{isRedirectingAuth ? "Saving..." : "Buy Now"}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Primary CTA Button when not yet customized */
          <button
            type="button"
            onClick={handleOpenStudio}
            className="mt-4 w-full flex items-center justify-center gap-2.5 rounded-2xl bg-[#80011F] hover:bg-[#680119] px-6 py-4 text-base sm:text-lg font-bold text-white shadow-md hover:shadow-xl transition-all cursor-pointer group"
          >
            <Sparkles size={20} className="stroke-[2.2] text-rose-200 transition-transform group-hover:rotate-12" />
            <span>
              {getSettingConfig<{ buttonText?: string }>("custom:design-your-tshirt")?.buttonText ||
                "Design Your T-Shirt"}
            </span>
          </button>
        ))}

        {isSectionVisible("custom:manual-request", true) && (
          <ManualCustomizationRequestForm
            productId={product.id}
            productSlug={product.slug}
            productName={product.name}
            selectedColors={selectedColorsSummary.map((sc) => ({
              colorName: sc.colorName,
              colorHex: sc.colorHex,
            }))}
          />
        )}

        {customizationError && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 shadow-xs animate-in fade-in">
            <AlertCircle size={16} className="text-rose-700 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold">Customization Required</p>
              <p className="mt-0.5">{customizationError}</p>
            </div>
          </div>
        )}

        {/* Direct Add to Cart when sizes are configured */}
        {totalQty >= 5 && (
          <button
            type="button"
            onClick={handleAddToCart}
            className="mt-3 w-full flex items-center justify-center gap-2.5 rounded-2xl bg-ink px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-md hover:bg-accent hover:shadow-lg transition-all cursor-pointer"
          >
            <ShoppingBag size={18} />
            <span>
              Add {totalQty} pcs to Cart (₹{extraSizeSummary.finalOrderAmount.toLocaleString("en-IN")})
            </span>
          </button>
        )}

        {justAdded && (
          <Link
            href="/cart"
            className="mt-2.5 flex items-center justify-center gap-2 rounded-xl border border-whatsapp bg-whatsapp/10 px-6 py-3 text-sm font-bold uppercase tracking-wider text-whatsapp-dark transition-colors hover:bg-whatsapp hover:text-white"
          >
            <BadgeCheck size={18} />
            <span>Added to Cart — View Cart &amp; Checkout</span>
          </Link>
        )}

        <p className="mt-3.5 flex items-center justify-center gap-1.5 text-center text-xs text-body">
          <Sparkles size={13} className="text-accent" />
          Free design support · Mockup before production · Pan-India delivery
        </p>

        {/* Customer Reviews Section */}
        <div className="mt-8">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <a
                href={TEESZONE_GOOGLE_REVIEWS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 group/rev hover:opacity-90 transition-opacity"
                title="View Google Reviews for TeesZone"
              >
                <div>
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} size={16} className="fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-body group-hover/rev:text-[#80011F] group-hover/rev:underline">
                    Google Ratings
                  </p>
                </div>
              </a>
              <p className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span>{deliveredOrdersCount}+ orders delivered</span>
              </p>
            </div>
            <a
              href={TEESZONE_GOOGLE_REVIEWS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-line px-3.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-[#80011F] hover:text-[#80011F]"
              title="View all Google Ratings"
            >
              <span>See Google Ratings</span>
              <ExternalLink size={12} />
            </a>
          </div>

          {/* Review Cards Carousel (No border, continuous auto-scroll loop) */}
          <div className="relative mt-4">
            <button
              type="button"
              onClick={() => {
                reviewsRef.current?.scrollBy({ left: -280, behavior: "smooth" });
              }}
              aria-label="Previous reviews"
              className="absolute -left-3 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md text-ink transition-all hover:scale-110 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                reviewsRef.current?.scrollBy({ left: 280, behavior: "smooth" });
              }}
              aria-label="Next reviews"
              className="absolute -right-3 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md text-ink transition-all hover:scale-110 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>

            <div
              ref={reviewsRef}
              className="flex gap-4 overflow-x-auto scroll-smooth py-2 scrollbar-none select-none items-stretch"
            >
              {[...VERIFIED_GOOGLE_REVIEWS, ...VERIFIED_GOOGLE_REVIEWS].map((rev, idx) => (
                <div
                  key={`${rev.id}-${idx}`}
                  className="w-[260px] sm:w-[280px] shrink-0 flex"
                >
                  <CustomerReviewCard review={rev} compact className="w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Production & shipping */}
        <div className="mt-7 divide-y divide-line border border-line">
          <details className="group px-4">
            <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-xs font-bold uppercase tracking-wider text-ink [&::-webkit-details-marker]:hidden">
              Production & Approval
              <Plus size={15} className="transition-transform group-open:rotate-45" />
            </summary>
            <div className="pb-4 text-sm leading-relaxed">
              After you confirm the order we share a digital mockup within 1–2
              business days. Production starts only after your approval and
              typically takes 3–7 business days depending on quantity and
              customization.
            </div>
          </details>
          <details className="group px-4">
            <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-xs font-bold uppercase tracking-wider text-ink [&::-webkit-details-marker]:hidden">
              Shipping & Tracking
              <Plus size={15} className="transition-transform group-open:rotate-45" />
            </summary>
            <div className="pb-4 text-sm leading-relaxed">
              We ship across India with tracked couriers — transit usually
              takes 5–7 business days depending on your location. You receive
              a tracking link on WhatsApp or email as soon as your order is
              dispatched.
            </div>
          </details>
        </div>
      </div>

      {/* Sticky mini summary */}
      <div
        aria-hidden={totalQty === 0}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur transition-transform duration-300 motion-reduce:transition-none ${totalQty > 0 ? "translate-y-0" : "translate-y-full"
          }`}
      >
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-3 pr-24 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">
              {totalQty} pcs · {product.name}
            </p>
            <p className="text-xs text-body">
              est. ₹ {(activeUnitPrice * totalQty).toLocaleString("en-IN")} @ ₹
              {activeUnitPrice}/pc
            </p>
          </div>
          <button
            onClick={handleAddToCart}
            className="flex shrink-0 items-center gap-2 bg-accent px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-accent-dark"
          >
            <ShoppingBag size={15} />
            Add to Cart
          </button>
        </div>
      </div>
      {/* Preload Size Chart WebP image in background so modal opens instantly */}
      {sizeChartImg && <link rel="preload" as="image" href={sizeChartImg} />}

      {/* Size Chart Popup Modal: Size Chart Image with Close Option Only */}
      {sizeChartOpen && sizeChartImg && (
        <div
          id="size-chart-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} Size Chart`}
          onClick={() => setSizeChartOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex items-center justify-center max-h-[94vh] max-w-[95vw] sm:max-w-2xl md:max-w-3xl lg:max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl animate-in zoom-in-95 duration-200"
          >
            {/* Close Option Only */}
            <button
              type="button"
              onClick={() => setSizeChartOpen(false)}
              className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-20 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-sm shadow-lg transition hover:scale-110 hover:bg-black focus:outline-none"
              aria-label="Close size chart"
            >
              <X size={20} />
            </button>

            {/* Size Chart Image */}
            <div className="overflow-auto max-h-[94vh] p-2 sm:p-3 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sizeChartImg}
                alt={`${product.name} Size Chart`}
                loading="eager"
                decoding="async"
                onError={(e) => {
                  const s = (product.slug || "").toLowerCase();
                  if (s.includes("hoodie")) {
                    e.currentTarget.src = assetUrl("/size-charts/hoodie-size-chart.webp");
                  } else if (s.includes("women")) {
                    e.currentTarget.src = assetUrl("/size-charts/womens-polo-size-chart.webp");
                  } else {
                    e.currentTarget.src = assetUrl("/size-charts/mens-polo-size-chart.webp");
                  }
                }}
                className="max-h-[90vh] w-auto max-w-full object-contain rounded-xl mx-auto"
              />
            </div>
          </div>
        </div>
      )}

      {/* Hidden file input for logo / artwork upload */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.pdf,.ai,.eps"
        className="hidden"
        onChange={(e) => onLogoChange(e.target.files?.[0])}
      />

      {/* Customize Logo, Color & Sizes Modal */}
      {customizerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customize Logo, Color & Sizes"
          onClick={() => setCustomizerOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-col w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-5xl lg:max-w-6xl sm:rounded-2xl rounded-none bg-white shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
          >
            {/* Modal Header with Back & Close */}
            <div className="flex items-center justify-between border-b border-line px-4 sm:px-6 py-3.5 bg-surface/50 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(false)}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-ink hover:text-[#80011F] transition-colors cursor-pointer shrink-0"
                  aria-label="Back to product page"
                >
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>
                <span className="h-5 w-px bg-line shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-medium text-ink truncate">
                    Customize Logo, Color &amp; Sizes
                  </h3>
                  <p className="text-[11px] sm:text-xs text-body truncate">{product.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                className="rounded-full p-2 text-body hover:bg-white hover:text-ink transition-colors cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* Step 1: Compact Selected Colour Interface + Add More Colours Toggle */}
              <div className="rounded-xl border border-line bg-surface/35 p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                    1. T-Shirt Colour Selection
                  </span>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <span className="text-xs font-medium text-ink">Add More Colours</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={addMoreColours}
                      aria-label="Add More Colours inside modal"
                      onClick={handleToggleAddMoreColours}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        addMoreColours ? "bg-[#80011F]" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          addMoreColours ? "translate-x-4.5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Selected colour chips */}
                  {(addMoreColours ? selectedColorIndices : [colorIdx]).map((idx) => {
                    const sc = product.colors[idx];
                    if (!sc) return null;
                    const isActiveChip = idx === colorIdx;
                    return (
                      <div
                        key={sc.name}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          isActiveChip
                            ? "border-[#80011F] bg-rose-50/70 text-[#80011F]"
                            : "border-line bg-white text-ink"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setColorIdx(idx);
                            setActiveImageIdx(0);
                          }}
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: sc.hex }}
                          />
                          <span>{sc.name}</span>
                        </button>
                        {addMoreColours && selectedColorIndices.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleSwatchClick(idx)}
                            aria-label={`Remove ${sc.name}`}
                            className="ml-0.5 rounded-full p-0.5 text-body hover:text-[#80011F] cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Compact Colour Dropdown */}
                  <select
                    aria-label={addMoreColours ? "Add or select another colour" : "Change T-shirt colour"}
                    value={addMoreColours ? "" : String(colorIdx)}
                    onChange={(e) => {
                      const pickedIdx = Number(e.target.value);
                      if (Number.isNaN(pickedIdx)) return;
                      if (addMoreColours) {
                        if (!selectedColorIndices.includes(pickedIdx)) {
                          handleSwatchClick(pickedIdx);
                        } else {
                          setColorIdx(pickedIdx);
                        }
                      } else {
                        handleSwatchClick(pickedIdx);
                      }
                    }}
                    className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink focus:border-[#80011F] focus:outline-hidden cursor-pointer"
                  >
                    {addMoreColours && <option value="">+ Add Colour...</option>}
                    {product.colors.map((c, idx) => (
                      <option key={c.name} value={String(idx)}>
                        {c.name}
                        {addMoreColours && selectedColorIndices.includes(idx) ? " (Selected)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {multiColourNotice && (
                  <p className="text-[11px] font-medium text-[#80011F]">{multiColourNotice}</p>
                )}
              </div>

              {/* Step 2: Borderless 2-Column Colour-Wise Sizes (Left) + Overall Order Summary (Right) */}
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                      2. Sizes &amp; Quantities
                    </span>
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-[#80011F]">
                      MOQ: 5 pcs
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-ink">
                      {activeTier.range} · ₹{activeTier.pricePerPc}/pc
                    </span>
                  </div>
                  {showSizeGuide && (
                    <button
                      type="button"
                      onClick={() => setSizeChartOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer"
                    >
                      <Ruler size={14} />
                      <span>Size Guide</span>
                    </button>
                  )}
                </div>

                {selectedTierRange && totalQty >= 5 && selectedTierRange !== activeTier.range && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    Combined quantity is <strong>{totalQty} pcs</strong> — pricing automatically updated to{" "}
                    <strong>{activeTier.range}</strong> (₹{activeTier.pricePerPc}/pc).
                  </div>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-[1fr_290px] gap-6 items-start">
                  {/* Left: Clean Borderless 2-Column Colour Allocation Grid */}
                  <div
                    className={
                      (addMoreColours ? selectedColorIndices : [colorIdx]).length > 1
                        ? "grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5"
                        : "grid grid-cols-1 gap-5"
                    }
                  >
                    {(addMoreColours ? selectedColorIndices : [colorIdx]).map((idx) => {
                      const sc = product.colors[idx];
                      if (!sc) return null;
                      const cQtyMap = qty[sc.name] ?? {};
                      const cTotal = Object.values(cQtyMap).reduce(
                        (a, b) => a + (Number(b) || 0),
                        0
                      );
                      const nonZeroSizes = productSizes
                        .map((sz) => ({ sz, n: Number(cQtyMap[sz]) || 0 }))
                        .filter((item) => item.n > 0);

                      return (
                        <div
                          key={sc.name}
                          className="pb-4 border-b border-line/60 space-y-2.5 min-w-0"
                        >
                          {/* Clean Colour Heading + Inline Presets */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: sc.hex }}
                              />
                              <span className="text-sm font-semibold text-ink truncate">
                                {sc.name}
                              </span>
                              <span className="text-xs font-medium text-[#80011F]">
                                ({cTotal} pcs)
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              {[5, 10, 25, 50].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => handleQuickPreset(preset, sc.name)}
                                  className="rounded border border-line/80 bg-surface/60 px-2 py-0.5 text-[11px] font-medium text-ink hover:border-[#80011F] hover:text-[#80011F] cursor-pointer"
                                >
                                  +{preset}
                                </button>
                              ))}
                              {cTotal > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleClearColorQty(sc.name)}
                                  className="rounded px-1.5 py-0.5 text-[11px] text-body hover:text-[#80011F] cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Single Horizontal Row of Sizes with +₹30 badge on 2XL & 3XL */}
                          <div className="overflow-x-auto pb-1">
                            <div className="flex flex-nowrap gap-1.5 min-w-max">
                              {productSizes.map((s) => {
                                const currentVal = cQtyMap[s] ?? 0;
                                const extraUnit = resolveExtraSizeUnitCharge(s, sizePricingRule);
                                return (
                                  <div
                                    key={s}
                                    className={`w-[66px] shrink-0 rounded-lg border p-1.5 text-center transition-colors ${
                                      currentVal > 0
                                        ? "border-[#80011F] bg-rose-50/40"
                                        : "border-line/80 bg-surface/25"
                                    }`}
                                  >
                                    <div className="text-[11px] font-semibold text-ink leading-tight">
                                      {s}
                                      {extraUnit > 0 && (
                                        <span className="block text-[9px] font-semibold text-[#80011F]">
                                          +₹{extraUnit}
                                        </span>
                                      )}
                                    </div>
                                    <input
                                      type="number"
                                      min={0}
                                      max={9999}
                                      value={currentVal === 0 ? "" : currentVal}
                                      placeholder="0"
                                      aria-label={`${sc.name} ${s} quantity`}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value, 10);
                                        setSizeQty(
                                          s,
                                          Number.isNaN(val) ? 0 : Math.max(0, val),
                                          sc.name
                                        );
                                      }}
                                      className="mt-1 w-full rounded border border-line bg-white py-1 text-center text-xs font-semibold text-ink focus:border-[#80011F] focus:outline-hidden [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                    <div className="mt-1 flex items-center justify-between gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSizeQty(s, Math.max(0, currentVal - 1), sc.name)
                                        }
                                        disabled={currentVal <= 0}
                                        className="flex h-5 w-full items-center justify-center rounded border border-line bg-white text-body hover:text-ink disabled:opacity-30 cursor-pointer"
                                        aria-label={`Decrease ${sc.name} ${s}`}
                                      >
                                        <Minus size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => handleIncreaseQty(s, currentVal, e, sc.name)}
                                        className="flex h-5 w-full items-center justify-center rounded border border-line bg-white text-body hover:text-ink cursor-pointer"
                                        aria-label={`Increase ${sc.name} ${s}`}
                                      >
                                        <Plus size={11} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Compact inline per-colour size summary */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-body">
                            <span>
                              {nonZeroSizes.length > 0
                                ? nonZeroSizes.map((item) => `${item.sz}: ${item.n}`).join(" · ")
                                : "No quantities selected"}
                            </span>
                            <span className="font-semibold text-ink">
                              Subtotal: {cTotal} pcs
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Right Side: Sticky Overall Order Summary (Desktop Right, Mobile Below) */}
                  <aside className="xl:sticky xl:top-0 rounded-xl bg-surface/65 p-4 text-xs space-y-3 border-l-2 border-[#80011F]/25">
                    <div className="flex items-center justify-between border-b border-line/70 pb-2">
                      <span className="font-semibold uppercase tracking-wider text-ink">
                        Overall Order Summary
                      </span>
                      <span className="font-semibold text-[#80011F]">{totalQty} pcs</span>
                    </div>

                    {/* Selected Colours & Colour-wise quantities */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-body">
                        Selected Colours
                      </p>
                      {(addMoreColours ? selectedColorIndices : [colorIdx]).map((idx) => {
                        const sc = product.colors[idx];
                        if (!sc) return null;
                        return (
                          <div key={sc.name} className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-ink">
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: sc.hex }}
                              />
                              <span>{sc.name}</span>
                            </span>
                            <strong className="text-ink">{colorTotals[sc.name] ?? 0} pcs</strong>
                          </div>
                        );
                      })}
                    </div>

                    {/* Size-wise totals */}
                    {totalQty > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-line/70">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-body">
                          Size Breakdown
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                          {productSizes
                            .filter((s) => (sizeTotals[s] ?? 0) > 0)
                            .map((s) => (
                              <span key={s} className="text-body">
                                {s}: <strong className="text-ink">{sizeTotals[s]}</strong>
                              </span>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Pricing Tier, Unit Price, Extra Size Charges & Final Total */}
                    <div className="space-y-1.5 pt-2 border-t border-line/70">
                      <div className="flex justify-between">
                        <span className="text-body">Pricing Tier</span>
                        <strong className="text-ink">{activeTier.range}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-body">Base Price / Piece</span>
                        <strong className="text-ink">₹{activeUnitPrice}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-body">
                          Base Subtotal ({totalQty} × ₹{activeUnitPrice})
                        </span>
                        <strong className="text-ink">
                          ₹{extraSizeSummary.baseSubtotal.toLocaleString("en-IN")}
                        </strong>
                      </div>

                      {extraSizeSummary.extra2xlQty > 0 && (
                        <div className="flex justify-between text-[#80011F]">
                          <span>
                            2XL Extra ({extraSizeSummary.extra2xlQty} × ₹
                            {sizePricingRule.extraCharge2xl})
                          </span>
                          <strong>
                            +₹{extraSizeSummary.extra2xlCharge.toLocaleString("en-IN")}
                          </strong>
                        </div>
                      )}
                      {extraSizeSummary.extra3xlQty > 0 && (
                        <div className="flex justify-between text-[#80011F]">
                          <span>
                            3XL Extra ({extraSizeSummary.extra3xlQty} × ₹
                            {sizePricingRule.extraCharge3xl})
                          </span>
                          <strong>
                            +₹{extraSizeSummary.extra3xlCharge.toLocaleString("en-IN")}
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-body">Total Extra Size Charges</span>
                        <strong
                          className={
                            extraSizeSummary.extraSizeCharge > 0 ? "text-[#80011F]" : "text-ink"
                          }
                        >
                          ₹{extraSizeSummary.extraSizeCharge.toLocaleString("en-IN")}
                        </strong>
                      </div>

                      <div className="flex justify-between items-baseline pt-2 border-t border-line text-sm font-bold text-[#80011F]">
                        <span>Final Order Amount</span>
                        <span>₹{extraSizeSummary.finalOrderAmount.toLocaleString("en-IN")}</span>
                      </div>
                    </div>

                    {totalQty < 5 ? (
                      <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900">
                        <AlertCircle size={14} className="text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          Minimum order quantity is 5 pcs. Add {5 - totalQty} more pc
                          {5 - totalQty > 1 ? "s" : ""} to add to cart.
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-medium text-emerald-900">
                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        <span>Ready to add {totalQty} pcs to cart</span>
                      </div>
                    )}
                  </aside>
                </div>
              </div>

              {/* Step 3: Optional Logo / Branding Attachment */}
              <div className="rounded-xl border border-line bg-white p-3.5 sm:p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                    3. Logo / Branding Notes (Optional)
                  </span>
                  <span className="text-[11px] text-body">Attach now or customize in studio</span>
                </div>

                {logoPreview ? (
                  <div className="flex items-center gap-3 rounded-xl border border-accent bg-accent-soft/40 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoPreview}
                      alt="Your logo preview"
                      className="h-12 w-12 rounded-lg border border-line bg-white object-contain p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{logoName}</p>
                      <p className="mt-0.5 text-[11px] text-emerald-700 font-medium">
                        Logo attached
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface cursor-pointer"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={clearLogo}
                        aria-label="Remove logo"
                        className="rounded-lg p-1.5 text-body hover:bg-white hover:text-accent cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-ink/25 bg-surface/40 px-4 py-2.5 text-xs font-medium text-ink hover:border-[#80011F] hover:text-[#80011F] transition-colors cursor-pointer"
                    >
                      <CloudUpload size={16} />
                      <span>Upload Logo (PNG, JPG, SVG)</span>
                    </button>
                    <input
                      id="modal-print-text"
                      type="text"
                      value={printText}
                      onChange={(e) => {
                        if (customizationError) setCustomizationError(null);
                        setPrintText(e.target.value);
                      }}
                      placeholder="Placement / branding notes (optional)..."
                      className="w-full rounded-xl border border-line bg-surface/40 px-3.5 py-2 text-xs text-ink placeholder:text-body/60 focus:border-[#80011F] focus:bg-white focus:outline-hidden"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Modal Sticky Footer */}
            <div className="border-t border-line bg-surface/50 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-base sm:text-lg font-bold text-ink">
                    ₹
                    {(totalQty > 0
                      ? extraSizeSummary.finalOrderAmount
                      : activeUnitPrice * 5
                    ).toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs font-medium text-body">
                    ({totalQty || 5} pcs @ ₹{activeUnitPrice}/pc · {activeTier.range}
                    {extraSizeSummary.extraSizeCharge > 0
                      ? ` + ₹${extraSizeSummary.extraSizeCharge.toLocaleString("en-IN")} 2XL/3XL`
                      : ""}
                    )
                  </span>
                </div>
                <p className="text-[11px] font-medium text-emerald-800">
                  100% online payment · Mockup before production
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-ink hover:bg-surface cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={totalQty < 5}
                  onClick={handleAddToCart}
                  className="flex items-center gap-2 rounded-xl bg-[#80011F] hover:bg-[#680119] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <ShoppingBag size={16} />
                  <span>Add to Cart</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Brand Designer Pop-up Page (Crop Modal) */}
      <BrandDesignerModal
        isOpen={brandDesignerOpen}
        onClose={() => setBrandDesignerOpen(false)}
        currentLogoUrl={logoPreview}
        currentLogoName={logoName}
        onApplyLogo={(newLogoUrl, newLogoName) => {
          setLogoPreview(newLogoUrl);
          setLogoName(newLogoName);
        }}
      />

      {/* Advanced T-Shirt Customisation Design Studio (7-Step Complete Studio) */}
      <DesignStudioModal
        key={`${draftUuid}-${restoredVersion}`}
        isOpen={studioOpen}
        onClose={handleCloseStudio}
        product={product}
        initialColorIdx={colorIdx}
        totalQuantity={totalQty}
        initialCustomization={
          savedCustomDesign ||
          (inProgressDraft
            ? {
                draftUuid,
                productId: product.id,
                productSlug: product.slug,
                productName: product.name,
                colorName: inProgressDraft.colorName,
                colorHex: inProgressDraft.colorHex,
                garmentImageFront: color?.image || fallbackColor?.image || "",
                garmentImageBack: color?.backImage || fallbackColor?.backImage || color?.image || fallbackColor?.image || "",
                frontPreviewUrl: "",
                backPreviewUrl: "",
                originalLogoUrl: inProgressDraft.rawUploadedLogo,
                originalLogoName: inProgressDraft.uploadedLogoName,
                bgRemovedLogoUrl: inProgressDraft.bgRemovedLogoUrl,
                logoColorHex: inProgressDraft.logoColorHex,
                croppedLogoUrl: inProgressDraft.croppedLogoUrl,
                cropArea: inProgressDraft.cropArea,
                cropDimensions: inProgressDraft.cropDimensions || null,
                autoRemoveBg: inProgressDraft.autoRemoveBgInCrop,
                companyName: inProgressDraft.companyNameInput,
                customText: inProgressDraft.additionalTextInput,
                activeSide: inProgressDraft.activeSide,
                frontPositionPreset: inProgressDraft.frontPreset,
                backPositionPreset: inProgressDraft.backPreset,
                printType: inProgressDraft.printType,
                frontElements: inProgressDraft.frontElements,
                backElements: inProgressDraft.backElements,
                leftElements: inProgressDraft.leftElements || [],
                rightElements: inProgressDraft.rightElements || [],
                tipping: inProgressDraft.tipping || null,
                tippingGeometry: inProgressDraft.tippingGeometry || null,
                selectedColors: selectedColorsSummary,
                initialStep: inProgressDraft.studioStep,
              }
            : null)
        }
        onDraftChange={(snapshot) => {
          setInProgressDraft(snapshot);
          const activeUuid = savedCustomDesign?.draftUuid || draftUuid || getOrCreateProductDraftUuid(product.slug);
          setDraftUuid(activeUuid);
          void saveCustomizationDraft(
            {
              draftUuid: activeUuid,
              userId: user?.id || null,
              productId: product.id,
              productSlug: product.slug,
              productName: product.name,
              productVariantId: snapshot.colorName,
              colorIdx,
              colorName: snapshot.colorName,
              colorHex: snapshot.colorHex,
              selectedColors: selectedColorsSummary,
              selectedSizesQty: qty,
              printText,
              logoName: snapshot.uploadedLogoName || logoName,
              logoPreview: snapshot.croppedLogoUrl || snapshot.rawUploadedLogo || logoPreview,
              originalLogoUrl: snapshot.rawUploadedLogo,
              originalLogoName: snapshot.uploadedLogoName,
              bgRemovedLogoUrl: snapshot.bgRemovedLogoUrl,
              logoColorHex: snapshot.logoColorHex,
              selectedColorId: snapshot.selectedColorId ?? null,
              logoAssetId: snapshot.logoAssetId ?? null,
              logoAssetSecret: snapshot.logoAssetSecret ?? null,
              croppedLogoUrl: snapshot.croppedLogoUrl,
              cropArea: snapshot.cropArea,
              cropDimensions: snapshot.cropDimensions || null,
              autoRemoveBg: snapshot.autoRemoveBgInCrop,
              companyName: snapshot.companyNameInput,
              customText: snapshot.additionalTextInput,
              frontPositionPreset: snapshot.frontPreset,
              backPositionPreset: snapshot.backPreset,
              printType: snapshot.printType,
              activeSide: snapshot.activeSide,
              frontElements: snapshot.frontElements,
              backElements: snapshot.backElements,
              leftElements: snapshot.leftElements || [],
              rightElements: snapshot.rightElements || [],
              tipping: snapshot.tipping || null,
              tippingGeometry: snapshot.tippingGeometry || null,
              frontPreviewUrl: savedCustomDesign?.frontPreviewUrl || null,
              backPreviewUrl: savedCustomDesign?.backPreviewUrl || null,
              leftPreviewUrl: savedCustomDesign?.leftPreviewUrl || null,
              rightPreviewUrl: savedCustomDesign?.rightPreviewUrl || null,
              garmentImageFront: color?.image || fallbackColor?.image || "",
              garmentImageBack: color?.backImage || fallbackColor?.backImage || color?.image || fallbackColor?.image || "",
              studioStep: snapshot.studioStep,
              studioOpen: true,
              isCompleted: false,
              pendingAction: null,
              status: token ? "SAVED" : "GUEST_DRAFT",
            },
            token
          );
        }}
        onSaveCustomization={async (result) => {
          const activeUuid =
            result.draftUuid ||
            savedCustomDesign?.draftUuid ||
            draftUuid ||
            getOrCreateProductDraftUuid(product.slug);
          setDraftUuid(activeUuid);

          const resultWithUuid: CustomDesignResult = {
            ...result,
            draftUuid: activeUuid,
            selectedColors: selectedColorsSummary,
          };

          setSavedCustomDesign(resultWithUuid);
          if (resultWithUuid.frontLogoUrl) {
            setLogoPreview(resultWithUuid.frontLogoUrl);
            setLogoName(
              resultWithUuid.originalLogoName ||
                resultWithUuid.companyName ||
                "Custom Logo"
            );
          }
          // Sync active preview color without wiping out multi-colour selection
          const colorIndex = product.colors.findIndex(
            (c) => c.name === resultWithUuid.colorName
          );
          if (colorIndex !== -1) {
            setColorIdx(colorIndex);
            setSelectedColorIndices((prev) =>
              addMoreColours
                ? prev.includes(colorIndex)
                  ? prev
                  : [colorIndex, ...prev]
                : [colorIndex]
            );
          }

          // Persist to IndexedDB + S3 + MySQL customization_drafts (works for both guest & logged-in users!)
          const persisted = await saveCustomizationDraft(
            {
              draftUuid: activeUuid,
              userId: user?.id || null,
              productId: product.id,
              productSlug: product.slug,
              productName: product.name,
              productVariantId: resultWithUuid.colorName,
              colorIdx: colorIndex !== -1 ? colorIndex : colorIdx,
              colorName: resultWithUuid.colorName || color.name,
              colorHex: resultWithUuid.colorHex || color.hex,
              selectedColors: selectedColorsSummary,
              selectedSizesQty: qty,
              printText,
              logoName:
                resultWithUuid.originalLogoName ||
                resultWithUuid.companyName ||
                "Custom Logo",
              logoPreview:
                resultWithUuid.croppedLogoUrl ||
                resultWithUuid.frontLogoUrl ||
                resultWithUuid.originalLogoUrl ||
                null,
              originalLogoUrl: resultWithUuid.originalLogoUrl || null,
              originalLogoName: resultWithUuid.originalLogoName || null,
              bgRemovedLogoUrl: resultWithUuid.bgRemovedLogoUrl || null,
              logoColorHex: resultWithUuid.logoColorHex || null,
              croppedLogoUrl:
                resultWithUuid.croppedLogoUrl || resultWithUuid.frontLogoUrl || null,
              cropArea: resultWithUuid.cropArea || null,
              cropDimensions: resultWithUuid.cropDimensions || null,
              autoRemoveBg: resultWithUuid.autoRemoveBg,
              companyName: resultWithUuid.companyName || "",
              customText: resultWithUuid.customText || "",
              selectedColorId: resultWithUuid.selectedColorId ?? null,
              logoAssetId: resultWithUuid.logoAssetId ?? null,
              logoAssetSecret: resultWithUuid.logoAssetSecret ?? null,
              frontPositionPreset: resultWithUuid.frontPositionPreset,
              backPositionPreset: resultWithUuid.backPositionPreset,
              printType: resultWithUuid.printType,
              activeSide: resultWithUuid.activeSide || "front",
              frontElements: resultWithUuid.frontElements,
              backElements: resultWithUuid.backElements,
              leftElements: resultWithUuid.leftElements || [],
              rightElements: resultWithUuid.rightElements || [],
              tipping: resultWithUuid.tipping || null,
              tippingGeometry: resultWithUuid.tippingGeometry || null,
              frontPreviewUrl: resultWithUuid.frontPreviewUrl,
              backPreviewUrl: resultWithUuid.backPreviewUrl,
              leftPreviewUrl: resultWithUuid.leftPreviewUrl || null,
              rightPreviewUrl: resultWithUuid.rightPreviewUrl || null,
              garmentImageFront: resultWithUuid.garmentImageFront,
              garmentImageBack: resultWithUuid.garmentImageBack,
              garmentImageLeft: resultWithUuid.garmentImageLeft || undefined,
              garmentImageRight: resultWithUuid.garmentImageRight || undefined,
              requiredMockupViews: resultWithUuid.requiredMockupViews || ["front", "back"],
              isCompleted: true,
              studioStep: "studio",
              studioOpen: false,
              pendingAction: null,
              status: token ? "SAVED" : "GUEST_DRAFT",
            },
            token
          );

          const normalizedResult = draftToCustomDesignResult(persisted) || resultWithUuid;
          setSavedCustomDesign(normalizedResult);

          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(
                customDesignStorageKey,
                JSON.stringify({
                  ...normalizedResult,
                  // Strip large base64 strings from localStorage so quota never overflows
                  frontPreviewUrl: normalizedResult.frontPreviewUrl?.startsWith("data:")
                    ? ""
                    : normalizedResult.frontPreviewUrl,
                  backPreviewUrl: normalizedResult.backPreviewUrl?.startsWith("data:")
                    ? ""
                    : normalizedResult.backPreviewUrl,
                  leftPreviewUrl: normalizedResult.leftPreviewUrl?.startsWith("data:")
                    ? ""
                    : normalizedResult.leftPreviewUrl,
                  rightPreviewUrl: normalizedResult.rightPreviewUrl?.startsWith("data:")
                    ? ""
                    : normalizedResult.rightPreviewUrl,
                })
              );
            } catch {}
          }

          if (token) {
            const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4010/api";
            fetch(`${backendUrl}/custom-designs`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                draftUuid: activeUuid,
                productId: product.id,
                productSlug: product.slug,
                productName: product.name,
                colorName: normalizedResult.colorName || color.name,
                colorHex: normalizedResult.colorHex || color.hex,
                companyName: normalizedResult.companyName,
                logoUrl: normalizedResult.frontLogoUrl || normalizedResult.backLogoUrl,
                logoName:
                  normalizedResult.originalLogoName ||
                  normalizedResult.companyName ||
                  "Custom Design",
                originalLogoUrl: normalizedResult.originalLogoUrl,
                croppedLogoUrl: normalizedResult.croppedLogoUrl,
                frontLogoUrl: normalizedResult.frontLogoUrl,
                backLogoUrl: normalizedResult.backLogoUrl,
                frontPreviewUrl: normalizedResult.frontPreviewUrl,
                backPreviewUrl: normalizedResult.backPreviewUrl,
                frontPositionPreset: normalizedResult.frontPositionPreset,
                backPositionPreset: normalizedResult.backPositionPreset,
                printLocation: `${normalizedResult.frontPositionPreset} + ${normalizedResult.backPositionPreset}`,
                printType: normalizedResult.printType,
                frontElements: normalizedResult.frontElements,
                backElements: normalizedResult.backElements,
                customizationData: normalizedResult,
                embroideryNotes: normalizedResult.companyName || null,
              }),
            }).catch(() => {});
          }

          logCustomerActivity({
            activityType: "DESIGN_SAVE",
            productId: product.slug,
            productName: product.name,
            details: {
              draftUuid: activeUuid,
              color: normalizedResult.colorName || color.name,
              company: normalizedResult.companyName,
              hasFrontLogo: Boolean(normalizedResult.frontLogoUrl),
              hasBackLogo: Boolean(normalizedResult.backLogoUrl),
            },
          });
        }}
      />

      {/* Minimal flying +1 particle overlay */}
      {flyingParticles.map((p) => (
        <div
          key={p.id}
          style={
            {
              position: "fixed",
              left: `${p.startX}px`,
              top: `${p.startY}px`,
              "--fly-x": `${p.dx}px`,
              "--fly-y": `${p.dy}px`,
              pointerEvents: "none",
              zIndex: 9999,
            } as React.CSSProperties
          }
          className="fly-to-swatch pointer-events-none flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-white shadow-lg"
        >
          +1
        </div>
      ))}

      {/* Mockup Download Success Toast */}
      {downloadSuccessToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl bg-[#231F20] text-white px-5 py-3 shadow-2xl border border-white/10 animate-in slide-in-from-bottom-5 duration-200">
          <CheckCircle2 size={18} className="text-emerald-400" />
          <span className="text-xs sm:text-sm font-bold">
            Your mockup has been downloaded and saved to My Mockups. You can view it anytime from your account.
          </span>
        </div>
      )}
    </div>
  );
}
