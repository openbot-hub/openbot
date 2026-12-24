import type { ReadSharedTableInput, SharedTable, SharedTableCell, SharedTablePage } from "@openbot/contracts/ipc";
import type { AppTranslate } from "@openbot/i18n";
import type { SheetState } from "../crm/crm-model";

export interface TablesCalls {
  listTables(): Promise<SharedTable[]>;
  readTable(input: ReadSharedTableInput): Promise<SharedTablePage>;
}

export interface TableRecord {
  id: string;
  cells: readonly SharedTableCell[];
}

export type ColumnKind = "number" | "date" | "link" | "long" | "text";

const LONG_TEXT = 48;

export function tableOwnerLine(
  t: AppTranslate,
  table: SharedTable,
  agents: readonly { id: string; name: string }[],
): string {
  if (!table.ownerAgentId) return t("sharedTable.madeOutside");
  const owner = agents.find((agent) => agent.id === table.ownerAgentId);
  return owner ? t("sharedTable.keptBy", { name: owner.name }) : t("sharedTable.keptByDeleted");
}

export function columnLabel(column: string): string {
  const words = column.replaceAll("_", " ").trim();
  return words === "" ? column : words.charAt(0).toUpperCase() + words.slice(1);
}

export function columnKind(records: readonly TableRecord[], index: number): ColumnKind {
  const values = records.flatMap((record) => record.cells[index] ?? []);
  if (values.length === 0) return "text";
  if (values.every((value) => typeof value === "number")) return "number";
  const texts = values.map((value) => (typeof value === "object" ? "" : String(value)));
  if (texts.every((text) => /^\d{4}-\d{2}-\d{2}(?:$|[T ])/u.test(text))) return "date";
  if (texts.every((text) => /^https?:\/\/\S+$/u.test(text))) return "link";
  return texts.some((text) => text.length > LONG_TEXT) ? "long" : "text";
}

export function tableQuery(name: string, sheet: SheetState, search: string): Omit<ReadSharedTableInput, "offset"> {
  const columns = new Set([...Object.keys(sheet.find), ...Object.keys(sheet.range)]);
  return {
    name,
    search: search.trim(),
    sort: sheet.sort && { ...sheet.sort },
    filters: [...columns].map((column) => ({
      column,
      text: sheet.find[column]?.trim() || null,
      min: sheet.range[column]?.min ?? null,
      max: sheet.range[column]?.max ?? null,
    })),
  };
}

function sameCells(a: TableRecord | undefined, b: TableRecord): boolean {
  return a !== undefined && JSON.stringify(a.cells) === JSON.stringify(b.cells);
}

export function keepSameRecords(before: readonly TableRecord[], after: readonly TableRecord[]): readonly TableRecord[] {
  const next = after.map((record, index) => {
    const old = before[index];
    return old && sameCells(old, record) ? old : record;
  });
  return next.length === before.length && next.every((record, index) => record === before[index]) ? before : next;
}

export function followRecord(records: readonly TableRecord[], selected: TableRecord): TableRecord {
  return (
    records.find((record) => sameCells(selected, record)) ??
    records.find((record) => record.cells[0] !== null && record.cells[0] === selected.cells[0]) ??
    selected
  );
}
