"use client";

import type { CropArea } from "@/components/product/design-studio/canvasUtils";
import type {
  CustomerTippingConfig,
  TippingGeometryOffsets,
} from "@/components/product/design-studio/tippingRenderer";
import type {
  CustomDesignResult,
  StudioElement,
} from "@/components/product/design-studio/DesignStudioModal";
import { assetUrl } from "@/lib/site";

const CLIENT_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";

const IDB_NAME = "teeszone_customization_db";
const IDB_VERSION = 1;
const IDB_STORE = "drafts";

const POINTER_STORAGE_KEY = "teeszone-active-drafts-v1";
const GUEST_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USER_DRAFT_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export interface CropDimensions {
  naturalWidth: number;
  naturalHeight: number;
  pixelX: number;
  pixelY: number;
  pixelWidth: number;
  pixelHeight: number;
}

export interface SelectedColorQty {
  colorName: string;
  colorHex: string;
  qtyBySize: Record<string, number>;
  totalQty: number;
}

export interface PersistedCustomizationDraft {
  draftUuid: string;
  guestSecret?: string | null;
  userId?: string | null;
  productId: string;
  productSlug: string;
  productName: string;
  productVariantId?: string | null;
  colorIdx: number;
  colorName: string;
  colorHex: string;
  selectedColors?: SelectedColorQty[];
  selectedSizesQty: Record<string, Record<string, number>>;
  printText?: string;
  logoName?: string | null;
  logoPreview?: string | null;
  originalLogoUrl?: string | null;
  originalLogoKey?: string | null;
  originalLogoName?: string | null;
  bgRemovedLogoUrl?: string | null;
  logoColorHex?: string | null;
  selectedColorId?: number | null;
  logoAssetId?: number | null;
  logoAssetSecret?: string | null;
  croppedLogoUrl?: string | null;
  croppedLogoKey?: string | null;
  cropArea?: CropArea | null;
  cropDimensions?: CropDimensions | null;
  autoRemoveBg?: boolean;
  companyName?: string;
  customText?: string;
  frontPositionPreset?: "Left Chest" | "Right Chest" | "Center Chest";
  backPositionPreset?: "Upper Back" | "Center Back" | "Full Back" | "None";
  printType?: "Embroidery" | "Printing" | "Tipping" | string;
  isCompleted?: boolean;
  requiredMockupViews?: string[];
  generatedMockupUrl?: string | null;
  generatedMockupKey?: string | null;
  activeSide?: "front" | "back" | "left" | "right";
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
  frontPreviewUrl?: string | null;
  frontPreviewKey?: string | null;
  backPreviewUrl?: string | null;
  backPreviewKey?: string | null;
  leftPreviewUrl?: string | null;
  leftPreviewKey?: string | null;
  rightPreviewUrl?: string | null;
  rightPreviewKey?: string | null;
  garmentImageFront?: string;
  garmentImageBack?: string;
  garmentImageLeft?: string;
  garmentImageRight?: string;
  tipping?: CustomerTippingConfig | null;
  tippingGeometry?: TippingGeometryOffsets | null;
  studioStep?: "upload" | "crop" | "studio";
  studioOpen?: boolean;
  pendingAction?: "buy_now" | "add_to_cart" | null;
  status: "GUEST_DRAFT" | "SAVED" | "CART" | "ORDERED";
  updatedAt: number;
  expiresAt: number;
}

export interface DraftPointer {
  draftUuid: string;
  guestSecret?: string | null;
  userId?: string | null;
  productSlug: string;
  pendingAction?: "buy_now" | "add_to_cart" | null;
  updatedAt: number;
}

export function generateDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tz_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

// ========================================================
// Lightweight Pointer Storage (sessionStorage + localStorage)
// Stores ONLY small identifiers & metadata (no images/blobs)
// ========================================================

export function readDraftPointers(): Record<string, DraftPointer> {
  if (typeof window === "undefined") return {};
  const merged: Record<string, DraftPointer> = {};

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = storage.getItem(POINTER_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, DraftPointer>;
      if (parsed && typeof parsed === "object") {
        for (const [slug, ptr] of Object.entries(parsed)) {
          if (!ptr?.draftUuid) continue;
          if (!merged[slug] || (ptr.updatedAt || 0) > (merged[slug].updatedAt || 0)) {
            merged[slug] = ptr;
          }
        }
      }
    } catch {
      // Ignore storage access failures
    }
  }

  return merged;
}

export function writeDraftPointer(pointer: DraftPointer): void {
  if (typeof window === "undefined") return;
  const current = readDraftPointers();
  current[pointer.productSlug] = pointer;
  const serialized = JSON.stringify(current);
  try {
    window.sessionStorage.setItem(POINTER_STORAGE_KEY, serialized);
  } catch {}
  try {
    window.localStorage.setItem(POINTER_STORAGE_KEY, serialized);
  } catch {}
}

export function getDraftPointerForProduct(productSlug: string): DraftPointer | null {
  const all = readDraftPointers();
  return all[productSlug] || null;
}

