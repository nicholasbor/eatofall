// One-off import: FSANZ "Nutrient profiles" Excel file -> supabase/seed/fsanz_foods.sql
//
// Usage (from this folder):
//   npm install
//   npm run build-sql -- "/path/to/AFCD Release 3 - Nutrient profiles.xlsx"
// Then run the SQL file in the Supabase SQL editor (see supabase/README.md).

import ExcelJS from 'exceljs';
import { writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSql, cleanHeader, findColumns, toFoodRow, type FoodRow } from './fsanz.ts';

const here = dirname(fileURLToPath(import.meta.url));
const inputPath = process.argv[2];
const outputPath = process.argv[3] ?? resolve(here, '../../supabase/seed/fsanz_foods.sql');

if (!inputPath) {
  console.error('Give the path to the FSANZ "Nutrient profiles" .xlsx file.');
  process.exit(1);
}

// ExcelJS rows are 1-based with an empty slot 0; this gives a plain 0-based array.
function rowValues(row: ExcelJS.Row): unknown[] {
  const values = Array.isArray(row.values) ? row.values.slice(1) : [];
  return values.map((v) => {
    // Rich text and formula cells come back as objects
    if (v && typeof v === 'object') {
      if ('richText' in v) return v.richText.map((part) => part.text).join('');
      if ('result' in v) return v.result;
    }
    return v;
  });
}

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(inputPath);

// Find the first sheet whose header row holds both "Public Food Key" and "Food Name".
// The workbook starts with a "Contents" sheet, the per-100 g sheet comes next,
// and a later "Liquids only per 100 mL" sheet is ignored: we store per 100 g.
let found: { sheet: ExcelJS.Worksheet; headerRow: number } | undefined;
for (const sheet of workbook.worksheets) {
  for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
    const headers = rowValues(sheet.getRow(r)).map(cleanHeader);
    if (headers.includes('public food key') && headers.includes('food name')) {
      found = { sheet, headerRow: r };
      break;
    }
  }
  if (found) break;
}
if (!found) {
  console.error('No sheet has a "Public Food Key" header. Is this the Nutrient profiles file?');
  process.exit(1);
}

const cols = findColumns(rowValues(found.sheet.getRow(found.headerRow)));
const foods: FoodRow[] = [];
const skipped: string[] = [];
let defaulted = 0;

for (let r = found.headerRow + 1; r <= found.sheet.rowCount; r++) {
  const cells = rowValues(found.sheet.getRow(r));
  if (cells.every((c) => c === null || c === undefined || c === '')) continue;
  const result = toFoodRow(cells, cols);
  if (result.ok) {
    foods.push(result.food);
    if (result.macrosDefaulted) defaulted++;
  } else {
    skipped.push(result.reason);
  }
}

writeFileSync(outputPath, buildSql(foods, basename(inputPath)));
console.log(`Sheet "${found.sheet.name}": ${foods.length} foods written to ${outputPath}`);
console.log(`${defaulted} foods had a blank protein, fat or carbs value, taken as 0.`);
if (skipped.length > 0) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
