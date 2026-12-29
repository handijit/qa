import { readFileSync } from "node:fs";

import { readSpreadsheet } from "@handijitcom/data/sheet";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import { qaFolder, removeQaFolders } from "../lib/modules/qa-folder";
import { writeImportFile } from "../lib/helpers/import-file.helper";
import defineQa from "../lib/modules/define-qa";
import runQa from "../lib/modules/run-qa";
import inspectImport from "../lib/probes/inspect-import";
import type { ImportState } from "../lib/probes/inspect-import";
import readImportKinds from "../lib/probes/read-import-kinds";
import type { AppSpec, ImportKindSpec, ImportsSpec } from "../lib/types";
import { asPage, FakePage } from "./support/fake-page";

afterAll(removeQaFolders);

/** The rows of a file's first sheet, its header among them. */
const rowsOf = (path: string) => {
  const read = readSpreadsheet(new Uint8Array(readFileSync(path)), path);
  if (!read.ok) throw new Error(read.message);
  return read.sheets[0]?.rows ?? [];
};

const PEOPLE: ImportKindSpec = {
  kind: "party.account",
  label: "Müşteriler",
  fields: [
    { key: "code", label: "Kod", type: "code", required: false },
    { key: "name", label: "Ad Soyad", type: "text", required: true },
    { key: "phone", label: "Telefon", type: "phone", required: true },
  ],
};
const GOODS: ImportKindSpec = {
  kind: "product.item",
  label: "Ürünler",
  fields: [{ key: "name", label: "Ad", type: "text", required: true }],
};

/** What goes wrong in the program under test. */
type Fault = {
  /** The wizard does not open. */
  noWizard?: boolean;
  /** The step whose İleri is answered by a problem. */
  refuseAt?: number;
  /** The step that never moves and says nothing. */
  stuckAt?: number;
  /** The preview lists rows with a problem. */
  badRows?: boolean;
  /** The preview brings the page down. */
  crash?: boolean;
  /** The preview of a file given again does not say the records are there. */
  doubles?: boolean;
  /** It refuses that file instead. */
  refusesAgain?: boolean;
  unlisted?: boolean;
  undoFails?: boolean;
  /** "Geri al" is not on the screen. */
  noUndo?: boolean;
  /** The list has no search box. */
  noSearch?: boolean;
  silentUndo?: boolean;
  /** Leaving the wizard asks nothing. */
  asksNothing?: boolean;
  /** Leaving the wizard asks by a button nobody knows. */
  asksOtherwise?: boolean;
  /** A notice that comes back each time it is closed. */
  manyNotices?: boolean;
  /** A record taken back stays in its list, and this is what its row says. */
  keeps?: string;
  /** It stays in the total too. */
  stillCounted?: boolean;
  /** Its screens are tabs, and the wizard's is closed to leave it. */
  hasTabs?: boolean;
  /** The program has no menu. */
  noMenu?: boolean;
};

