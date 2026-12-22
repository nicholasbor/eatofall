// Downloads the Open Food Facts daily export (about 1.5 GB, read as a stream and
// never saved), keeps the products sold in Australia, and writes them to
// supabase/seed/packaged_products/*.sql.
//
// Usage (from this folder): npm run build-sql
// Or, with an export already on disk: npm run build-sql -- /path/to/products.csv.gz

import { createReadStream, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { buildSql, type Product, rowReader, toProduct } from './products.ts';

const EXPORT_URL = 'https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz';
/** Keeps each file near 1 MB, small enough to send in one go. */
const PRODUCTS_PER_FILE = 5000;

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(here, '../../supabase/seed/packaged_products');

async function openExport(path: string | undefined): Promise<Readable> {
  if (path) return path.endsWith('.gz') ? createReadStream(path).pipe(createGunzip()) : createReadStream(path);
  const response = await fetch(EXPORT_URL);
  if (!response.ok || !response.body) throw new Error(`Download failed: ${response.status}`);
  const body = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
  const unzipped = createGunzip();
  body.on('error', (e) => unzipped.destroy(e)); // a dropped connection must stop the import
  return body.pipe(unzipped);
}

const products = new Map<string, Product>();
const skipped = new Map<string, number>();
let read: ReturnType<typeof rowReader> | undefined;

for await (const line of createInterface({ input: await openExport(process.argv[2]), crlfDelay: Infinity })) {
  if (!read) {
    read = rowReader(line);
    continue;
  }
  if (!line.includes('en:australia')) continue; // a quick check, before splitting 4 million lines
  const row = read(line);
  if (!row.countries_tags?.split(',').includes('en:australia')) continue;
  const result = toProduct(row);
  if (result.ok) products.set(result.product.barcode, result.product);
  else skipped.set(result.reason, (skipped.get(result.reason) ?? 0) + 1);
}
if (products.size < 10_000) throw new Error(`Only ${products.size} products found: is the export complete?`);

// Sorted by barcode, so a later import changes as few lines as possible
const sorted = [...products.values()].sort((a, b) => (a.barcode < b.barcode ? -1 : 1));
const parts = Math.ceil(sorted.length / PRODUCTS_PER_FILE);
mkdirSync(outputDir, { recursive: true });
for (const old of readdirSync(outputDir)) if (/^part_\d+\.sql$/.test(old)) rmSync(resolve(outputDir, old));
for (let i = 0; i < parts; i++) {
  const sql = buildSql(sorted.slice(i * PRODUCTS_PER_FILE, (i + 1) * PRODUCTS_PER_FILE), i + 1, parts);
  writeFileSync(resolve(outputDir, `part_${String(i + 1).padStart(2, '0')}.sql`), sql);
}

const withList = sorted.filter((p) => p.ingredients !== null).length;
console.log(`${sorted.length} products written to ${parts} files in ${outputDir}`);
console.log(`${withList} have an ingredient list we can check against exclusions.`);
for (const [reason, count] of skipped) console.log(`Skipped ${count}: ${reason}`);
