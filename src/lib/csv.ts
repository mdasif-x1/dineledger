// RFC 4180 CSV serializer with formula-injection protection (TRD §6).

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (typeof value === "string" && FORMULA_TRIGGER.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatCsvRow(cells: ReadonlyArray<string | number | boolean | null | undefined>): string {
  return cells.map(escapeCsvCell).join(",") + "\r\n";
}