/** A program with an import: its wizard, its lists and its files, scripted. */
const program = (fault: Fault = {}, kinds: unknown = [PEOPLE, GOODS]) => {
  const fake = new FakePage(
    {
      Bugün: { url: "app://x/#/" },
      Müşteriler: { url: "app://x/#/m" },
      Ürünler: { url: "app://x/#/u" },
      Aktar: { url: "app://x/#/i" },
    },
    "Bugün",
    fault.noMenu === true ? [] : ["Müşteriler", "Ürünler"]
  );
  const seen = {
    files: [] as string[],
    chips: [] as string[],
    searched: [] as string[],
    left: 0,
    closed: 0,
    tabs: 0,
  };
  let step = -1;
  let problems: string[] = [];
  let isBlank = false;
  let notices: string[] = [];
  let listed: string | null = null;
  let picked = "";
  let status = "Geçerli";
  let total = "0,00";
  const state = (text: string): ImportState => ({
    isBlank,
    step,
    problems,
    isKnown: step === 2 && listed !== null && fault.doubles !== true,
    notices,
    hasRow: text !== "" && listed === text,
    rows: text !== "" && listed === text ? [`${text} ${status}`] : [],
    amounts: [total],
  });
  fake.other = (fn, arg) => {
    if (fn === inspectImport) return state(String(arg));
    if (fn === readImportKinds) {
      if (kinds instanceof Error) throw kinds;
      return kinds;
    }
    return undefined;
  };
  const forward = async (): Promise<void> => {
    if (fault.stuckAt === step) return;
    if (fault.refuseAt === step) {
      problems = ["Zorunlu alanlar için sütun seçin: Ad."];
      return;
    }
    step += 1;
    if (step === 2) {
      if (fault.crash === true) {
        isBlank = true;
        fake.emit("pageerror", new Error("createCount of undefined"));
      }
      if (fault.refusesAgain === true && listed !== null)
        problems = ["Satır 2, Kod: Bu kod kullanılıyor."];
      if (fault.badRows === true) problems = ["Satır 2, Ad: Bu alan zorunlu."];
      return;
    }
    if (step === 3) {
      step = -1;
      const row = rowsOf(picked)[1] ?? [];
      const name = row.find((cell) => String(cell).startsWith("QA "));
      if (fault.unlisted !== true) listed = String(name);
      [status, total] = ["Geçerli", "5,00"];
      notices = ["İçe aktarıldı: 1 yeni, 0 güncellenen kayıt Geri al"];
    }
  };
  const base = fake.locator;
  const locator = (selector: string) => {
    const known = base(selector);
    return {
      ...known,
      count: async () =>
        selector.includes("hd-tab-strip")
          ? Number(fault.hasTabs === true)
          : selector.includes("Kaydetmeden")
            ? fault.asksNothing === true || fault.asksOtherwise === true
              ? 0
              : 1
            : selector.includes("toast__close")
              ? fault.manyNotices === true || notices.length > 0
                ? 1
                : 0
              : selector.includes("search")
                ? fault.noSearch === true
                  ? 0
                  : 1
                : 1,
      fill: async (value: string) => {
        seen.searched.push(value);
      },
      click: async (options?: { timeout?: number }) => {
        if (selector.startsWith("[data-chip-value"))
          return void seen.chips.push(selector);
        if (selector.includes("[data-qa-native]")) return undefined;
        if (selector.includes("hd-tab-strip")) return void (seen.tabs += 1);
        if (selector.includes("Kaydetmeden")) {
          step = -1;
          return void (seen.left += 1);
        }
        if (selector.startsWith("[data-qa-menu") && fault.asksNothing === true)
          step = -1;
        if (selector.includes(".hd-wizard__footer")) return forward();
        if (selector.includes("toast__close")) {
          notices = [];
          return void (seen.closed += 1);
        }
        if (selector.includes("Geri al")) {
          if (fault.noUndo === true) throw new Error("Timeout\nmore");
          if (fault.keeps !== undefined) status = fault.keeps;
          else if (fault.undoFails !== true) listed = null;
          if (fault.stillCounted !== true) total = "0,00";
          notices =
            fault.silentUndo === true ? [] : ["İçe aktarma geri alındı"];
          return undefined;
        }
        return known.click(options);
      },
    };
  };
  const spec: ImportsSpec = {
    open: async () => {
      fake.current = "Aktar";
      [step, problems, isBlank] = [fault.noWizard === true ? -1 : 0, [], false];
    },
  };
  const app: Partial<AppSpec> = {
    pickFile: async (_page, path) => {
      picked = path;
      seen.files.push(path);
    },
  };
  return { page: Object.assign(fake, { locator }), seen, spec, app };
};

const run = async (
  { page, spec, app }: ReturnType<typeof program>,
  {
    imports = spec,
    surface = "desktop",
    pickFile = app.pickFile,
  }: {
    imports?: ImportsSpec | null;
    surface?: "desktop" | "web";
    pickFile?: AppSpec["pickFile"] | null;
  } = {}
): Promise<string[]> => {
  const report = await runQa(
    asPage(page),
    defineQa({
      app: {
        name: "Fake",
        surface,
        ...(pickFile == null ? {} : { pickFile }),
      },
      ...(imports === null ? {} : { imports }),
    }),
    { out: qaFolder("qa-test-"), checks: ["imports"] }
  );
  return report.findings.map(
    ({ screen, rule, severity, message }) =>
      `${screen} | ${rule} | ${severity} | ${message.replace(/QA \w+ \d+/u, "QA …")}`
  );
};