export function removeDraftPointer(productSlug: string): void {
  if (typeof window === "undefined") return;
  const current = readDraftPointers();
  delete current[productSlug];
  const serialized = JSON.stringify(current);
  try {
    window.sessionStorage.setItem(POINTER_STORAGE_KEY, serialized);
  } catch {}
  try {
    window.localStorage.setItem(POINTER_STORAGE_KEY, serialized);
  } catch {}
}

export function getOrCreateProductDraftUuid(productSlug: string): string {
  const existing = getDraftPointerForProduct(productSlug);
  if (existing?.draftUuid) return existing.draftUuid;
  const draftUuid = generateDraftUuid();
  writeDraftPointer({
    draftUuid,
    productSlug,
    updatedAt: Date.now(),
  });
  return draftUuid;
}

// ========================================================
// IndexedDB Storage (Durable Fallback for Logos & State)
// ========================================================

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: "draftUuid" });
          store.createIndex("productSlug", "productSlug", { unique: false });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPutDraft(draft: PersistedCustomizationDraft): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      store.put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetDraftByUuid(
  draftUuid: string
): Promise<PersistedCustomizationDraft | null> {
  const db = await openIdb();
  if (!db || !draftUuid) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(draftUuid);
      req.onsuccess = () => resolve((req.result as PersistedCustomizationDraft) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetLatestDraftByProduct(
  productSlug: string,
  userId?: string | null
): Promise<PersistedCustomizationDraft | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const index = store.index("productSlug");
      const req = index.getAll(productSlug);
      req.onsuccess = () => {
        const rows = (req.result as PersistedCustomizationDraft[]) || [];
        const now = Date.now();
        const valid = rows
          .filter((r) => {
            if (r.status === "ORDERED") return false;
            if (r.expiresAt && r.expiresAt < now) return false;
            if (r.userId && userId && r.userId !== userId) return false;
            if (r.userId && !userId) return false;
            return true;
          })
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(valid[0] || null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetAllPendingGuestDrafts(): Promise<PersistedCustomizationDraft[]> {
  const db = await openIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as PersistedCustomizationDraft[]) || [];
        const now = Date.now();
        resolve(
          rows.filter(
            (r) =>
              !r.userId &&
              r.status === "GUEST_DRAFT" &&
              (!r.expiresAt || r.expiresAt > now)
          )
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbDeleteDraft(draftUuid: string): Promise<void> {
  const db = await openIdb();
  if (!db || !draftUuid) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(draftUuid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ========================================================
// Asset Normalization & S3 Upload Helper
// ========================================================

export function normalizeMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (url.includes("/api/upload/media/")) {
    const idx = url.indexOf("/api/upload/media/");
    return assetUrl(url.slice(idx));
  }
  return assetUrl(url);
}

async function uploadDataUrlToS3(
  dataUrl: string,
  kind: string,
  draftUuid: string,
  fileName: string,
  token?: string | null,
  guestSecret?: string | null,
  productSlug?: string | null
): Promise<{ url: string; key: string | null } | null> {
  if (!dataUrl || !dataUrl.startsWith("data:")) {
    return null;
  }
  try {
    const res = await fetch(`${CLIENT_API_URL}/customization-drafts/upload-logo`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(guestSecret ? { "x-draft-secret": guestSecret } : {}),
      },
      body: JSON.stringify({
        dataUrl,
        fileName,
        kind,
        draftUuid,
        ...(productSlug ? { productSlug } : {}),
        guestSecret: guestSecret || undefined,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const data = json?.data;
    if (data?.storedInS3 && data?.url) {
      return {
        url: normalizeMediaUrl(data.url) || data.url,
        key: data.key || null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveElementsWithS3(
  elements: StudioElement[],
  side: "front" | "back" | "left" | "right",
  draftUuid: string,
  uploadCache: Map<string, { url: string; key: string | null }>,
  token?: string | null,
  guestSecret?: string | null,
  productSlug?: string | null
): Promise<StudioElement[]> {
  const out: StudioElement[] = [];
  for (const el of elements) {
    let nextEl = { ...el };
    if (nextEl.imageUrl && nextEl.imageUrl.startsWith("data:")) {
      let uploaded = uploadCache.get(nextEl.imageUrl);
      if (!uploaded) {
        const res = await uploadDataUrlToS3(
          nextEl.imageUrl,
          `${side}-${nextEl.type}`,
          draftUuid,
          `${nextEl.name || "logo"}.png`,
          token,
          guestSecret,
          productSlug
        );
        if (res) {
          uploadCache.set(nextEl.imageUrl, res);
          uploaded = res;
        }
      }
      if (uploaded) {
        nextEl = { ...nextEl, imageUrl: uploaded.url };
      }
    }
    if (nextEl.rawUploadedUrl && nextEl.rawUploadedUrl.startsWith("data:")) {
      let uploadedRaw = uploadCache.get(nextEl.rawUploadedUrl);
      if (!uploadedRaw) {
        const res = await uploadDataUrlToS3(
          nextEl.rawUploadedUrl,
          "original",
          draftUuid,
          `${nextEl.name || "original-logo"}.png`,
          token,
          guestSecret,
          productSlug
        );
        if (res) {
          uploadCache.set(nextEl.rawUploadedUrl, res);
          uploadedRaw = res;
        }
      }
      if (uploadedRaw) {
        nextEl = { ...nextEl, rawUploadedUrl: uploadedRaw.url };
      }
    }
    out.push(nextEl);
  }
  return out;
}

// ========================================================
// High-level Save, Claim, Load, Clear Operations
// ========================================================

export async function saveCustomizationDraft(
  draftInput: Omit<PersistedCustomizationDraft, "updatedAt" | "expiresAt" | "status"> & {
    status?: PersistedCustomizationDraft["status"];
  },
  token?: string | null
): Promise<PersistedCustomizationDraft> {
  const now = Date.now();
  const pointer = getDraftPointerForProduct(draftInput.productSlug);
  const existingIdb = await idbGetDraftByUuid(draftInput.draftUuid);

  const guestSecret =
    draftInput.guestSecret ||
    existingIdb?.guestSecret ||
    (pointer?.draftUuid === draftInput.draftUuid ? pointer.guestSecret : null) ||
    null;

  let draft: PersistedCustomizationDraft = {
    ...draftInput,
    guestSecret,
    status: draftInput.status || (token ? "SAVED" : "GUEST_DRAFT"),
    updatedAt: now,
    expiresAt: now + (token ? USER_DRAFT_TTL_MS : GUEST_DRAFT_TTL_MS),
  };

  // 1. Persist immediately to IndexedDB & lightweight storage so nothing is lost even if offline
  await idbPutDraft(draft);
  writeDraftPointer({
    draftUuid: draft.draftUuid,
    guestSecret: draft.guestSecret,
    userId: draft.userId || null,
    productSlug: draft.productSlug,
    pendingAction: draft.pendingAction || null,
    updatedAt: now,
  });

  // 2. Upload any data-URL assets to S3 (deduplicated via uploadCache)
  const uploadCache = new Map<string, { url: string; key: string | null }>();
  const logoName = draft.originalLogoName || draft.logoName || "logo.png";

  let serverOriginalUrl = draft.originalLogoUrl || null;
  let serverOriginalKey = draft.originalLogoKey || null;
  if (serverOriginalUrl && serverOriginalUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverOriginalUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverOriginalUrl,
        "original",
        draft.draftUuid,
        logoName,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverOriginalUrl, uploaded);
      serverOriginalUrl = uploaded.url;
      serverOriginalKey = uploaded.key;
    }
  }

  let serverBgRemovedUrl = draft.bgRemovedLogoUrl || null;
  let serverBgRemovedKey: string | null = null;
  if (serverBgRemovedUrl && serverBgRemovedUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverBgRemovedUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverBgRemovedUrl,
        "bg-removed",
        draft.draftUuid,
        `nobg-${logoName}`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverBgRemovedUrl, uploaded);
      serverBgRemovedUrl = uploaded.url;
      serverBgRemovedKey = uploaded.key;
    }
  }

  let serverCroppedUrl = draft.croppedLogoUrl || null;
  let serverCroppedKey = draft.croppedLogoKey || null;
  if (serverCroppedUrl && serverCroppedUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverCroppedUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverCroppedUrl,
        "cropped",
        draft.draftUuid,
        `cropped-${logoName}`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverCroppedUrl, uploaded);
      serverCroppedUrl = uploaded.url;
      serverCroppedKey = uploaded.key;
    }
  }

  let serverFrontPreviewUrl = draft.frontPreviewUrl || null;
  let serverFrontPreviewKey = draft.frontPreviewKey || null;
  if (serverFrontPreviewUrl && serverFrontPreviewUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverFrontPreviewUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverFrontPreviewUrl,
        "front-preview",
        draft.draftUuid,
        `front-preview-${draft.productSlug}.png`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverFrontPreviewUrl, uploaded);
      serverFrontPreviewUrl = uploaded.url;
      serverFrontPreviewKey = uploaded.key;
    }
  }

  let serverBackPreviewUrl = draft.backPreviewUrl || null;
  let serverBackPreviewKey = draft.backPreviewKey || null;
  if (serverBackPreviewUrl && serverBackPreviewUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverBackPreviewUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverBackPreviewUrl,
        "back-preview",
        draft.draftUuid,
        `back-preview-${draft.productSlug}.png`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverBackPreviewUrl, uploaded);
      serverBackPreviewUrl = uploaded.url;
      serverBackPreviewKey = uploaded.key;
    }
  }

  let serverLeftPreviewUrl = draft.leftPreviewUrl || null;
  let serverLeftPreviewKey = draft.leftPreviewKey || null;
  if (serverLeftPreviewUrl && serverLeftPreviewUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverLeftPreviewUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverLeftPreviewUrl,
        "left-preview",
        draft.draftUuid,
        `left-preview-${draft.productSlug}.png`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverLeftPreviewUrl, uploaded);
      serverLeftPreviewUrl = uploaded.url;
      serverLeftPreviewKey = uploaded.key;
    }
  }

  let serverRightPreviewUrl = draft.rightPreviewUrl || null;
  let serverRightPreviewKey = draft.rightPreviewKey || null;
  if (serverRightPreviewUrl && serverRightPreviewUrl.startsWith("data:")) {
    const cached = uploadCache.get(serverRightPreviewUrl);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverRightPreviewUrl,
        "right-preview",
        draft.draftUuid,
        `right-preview-${draft.productSlug}.png`,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverRightPreviewUrl, uploaded);
      serverRightPreviewUrl = uploaded.url;
      serverRightPreviewKey = uploaded.key;
    }
  }

  const resolvedFrontElements = await resolveElementsWithS3(
    draft.frontElements || draft.customization?.views?.front?.layers || [],
    "front",
    draft.draftUuid,
    uploadCache,
    token,
    guestSecret,
    draft.productSlug
  );
  const resolvedBackElements = await resolveElementsWithS3(
    draft.backElements || draft.customization?.views?.back?.layers || [],
    "back",
    draft.draftUuid,
    uploadCache,
    token,
    guestSecret,
    draft.productSlug
  );
  const resolvedLeftElements = await resolveElementsWithS3(
    draft.leftElements || draft.customization?.views?.left?.layers || [],
    "left",
    draft.draftUuid,
    uploadCache,
    token,
    guestSecret,
    draft.productSlug
  );
  const resolvedRightElements = await resolveElementsWithS3(
    draft.rightElements || draft.customization?.views?.right?.layers || [],
    "right",
    draft.draftUuid,
    uploadCache,
    token,
    guestSecret,
    draft.productSlug
  );

  // Also resolve logoPreview if it was uploaded in the simple modal
  let serverLogoPreview = draft.logoPreview || null;
  if (serverLogoPreview && serverLogoPreview.startsWith("data:")) {
    const cached = uploadCache.get(serverLogoPreview);
    const uploaded =
      cached ||
      (await uploadDataUrlToS3(
        serverLogoPreview,
        "simple-logo",
        draft.draftUuid,
        logoName,
        token,
        guestSecret,
        draft.productSlug
      ));
    if (uploaded) {
      uploadCache.set(serverLogoPreview, uploaded);
      serverLogoPreview = uploaded.url;
    }
  }

  // 3. Persist draft metadata + S3 URLs to backend MySQL
  try {
    const res = await fetch(`${CLIENT_API_URL}/customization-drafts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(guestSecret ? { "x-draft-secret": guestSecret } : {}),
      },
      body: JSON.stringify({
        draftUuid: draft.draftUuid,
        guestSecret: guestSecret || undefined,
        productId: draft.productId,
        productSlug: draft.productSlug,
        productName: draft.productName,
        productVariantId: draft.productVariantId || null,
        colorName: draft.colorName,
        colorHex: draft.colorHex,
        selectedColors: draft.selectedColors || null,
        printType: draft.printType || null,
        originalLogoUrl: serverOriginalUrl,
        originalLogoKey: serverOriginalKey,
        bgRemovedLogoUrl: serverBgRemovedUrl,
        bgRemovedLogoKey: serverBgRemovedKey,
        croppedLogoUrl: serverCroppedUrl,
        croppedLogoKey: serverCroppedKey,
        frontPreviewUrl: serverFrontPreviewUrl,
        frontPreviewKey: serverFrontPreviewKey,
        backPreviewUrl: serverBackPreviewUrl,
        backPreviewKey: serverBackPreviewKey,
        leftPreviewUrl: serverLeftPreviewUrl,
        leftPreviewKey: serverLeftPreviewKey,
        rightPreviewUrl: serverRightPreviewUrl,
        rightPreviewKey: serverRightPreviewKey,
        generatedMockupUrl: draft.generatedMockupUrl || null,
        generatedMockupKey: draft.generatedMockupKey || null,
        requiredMockupViews: draft.requiredMockupViews || null,
        isCompleted: Boolean(draft.isCompleted),
        status: draft.status,
        customizationData: {
          ...draft,
          isCompleted: Boolean(draft.isCompleted),
          originalLogoUrl: serverOriginalUrl,
          originalLogoKey: serverOriginalKey,
          bgRemovedLogoUrl: serverBgRemovedUrl,
          bgRemovedLogoKey: serverBgRemovedKey,
          croppedLogoUrl: serverCroppedUrl,
          croppedLogoKey: serverCroppedKey,
          frontPreviewUrl: serverFrontPreviewUrl,
          frontPreviewKey: serverFrontPreviewKey,
          backPreviewUrl: serverBackPreviewUrl,
          backPreviewKey: serverBackPreviewKey,
          leftPreviewUrl: serverLeftPreviewUrl,
          leftPreviewKey: serverLeftPreviewKey,
          rightPreviewUrl: serverRightPreviewUrl,
          rightPreviewKey: serverRightPreviewKey,
          logoPreview: serverLogoPreview,
          frontElements: resolvedFrontElements,
          backElements: resolvedBackElements,
          leftElements: resolvedLeftElements,
          rightElements: resolvedRightElements,
          customization: {
            views: {
              front: { layers: resolvedFrontElements },
              back: { layers: resolvedBackElements },
              left: { layers: resolvedLeftElements },
              right: { layers: resolvedRightElements },
            },
          },
        },
      }),
    });

    if (res.ok) {
      const json = await res.json();
      const remote = json?.data?.draft;
      if (remote) {
        const returnedSecret = remote.guestSecret || guestSecret || null;
        draft = {
          ...draft,
          guestSecret: returnedSecret,
          userId: remote.userId || draft.userId || null,
          originalLogoUrl: normalizeMediaUrl(remote.originalLogoUrl) || serverOriginalUrl || draft.originalLogoUrl,
          originalLogoKey: remote.originalLogoKey || serverOriginalKey,
          croppedLogoUrl: normalizeMediaUrl(remote.croppedLogoUrl) || serverCroppedUrl || draft.croppedLogoUrl,
          croppedLogoKey: remote.croppedLogoKey || serverCroppedKey,
          frontPreviewUrl: normalizeMediaUrl(remote.frontPreviewUrl) || serverFrontPreviewUrl || draft.frontPreviewUrl,
          frontPreviewKey: remote.frontPreviewKey || serverFrontPreviewKey,
          backPreviewUrl: normalizeMediaUrl(remote.backPreviewUrl) || serverBackPreviewUrl || draft.backPreviewUrl,
          backPreviewKey: remote.backPreviewKey || serverBackPreviewKey,
          leftPreviewUrl: normalizeMediaUrl(serverLeftPreviewUrl) || draft.leftPreviewUrl,
          leftPreviewKey: serverLeftPreviewKey || draft.leftPreviewKey,
          rightPreviewUrl: normalizeMediaUrl(serverRightPreviewUrl) || draft.rightPreviewUrl,
          rightPreviewKey: serverRightPreviewKey || draft.rightPreviewKey,
          frontElements: resolvedFrontElements,
          backElements: resolvedBackElements,
          leftElements: resolvedLeftElements,
          rightElements: resolvedRightElements,
          logoPreview: serverLogoPreview || draft.logoPreview,
          status: remote.status || draft.status,
        };

        await idbPutDraft(draft);
        writeDraftPointer({
          draftUuid: draft.draftUuid,
          guestSecret: returnedSecret,
          userId: draft.userId || null,
          productSlug: draft.productSlug,
          pendingAction: draft.pendingAction || null,
          updatedAt: Date.now(),
        });
      }
    }
  } catch {
    // Backend unavailable; IndexedDB & pointer already saved cleanly
  }

  return draft;
}

/**
 * Claims all pending guest customization drafts onto the authenticated user account.
 * Runs right after Login, Registration, or Google Sign-In.
 */
export async function claimAllGuestDraftsForUser(
  token: string,
  userId?: string
): Promise<void> {
  if (!token || typeof window === "undefined") return;

  const pointers = Object.values(readDraftPointers());
  const idbGuestDrafts = await idbGetAllPendingGuestDrafts();

  const candidateMap = new Map<string, { draftUuid: string; guestSecret?: string | null }>();
  for (const ptr of pointers) {
    if (ptr.draftUuid && (!ptr.userId || ptr.userId === userId)) {
      candidateMap.set(ptr.draftUuid, {
        draftUuid: ptr.draftUuid,
        guestSecret: ptr.guestSecret || null,
      });
    }
  }
  for (const d of idbGuestDrafts) {
    if (d.draftUuid && !candidateMap.has(d.draftUuid)) {
      candidateMap.set(d.draftUuid, {
        draftUuid: d.draftUuid,
        guestSecret: d.guestSecret || null,
      });
    }
  }

  const candidates = Array.from(candidateMap.values());
  if (candidates.length === 0) return;

  // 1. Attempt claiming existing backend guest drafts
  const claimedUuids = new Set<string>();
  try {
    const res = await fetch(`${CLIENT_API_URL}/customization-drafts/claim`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ drafts: candidates }),
    });
    if (res.ok) {
      const json = await res.json();
      const claimedDrafts = (json?.data?.drafts || []) as Array<Record<string, unknown>>;
      for (const remote of claimedDrafts) {
        const remoteDraftUuid = String(remote.draftUuid || "");
        if (!remoteDraftUuid) continue;
        claimedUuids.add(remoteDraftUuid);
        const existingIdb = await idbGetDraftByUuid(remoteDraftUuid);
        const remoteData = (remote.customizationData || {}) as Partial<PersistedCustomizationDraft>;
        const merged: PersistedCustomizationDraft = {
          ...(existingIdb || ({} as PersistedCustomizationDraft)),
          ...remoteData,
          draftUuid: remoteDraftUuid,
          guestSecret: null,
          userId: (remote.userId as string | null) || userId || null,
          productId: String(remote.productId || existingIdb?.productId || ""),
          productSlug: String(remote.productSlug || existingIdb?.productSlug || ""),
          productName: String(remote.productName || existingIdb?.productName || ""),
          colorName: String(remote.colorName || existingIdb?.colorName || ""),
          colorHex: String(remote.colorHex || existingIdb?.colorHex || "#1E1E1E"),
          originalLogoUrl:
            normalizeMediaUrl(remote.originalLogoUrl as string | null) ||
            existingIdb?.originalLogoUrl ||
            null,
          originalLogoKey: (remote.originalLogoKey as string | null) || existingIdb?.originalLogoKey || null,
          croppedLogoUrl:
            normalizeMediaUrl(remote.croppedLogoUrl as string | null) ||
            existingIdb?.croppedLogoUrl ||
            null,
          croppedLogoKey: (remote.croppedLogoKey as string | null) || existingIdb?.croppedLogoKey || null,
          frontPreviewUrl:
            normalizeMediaUrl(remote.frontPreviewUrl as string | null) ||
            existingIdb?.frontPreviewUrl ||
            null,
          frontPreviewKey: (remote.frontPreviewKey as string | null) || existingIdb?.frontPreviewKey || null,
          backPreviewUrl:
            normalizeMediaUrl(remote.backPreviewUrl as string | null) ||
            existingIdb?.backPreviewUrl ||
            null,
          backPreviewKey: (remote.backPreviewKey as string | null) || existingIdb?.backPreviewKey || null,
          status: (remote.status as PersistedCustomizationDraft["status"]) || "SAVED",
          updatedAt: Date.now(),
          expiresAt: Date.now() + USER_DRAFT_TTL_MS,
        };
        await idbPutDraft(merged);
        if (merged.productSlug) {
          writeDraftPointer({
            draftUuid: merged.draftUuid,
            guestSecret: null,
            userId: merged.userId,
            productSlug: merged.productSlug,
            pendingAction: merged.pendingAction || null,
            updatedAt: Date.now(),
          });
        }
      }
    }
  } catch {
    // Ignore network error; fallback below still preserves IndexedDB
  }

  // 2. For any IndexedDB-only guest drafts that were not yet on backend, push them under user's account
  for (const d of idbGuestDrafts) {
    if (!claimedUuids.has(d.draftUuid)) {
      const updatedLocal: PersistedCustomizationDraft = {
        ...d,
        userId: userId || null,
        status: "SAVED",
        updatedAt: Date.now(),
        expiresAt: Date.now() + USER_DRAFT_TTL_MS,
      };
      await saveCustomizationDraft(updatedLocal, token);
    }
  }
}

/**
 * Restores a saved customization draft for a product from:
 * 1. Explicit draftUuid (from ?draft=... URL param or storage pointer) -> backend + IndexedDB
 * 2. Authenticated user's latest backend draft for productSlug
 * 3. IndexedDB latest draft for productSlug
 * 4. Legacy localStorage user/guest key fallback
 */
export async function loadRestorableDraft(
  productSlug: string,
  token?: string | null,
  userId?: string | null,
  urlDraftUuid?: string | null
): Promise<PersistedCustomizationDraft | null> {
  const pointer = getDraftPointerForProduct(productSlug);
  const candidateUuid = urlDraftUuid || pointer?.draftUuid || null;
  const candidateSecret =
    (candidateUuid && pointer?.draftUuid === candidateUuid ? pointer.guestSecret : null) ||
    null;

  // 1. Try backend by exact urlDraftUuid (only when explicitly requested via URL & authenticated)
  if (urlDraftUuid && token) {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (candidateSecret) headers["x-draft-secret"] = candidateSecret;
      const res = await fetch(
        `${CLIENT_API_URL}/customization-drafts/${encodeURIComponent(urlDraftUuid)}`,
        { headers }
      );
      if (res.ok) {
        const json = await res.json();
        const remote = json?.data?.draft;
        if (remote && remote.productSlug === productSlug && remote.status !== "ORDERED") {
          const idbFallback = await idbGetDraftByUuid(urlDraftUuid);
          const remoteData = (remote.customizationData || {}) as Partial<PersistedCustomizationDraft>;
          const restored: PersistedCustomizationDraft = {
            ...(idbFallback || ({} as PersistedCustomizationDraft)),
            ...remoteData,
            draftUuid: remote.draftUuid,
            guestSecret: candidateSecret || idbFallback?.guestSecret || null,
            userId: remote.userId || userId || null,
            productId: remote.productId || idbFallback?.productId || "",
            productSlug: remote.productSlug,
            productName: remote.productName,
            colorName: remote.colorName || remoteData.colorName || "",
            colorHex: remote.colorHex || remoteData.colorHex || "",
            selectedColors: remote.selectedColors ?? remoteData.selectedColors ?? idbFallback?.selectedColors,
            printType: remote.printType || remoteData.printType || idbFallback?.printType,
            originalLogoUrl:
              normalizeMediaUrl(remote.originalLogoUrl) ||
              idbFallback?.originalLogoUrl ||
              null,
            croppedLogoUrl:
              normalizeMediaUrl(remote.croppedLogoUrl) ||
              idbFallback?.croppedLogoUrl ||
              null,
            frontPreviewUrl:
              normalizeMediaUrl(remote.frontPreviewUrl) ||
              idbFallback?.frontPreviewUrl ||
              null,
            backPreviewUrl:
              normalizeMediaUrl(remote.backPreviewUrl) ||
              idbFallback?.backPreviewUrl ||
              null,
            status: remote.status,
            updatedAt: Date.now(),
            expiresAt: remote.expiresAt
              ? new Date(remote.expiresAt).getTime()
              : Date.now() + USER_DRAFT_TTL_MS,
          };
          await idbPutDraft(restored);
          return restored;
        }
      }
    } catch {
      // Fall through to IndexedDB / by-product lookup
    }
  }

  // Check IndexedDB for exact draftUuid
  if (candidateUuid) {
    const idbExact = await idbGetDraftByUuid(candidateUuid);
    if (
      idbExact &&
      idbExact.productSlug === productSlug &&
      idbExact.status !== "ORDERED" &&
      (!idbExact.userId || idbExact.userId === userId)
    ) {
      return idbExact;
    }
  }

  // 2. If authenticated, check latest backend draft for this product
  if (token) {
    try {
      const res = await fetch(
        `${CLIENT_API_URL}/customization-drafts/by-product/${encodeURIComponent(productSlug)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const json = await res.json();
        const remote = json?.data?.draft;
        if (remote && remote.status !== "ORDERED") {
          const idbFallback = await idbGetDraftByUuid(remote.draftUuid);
          const remoteData = (remote.customizationData || {}) as Partial<PersistedCustomizationDraft>;
          const restored: PersistedCustomizationDraft = {
            ...(idbFallback || ({} as PersistedCustomizationDraft)),
            ...remoteData,
            draftUuid: remote.draftUuid,
            userId: remote.userId || userId || null,
            productId: remote.productId || "",
            productSlug: remote.productSlug,
            productName: remote.productName,
            colorName: remote.colorName || remoteData.colorName || "",
            colorHex: remote.colorHex || remoteData.colorHex || "",
            selectedColors: remote.selectedColors ?? remoteData.selectedColors ?? idbFallback?.selectedColors,
            printType: remote.printType || remoteData.printType || idbFallback?.printType,
            originalLogoUrl:
              normalizeMediaUrl(remote.originalLogoUrl) ||
              idbFallback?.originalLogoUrl ||
              null,
            croppedLogoUrl:
              normalizeMediaUrl(remote.croppedLogoUrl) ||
              idbFallback?.croppedLogoUrl ||
              null,
            frontPreviewUrl:
              normalizeMediaUrl(remote.frontPreviewUrl) ||
              idbFallback?.frontPreviewUrl ||
              null,
            backPreviewUrl:
              normalizeMediaUrl(remote.backPreviewUrl) ||
              idbFallback?.backPreviewUrl ||
              null,
            status: remote.status,
            updatedAt: Date.now(),
            expiresAt: remote.expiresAt
              ? new Date(remote.expiresAt).getTime()
              : Date.now() + USER_DRAFT_TTL_MS,
          };
          await idbPutDraft(restored);
          writeDraftPointer({
            draftUuid: restored.draftUuid,
            userId: restored.userId,
            productSlug: restored.productSlug,
            pendingAction: restored.pendingAction || null,
            updatedAt: Date.now(),
          });
          return restored;
        }
      }
    } catch {
      // Ignore network errors
    }
  }

  // 3. Fallback to IndexedDB latest draft for this product
  const idbLatest = await idbGetLatestDraftByProduct(productSlug, userId);
  if (idbLatest) {
    return idbLatest;
  }

  return null;
}

