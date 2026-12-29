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
import { LEAVE_BUTTON } from "./leave-button.helper";
import { recordProblems } from "./problems.helper";
import {
  closeNotices,
  dismissDialogs,
  inspect,
  openWith,
  settle,
} from "./screen.helper";

const CLICK = { timeout: 5000 };
/** How long a step, a list or an undo may take before it is taken as not coming. */
const WAIT_MS = 10_000;
const POLL_MS = 100;
/** engine-kit's `TRANSFER_CHANNELS.kinds`. */
const KINDS_CHANNEL = "transfer.import.kinds";

const WIZARD = '[data-testid="record-import"]';
/** A tab kept behind another holds its own wizard and lists. */
const ON_VIEW = ">> visible=true";
const FORWARD = `${WIZARD} .hd-wizard__footer > button ${ON_VIEW}`;
const PICK = `${WIZARD} [data-qa-native] ${ON_VIEW}`;
const UNDO = '[role="status"]:has-text("aktar") button:has-text("Geri al")';
const SEARCH = `main input[type="search"], main [role="searchbox"] ${ON_VIEW}`;
/** Closes the tab on view; the only tab has none. */
const CLOSE_TAB = ".hd-tab-strip__tab[data-shown] .hd-tab-strip__close";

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
): Promise<ImportState> => {
  await openWith(page, config, lists?.[kind] ?? { menu: label }, baseUrl);
  if ((await page.locator(SEARCH).count()) > 0)
    await page.locator(`${SEARCH} >> nth=0`).fill(name, CLICK);
  return readUntil(page, name, (state) => state.hasRow === isListed);
};

/**
 * Leaves an import before its end, so that what follows starts from a clean page: a white
 * page is loaded again, a wizard with a file is left by its tab, or by the menu where the program
 * has no tabs, and its question answered.
 */
const leaveImport = async ({ page, config }: RunContext): Promise<void> => {
  const { isBlank, step } = await page.evaluate(inspectImport, "");
  if (isBlank) await page.goto(page.url());
  else if (step >= 0 && (await inspect(page, config)).menu.length > 0) {
    const isTab = (await page.locator(CLOSE_TAB).count()) > 0;
    await page.locator(isTab ? CLOSE_TAB : '[data-qa-menu="0"]').click(CLICK);
    await settle(page);
    if ((await page.locator(LEAVE_BUTTON).count()) > 0)
      await page.locator(LEAVE_BUTTON).click(CLICK);
    // A question left open stands over every import that follows.
    if ((await readUntil(page, "", (state) => state.step < 0)).step >= 0)
      throw new ImportStop(
        "import.failed",
        "İçe aktarma ekranından çıkılamadı: çıkış sorusunun düğmesi bulunamadı"
      );
  }
  await settle(page);
};

/** One kind from one file: written, found in its list, known when given again, taken back and gone. */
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
  /** The wizard with the file chosen, up to its preview. */
  const toPreview = async (): Promise<ImportState> => {
    await openWith(page, config, spec.open, baseUrl);
    if (!isOnly)
      await page
        .locator(`[data-chip-value="${kind.kind}"] ${ON_VIEW}`)
        .click(CLICK);
    const opened = await readUntil(page, "", ({ step }) => step === 0);
    if (opened.step !== 0)
      throw new ImportStop("import.failed", "İçe aktarma sihirbazı açılmadı");
    await config.app.pickFile?.(page, path);
    await page.locator(PICK).click(CLICK);
    await settle(page);
    await forward(page, 0);
    return forward(page, 1);
  };
  await config.app.reset?.(page);
  await dismissDialogs(page, config);
  const status = spec.reversed?.[kind.kind];
  /** What the list's amounts were without the record, where it stays after its "Geri al". */
  const before =
    status === undefined
      ? null
      : (await readList(context, kind, spec, name, false)).amounts;
  const preview = await toPreview();
  if (preview.problems.length > 0)
    throw new ImportStop(
      "import.refused",
      `Şablon dosyası ön izlemede geri çevrildi: ${preview.problems.join(" · ")}`
    );
  await forward(page, 2);
  if (!(await readList(context, kind, spec, name, true)).hasRow)
    throw new ImportStop(
      "import.not-listed",
      `Aktarılan kayıt listede yok: "${name}"`
    );
  // The same file once more: the preview must say the record is there. Nothing is written.
  const again = await toPreview();
  await leaveImport(context);
  await page.locator(UNDO).click(CLICK);
  await settle(page);
  const { notices } = await page.evaluate(inspectImport, "");
  const after = await readList(context, kind, spec, name, status !== undefined);
  if (before !== null && after.hasRow) {
    if (!after.rows.every((row) => row.includes(String(status))))
      throw new ImportStop(
        "import.undo-failed",
        `"Geri al" sonrasında kayıt listede "${String(status)}" yazmadan duruyor: "${name}"`
      );
    if (before.join(" ") !== after.amounts.join(" "))
      throw new ImportStop(
        "import.undo-failed",
        `"Geri al" sonrasında kayıt toplamlarda kaldı: "${name}" (önce ${before.join(", ")}; sonra ${after.amounts.join(", ")})`
      );
  } else if (after.hasRow)
    throw new ImportStop(
      "import.undo-failed",
      `"Geri al" sonrasında kayıt listede kaldı: "${name}"${notices.length === 0 ? "" : ` (${notices.join(" · ")})`}`
    );
  if (!again.isKnown)
    throw new ImportStop(
      "import.doubled",
      again.problems.length > 0
        ? `Aynı dosya ikinci kez verilince ön izleme "zaten var" demiyor, dosyayı geri çeviriyor: ${again.problems.join(" · ")}`
        : `Aynı dosya ikinci kez verilince ön izleme kaydın zaten var olduğunu söylemiyor: "${name}" çoğalacaktı`
    );
};

/**
 * Every import the program offers, run to its end (3.15): from a CSV and from an .xlsx template,
 * through the program's own wizard; the record must be in its list, known when the same file is given again (3.16), and gone once
 * taken back. A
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
  const isOnly = kinds.length === 1;
  const tried = kinds.filter(
    ({ kind }) => spec.except?.includes(kind) !== true
  );
  const folder = await mkdtemp(join(tmpdir(), "qa-import-"));
  try {
    for (const kind of tried) {
      for (const format of IMPORT_FORMATS) {
        const screen = `İçe aktarma › ${kind.label} (${format})`;
        try {
          await runImport(context, spec, kind, format, {
            folder,
            isOnly,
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
          await leaveImport(context)
            // Their "Geri al" is not the next import's.
            .then(() => closeNotices(page))
            .catch(() => undefined);
        }
        recordProblems(context, { screen });
      }
      context.imports.push(kind.kind);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

export { runImports };
