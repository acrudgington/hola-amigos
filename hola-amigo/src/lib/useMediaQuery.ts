import { useEffect, useState } from "react";

// True while the media query matches (updates on resize/rotation).
export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setMatches(m.matches);
    on();
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, [query]);
  return matches;
}

// Phones and small tablets: the layout with the bottom tab bar.
export const COMPACT_QUERY = "(max-width: 899px)";
