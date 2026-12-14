import type { Viewport } from "../types";

/** The size set of TASARIM.md section 10, per surface. */
const DEFAULT_VIEWPORTS: Readonly<
  Record<"desktop" | "web", readonly Viewport[]>
> = {
  desktop: [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ],
  web: [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 390, height: 844 },
  ],
};

export default DEFAULT_VIEWPORTS;
