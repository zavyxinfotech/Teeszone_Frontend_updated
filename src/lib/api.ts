import type {
  Address,
  AddressInput,
  AuthUser,
  Collection,
  CustomizationColorModel,
  Fabric,
  HomeContent,
  Product,
  ProductColorModel,
  Review,
  Segment,
} from "@/lib/types";
import defaultCustomizationColors from "@/data/customizationColors.json";
import { friendlyErrorMessage } from "@/lib/errors";
import { assetUrl, basePath } from "@/lib/site";

export const DEFAULT_CUSTOMIZATION_COLORS: CustomizationColorModel[] = defaultCustomizationColors.map((c, i) => ({
  id: `ccm-${c.slug}`,
  colorName: c.name,
  colorSlug: c.slug,
  colorHex: c.hex,
  modelImageUrl: c.frontModelUrl || c.s3FrontUrl,
  modelBackImageUrl: c.backModelUrl || c.s3BackUrl,
  s3FrontKey: c.s3FrontKey,
  s3BackKey: c.s3BackKey,
  isActive: c.isActive !== false,
  sortOrder: i,
}));

export const DEFAULT_AEROSOFT_3D_MODELS: ProductColorModel[] = [
  {
    id: "pcm-aerosoft-black",
    productId: "p-aerosoft-polo-200",
    colorName: "Black",
    colorHex: "#26282D",
    frontModelUrl: assetUrl("/products/polo-black-front-3d.png"),
    backModelUrl: assetUrl("/products/polo-black-back-3d.png"),
    s3ObjectKey: "products/aerosoft-polo-200/3d-models/black/front.png",
    isActive: true,
  },
  {
    id: "pcm-aerosoft-white",
    productId: "p-aerosoft-polo-200",
    colorName: "White",
    colorHex: "#FFFFFF",
    frontModelUrl: assetUrl("/products/polo-white-front-3d.png"),
    backModelUrl: assetUrl("/products/polo-white-back-3d.png"),
    s3ObjectKey: "products/aerosoft-polo-200/3d-models/white/front.png",
    isActive: true,
  },
  {
    id: "pcm-aerosoft-true-navy",
    productId: "p-aerosoft-polo-200",
    colorName: "True Navy",
    colorHex: "#3F5277",
    frontModelUrl: assetUrl("/products/polo-true-navy-front-3d.png"),
    backModelUrl: assetUrl("/products/polo-true-navy-back-3d.png"),
    s3ObjectKey: "products/aerosoft-polo-200/3d-models/true-navy/front.png",
    isActive: true,
  },
  {
    id: "pcm-aerosoft-light-grey",
    productId: "p-aerosoft-polo-200",
    colorName: "Light Grey Melange",
    colorHex: "#CCCAC9",
    frontModelUrl: assetUrl("/products/polo-light-grey-front-3d.png"),
    backModelUrl: assetUrl("/products/polo-light-grey-back-3d.png"),
    s3ObjectKey: "products/aerosoft-polo-200/3d-models/light-grey-melange/front.png",
    isActive: true,
  },
];

const SERVER_API_URL =
  process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";
const CLIENT_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";

function serverFetchOptions(): RequestInit {
  return {
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  };
}

import { collections, segments, getCollection as getMockCollection } from "@/data/navigation";
import { products, getProduct as getMockProduct, getProductsByCollection as getMockProductsByCollection } from "@/data/products";
import { fabrics } from "@/data/fabrics";
import { reviews } from "@/data/reviews";

export interface Navigation {
  segments: Segment[];
  collections: Collection[];
}

export async function getNavigation(): Promise<Navigation> {
  try {
    const res = await fetch(`${SERVER_API_URL}/navigation`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      const data = json?.data as Navigation | undefined;
      if (data && Array.isArray(data.segments) && data.segments.length > 0 && Array.isArray(data.collections)) {
        return data;
      }
    }
  } catch {
    // Fall back to static navigation when API is unavailable
  }

  const liveCollections = await getCollections();
  const collectionsMap = new Map<string, Collection>();
  for (const c of collections) {
    collectionsMap.set(c.slug, c);
  }
  for (const c of liveCollections) {
    collectionsMap.set(c.slug, c);
  }
  return { segments, collections: Array.from(collectionsMap.values()) };
}

