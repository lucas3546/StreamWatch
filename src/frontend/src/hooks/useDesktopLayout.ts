import { useSyncExternalStore } from "react";

// Match Tailwind's md breakpoint for the navigation and room sidebars.
const desktopQuery = "(min-width: 48rem)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(desktopQuery).matches;
}

export function useDesktopLayout() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
