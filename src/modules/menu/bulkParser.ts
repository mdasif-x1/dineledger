import { parseRupeesToPaise } from "@/lib/money";
import type { DietType } from "./schema";

export interface RawBulkRow {
  category: string;
  item: string;
  price: string;
  diet?: string;
  description?: string;
}

export type BulkRowStatus = "ready" | "needs_diet" | "error";

export interface AnalyzedBulkRow {
  lineNumber: number;
  category: string;
  item: string;
  pricePaise: number | null;
  diet: DietType | null;
  description: string;
  status: BulkRowStatus;
  errors: string[];
  warnings: string[];
  isNewCategory: boolean;
  existsInMenu: boolean;
}

export interface BulkMenuPreview {
  rows: AnalyzedBulkRow[];
  summary: {
    total: number;
    ready: number;
    needsDiet: number;
    warnings: number;
    errors: number;
    newCategories: string[];
  };
  canCommit: boolean;
}

// Non-veg / egg heuristic used ONLY to warn owners if a row looks misclassified as veg.
const MEAT_KEYWORD = /\b(chicken|mutton|lamb|goat|fish|prawn|prawns|shrimp|keema|gosht|murgh|murg|beef|pork|crab|lobster|tandoori\s+chicken|butter\s+chicken)\b/i;
const EGG_KEYWORD = /\b(egg|eggs|anda|omelette|omlette|bhurji)\b/i;

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeDietToken(raw: string | undefined): DietType | "invalid" | null {
  const clean = (raw ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!clean) return null;
  if (clean === "veg" || clean === "vegetarian" || clean === "v") return "veg";
  if (clean === "non-veg" || clean === "nonveg" || clean === "nv") return "non-veg";
  if (clean === "egg" || clean === "eggetarian" || clean === "e") return "egg";
  return "invalid";
}

function splitDelimitedLine(line: string, delimiter: "," | "\t"): string[] {
  if (delimiter === "\t") {
    return line.split("\t").map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses raw pasted text from CSV or Excel / Google Sheets (tab-separated)
 * into structured bulk rows. Skips blank lines and an optional header row.
 */
export function parseBulkMenuText(text: string): RawBulkRow[] {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: RawBulkRow[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]!;
    const delimiter: "," | "\t" = line.includes("\t") ? "\t" : ",";
    const cols = splitDelimitedLine(line, delimiter);

    // Skip optional header row on line 0.
    if (
      idx === 0 &&
      /^(category|section)$/i.test(cols[0] ?? "") &&
      /^(item|dish|name)$/i.test(cols[1] ?? "")
    ) {
      continue;
    }

    rows.push({
      category: cols[0] ?? "",
      item: cols[1] ?? "",
      price: cols[2] ?? "",
      diet: cols[3] ?? "",
      description: cols[4] ?? "",
    });
  }
  return rows;
}

/**
 * Analyzes bulk rows against existing categories & active menu items.
 * Never silently guesses `veg` when diet is blank: flags `needs_diet` so
 * owners explicitly assign or confirm before atomic commit (DECISIONS.md §2.2).
 */
export function analyzeBulkRows(
  rawRows: readonly RawBulkRow[],
  existing: {
    categoryNames: readonly string[];
    activeItemKeys: readonly string[]; // `${normalizedCategory}::${normalizedItem}`
  },
): BulkMenuPreview {
  const existingCats = new Map<string, string>();
  for (const name of existing.categoryNames) {
    existingCats.set(normalizeKey(name), name);
  }
  const existingItems = new Set(existing.activeItemKeys.map((k) => k.toLowerCase()));
  const seenInPaste = new Set<string>();
  const newCategoriesMap = new Map<string, string>();

  const analyzed: AnalyzedBulkRow[] = [];
  let ready = 0;
  let needsDiet = 0;
  let warningsCount = 0;
  let errorsCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i]!;
    const lineNumber = i + 1;
    const category = raw.category.trim();
    const item = raw.item.trim();
    const description = (raw.description ?? "").trim();
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!category) errors.push("Category is required.");
    else if (category.length > 60) errors.push("Category exceeds 60 characters.");

    if (!item) errors.push("Item name is required.");
    else if (item.length > 100) errors.push("Item name exceeds 100 characters.");

    if (description.length > 240) errors.push("Description exceeds 240 characters.");

    const pricePaise = parseRupeesToPaise(raw.price);
    if (pricePaise === null) {
      errors.push("Price must be a valid rupee amount > 0 (max 2 decimals).");
    } else if (pricePaise > 10_000_000) {
      errors.push("Price exceeds maximum allowed value.");
    }

    const dietParsed = normalizeDietToken(raw.diet);
    let diet: DietType | null = null;
    if (dietParsed === "invalid") {
      errors.push("Diet must be veg, non-veg, or egg.");
    } else {
      diet = dietParsed;
    }

    const catKey = normalizeKey(category);
    const itemKey = `${catKey}::${normalizeKey(item)}`;
    const isNewCategory = Boolean(catKey) && !existingCats.has(catKey);
    const existsInMenu = Boolean(catKey && item) && existingItems.has(itemKey);

    if (catKey && item) {
      if (seenInPaste.has(itemKey)) {
        errors.push("Duplicate item in this paste.");
      } else {
        seenInPaste.add(itemKey);
      }
    }

    if (existsInMenu) {
      warnings.push("An active item with this name already exists in this category.");
    }

    if (diet === "veg" && MEAT_KEYWORD.test(item)) {
      warnings.push("Marked veg, but the dish name suggests meat/seafood — please verify.");
    } else if (diet === "veg" && EGG_KEYWORD.test(item)) {
      warnings.push("Marked veg, but the dish name mentions egg — please verify.");
    }

    if (isNewCategory && errors.length === 0 && !newCategoriesMap.has(catKey)) {
      newCategoriesMap.set(catKey, category);
    }

    let status: BulkRowStatus = "ready";
    if (errors.length > 0) {
      status = "error";
      errorsCount++;
    } else if (diet === null) {
      status = "needs_diet";
      needsDiet++;
    } else {
      ready++;
    }
    if (warnings.length > 0) warningsCount++;

    analyzed.push({
      lineNumber,
      category,
      item,
      pricePaise,
      diet,
      description,
      status,
      errors,
      warnings,
      isNewCategory,
      existsInMenu,
    });
  }

  return {
    rows: analyzed,
    summary: {
      total: analyzed.length,
      ready,
      needsDiet,
      warnings: warningsCount,
      errors: errorsCount,
      newCategories: [...newCategoriesMap.values()],
    },
    canCommit: analyzed.length > 0 && errorsCount === 0 && needsDiet === 0,
  };
}
