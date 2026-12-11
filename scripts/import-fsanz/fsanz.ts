// Pure functions for turning the FSANZ "Nutrient profiles" sheet into SQL.
// No file or database access here, so they're easy to unit test (CLAUDE.md rule 6).

/** One food ready to load into public.foods. Values are per 100 g. */
export interface FoodRow {
  sourceKey: string; // FSANZ Public Food Key, e.g. F002258
  name: string;
  classification: string | null;
  energyKj: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fibreG: number | null;
  lactoseG: number | null; // null = not measured
}

/** Which spreadsheet column holds each value (0-based). */
export interface ColumnMap {
  key: number;
  name: number;
  classification: number | null;
  energyKj: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fibreG: number | null;
  lactoseG: number | null;
}

/** Lower case, single spaces: "Protein \n(g)" -> "protein (g)". */
export function cleanHeader(header: unknown): string {
  return String(header ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// Each value may be found by any of several header patterns, tried in order,
// so a small wording change in a new FSANZ release doesn't break the import.
const PATTERNS: Record<keyof ColumnMap, RegExp[]> = {
  key: [/^public food key$/],
  name: [/^food name$/],
  classification: [/^classification$/],
  energyKj: [/^energy with dietary fibre, equated \(kj\)$/, /^energy with dietary fibre.*\(kj\)$/],
  proteinG: [/^protein \(g\)$/],
  fatG: [/^fat,? total \(g\)$/],
  carbsG: [/^available carbohydrate, with sugar alcohols \(g\)$/, /^available carbohydrate.*\(g\)$/],
  fibreG: [/^total dietary fibre \(g\)$/],
  lactoseG: [/^lactose \(g\)$/],
};

const OPTIONAL: ReadonlyArray<keyof ColumnMap> = ['classification', 'fibreG', 'lactoseG'];

/** Finds each value's column from the header row. Throws if a required one is missing. */
export function findColumns(headers: unknown[]): ColumnMap {
  const cleaned = headers.map(cleanHeader);
  const map: Partial<Record<keyof ColumnMap, number | null>> = {};
  const missing: string[] = [];
  for (const field of Object.keys(PATTERNS) as Array<keyof ColumnMap>) {
    let index = -1;
    for (const pattern of PATTERNS[field]) {
      index = cleaned.findIndex((h) => pattern.test(h));
      if (index >= 0) break;
    }
    if (index >= 0) map[field] = index;
    else if (OPTIONAL.includes(field)) map[field] = null;
    else missing.push(field);
  }
  if (missing.length > 0) {
    throw new Error(
      `Couldn't find column(s) ${missing.join(', ')}. Headers were:\n  ${cleaned.filter(Boolean).join('\n  ')}`,
    );
  }
  return map as ColumnMap;
}

/** A number from a cell, or null for blanks and text such as "Tr" or "N/A". */
export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
    return Number(trimmed);
  }
  return null;
}

export type RowResult = { ok: true; food: FoodRow; macrosDefaulted: boolean } | { ok: false; reason: string };

/**
 * Turns one spreadsheet row into a FoodRow.
 * A food with no energy value is skipped: we can't count its calories.
 * A blank protein, fat or carbs value is taken as 0 (FSANZ leaves e.g. carbs
 * blank for plain meat) and reported, so the totals can be checked.
 */
export function toFoodRow(cells: unknown[], cols: ColumnMap): RowResult {
  const key = String(cells[cols.key] ?? '').trim();
  const name = String(cells[cols.name] ?? '').replace(/\s+/g, ' ').trim();
  if (!key || !name) return { ok: false, reason: 'no food key or name' };

  const energyKj = parseNumber(cells[cols.energyKj]);
  if (energyKj === null) return { ok: false, reason: `${key} ${name}: no energy value` };

  const protein = parseNumber(cells[cols.proteinG]);
  const fat = parseNumber(cells[cols.fatG]);
  const carbs = parseNumber(cells[cols.carbsG]);
  const classification = cols.classification === null ? null : String(cells[cols.classification] ?? '').trim() || null;

  return {
    ok: true,
    macrosDefaulted: protein === null || fat === null || carbs === null,
    food: {
      sourceKey: key,
      name,
      classification,
      energyKj,
      proteinG: protein ?? 0,
      fatG: fat ?? 0,
      carbsG: carbs ?? 0,
      fibreG: cols.fibreG === null ? null : parseNumber(cells[cols.fibreG]),
      lactoseG: cols.lactoseG === null ? null : parseNumber(cells[cols.lactoseG]),
    },
  };
}

/** A SQL string literal: 'it''s' (single quotes doubled, as in Oracle). */
export function sqlText(value: string | null): string {
  return value === null ? 'null' : `'${value.replace(/'/g, "''")}'`;
}

function sqlNumber(value: number | null): string {
  return value === null ? 'null' : String(value);
}

/** The whole load as one transaction: upsert every food, then re-tag. */
export function buildSql(foods: FoodRow[], releaseLabel: string): string {
  const values = foods.map(
    (f) =>
      `  ('fsanz', ${sqlText(f.sourceKey)}, ${sqlText(f.name)}, ${sqlText(f.classification)}, ` +
      `${sqlNumber(f.energyKj)}, ${sqlNumber(f.proteinG)}, ${sqlNumber(f.fatG)}, ${sqlNumber(f.carbsG)}, ${sqlNumber(f.fibreG)}, ${sqlNumber(f.lactoseG)})`,
  );
  return [
    `-- Generated by scripts/import-fsanz from ${releaseLabel}. Do not edit by hand: re-run the script.`,
    `-- Data: Food Standards Australia New Zealand, Australian Food Composition Database, licensed under`,
    `-- the FSANZ data user licence (based on CC BY-SA 3.0 AU). See docs/recipe-generation.md, Licences.`,
    `-- ${foods.length} foods. Safe to run again: existing foods are updated, not duplicated.`,
    '',
    'begin;',
    '',
    'insert into public.foods',
    '  (source, source_key, name, fsanz_classification,',
    '   energy_kj_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, fibre_g_per_100g, lactose_g_per_100g)',
    'values',
    values.join(',\n'),
    'on conflict (source, source_key) do update set',
    '  name                 = excluded.name,',
    '  fsanz_classification = excluded.fsanz_classification,',
    '  energy_kj_per_100g   = excluded.energy_kj_per_100g,',
    '  protein_g_per_100g   = excluded.protein_g_per_100g,',
    '  fat_g_per_100g       = excluded.fat_g_per_100g,',
    '  carbs_g_per_100g     = excluded.carbs_g_per_100g,',
    '  fibre_g_per_100g     = excluded.fibre_g_per_100g,',
    '  lactose_g_per_100g   = excluded.lactose_g_per_100g,',
    '  imported_at          = now();',
    '',
    '-- Work out is_raw and the food group tags from the rules',
    'select public.refresh_food_tags() as foods_retagged;',
    '',
    'commit;',
    '',
  ].join('\n');
}
