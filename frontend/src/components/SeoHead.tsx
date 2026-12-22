import { useEffect } from "react";

export const SITE_URL = "https://scantoautoprint.shop";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/images/shop-print.jpg`;

export interface SeoHeadProps {
  title: string;
  description: string;
  path?: string;
  keywords?: string;
  noindex?: boolean;
  image?: string;
  type?: "website" | "article";
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function removeMeta(attr: "name" | "property", key: string) {
  document.head.querySelector(`meta[${attr}="${key}"]`)?.remove();
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

/**
 * Updates document head metadata, canonical URL, Open Graph / Twitter tags,
 * robots directive, and route-scoped JSON-LD structured data.
 */
export function SeoHead({
  title,
  description,
  path = "/",
  keywords,
  noindex = false,
  image = DEFAULT_OG_IMAGE,
  type = "website",
  structuredData,
}: SeoHeadProps) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const canonicalUrl = normalizedPath === "/" ? `${SITE_URL}/` : `${SITE_URL}${normalizedPath}`;
  const robotsValue = noindex
    ? "noindex, nofollow"
    : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

  const jsonLdString = structuredData ? JSON.stringify(structuredData) : "";

  useEffect(() => {
    document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robotsValue);
    if (keywords) {
      upsertMeta("name", "keywords", keywords);
    } else {
      removeMeta("name", "keywords");
    }

    upsertCanonical(canonicalUrl);

    upsertMeta("property", "og:type", type);
    upsertMeta("property", "og:site_name", "ScantoAutoPrint");
    upsertMeta("property", "og:locale", "en_IN");
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("property", "og:image", image);

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", image);

    const existingLd = document.head.querySelector('script[data-seo-ld="route"]');
    if (jsonLdString) {
      const script = existingLd ?? document.createElement("script");
      script.setAttribute("type", "application/ld+json");
      script.setAttribute("data-seo-ld", "route");
      script.textContent = jsonLdString;
      if (!existingLd) {
        document.head.appendChild(script);
      }
    } else if (existingLd) {
      existingLd.remove();
    }
  }, [title, description, keywords, robotsValue, canonicalUrl, type, image, jsonLdString]);

  return null;
}