describe("runQa: the imports", () => {
  beforeEach(() => {
    // The waits end at once: a state that is not there the first time never comes.
    let now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 4000));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("should run every kind from a CSV and an .xlsx file, find it and take it back", async () => {
    const sound = program();
    expect(await run(sound)).toEqual([]);
    expect(sound.seen.files.map((path) => path.split("/").at(-1))).toEqual([
      "party.account.csv",
      "party.account.csv",
      "party.account.xlsx",
      "party.account.xlsx",
      "product.item.csv",
      "product.item.csv",
      "product.item.xlsx",
      "product.item.xlsx",
    ]);
    // Each file is given twice, and the second time left before it is written.
    expect(sound.seen.chips).toHaveLength(8);
    expect(sound.seen.left).toBe(4);
    expect(sound.seen.searched).toHaveLength(8);
  });

  test("should leave out the kinds the engine's window brought in, and say what it tried", async () => {
    const added = program();
    const imports = { ...added.spec, except: ["party.account", "gone.kind"] };
    expect(await run(added, { imports })).toEqual([]);
    const files = added.seen.files.map((path) => path.split("/").at(-1) ?? "");
    expect(files.filter((name) => name.startsWith("party."))).toEqual([]);
    expect(files.length).toBeGreaterThan(0);
    // Chosen among all the kinds the wizard offers.
    expect(added.seen.chips).toHaveLength(files.length);
  });

  test("should choose no kind when there is one, and read a list without a search box", async () => {
    const one = program({ noSearch: true });
    expect(
      await run(one, {
        imports: {
          ...one.spec,
          kinds: async () => [PEOPLE],
          lists: { "party.account": { menu: "Müşteriler" } },
        },
      })
    ).toEqual([]);
    expect(one.seen.chips).toEqual([]);
    expect(one.seen.searched).toEqual([]);
  });

  test.each<[string, Fault, string]>([
    [
      "a wizard that does not open",
      { noWizard: true },
      "import.failed | high | İçe aktarma sihirbazı açılmadı",
    ],
    [
      "a refused step",
      { refuseAt: 1 },
      "import.refused | high | Şablon dosyası 2. adımda geri çevrildi: Zorunlu alanlar için sütun seçin: Ad.",
    ],
    [
      "a step that never moves",
      { stuckAt: 0 },
      "import.refused | high | Sihirbaz 1. adımda kaldı",
    ],
    [
      "a refused row",
      { badRows: true },
      "import.refused | high | Şablon dosyası ön izlemede geri çevrildi: Satır 2, Ad: Bu alan zorunlu.",
    ],
    [
      "a record the list does not show",
      { unlisted: true },
      'import.not-listed | high | Aktarılan kayıt listede yok: "QA …"',
    ],
    [
      "a file given again that would double its records",
      { doubles: true },
      'import.doubled | high | Aynı dosya ikinci kez verilince ön izleme kaydın zaten var olduğunu söylemiyor: "QA …" çoğalacaktı',
    ],
    [
      "a file given again that is refused",
      { doubles: true, refusesAgain: true },
      'import.doubled | high | Aynı dosya ikinci kez verilince ön izleme "zaten var" demiyor, dosyayı geri çeviriyor: Satır 2, Kod: Bu kod kullanılıyor.',
    ],
    [
      "an undo that leaves the record",
      { undoFails: true },
      'import.undo-failed | high | "Geri al" sonrasında kayıt listede kaldı: "QA …" (İçe aktarma geri alındı)',
    ],
    [
      "an undo that says nothing",
      { undoFails: true, silentUndo: true },
      'import.undo-failed | high | "Geri al" sonrasında kayıt listede kaldı: "QA …"',
    ],
    [
      "an undo that is not offered",
      { noUndo: true },
      "import.failed | high | İçe aktarma yürütülemedi: Timeout",
    ],
  ])("should report %s", async (_name, fault, finding) => {
    const report = await run(program(fault, [PEOPLE]));
    expect(report).toEqual([
      `İçe aktarma › Müşteriler (csv) | ${finding}`,
      `İçe aktarma › Müşteriler (xlsx) | ${finding}`,
    ]);
  });

  test("should report a page that goes white with the error behind it", async () => {
    expect((await run(program({ crash: true }, [PEOPLE]))).slice(0, 2)).toEqual(
      [
        "İçe aktarma › Müşteriler (csv) | import.blank | high | Ekran bembeyaz kaldı",
        "İçe aktarma › Müşteriler (csv) | error.page | high | Yakalanmamış hata: createCount of undefined",
      ]
    );
  });

  test("should go on when a white page cannot be loaded again", async () => {
    const gone = program({ crash: true }, [PEOPLE]);
    gone.page.goto = async () => {
      throw new Error("closed");
    };
    const blank = (await run(gone)).filter((line) => line.includes("blank"));
    expect(blank).toHaveLength(2);
  });

  test("should ask for the name of a record that has no text of its own", async () => {
    const term = {
      kind: "supplier.term",
      label: "Müşteriler",
      fields: [{ key: "item", label: "Ürün", type: "ref", required: true }],
    };
    expect((await run(program({}, [term])))[0]).toBe(
      'İçe aktarma › Müşteriler (csv) | import.failed | high | Kaydı listede adlandıran alan yok: `imports.names` ve `imports.values` ile verin ("supplier.term")'
    );
    const told = program({}, [term]);
    const names = { "supplier.term": "item" };
    const values = { "supplier.term": { item: "QA ürünü" } };
    expect(
      await run(told, { imports: { ...told.spec, names, values } })
    ).toEqual([]);
    expect(told.seen.searched[0]).toBe("QA ürünü");
  });

  test("should leave a stopped import before the next one, by its question or without", async () => {
    const asked = program({ refuseAt: 0 }, [PEOPLE]);
    await run(asked);
    expect(asked.seen.left).toBe(2);
    expect(asked.page.current).toBe("Müşteriler");
    expect(asked.seen.tabs).toBe(0);
    const tabbed = program({ refuseAt: 0, hasTabs: true }, [PEOPLE]);
    await run(tabbed);
    expect([tabbed.seen.tabs, tabbed.seen.left]).toEqual([2, 2]);
    const quiet = program({ refuseAt: 0, asksNothing: true }, [PEOPLE]);
    await run(quiet);
    expect(quiet.seen.left).toBe(0);
    const other = program({ asksOtherwise: true }, [PEOPLE]);
    expect((await run(other))[0]).toContain("çıkış sorusunun düğmesi");
    const bare = program({ refuseAt: 0, noMenu: true }, [PEOPLE]);
    expect(await run(bare)).toHaveLength(2);
    expect(bare.page.current).toBe("Aktar");
  });

  test("should take a record that is reversed, not deleted, as taken back by its status and the totals", async () => {
    const reversed = { "party.account": "Geri alındı" };
    const tried = async (fault: Fault): Promise<string | undefined> => {
      const kept = program(fault, [PEOPLE]);
      return (await run(kept, { imports: { ...kept.spec, reversed } }))[0];
    };
    const failed =
      "İçe aktarma › Müşteriler (csv) | import.undo-failed | high | ";
    expect(await tried({ keeps: "Geri alındı" })).toBeUndefined();
    expect(await tried({})).toBeUndefined();
    expect(await tried({ keeps: "Geçerli" })).toBe(
      `${failed}"Geri al" sonrasında kayıt listede "Geri alındı" yazmadan duruyor: "QA …"`
    );
    expect(await tried({ keeps: "Geri alındı", stillCounted: true })).toBe(
      `${failed}"Geri al" sonrasında kayıt toplamlarda kaldı: "QA …" (önce 0,00; sonra 5,00)`
    );
  });

  test("should close the notices a stopped import left, and not for ever", async () => {
    const stopped = program({ unlisted: true }, [PEOPLE]);
    await run(stopped);
    expect(stopped.seen.closed).toBe(2);
    const stuck = program({ unlisted: true, manyNotices: true }, [PEOPLE]);
    await run(stuck);
    expect(stuck.seen.closed).toBe(20);
  });

  test("should report a program whose imports cannot be tried, and leave a web page alone", async () => {
    const none = "İçe aktarma | import.none | high | ";
    expect(await run(program(), { imports: null })).toEqual([
      `${none}İçe aktarma denenmedi: \`imports: { open }\` verilmemiş`,
    ]);
    expect(await run(program(), { pickFile: null })).toEqual([
      `${none}İçe aktarma denenmedi: \`app.pickFile\` yok (\`electronHooks\` verir)`,
    ]);
    expect(await run(program({}, null))).toEqual([
      `${none}Aktarılan türler okunamadı: "transfer.import.kinds" yanıt vermiyor`,
    ]);
    expect(await run(program({}, new Error("gone\nstack")))).toEqual([
      `${none}Aktarılan türler okunamadı: gone`,
    ]);
    expect(await run(program(), { imports: null, surface: "web" })).toEqual([]);
  });
});