export async function clearCustomizationDraftStorage(
  productSlug: string,
  draftUuid?: string | null,
  token?: string | null
): Promise<void> {
  const pointer = getDraftPointerForProduct(productSlug);
  const targetUuid = draftUuid || pointer?.draftUuid || null;
  const secret =
    pointer?.draftUuid === targetUuid ? pointer?.guestSecret || null : null;

  removeDraftPointer(productSlug);
  if (targetUuid) {
    await idbDeleteDraft(targetUuid);
    try {
      await fetch(
        `${CLIENT_API_URL}/customization-drafts/${encodeURIComponent(targetUuid)}`,
        {
          method: "DELETE",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(secret ? { "x-draft-secret": secret } : {}),
          },
        }
      );
    } catch {
      // Ignore network failures on cleanup
    }
  }
}

export function draftToCustomDesignResult(
  draft: PersistedCustomizationDraft
): CustomDesignResult | null {
  // Never display unfinished drafts in "Your Customised Design" until user actually clicks Done
  const isExplicitlyIncomplete = draft.isCompleted === false;
  const hasCompletedLegacyState =
    draft.isCompleted === undefined &&
    Boolean(draft.frontPreviewUrl) &&
    !draft.studioOpen &&
    (draft.status === "SAVED" || draft.status === "CART");
  if (isExplicitlyIncomplete || (!draft.isCompleted && !hasCompletedLegacyState)) {
    return null;
  }

  const frontRawLayers =
    draft.frontElements && draft.frontElements.length > 0
      ? draft.frontElements
      : draft.customization?.views?.front?.layers || [];
  const backRawLayers =
    draft.backElements && draft.backElements.length > 0
      ? draft.backElements
      : draft.customization?.views?.back?.layers || [];
  const leftRawLayers =
    draft.leftElements && draft.leftElements.length > 0
      ? draft.leftElements
      : draft.customization?.views?.left?.layers || [];
  const rightRawLayers =
    draft.rightElements && draft.rightElements.length > 0
      ? draft.rightElements
      : draft.customization?.views?.right?.layers || [];

  const hasTipping = Boolean(
    draft.tipping &&
      ((draft.tipping.tippingType && draft.tipping.tippingType !== "none") ||
        draft.tipping.collar?.type !== "none" ||
        draft.tipping.leftSleeve?.type !== "none" ||
        draft.tipping.rightSleeve?.type !== "none" ||
        draft.tipping.backCollar?.type !== "none" ||
        draft.tipping.backLeftSleeve?.type !== "none" ||
        draft.tipping.backRightSleeve?.type !== "none")
  );
  if (
    !draft.frontPreviewUrl &&
    !draft.backPreviewUrl &&
    !draft.leftPreviewUrl &&
    !draft.rightPreviewUrl &&
    !hasTipping &&
    frontRawLayers.length === 0 &&
    backRawLayers.length === 0 &&
    leftRawLayers.length === 0 &&
    rightRawLayers.length === 0
  ) {
    return null;
  }

  const normalizeElements = (els: StudioElement[] = []) =>
    els.map((el) => ({
      ...el,
      imageUrl: normalizeMediaUrl(el.imageUrl) || el.imageUrl,
      rawUploadedUrl: normalizeMediaUrl(el.rawUploadedUrl) || el.rawUploadedUrl,
    }));

  const normFront = normalizeElements(frontRawLayers);
  const normBack = normalizeElements(backRawLayers);
  const normLeft = normalizeElements(leftRawLayers);
  const normRight = normalizeElements(rightRawLayers);

  const hasLeftElements = normLeft.some((el) => el.visible !== false);
  const hasRightElements = normRight.some((el) => el.visible !== false);
  const normalizedPrintType =
    draft.printType === "Tipping"
      ? "Tipping"
      : draft.printType === "Embroidery"
        ? "Embroidery"
        : "Printing";

  return {
    draftUuid: draft.draftUuid,
    productId: draft.productId,
    productSlug: draft.productSlug,
    productName: draft.productName,
    colorName: draft.colorName || "Black",
    colorHex: draft.colorHex || "#1E1E1E",
    garmentImageFront: draft.garmentImageFront || "",
    garmentImageBack: draft.garmentImageBack || "",
    garmentImageLeft: draft.garmentImageLeft || "",
    garmentImageRight: draft.garmentImageRight || "",
    frontPreviewUrl:
      normalizeMediaUrl(draft.frontPreviewUrl) ||
      draft.garmentImageFront ||
      "",
    backPreviewUrl:
      normalizeMediaUrl(draft.backPreviewUrl) ||
      normalizeMediaUrl(draft.frontPreviewUrl) ||
      draft.garmentImageBack ||
      "",
    leftPreviewUrl: hasLeftElements ? normalizeMediaUrl(draft.leftPreviewUrl) || null : null,
    rightPreviewUrl: hasRightElements ? normalizeMediaUrl(draft.rightPreviewUrl) || null : null,
    frontLogoUrl:
      normalizeMediaUrl(
        draft.croppedLogoUrl ||
          frontRawLayers.find((e) => e.type === "logo")?.imageUrl
      ) || null,
    backLogoUrl:
      normalizeMediaUrl(
        backRawLayers.find((e) => e.type === "logo")?.imageUrl
      ) || null,
    leftLogoUrl:
      normalizeMediaUrl(
        leftRawLayers.find((e) => e.type === "logo")?.imageUrl
      ) || null,
    rightLogoUrl:
      normalizeMediaUrl(
        rightRawLayers.find((e) => e.type === "logo")?.imageUrl
      ) || null,
    originalLogoUrl: normalizeMediaUrl(draft.originalLogoUrl),
    originalLogoName: draft.originalLogoName || draft.logoName || undefined,
    bgRemovedLogoUrl: normalizeMediaUrl(draft.bgRemovedLogoUrl),
    logoColorHex: draft.logoColorHex || null,
    selectedColorId: draft.selectedColorId ?? null,
    logoAssetId: draft.logoAssetId ?? null,
    logoAssetSecret: draft.logoAssetSecret ?? null,
    croppedLogoUrl: normalizeMediaUrl(draft.croppedLogoUrl),
    cropArea: draft.cropArea || null,
    cropDimensions: draft.cropDimensions || null,
    autoRemoveBg: draft.autoRemoveBg ?? false,
    companyName: draft.companyName || "",
    customText: draft.customText || "",
    selectedColors: draft.selectedColors,
    activeSide: draft.activeSide || "front",
    frontPositionPreset: draft.frontPositionPreset || "Left Chest",
    backPositionPreset: draft.backPositionPreset || "Upper Back",
    printType: normalizedPrintType,
    isCompleted: true,
    requiredMockupViews: draft.requiredMockupViews || [
      "front",
      "back",
      ...(hasLeftElements ? ["left"] : []),
      ...(hasRightElements ? ["right"] : []),
    ],
    generatedMockupUrl: normalizeMediaUrl(draft.generatedMockupUrl) || null,
    frontElements: normFront,
    backElements: normBack,
    leftElements: normLeft,
    rightElements: normRight,
    customization: {
      views: {
        front: { layers: normFront },
        back: { layers: normBack },
        left: { layers: normLeft },
        right: { layers: normRight },
      },
    },
    tipping: draft.tipping || null,
    tippingGeometry: draft.tippingGeometry || null,
  };
}