export function fixImageUrl(url: string | undefined | null): string {
  if (!url) return "";
  const prefix = basePath ? (basePath.startsWith("/") ? basePath : `/${basePath}`) : "";
  if (url.includes("teeszone-catalogue-images-2026") || url.includes("s3.ap-southeast-2.amazonaws.com")) {
    const key = url.replace(/^https?:\/\/[^\/]+\//, "");
    return `${prefix}/api/upload/media/${key}`;
  }
  if (url.includes("/api/upload/media/")) {
    const idx = url.indexOf("/api/upload/media/");
    const rel = url.slice(idx);
    if (prefix && !rel.startsWith(prefix)) {
      return `${prefix}${rel}`;
    }
    return rel;
  }
  if (url.startsWith("/") && prefix && !url.startsWith(prefix)) {
    return `${prefix}${url}`;
  }
  return url;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeColorModel(m: any): ProductColorModel {
  const frontRaw = m.frontModelUrl || m.modelImageUrl || "";
  const backRaw = m.backModelUrl || m.modelBackImageUrl || "";
  const leftRaw = m.leftModelUrl || m.modelLeftImageUrl;
  const rightRaw = m.rightModelUrl || m.modelRightImageUrl;
  return {
    id: m.id,
    productId: m.productId,
    productColorId: m.productColorId,
    colorName: m.colorName,
    colorHex: m.colorHex,
    frontModelUrl: fixImageUrl(frontRaw),
    backModelUrl: fixImageUrl(backRaw),
    leftModelUrl: leftRaw ? fixImageUrl(leftRaw) : undefined,
    rightModelUrl: rightRaw ? fixImageUrl(rightRaw) : undefined,
    s3ObjectKey: m.s3ObjectKey,
    isActive: m.isActive,
  };
}

function fixProduct(p: Product): Product {
  const normalizedModels = Array.isArray(p.colorModels)
    ? p.colorModels.map(normalizeColorModel)
    : undefined;
  const colorModels =
    p.slug === "aerosoft-polo-200"
      ? normalizedModels && normalizedModels.length > 0
        ? normalizedModels
        : DEFAULT_AEROSOFT_3D_MODELS
      : normalizedModels;

  return {
    ...p,
    name: p.name || "",
    sizeChartImage: p.sizeChartImage ? fixImageUrl(p.sizeChartImage) : p.sizeChartImage ?? null,
    colorModels,
    colors: (p.colors || []).map((c) => ({
      ...c,
      image: fixImageUrl(c.image),
      backImage: c.backImage ? fixImageUrl(c.backImage) : undefined,
      leftImage: c.leftImage ? fixImageUrl(c.leftImage) : undefined,
      rightImage: c.rightImage ? fixImageUrl(c.rightImage) : undefined,
      chestImage: c.chestImage ? fixImageUrl(c.chestImage) : undefined,
      detailImage: c.detailImage ? fixImageUrl(c.detailImage) : undefined,
      image4: c.image4 ? fixImageUrl(c.image4) : undefined,
      image5: c.image5 ? fixImageUrl(c.image5) : undefined,
    })),
  };
}

export async function getProduct3DModels(slug: string): Promise<ProductColorModel[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/products/${encodeURIComponent(slug)}/3d-models`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map(normalizeColorModel);
      }
    }
  } catch {}
  if (slug === "aerosoft-polo-200") {
    return DEFAULT_AEROSOFT_3D_MODELS;
  }
  return [];
}

export async function getProducts(): Promise<Product[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/products`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        return json.data.map(fixProduct);
      }
    }
  } catch {
    // Fall back to local mock products
  }
  return products.map(fixProduct);
}

export async function getProductsByCollection(slug: string): Promise<Product[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/products?collection=${encodeURIComponent(slug)}`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        return json.data.map(fixProduct);
      }
    }
  } catch {
    // Fall back to local mock products
  }
  return getMockProductsByCollection(slug).map(fixProduct);
}

export async function getProduct(slug: string): Promise<Product | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/products/${encodeURIComponent(slug)}`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (json.data) {
        return fixProduct(json.data);
      }
    }
  } catch {
    // Fall back to local mock product
  }
  const p = getMockProduct(slug);
  return p ? fixProduct(p) : null;
}

export async function getCollections(): Promise<Collection[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/collections`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        return json.data;
      }
    }
  } catch {
    // Fall back to local mock collections
  }
  return collections;
}

export async function getCollection(slug: string): Promise<Collection | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/collections/${encodeURIComponent(slug)}`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (json.data) {
        return json.data;
      }
    }
  } catch {
    // Fall back to local mock collection
  }
  return getMockCollection(slug) || null;
}

