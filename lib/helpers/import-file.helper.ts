import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { DataTable, WriteColumn } from "@handijitcom/data";

import type { ImportFieldSpec, ImportKindSpec } from "../types";

/** The files an import takes. */
const IMPORT_FORMATS = ["csv", "xlsx"] as const;
type ImportFormat = (typeof IMPORT_FORMATS)[number];

/** A written file: its path and the text that names its one record in the list; null: nothing does. */
type ImportFile = { path: string; name: string | null };

type Cell = { kind: WriteColumn["kind"]; value: string | number | Date };

/** A right value of a field by its kind; null when only the program can say one. */
const cellOf = (type: string, unique: string): Cell | null => {
  switch (type) {
    case "text":
      return { kind: "text", value: unique };
    case "code":
      return { kind: "text", value: unique.replaceAll(" ", "") };
    case "number":
    case "integer":
      return { kind: "number", value: 1 };
    case "money":
      return { kind: "money", value: 100 };
    case "date":
      return { kind: "date", value: new Date(Date.UTC(2026, 5, 1)) };
    case "boolean":
      return { kind: "text", value: "Evet" };
    case "phone":
      return { kind: "text", value: "0532 100 00 00" };
    case "email":
      return { kind: "text", value: "qa@example.com" };
    default:
      return null;
  }
};

/** The field that names the record: the first text it must have, else its first text or code. */
const nameField = (
  fields: readonly ImportFieldSpec[]
): ImportFieldSpec | undefined =>
  fields.find(({ type, required }) => type === "text" && required) ??
  fields.find(({ type }) => type === "text") ??
  fields.find(({ type }) => type === "code");

/**
 * Writes the kind's template with one record (3.15): a column for every field, headed by its label,
 * filled where the record must have a value or the definition gives one. The file is
 * `@handijitcom/data`'s, as the program's own export writes it.
 */
const writeImportFile = async (
  { kind, label, fields }: ImportKindSpec,
  format: ImportFormat,
  {
    values,
    nameKey,
    folder,
  }: {
    values: Readonly<Record<string, string>>;
    /** The field that names the record, where it is no text of its own. */
    nameKey?: string | undefined;
    folder: string;
  }
): Promise<ImportFile> => {
  const own = nameField(fields);
  const unique = `QA ${format} ${String(Date.now() % 1_000_000)}`;
  const cells = fields.map((field): Cell | null => {
    const given = values[field.key];
    if (given !== undefined) return { kind: "text", value: given };
    if (field === own) return { kind: "text", value: unique };
    return field.required ? cellOf(field.type, unique) : null;
  });
  const table: DataTable = {
    name: label,
    columns: fields.map((field, index) => ({
      header: field.label,
      kind: cells[index]?.kind ?? "text",
    })),
    rows: [cells.map((cell) => cell?.value ?? null)],
  };
  const { exportTables } = await import("@handijitcom/data/sheet");
  const path = join(folder, `${kind}.${format}`);
  await writeFile(path, exportTables([table], format));
  const key = nameKey ?? own?.key;
  const name = key === undefined ? undefined : values[key];
  return { path, name: name ?? (key === own?.key && own ? unique : null) };
};

export type { ImportFormat };
export { IMPORT_FORMATS, writeImportFile };
