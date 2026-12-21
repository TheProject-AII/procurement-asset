import { useEffect } from "react";

// Pasang manifest khusus SO (start_url /so) selama halaman login SO terbuka,
// supaya "Add to Home Screen" dari /so membuat ikon yang membuka /so.
export function useSoManifest() {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const title = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    const prevHref = link?.getAttribute("href") ?? null;
    const prevTitle = title?.getAttribute("content") ?? null;
    link?.setAttribute("href", "/manifest-so.webmanifest");
    title?.setAttribute("content", "PRIME SO");
    return () => {
      if (link && prevHref !== null) link.setAttribute("href", prevHref);
      if (title && prevTitle !== null) title.setAttribute("content", prevTitle);
    };
  }, []);
}