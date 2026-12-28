import type { Metadata } from "next";
import Link from "next/link";
import { getCollections, getProducts } from "@/lib/api";
import { ProductCard } from "@/components/product/ProductCard";
import { Reveal } from "@/components/ui/Reveal";

export const revalidate = 0;

const CATEGORY_MAP: Record<
  string,
  { title: string; desc: string; slugs: string[] }
> = {
  "polo-t-shirts": {
    title: "Polo T-Shirts",
    desc: "Customized polo t-shirts with your company logo. Premium combed cotton pique, aerosoft and ecoblend workwear polos.",
    slugs: ["aerosoft-polo-200", "mens-polo-half-sleeve-240", "ecoblend-polo-neck-240"],
  },
  "round-neck-t-shirts": {
    title: "Round Neck T-Shirts",
    desc: "Everyday 100% bio-washed cotton and 4-way stretch lycra round neck t-shirts ready for your custom logo.",
    slugs: ["mens-rn-half-180", "mens-rn-half-200-lycra"],
  },
  "oversize-t-shirts": {
    title: "Oversize T-Shirts",
    desc: "Modern boxy drop-shoulder oversized tees. Heavyweight 240-250 GSM French Terry streetwear styles.",
    slugs: ["mens-oversize-french-terry-240"],
  },
  "with-zip": {
    title: "Hoodies With Zip",
    desc: "Heavyweight 320 GSM cotton-rich brushed fleece full-zip winter hoodies with sturdy metal zippers.",
    slugs: ["hoodie-with-zip-320"],
  },
  "without-zip": {
    title: "Hoodies Without Zip",
    desc: "Classic 320 GSM cotton-rich fleece pullover hoodies with front kangaroo pouch pocket.",
    slugs: ["hoodie-without-zip-320"],
  },
  "unisex-hoodies": {
    title: "Unisex Hoodies",
    desc: "Plush 100% cotton 325 GSM and ultra-heavyweight 360-370 GSM thermal winter fleece unisex hoodies.",
    slugs: ["unisex-hoodie-325", "unisex-hoodie-360"],
  },
  "men": {
    title: "Men's Collection",
    desc: "Explore men's premium polo t-shirts, bio-washed round neck tees, and heavyweight oversize streetwear.",
    slugs: [
      "aerosoft-polo-200",
      "mens-polo-half-sleeve-240",
      "ecoblend-polo-neck-240",
      "mens-rn-half-180",
      "mens-rn-half-200-lycra",
      "mens-oversize-french-terry-240",
    ],
  },
  "hoodies": {
    title: "Hoodies Collection",
    desc: "Plush brushed fleece and heavyweight thermal winter hoodies with custom embroidery and printing.",
    slugs: [
      "hoodie-with-zip-320",
      "hoodie-without-zip-320",
      "unisex-hoodie-325",
      "unisex-hoodie-360",
    ],
  },
  "women": {
    title: "Women's Collection",
    desc: "Flattering tailored feminine fits and premium bio-washed cotton apparel for women.",
    slugs: ["womens-rn-half-180"],
  },
  "kids": {
    title: "Kids Collection",
    desc: "Skin-safe, super-combed durable tees for schools, sports, and kids events.",
    slugs: ["kids-rn-half-180"],
  },
};

