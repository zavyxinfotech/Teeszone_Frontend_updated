"use client";

export type FontCategory =
  | "Sans-serif"
  | "Serif"
  | "Display"
  | "Script"
  | "Monospace";

export interface CustomizationFontOption {
  id?: number;
  font_name: string;
  category: FontCategory;
  css_stack: string;
  font_source: "system" | "google" | "custom_url";
  google_family: string | null;
  font_file_url: string | null;
  preview_sample: string;
  display_order: number;
  is_active: boolean;
}

const CLIENT_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";

export const STATIC_FONT_LIBRARY: CustomizationFontOption[] = [
  // A. Sans-serif (15)
  { font_name: "Arial", category: "Sans-serif", css_stack: "Arial, Helvetica, sans-serif", font_source: "system", google_family: null, font_file_url: null, preview_sample: "TeesZone 123", display_order: 1, is_active: true },
  { font_name: "Helvetica", category: "Sans-serif", css_stack: "Helvetica, Arial, sans-serif", font_source: "system", google_family: null, font_file_url: null, preview_sample: "TeesZone 123", display_order: 2, is_active: true },
  { font_name: "Inter", category: "Sans-serif", css_stack: "'Inter', sans-serif", font_source: "google", google_family: "Inter:wght@400;600;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 3, is_active: true },
  { font_name: "Roboto", category: "Sans-serif", css_stack: "'Roboto', sans-serif", font_source: "google", google_family: "Roboto:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 4, is_active: true },
  { font_name: "Open Sans", category: "Sans-serif", css_stack: "'Open Sans', sans-serif", font_source: "google", google_family: "Open+Sans:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 5, is_active: true },
  { font_name: "Lato", category: "Sans-serif", css_stack: "'Lato', sans-serif", font_source: "google", google_family: "Lato:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 6, is_active: true },
  { font_name: "Montserrat", category: "Sans-serif", css_stack: "'Montserrat', sans-serif", font_source: "google", google_family: "Montserrat:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 7, is_active: true },
  { font_name: "Poppins", category: "Sans-serif", css_stack: "'Poppins', sans-serif", font_source: "google", google_family: "Poppins:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 8, is_active: true },
  { font_name: "Nunito", category: "Sans-serif", css_stack: "'Nunito', sans-serif", font_source: "google", google_family: "Nunito:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 9, is_active: true },
  { font_name: "Raleway", category: "Sans-serif", css_stack: "'Raleway', sans-serif", font_source: "google", google_family: "Raleway:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 10, is_active: true },
  { font_name: "Ubuntu", category: "Sans-serif", css_stack: "'Ubuntu', sans-serif", font_source: "google", google_family: "Ubuntu:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 11, is_active: true },
  { font_name: "Oswald", category: "Sans-serif", css_stack: "'Oswald', sans-serif", font_source: "google", google_family: "Oswald:wght@400;600;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 12, is_active: true },
  { font_name: "Bebas Neue", category: "Sans-serif", css_stack: "'Bebas Neue', sans-serif", font_source: "google", google_family: "Bebas+Neue", font_file_url: null, preview_sample: "TeesZone 123", display_order: 13, is_active: true },
  { font_name: "Archivo", category: "Sans-serif", css_stack: "'Archivo', sans-serif", font_source: "google", google_family: "Archivo:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 14, is_active: true },
  { font_name: "Work Sans", category: "Sans-serif", css_stack: "'Work Sans', sans-serif", font_source: "google", google_family: "Work+Sans:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 15, is_active: true },

  // B. Serif (8)
  { font_name: "Times New Roman", category: "Serif", css_stack: "'Times New Roman', Times, serif", font_source: "system", google_family: null, font_file_url: null, preview_sample: "TeesZone 123", display_order: 16, is_active: true },
  { font_name: "Georgia", category: "Serif", css_stack: "Georgia, serif", font_source: "system", google_family: null, font_file_url: null, preview_sample: "TeesZone 123", display_order: 17, is_active: true },
  { font_name: "Merriweather", category: "Serif", css_stack: "'Merriweather', serif", font_source: "google", google_family: "Merriweather:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 18, is_active: true },
  { font_name: "Playfair Display", category: "Serif", css_stack: "'Playfair Display', serif", font_source: "google", google_family: "Playfair+Display:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 19, is_active: true },
  { font_name: "Lora", category: "Serif", css_stack: "'Lora', serif", font_source: "google", google_family: "Lora:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 20, is_active: true },
  { font_name: "Libre Baskerville", category: "Serif", css_stack: "'Libre Baskerville', serif", font_source: "google", google_family: "Libre+Baskerville:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 21, is_active: true },
  { font_name: "DM Serif Display", category: "Serif", css_stack: "'DM Serif Display', serif", font_source: "google", google_family: "DM+Serif+Display:ital@0;1", font_file_url: null, preview_sample: "TeesZone 123", display_order: 22, is_active: true },
  { font_name: "Cormorant Garamond", category: "Serif", css_stack: "'Cormorant Garamond', serif", font_source: "google", google_family: "Cormorant+Garamond:ital,wght@0,500;0,700;1,500", font_file_url: null, preview_sample: "TeesZone 123", display_order: 23, is_active: true },

  // C. Display (8)
  { font_name: "Anton", category: "Display", css_stack: "'Anton', sans-serif", font_source: "google", google_family: "Anton", font_file_url: null, preview_sample: "TeesZone 123", display_order: 24, is_active: true },
  { font_name: "Barlow Condensed", category: "Display", css_stack: "'Barlow Condensed', sans-serif", font_source: "google", google_family: "Barlow+Condensed:wght@500;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 25, is_active: true },
  { font_name: "Teko", category: "Display", css_stack: "'Teko', sans-serif", font_source: "google", google_family: "Teko:wght@500;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 26, is_active: true },
  { font_name: "Fjalla One", category: "Display", css_stack: "'Fjalla One', sans-serif", font_source: "google", google_family: "Fjalla+One", font_file_url: null, preview_sample: "TeesZone 123", display_order: 27, is_active: true },
  { font_name: "Permanent Marker", category: "Display", css_stack: "'Permanent Marker', cursive", font_source: "google", google_family: "Permanent+Marker", font_file_url: null, preview_sample: "TeesZone 123", display_order: 28, is_active: true },
  { font_name: "Abril Fatface", category: "Display", css_stack: "'Abril Fatface', serif", font_source: "google", google_family: "Abril+Fatface", font_file_url: null, preview_sample: "TeesZone 123", display_order: 29, is_active: true },
  { font_name: "Righteous", category: "Display", css_stack: "'Righteous', sans-serif", font_source: "google", google_family: "Righteous", font_file_url: null, preview_sample: "TeesZone 123", display_order: 30, is_active: true },
  { font_name: "Russo One", category: "Display", css_stack: "'Russo One', sans-serif", font_source: "google", google_family: "Russo+One", font_file_url: null, preview_sample: "TeesZone 123", display_order: 31, is_active: true },

  // D. Script and handwritten (8)
  { font_name: "Dancing Script", category: "Script", css_stack: "'Dancing Script', cursive", font_source: "google", google_family: "Dancing+Script:wght@500;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 32, is_active: true },
  { font_name: "Pacifico", category: "Script", css_stack: "'Pacifico', cursive", font_source: "google", google_family: "Pacifico", font_file_url: null, preview_sample: "TeesZone 123", display_order: 33, is_active: true },
  { font_name: "Caveat", category: "Script", css_stack: "'Caveat', cursive", font_source: "google", google_family: "Caveat:wght@500;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 34, is_active: true },
  { font_name: "Great Vibes", category: "Script", css_stack: "'Great Vibes', cursive", font_source: "google", google_family: "Great+Vibes", font_file_url: null, preview_sample: "TeesZone 123", display_order: 35, is_active: true },
  { font_name: "Satisfy", category: "Script", css_stack: "'Satisfy', cursive", font_source: "google", google_family: "Satisfy", font_file_url: null, preview_sample: "TeesZone 123", display_order: 36, is_active: true },
  { font_name: "Sacramento", category: "Script", css_stack: "'Sacramento', cursive", font_source: "google", google_family: "Sacramento", font_file_url: null, preview_sample: "TeesZone 123", display_order: 37, is_active: true },
  { font_name: "Allura", category: "Script", css_stack: "'Allura', cursive", font_source: "google", google_family: "Allura", font_file_url: null, preview_sample: "TeesZone 123", display_order: 38, is_active: true },
  { font_name: "Kalam", category: "Script", css_stack: "'Kalam', cursive", font_source: "google", google_family: "Kalam:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 39, is_active: true },

  // E. Monospace (4)
  { font_name: "Roboto Mono", category: "Monospace", css_stack: "'Roboto Mono', monospace", font_source: "google", google_family: "Roboto+Mono:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 40, is_active: true },
  { font_name: "Space Mono", category: "Monospace", css_stack: "'Space Mono', monospace", font_source: "google", google_family: "Space+Mono:ital,wght@0,400;0,700;1,400", font_file_url: null, preview_sample: "TeesZone 123", display_order: 41, is_active: true },
  { font_name: "IBM Plex Mono", category: "Monospace", css_stack: "'IBM Plex Mono', monospace", font_source: "google", google_family: "IBM+Plex+Mono:wght@400;700", font_file_url: null, preview_sample: "TeesZone 123", display_order: 42, is_active: true },
  { font_name: "Courier New", category: "Monospace", css_stack: "'Courier New', Courier, monospace", font_source: "system", google_family: null, font_file_url: null, preview_sample: "TeesZone 123", display_order: 43, is_active: true },
];

let cachedFonts: CustomizationFontOption[] | null = null;
const loadedBatches = new Set<string>();
const loadedCustomFonts = new Set<string>();

export async function fetchActiveFonts(): Promise<CustomizationFontOption[]> {
  if (cachedFonts && cachedFonts.length > 0) return cachedFonts;
  try {
    const res = await fetch(`${CLIENT_API_URL}/customization/fonts`, { cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (res.ok && Array.isArray(json?.data) && json.data.length > 0) {
      cachedFonts = json.data as CustomizationFontOption[];
      return cachedFonts;
    }
  } catch {}
  return STATIC_FONT_LIBRARY;
}

export function getFontCssStack(
  fontName: string | undefined | null,
  fonts?: CustomizationFontOption[]
): string {
  const clean = String(fontName || "Poppins").trim();
  const list = fonts && fonts.length > 0 ? fonts : cachedFonts || STATIC_FONT_LIBRARY;
  const match = list.find((f) => f.font_name.toLowerCase() === clean.toLowerCase());
  return match?.css_stack || `'${clean}', sans-serif`;
}

/**
 * Injects Google Fonts stylesheet (batched per group) cleanly on-demand without blocking first paint.
 */
export function loadFontsOnDemand(fonts: CustomizationFontOption[]): void {
  if (typeof document === "undefined" || !fonts.length) return;

  const googleSpecs: string[] = [];
  for (const f of fonts) {
    if (f.font_source === "custom_url" && f.font_file_url && !loadedCustomFonts.has(f.font_name)) {
      loadedCustomFonts.add(f.font_name);
      try {
        const face = new FontFace(f.font_name, `url("${f.font_file_url}")`);
        face
          .load()
          .then((loaded) => {
            document.fonts.add(loaded);
          })
          .catch(() => {});
      } catch {}
      continue;
    }
    if (f.font_source === "google") {
      const fam = f.google_family || f.font_name.replace(/\s+/g, "+");
      if (!loadedBatches.has(fam)) {
        loadedBatches.add(fam);
        googleSpecs.push(`family=${fam}`);
      }
    }
  }

  if (googleSpecs.length === 0) return;

  // Chunk into groups of <= 12 families per URL so URL stays short and fast
  for (let i = 0; i < googleSpecs.length; i += 12) {
    const chunk = googleSpecs.slice(i, i + 12);
    const href = `https://fonts.googleapis.com/css2?${chunk.join("&")}&display=swap`;
    if (document.querySelector(`link[data-tz-fonts="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-tz-fonts", href);
    document.head.appendChild(link);
  }
}

export async function ensureFontLoaded(
  fontName: string | undefined | null,
  fonts?: CustomizationFontOption[]
): Promise<string> {
  const clean = String(fontName || "Poppins").trim();
  const list = fonts && fonts.length > 0 ? fonts : cachedFonts || STATIC_FONT_LIBRARY;
  const match = list.find((f) => f.font_name.toLowerCase() === clean.toLowerCase());
  const stack = match?.css_stack || `'${clean}', sans-serif`;

  if (typeof document === "undefined") return stack;

  if (match && match.font_source !== "system") {
    loadFontsOnDemand([match]);
  } else if (!match) {
    loadFontsOnDemand([
      {
        font_name: clean,
        category: "Sans-serif",
        css_stack: stack,
        font_source: "google",
        google_family: clean.replace(/\s+/g, "+"),
        font_file_url: null,
        preview_sample: "TeesZone 123",
        display_order: 999,
        is_active: true,
      },
    ]);
  }

  try {
    await Promise.race([
      document.fonts.load(`16px "${clean}"`),
      new Promise((r) => setTimeout(r, 900)),
    ]);
  } catch {}

  return stack;
}
