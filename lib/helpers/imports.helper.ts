import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import inspectImport from "../probes/inspect-import";
import type { ImportState } from "../probes/inspect-import";
import readImportKinds from "../probes/read-import-kinds";
import type { ImportKindSpec, ImportsSpec, QaPage } from "../types";
import type { RunContext } from "../types/run-context";
import { IMPORT_FORMATS, writeImportFile } from "./import-file.helper";
import type { ImportFormat } from "./import-file.helper";
import { recordProblems } from "./problems.helper";
import { dismissDialogs, inspect, openWith, settle } from "./screen.helper";

const CLICK = { timeout: 5000 };
/** How long a step, a list or an undo may take before it is taken as not coming. */
const WAIT_MS = 10_000;
const POLL_MS = 100;
/** engine-kit's `TRANSFER_CHANNELS.kinds`. */
const KINDS_CHANNEL = "transfer.import.kinds";

const WIZARD = '[data-testid="record-import"]';
const FORWARD = `${WIZARD} .hd-wizard__footer > button`;
const PICK = `${WIZARD} [data-qa-native]`;
const UNDO = '[role="status"]:has-text("aktar") button:has-text("Geri al")';
const SEARCH = 'main input[type="search"], main [role="searchbox"]';

/** app-kit's question before what was entered is dropped, and its "leave" button. */
const LEAVE = 'dialog[open] button:has-text("Kaydetmeden devam et")';

/** An import that did not get to its end: the rule and what the user would have seen. */
class ImportStop extends Error {
  constructor(
    readonly rule: string,
    message: string
  ) {
    super(message);
  }
}

/** Reads the page until `isThere`; the last reading when the wait is over. A white page stops. */
const readUntil = async (
  page: QaPage,
  text: string,
  isThere: (state: ImportState) => boolean
): Promise<ImportState> => {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    await settle(page);
    const state = await page.evaluate(inspectImport, text);
    if (state.isBlank)
      throw new ImportStop("import.blank", "Ekran bembeyaz kaldı");
    if (isThere(state) || Date.now() >= until) return state;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
};

/** Presses İleri (or İçe aktar) and waits until the wizard has left the step. */
const forward = async (page: QaPage, from: number): Promise<ImportState> => {
  await page.locator(FORWARD).click(CLICK);
  const state = await readUntil(
    page,
    "",
    ({ step, problems }) => step !== from || problems.length > 0
  );
  if (state.step !== from) return state;
  throw new ImportStop(
    "import.refused",
    state.problems.length > 0
      ? `Şablon dosyası ${String(from + 1)}. adımda geri çevrildi: ${state.problems.join(" · ")}`
      : `Sihirbaz ${String(from + 1)}. adımda kaldı`
  );
};

/** Opens the kind's list and looks for the record by its name. */
const readList = async (
  { page, config, baseUrl }: RunContext,
  { kind, label }: ImportKindSpec,
  { lists }: ImportsSpec,
  name: string,
  isListed: boolean
): Promise<boolean> => {
  await openWith(page, config, lists?.[kind] ?? { menu: label }, baseUrl);
  if ((await page.locator(SEARCH).count()) > 0)
    await page.locator(`${SEARCH} >> nth=0`).fill(name, CLICK);
  const { hasRow } = await readUntil(
    page,
    name,
    (state) => state.hasRow === isListed
  );
  return hasRow;
};

