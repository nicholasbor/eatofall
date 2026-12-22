/**
 * A scanned barcode as the foods table stores it: 8 digits (EAN-8) or 13. An
 * American 12-digit barcode is the same number with a 0 in front. Null if it
 * isn't a product barcode. The import does the same (scripts/import-off/products.ts).
 */
export function cleanBarcode(code: string): string | null {
  const digits = code.trim();
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(digits)) return null;
  return digits.length === 12 ? `0${digits}` : digits;
}
