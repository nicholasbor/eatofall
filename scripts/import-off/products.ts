// Pure functions for turning one row of the Open Food Facts export into a food.
// No file or network access here, so they're easy to unit test (CLAUDE.md rule 6).

import { readableIngredients, tagsFor } from './tags.ts';

const KJ_PER_KCAL = 4.184;
/** Pure fat, the most energy a food can have: 905 kcal per 100 g. */
const MAX_KJ = 905 * KJ_PER_KCAL;

/** One packaged product ready to load into public.foods. Values are per 100 g (or 100 mL). */
export interface Product {
  barcode: string;
  name: string;
  energyKj: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fibreG: number | null;
  tags: string[];
  /** null = no list we can read, so exclusions can't be checked. */
  ingredients: string | null;
  /** How often people scan it, or 0 if it's mainly sold overseas: puts common products first in the search. */
  popularity: number;
}

export type Row = Record<string, string | undefined>;
export type Result = { ok: true; product: Product } | { ok: false; reason: string };

const COLUMNS = [
  'code', 'product_name', 'brands', 'categories_tags', 'countries_tags', 'ingredients_text', 'allergens',
  'unique_scans_n', 'energy-kj_100g', 'energy-kcal_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g',
] as const;

/** Reads the header line; the function it returns turns a line into a Row. */
export function rowReader(header: string): (line: string) => Row {
  const names = header.split('\t');
  const wanted = COLUMNS.map((name) => {
    const index = names.indexOf(name);
    if (index < 0) throw new Error(`The export has no "${name}" column any more`);
    return [name, index] as const;
  });
  return (line) => {
    const cells = line.split('\t');
    return Object.fromEntries(wanted.map(([name, i]) => [name, cells[i]]));
  };
}

/**
 * The barcode as we store it: 8 digits (EAN-8) or 13. An American 12-digit
 * barcode is the same number with a 0 in front. The app does the same to what
 * it scans (supabase/functions/app-api/barcode.ts).
 */
export function cleanBarcode(code: string): string | null {
  if (!/^\d+$/.test(code)) return null;
  if (code.length === 8 || code.length === 13) return code;
  return code.length === 12 ? `0${code}` : null;
}

const ENTITIES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&apos;': "'" };
const tidy = (text: string) =>
  text.replace(/&(quot|amp|lt|gt|#39|apos);/g, (m) => ENTITIES[m]).replace(/\s+/g, ' ').trim();
const letters = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
/** 'GREEK YOGHURT' -> 'Greek Yoghurt'; names with any lower case are left alone. */
const calm = (text: string) =>
  text.length > 4 && text === text.toUpperCase()
    ? text.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_m, before: string, c: string) => before + c.toUpperCase())
    : text;

/**
 * 'Vegemite 455g', 'Bega,Bega Cheese' -> 'Vegemite (Bega)'. Item numbers in
 * front go too ('12001262 Greek Yogurt'). Null when there's no usable name.
 */
export function displayName(productName: string, brands: string): string | null {
  const name = calm(tidy(productName).replace(/^\d{5,}\s+/, '').replace(/[\s,(-]*\b\d+(\.\d+)?\s?(g|gm|kg|ml|l)\b[)\s.]*$/i, '').trim());
  if (letters(name).replace(/\d/g, '').length < 3) return null;
  const first = calm(tidy(brands.split(',')[0]));
  const brand = first.charAt(0).toUpperCase() + first.slice(1);
  const full = brand === '' || letters(name).includes(letters(brand)) ? name : `${name} (${brand})`;
  if (full.length <= 100) return full; // the pantry's limit
  return name.length <= 100 ? name : null;
}

const number = (text: string | undefined): number | null => {
  const n = text === undefined || text === '' ? NaN : Number(text);
  return Number.isFinite(n) ? n : null;
};

/**
 * Anyone can edit Open Food Facts, so the label has to add up: the energy must
 * be close to what the protein, fat, carbs and fibre give (17, 37, 17 and 8 kJ
 * per gram). This catches kcal typed as kJ, and per-serve typed as per 100 g
 * for only some of the values.
 */
export function addsUp(kj: number, protein: number, fat: number, carbs: number, fibre: number): boolean {
  const expected = 17 * protein + 37 * fat + 17 * carbs + 8 * fibre;
  return Math.abs(expected - kj) <= Math.max(40, 0.2 * kj);
}