// Aliases for user-friendly navigation
CATEGORY_MAP["polo"] = CATEGORY_MAP["polo-t-shirts"];
CATEGORY_MAP["round-neck"] = CATEGORY_MAP["round-neck-t-shirts"];
CATEGORY_MAP["oversize"] = CATEGORY_MAP["oversize-t-shirts"];
CATEGORY_MAP["hoodie"] = CATEGORY_MAP["hoodies"];
CATEGORY_MAP["unisex"] = CATEGORY_MAP["unisex-hoodies"];
CATEGORY_MAP["zip"] = CATEGORY_MAP["with-zip"];
CATEGORY_MAP["withoutzip"] = CATEGORY_MAP["without-zip"];

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; search?: string; q?: string }>;
}): Promise<Metadata> {
  const sp = searchParams ? await searchParams : {};
  const searchQuery = (sp?.search ?? sp?.q)?.trim();
  if (searchQuery) {
    return { title: `Search: ${searchQuery} | TeesZone` };
  }
  const rawCat = sp?.category?.toLowerCase();
  const cat = rawCat === "specialty" || rawCat === "speciality" ? undefined : rawCat;
  if (!cat) return { title: "All Products | TeesZone" };
  const matched = CATEGORY_MAP[cat];
  if (matched) {
    return { title: `${matched.title} | TeesZone` };
  }
  return { title: "Products | TeesZone" };
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; search?: string; q?: string; color?: string; size?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const rawCat = sp?.category?.toLowerCase();
  const category = rawCat === "specialty" || rawCat === "speciality" ? undefined : rawCat;
  const searchQuery = (sp?.search ?? sp?.q)?.trim() || "";
  const colorFilter = sp?.color?.trim() || "";
  const sizeFilter = sp?.size?.trim() || "";
  const [allProducts, allCollections] = await Promise.all([getProducts(), getCollections()]);

  let pageTitle = "All Products";
  let pageDesc = "The full TeesZone range. Every piece ships with your branding — printed or embroidered in-house.";
  let filtered = allProducts;

  if (category) {
    const matched = CATEGORY_MAP[category];
    if (matched) {
      pageTitle = matched.title;
      pageDesc = matched.desc;
      const curated = matched.slugs
        .map((s) => allProducts.find((p) => p.slug === s || p.id === s))
        .filter((p): p is (typeof allProducts)[number] => Boolean(p));
      const seen = new Set(curated.map((p) => p.id));
      const dynamicGroupSlugs = new Set(
        allCollections
          .filter((c) => {
            if (category === "polo-t-shirts" || category === "polo") {
              return c.group.toLowerCase() === "polo t-shirts" && c.segment === "men";
            }
            if (category === "men" || category === "women" || category === "kids" || category === "hoodies") {
              return c.segment === category;
            }
            return c.slug === category || c.group.toLowerCase().replace(/\s+/g, "-") === category;
          })
          .map((c) => c.slug)
      );
      const matchedSet = new Set([...matched.slugs, ...dynamicGroupSlugs]);
      const extras = allProducts.filter((p) => {
        if (seen.has(p.id)) return false;
        if (p.collections.some((c) => matchedSet.has(c))) return true;
        const slugLower = p.slug.toLowerCase();
        const nameLower = p.name.toLowerCase();
        const isWomenOrKids = slugLower.includes("women") || slugLower.includes("kid");
        if (category === "polo-t-shirts" || category === "polo") {
          return !isWomenOrKids && (slugLower.includes("polo") || nameLower.includes("polo"));
        }
        if (category === "men") {
          return (
            !isWomenOrKids &&
            (slugLower.includes("mens-") ||
              slugLower.includes("polo") ||
              slugLower.includes("round-neck") ||
              slugLower.includes("oversize"))
          );
        }
        return false;
      });
      filtered = [...curated, ...extras];
    } else {
      filtered = allProducts.filter((p) =>
        p.collections.includes(category) || p.slug.includes(category)
      );
    }
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    pageTitle = category ? `${pageTitle} · "${searchQuery}"` : `Search: "${searchQuery}"`;
    filtered = filtered.filter((p) => {
      const hay = [
        p.name,
        p.slug,
        p.fabric,
        p.description,
        p.sku ?? "",
        p.seoTitle ?? "",
        String(p.gsm),
        ...p.features,
        ...p.colors.map((c) => c.name),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }

  if (colorFilter) {
    const cLower = colorFilter.toLowerCase();
    filtered = filtered.filter((p) =>
      p.colors.some((c) => c.name.toLowerCase() === cLower),
    );
  }

  if (sizeFilter) {
    const sLower = sizeFilter.toLowerCase();
    const sAlias = sLower === "xxl" ? "2xl" : sLower === "2xl" ? "xxl" : sLower;
    filtered = filtered.filter((p) =>
      p.sizes.some((s) => {
        const lower = s.toLowerCase();
        return lower === sLower || lower === sAlias;
      }),
    );
  }

  const displayProducts = filtered;

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 md:py-14">
      <Reveal>
        <p className="text-xs uppercase tracking-wider text-body">
          <Link href="/" className="hover:text-accent">
            Home
          </Link>{" "}
          /{" "}
          <Link href="/products" className="hover:text-accent">
            Products
          </Link>
          {category && ` / ${pageTitle}`}
        </p>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-3xl font-bold uppercase tracking-tight sm:text-4xl">
            {pageTitle}
          </h1>
          <span className="text-xs font-bold uppercase tracking-wider text-accent">
            {displayProducts.length} {displayProducts.length === 1 ? "Product" : "Products"}
          </span>
        </div>
        <p className="mt-2 max-w-xl text-sm text-body">
          {pageDesc}
        </p>

        <div className="mt-5 sm:mt-7 flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap scrollbar-none">
          <Link
            href="/products"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              !category
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            All Products
          </Link>
          <Link
            href="/products?category=polo-t-shirts"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "polo-t-shirts"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Polo T-Shirts
          </Link>
          <Link
            href="/products?category=round-neck-t-shirts"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "round-neck-t-shirts"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Round Neck
          </Link>
          <Link
            href="/products?category=oversize-t-shirts"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "oversize-t-shirts"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Oversize
          </Link>
          <Link
            href="/products?category=with-zip"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "with-zip"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Hoodies With Zip
          </Link>
          <Link
            href="/products?category=without-zip"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "without-zip"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Hoodies Without Zip
          </Link>
          <Link
            href="/products?category=unisex-hoodies"
            className={`shrink-0 whitespace-nowrap border px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
              category === "unisex-hoodies"
                ? "border-ink bg-ink text-white"
                : "border-line text-ink hover:border-ink"
            }`}
          >
            Unisex Hoodies
          </Link>
        </div>
      </Reveal>

      <Reveal delay={80}>
        <div className="mt-6 sm:mt-9 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {displayProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </Reveal>
    </div>
  );
}
