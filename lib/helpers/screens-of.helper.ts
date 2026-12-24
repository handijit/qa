import type { RouteSpec } from "../types";
import type { ScreenRef } from "./screen.helper";

/** The routes with their tabs and dialogs, by the names the report gives them ("Müşteri › Ekler"). */
const screensOf = (routes: readonly RouteSpec[]): ScreenRef[] =>
  routes.flatMap((route) => [
    { name: route.name, route },
    ...(route.tabs ?? []).map((tab) => ({
      name: `${route.name} › ${tab}`,
      route,
      tab,
    })),
    ...(route.dialogs ?? []).map((dialog) => ({
      name: `${route.name} › ${dialog.name}`,
      route,
      dialog,
    })),
  ]);

export { screensOf };