/** Scans are counted worldwide, so an overseas favourite would crowd out local products. 93 = barcodes issued in Australia. */
const soldMainlyHere = (barcode: string, countries: string) => barcode.startsWith('93') || countries === 'en:australia';

export function toProduct(row: Row): Result {
  const barcode = cleanBarcode(row.code ?? '');
  if (!barcode) return { ok: false, reason: 'barcode' };
  const name = displayName(row.product_name ?? '', row.brands ?? '');
  if (!name) return { ok: false, reason: 'no usable name' };

  const protein = number(row.proteins_100g);
  const fat = number(row.fat_100g);
  const carbs = number(row.carbohydrates_100g);
  const kj = number(row['energy-kj_100g']);
  const kcal = number(row['energy-kcal_100g']);
  if (protein === null || fat === null || carbs === null || (kj === null && kcal === null)) {
    return { ok: false, reason: 'nutrition missing' };
  }
  const fibre = number(row.fiber_100g);
  const macros = [protein, fat, carbs, fibre ?? 0];
  // A little over 100 allows for rounding on the label
  if (macros.some((v) => v < 0 || v > 100) || protein + fat + carbs > 102) {
    return { ok: false, reason: 'nutrition impossible' };
  }
  // All zeros nearly always means "not filled in"; the few real ones (diet
  // drinks) are no use in a meal plan anyway
  if (protein + fat + carbs === 0) return { ok: false, reason: 'nutrition all zero' };
  const energy = [kj, kcal === null ? null : kcal * KJ_PER_KCAL].find(
    (e) => e !== null && e >= 0 && e <= MAX_KJ && addsUp(e, protein, fat, carbs, fibre ?? 0),
  );
  if (energy === undefined || energy === null) return { ok: false, reason: "nutrition doesn't add up" };

  const round = (v: number, places: number) => Number(v.toFixed(places));
  return {
    ok: true,
    product: {
      barcode,
      name,
      energyKj: round(energy, 1),
      proteinG: round(protein, 2),
      fatG: round(fat, 2),
      carbsG: round(carbs, 2),
      fibreG: fibre === null ? null : round(fibre, 2),
      tags: tagsFor({
        name: `${row.product_name} , ${row.brands ?? ''}`,
        categories: row.categories_tags ?? '',
        ingredients: row.ingredients_text ?? '',
        allergens: row.allergens ?? '',
      }),
      ingredients: readableIngredients(row.ingredients_text ?? '')?.slice(0, 4000) ?? null,
      popularity: soldMainlyHere(barcode, row.countries_tags ?? '') ? Math.max(1, number(row.unique_scans_n) ?? 0) : 0,
    },
  };
}

const text = (v: string | null) => (v === null ? 'null' : `'${v.replace(/\0/g, '').replace(/'/g, "''")}'`);

function valuesLine(p: Product): string {
  return `(${text(p.barcode)},${text(p.name)},${p.energyKj},${p.proteinG},${p.fatG},${p.carbsG},${p.fibreG},'{${p.tags.join(',')}}',${text(p.ingredients)},${p.popularity})`;
}

/** One SQL file that adds these products, or updates the ones already there. */
export function buildSql(products: Product[], part: number, parts: number): string {
  return `-- Packaged products from Open Food Facts (openfoodfacts.org), part ${part} of ${parts}.
-- Generated by scripts/import-off: don't edit by hand.
-- Data: Open Database License (ODbL) 1.0. Safe to run again.
insert into public.foods
  (source, source_key, name, energy_kj_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, fibre_g_per_100g, food_groups, ingredients_text, popularity)
select 'open_food_facts', v.source_key, v.name, v.kj::numeric, v.protein::numeric, v.fat::numeric, v.carbs::numeric,
       v.fibre::numeric, v.tags::text[], v.ingredients, v.popularity::integer
  from (values
${products.map(valuesLine).join(',\n')}
) v (source_key, name, kj, protein, fat, carbs, fibre, tags, ingredients, popularity)
on conflict (source, source_key) do update set
  name               = excluded.name,
  energy_kj_per_100g = excluded.energy_kj_per_100g,
  protein_g_per_100g = excluded.protein_g_per_100g,
  fat_g_per_100g     = excluded.fat_g_per_100g,
  carbs_g_per_100g   = excluded.carbs_g_per_100g,
  fibre_g_per_100g   = excluded.fibre_g_per_100g,
  food_groups        = excluded.food_groups,
  ingredients_text   = excluded.ingredients_text,
  popularity         = excluded.popularity,
  imported_at        = now();
`;
}