export async function getFabrics(): Promise<Fabric[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/fabrics`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map((f: Fabric) => ({ ...f, image: fixImageUrl(f.image) }));
      }
    }
  } catch {
    // Fall back to local mock fabrics
  }
  return fabrics;
}

export async function getReviews(): Promise<Review[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/reviews`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map((r: Review) => ({
          ...r,
          image: r.image ? fixImageUrl(r.image) : undefined,
        }));
      }
    }
  } catch {
    // Fall back to local mock reviews
  }
  return reviews;
}

// ---------- browser-side POSTs ----------

export interface EnquiryInput {
  name: string;
  company?: string;
  phone: string;
  product?: string; // product slug
  quantity?: string;
  message?: string;
}

export async function postEnquiry(input: EnquiryInput): Promise<{ id: string }> {
  const res = await fetch(`${CLIENT_API_URL}/enquiries`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...input,
      company: input.company || undefined,
      product: input.product || undefined,
      quantity: input.quantity || undefined,
      message: input.message || undefined,
    }),
  });
  if (!res.ok) throw new Error(`Enquiry failed with ${res.status}`);
  return (await res.json()).data as { id: string };
}

export async function postNewsletter(email: string): Promise<void> {
  const res = await fetch(`${CLIENT_API_URL}/newsletter`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw new Error(`Newsletter signup failed with ${res.status}`);
}

export async function getHomeContent(): Promise<HomeContent | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/home-content`, serverFetchOptions());
    if (!res.ok) return null;
    const json = await res.json();
    const hc = json.data as HomeContent | null;
    if (!hc) return null;
    return {
      ...hc,
      hero: {
        ...hc.hero,
        heroImage: hc.hero?.heroImage ? fixImageUrl(hc.hero.heroImage) : "",
        bgImageDesktop: hc.hero?.bgImageDesktop ? fixImageUrl(hc.hero.bgImageDesktop) : "",
        bgImageMobile: hc.hero?.bgImageMobile ? fixImageUrl(hc.hero.bgImageMobile) : "",
      },
      shopByRange: {
        ...hc.shopByRange,
        feature: {
          ...hc.shopByRange.feature,
          image: hc.shopByRange?.feature?.image ? fixImageUrl(hc.shopByRange.feature.image) : "",
        },
        tiles: (hc.shopByRange?.tiles || []).map((t) => ({
          ...t,
          image: t.image ? fixImageUrl(t.image) : "",
        })),
      },
    };
  } catch {
    return null;
  }
}

// ---------- auth & account ----------

export class ApiError extends Error {
  description?: string;
  status: number;
  constructor(message: string, status: number, description?: string) {
    super(message);
    this.status = status;
    this.description = description;
  }
}

async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const res = await fetch(`${CLIENT_API_URL}${path}`, {
    method: opts.method ?? "GET",
    cache: "no-store",
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const rawMsg =
      json?.message ??
      (res.status >= 500 && path.startsWith("/auth/register")
        ? "We're temporarily unable to create your account. Please try again shortly."
        : `Request failed (${res.status})`);
    const msg = friendlyErrorMessage(
      rawMsg,
      path.startsWith("/auth/register") && res.status >= 500
        ? "We're temporarily unable to create your account. Please try again shortly."
        : undefined,
    );
    const desc = json?.description ? friendlyErrorMessage(json.description) : undefined;
    throw new ApiError(
      msg,
      res.status,
      desc && desc.trim().toLowerCase() !== msg.trim().toLowerCase() ? desc : undefined,
    );
  }
  return json.data as T;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  company?: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
}

export const authApi = {
  register: (input: RegisterPayload) =>
    request<AuthSession>("/auth/register", { method: "POST", body: input }),
  login: (input: { email: string; password: string }) =>
    request<AuthSession>("/auth/login", { method: "POST", body: input }),
  google: (credential: string) =>
    request<AuthSession>("/auth/google", { method: "POST", body: { credential } }),
  forgotPassword: (email: string) =>
    request<{ sent: boolean }>("/auth/forgot-password", { method: "POST", body: { email } }),
  resetPassword: (token: string, password: string) =>
    request<{ reset: boolean }>("/auth/reset-password", {
      method: "POST",
      body: { token, password },
    }),
  me: (token: string) => request<AuthUser>("/auth/me", { token }),
  updateMe: (token: string, input: { name?: string; phone?: string }) =>
    request<AuthUser>("/auth/me", { method: "PATCH", body: input, token }),
  changePassword: (token: string, input: { currentPassword?: string; newPassword: string }) =>
    request<AuthUser>("/auth/change-password", { method: "POST", body: input, token }),
};

export const addressApi = {
  list: (token: string) => request<Address[]>("/addresses/", { token }),
  create: (token: string, input: AddressInput) =>
    request<Address>("/addresses/", { method: "POST", body: input, token }),
  update: (token: string, id: string, input: AddressInput) =>
    request<Address>(`/addresses/${id}`, { method: "PUT", body: input, token }),
  remove: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/addresses/${id}`, { method: "DELETE", token }),
};

