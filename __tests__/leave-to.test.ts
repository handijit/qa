import { describe, expect, test, vi } from "vitest";

import { leaveTo } from "../lib/index";

describe("leaveTo", () => {
  const program = (isAsked: boolean) => {
    const pressed: string[] = [];
    const page = {
      locator: (selector: string) => ({
        click: async () => {
          pressed.push(selector);
        },
        count: async () => (isAsked ? 1 : 0),
      }),
      evaluate: async (fn: () => Promise<void>) => fn(),
    };
    return { page: page as never, pressed };
  };

  test.each([
    [false, 1],
    [true, 2],
  ])(
    "should answer the question when it is asked: %s",
    async (asked, count) => {
      const frame = vi.fn((then: () => void) => {
        then();
        return 0;
      });
      vi.stubGlobal("requestAnimationFrame", frame);
      const { page, pressed } = program(asked);
      await leaveTo(page, "Stok");
      vi.unstubAllGlobals();
      expect(frame).toHaveBeenCalledTimes(2);
      expect(pressed[0]).toBe('role=link[name="Stok"s] >> nth=0');
      expect(pressed).toHaveLength(count);
      // app-kit's words of today and those before 8.29.
      if (asked) expect(pressed[1]).toContain("Sil ve (çık|kapat)|Kaydetmeden");
    }
  );
});
