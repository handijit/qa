import { describe, expect, test } from "vitest";

import { slugify } from "../lib/helpers/slug.helper";

describe("slugify", () => {
  test("should turn a Turkish screen name into an ASCII file name", () => {
    expect(slugify("İş emirleri › Özet")).toBe("is-emirleri-ozet");
    expect(slugify("Çağrı, Şube, Üye, Göz, Işık")).toBe(
      "cagri-sube-uye-goz-isik"
    );
    expect(slugify("/#/raporlar?ay=12")).toBe("raporlar-ay-12");
    expect(slugify("Café")).toBe("cafe");
  });

  test("should name a nameless screen", () => {
    expect(slugify("›")).toBe("ekran");
  });
});