export async function getCustomization3DModels(): Promise<CustomizationColorModel[]> {
  try {
    const data = await request<CustomizationColorModel[]>("/customization/3d-models");
    if (Array.isArray(data) && data.length > 0) {
      return data.map((m) => ({
        ...m,
        modelImageUrl: fixImageUrl(m.modelImageUrl),
        modelBackImageUrl: m.modelBackImageUrl ? fixImageUrl(m.modelBackImageUrl) : null,
      }));
    }
  } catch {
    // Fall back to default colors
  }
  return DEFAULT_CUSTOMIZATION_COLORS;
}

export interface CustomerMockupItem {
  id: string;
  draftUuid: string;
  userId: string | null;
  productId: string | null;
  productSlug: string;
  productName: string;
  colorName: string;
  colorHex: string;
  selectedColors?: Array<{
    colorName: string;
    colorHex: string;
    qtyBySize?: Record<string, number>;
    totalQty?: number;
  }> | null;
  printType?: string;
  companyName?: string | null;
  customText?: string | null;
  frontPositionPreset?: string;
  backPositionPreset?: string;
  originalLogoUrl?: string | null;
  bgRemovedLogoUrl?: string | null;
  croppedLogoUrl?: string | null;
  frontPreviewUrl?: string | null;
  backPreviewUrl?: string | null;
  leftPreviewUrl?: string | null;
  rightPreviewUrl?: string | null;
  generatedMockupUrl?: string | null;
  frontElements?: unknown[];
  backElements?: unknown[];
  leftElements?: unknown[];
  rightElements?: unknown[];
  tipping?: unknown;
  downloadCount: number;
  lastDownloadedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const mockupsApi = {
  listMy: async (token: string): Promise<CustomerMockupItem[]> => {
    const data = await request<{ mockups: CustomerMockupItem[] }>("/mockups/my", { token });
    return (data?.mockups || []).map((m) => ({
      ...m,
      originalLogoUrl: m.originalLogoUrl ? fixImageUrl(m.originalLogoUrl) : null,
      bgRemovedLogoUrl: m.bgRemovedLogoUrl ? fixImageUrl(m.bgRemovedLogoUrl) : null,
      croppedLogoUrl: m.croppedLogoUrl ? fixImageUrl(m.croppedLogoUrl) : null,
      frontPreviewUrl: m.frontPreviewUrl ? fixImageUrl(m.frontPreviewUrl) : null,
      backPreviewUrl: m.backPreviewUrl ? fixImageUrl(m.backPreviewUrl) : null,
      leftPreviewUrl: m.leftPreviewUrl ? fixImageUrl(m.leftPreviewUrl) : null,
      rightPreviewUrl: m.rightPreviewUrl ? fixImageUrl(m.rightPreviewUrl) : null,
      generatedMockupUrl: m.generatedMockupUrl ? fixImageUrl(m.generatedMockupUrl) : null,
    }));
  },
  recordDownload: (
    token: string,
    draftUuid: string,
    body: {
      mockupDataUrl?: string;
      viewType?: string;
      productId?: string | null;
      productSlug?: string;
      productName?: string;
      colorName?: string;
      colorHex?: string;
      frontPreviewUrl?: string | null;
      backPreviewUrl?: string | null;
      leftPreviewUrl?: string | null;
      rightPreviewUrl?: string | null;
      customizationData?: unknown;
    }
  ) =>
    request<{ mockup: CustomerMockupItem; savedToMyMockups: boolean }>(
      `/mockups/my/${encodeURIComponent(draftUuid)}/download`,
      { method: "POST", body, token }
    ),
};

export async function getWebsiteSettings() {
  try {
    const res = await fetch(`${SERVER_API_URL}/website-settings`, serverFetchOptions());
    if (res.ok) {
      const json = await res.json();
      return json?.data ?? null;
    }
  } catch {
    // fallback gracefully
  }
  return null;
}
