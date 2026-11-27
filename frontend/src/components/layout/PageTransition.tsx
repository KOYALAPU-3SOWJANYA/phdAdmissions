import { Suspense, useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

/** Thin animated bar shown at the top while a page's code is loading. */
export function TopProgress() {
  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-gold/20">
      <div className="h-full w-1/3 animate-progress bg-gold" />
    </div>
  );
}

/**
 * Wraps the routed page so every navigation fades and slides in smoothly,
 * scrolls back to the top, and keeps the header/sidebar on screen while the next page loads.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      // The section may appear only after the page's data loads, so look for it for up to 2 seconds
      let tries = 0;
      const timer = window.setInterval(() => {
        const el = document.getElementById(location.hash.slice(1));
        if (el || ++tries > 20) {
          window.clearInterval(timer);
          el?.scrollIntoView({ behavior: "smooth" });
        }
      }, 100);
      return () => window.clearInterval(timer);
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname, location.hash]);

  return (
    <Suspense fallback={<TopProgress />}>
      <div key={location.pathname} className="animate-page-in">
        {children}
      </div>
    </Suspense>
  );
}