describe("writeImportFile", () => {
  const fields = [
    ["name", "Ad", "code", false],
    ["count", "Adet", "integer", true],
    ["price", "Fiyat", "money", true],
    ["day", "Gün", "date", true],
    ["active", "Etkin", "boolean", true],
    ["phone", "Telefon", "phone", false],
    ["email", "E-posta", "email", true],
    ["group", "Grup", "ref", true],
    ["unit", "Birim", "choice", true],
    ["note", "Rakam", "number", true],
    ["sku", "Stok kodu", "code", true],
    ["place", "Yer", "text", true],
    ["shelf", "Raf", "text", true],
  ].map(([key, label, type, required]) => ({
    key: String(key),
    label: String(label),
    type: String(type),
    required: required === true,
  }));

  test("should head a column per field and fill what the record must have", async () => {
    const folder = qaFolder("qa-test-");
    const file = await writeImportFile(
      { kind: "x.y", label: "Kalemler", fields },
      "csv",
      { values: { unit: "Adet" }, folder }
    );
    const [header, row] = rowsOf(file.path);
    expect(header).toEqual(fields.map(({ label }) => label));
    expect(row?.[0] ?? "").toBe("");
    expect(row?.[3]).toBe("01.06.2026");
    expect(row?.[4]).toBe("Evet");
    // Only the program knows a group; its unit is given; an optional field stays empty.
    expect(row?.[7] ?? "").toBe("");
    expect(row?.[8]).toBe("Adet");
    expect(row?.[5] ?? "").toBe("");
    // Whatever text it must have is there too; the first of them is its name.
    expect(row?.[10]).toBe(file.name?.replaceAll(" ", ""));
    expect(row?.slice(11)).toEqual([file.name, file.name]);
  });

  test("should name the record by the definition's value, by the field it names, and by nothing without either", async () => {
    const folder = qaFolder("qa-test-");
    const kind = { kind: "x", label: "X", fields };
    expect(
      (
        await writeImportFile(kind, "xlsx", {
          values: { place: "Vida" },
          folder,
        })
      ).name
    ).toBe("Vida");
    const named = { values: { group: "Yağlar" }, nameKey: "group", folder };
    expect((await writeImportFile(kind, "csv", named)).name).toBe("Yağlar");
    expect(
      (await writeImportFile(kind, "csv", { ...named, values: {} })).name
    ).toBeNull();
    const bare = { ...kind, fields: fields.slice(1, 2) };
    const file = await writeImportFile(bare, "xlsx", { values: {}, folder });
    expect(file.name).toBeNull();
    expect(rowsOf(file.path)[1]).toEqual([1]);
  });
});

describe("readImportKinds", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  test("should read the answer as it is, wrapped, or none", async () => {
    expect(await readImportKinds("k")).toBeNull();
    const invoke = vi.fn(async (): Promise<unknown> => [PEOPLE]);
    vi.stubGlobal("desktop", { invoke: { "program:invoke": invoke } });
    expect(await readImportKinds("k")).toEqual([PEOPLE]);
    expect(invoke).toHaveBeenCalledWith({ channel: "k", input: {} });
    invoke.mockResolvedValueOnce({ ok: true, value: [GOODS] });
    expect(await readImportKinds("k")).toEqual([GOODS]);
    invoke.mockResolvedValueOnce(null);
    expect(await readImportKinds("k")).toBeNull();
  });
});