/** One kind from one file: written, found in its list, taken back and gone from it. */
const runImport = async (
  context: RunContext,
  spec: ImportsSpec,
  kind: ImportKindSpec,
  format: ImportFormat,
  { folder, isOnly }: { folder: string; isOnly: boolean }
): Promise<void> => {
  const { page, config, baseUrl } = context;
  const { path, name } = await writeImportFile(kind, format, {
    values: spec.values?.[kind.kind] ?? {},
    nameKey: spec.names?.[kind.kind],
    folder,
  });
  if (name === null)
    throw new ImportStop(
      "import.failed",
      `Kaydı listede adlandıran alan yok: \`imports.names\` ve \`imports.values\` ile verin ("${kind.kind}")`
    );
  await config.app.reset?.(page);
  await dismissDialogs(page, config);
  await openWith(page, config, spec.open, baseUrl);
  if (!isOnly)
    await page.locator(`[data-chip-value="${kind.kind}"]`).click(CLICK);
  const opened = await readUntil(page, "", ({ step }) => step === 0);
  if (opened.step !== 0)
    throw new ImportStop("import.failed", "İçe aktarma sihirbazı açılmadı");
  await config.app.pickFile?.(page, path);
  await page.locator(PICK).click(CLICK);
  await settle(page);
  await forward(page, 0);
  const preview = await forward(page, 1);
  if (preview.problems.length > 0)
    throw new ImportStop(
      "import.refused",
      `Şablon dosyası ön izlemede geri çevrildi: ${preview.problems.join(" · ")}`
    );
  await forward(page, 2);
  if (!(await readList(context, kind, spec, name, true)))
    throw new ImportStop(
      "import.not-listed",
      `Aktarılan kayıt listede yok: "${name}"`
    );
  await page.locator(UNDO).click(CLICK);
  await settle(page);
  const { notices } = await page.evaluate(inspectImport, "");
  if (await readList(context, kind, spec, name, false))
    throw new ImportStop(
      "import.undo-failed",
      `"Geri al" sonrasında kayıt listede kaldı: "${name}"${notices.length === 0 ? "" : ` (${notices.join(" · ")})`}`
    );
};

/**
 * Leaves an import that stopped on the way, so that the next one starts from a clean page: a white
 * page is loaded again, a wizard with a file is left by the menu and its question answered.
 */
const leaveImport = async ({ page, config }: RunContext): Promise<void> => {
  const { isBlank, step } = await page.evaluate(inspectImport, "");
  if (isBlank) await page.goto(page.url());
  else if (step >= 0 && (await inspect(page, config)).menu.length > 0) {
    await page.locator('[data-qa-menu="0"]').click(CLICK);
    await settle(page);
    if ((await page.locator(LEAVE).count()) > 0)
      await page.locator(LEAVE).click(CLICK);
  }
  await settle(page);
};

/**
 * Every import the program offers, run to its end (3.15): from a CSV and from an .xlsx template,
 * through the program's own wizard; the record must be in its list, and gone once taken back. A
 * page that goes white and an uncaught error on the way are findings.
 */
const runImports = async (context: RunContext): Promise<void> => {
  const { page, config, log } = context;
  const spec = config.imports;
  const add = (screen: string, rule: string, message: string): void =>
    log.add({ screen, check: "import", rule, message });
  if (spec === null || config.app.pickFile === undefined) {
    // A program's window has its imports (ORTAK §10); a web page may have none.
    if (config.app.surface === "desktop")
      add(
        "İçe aktarma",
        "import.none",
        spec === null
          ? "İçe aktarma denenmedi: `imports: { open }` verilmemiş"
          : "İçe aktarma denenmedi: `app.pickFile` yok (`electronHooks` verir)"
      );
    return;
  }
  const firstLine = (error: unknown): string =>
    String((error as Error).message.split("\n")[0]);
  let kinds: ImportKindSpec[] | null;
  try {
    kinds = await (spec.kinds?.(page) ??
      page.evaluate(readImportKinds, KINDS_CHANNEL));
  } catch (error) {
    add(
      "İçe aktarma",
      "import.none",
      `Aktarılan türler okunamadı: ${firstLine(error)}`
    );
    return;
  }
  if (kinds === null) {
    add(
      "İçe aktarma",
      "import.none",
      `Aktarılan türler okunamadı: "${KINDS_CHANNEL}" yanıt vermiyor`
    );
    return;
  }
  const folder = await mkdtemp(join(tmpdir(), "qa-import-"));
  try {
    for (const kind of kinds) {
      for (const format of IMPORT_FORMATS) {
        const screen = `İçe aktarma › ${kind.label} (${format})`;
        try {
          await runImport(context, spec, kind, format, {
            folder,
            isOnly: kinds.length === 1,
          });
        } catch (error) {
          add(
            screen,
            error instanceof ImportStop ? error.rule : "import.failed",
            error instanceof ImportStop
              ? error.message
              : `İçe aktarma yürütülemedi: ${firstLine(error)}`
          );
          recordProblems(context, { screen });
          await leaveImport(context).catch(() => undefined);
        }
        recordProblems(context, { screen });
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

export { runImports };
