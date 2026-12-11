// Run with: npm test (uses Node's built-in test runner, no Jest needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSql, cleanHeader, findColumns, parseNumber, sqlText, toFoodRow } from './fsanz.ts';

const HEADERS = [
  'Public Food Key',
  'Classification',
  'Derivation',
  'Food Name',
  'Energy with dietary fibre, equated \n(kJ)',
  'Energy, without dietary fibre, equated \n(kJ)',
  'Protein \n(g)',
  'Fat, total \n(g)',
  'Lactose \n(g)',
  'Total dietary fibre \n(g)',
  'Available carbohydrate, without sugar alcohols \n(g)',
  'Available carbohydrate, with sugar alcohols \n(g)',
];
const cols = findColumns(HEADERS);

test('cleanHeader squashes line breaks and case', () => {
  assert.equal(cleanHeader('Protein \n(g)'), 'protein (g)');
  assert.equal(cleanHeader(null), '');
});

test('findColumns picks the right energy and carbs columns', () => {
  assert.deepEqual(cols, { key: 0, name: 3, classification: 1, energyKj: 4, proteinG: 6, fatG: 7, carbsG: 11, fibreG: 9, lactoseG: 8 });
});

test('findColumns says which column is missing and lists the headers', () => {
  assert.throws(() => findColumns(['Public Food Key', 'Food Name']), /energyKj.*\n.*public food key/s);
});

test('parseNumber reads numbers and numeric text, and nulls anything else', () => {
  assert.equal(parseNumber(12.5), 12.5);
  assert.equal(parseNumber(' 3 '), 3);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('Tr'), null);
  assert.equal(parseNumber(undefined), null);
  assert.equal(parseNumber(Number.NaN), null);
});

test('toFoodRow builds a food and treats blank macros as 0', () => {
  const r = toFoodRow(['F002258', '18101', 'Analysed', 'Beef, mince,  raw', 700, 650, 20.1, 10, 0, '', null, ''], cols);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.macrosDefaulted, true);
  assert.deepEqual(r.food, {
    sourceKey: 'F002258', name: 'Beef, mince, raw', classification: '18101',
    energyKj: 700, proteinG: 20.1, fatG: 10, carbsG: 0, fibreG: null, lactoseG: 0,
  });
});

test('toFoodRow skips a food with no energy value', () => {
  const r = toFoodRow(['F1', '1', '', 'Mystery', '', '', 1, 1, 1, 1, 1, 1], cols);
  assert.deepEqual(r, { ok: false, reason: 'F1 Mystery: no energy value' });
});

test('sqlText doubles single quotes', () => {
  assert.equal(sqlText("Hungry Jack's"), "'Hungry Jack''s'");
  assert.equal(sqlText(null), 'null');
});

test('buildSql upserts and re-tags in one transaction', () => {
  const sql = buildSql(
    [{ sourceKey: 'F1', name: "Baker's loaf", classification: null, energyKj: 1000, proteinG: 8, fatG: 2, carbsG: 45, fibreG: 3, lactoseG: null }],
    'test.xlsx',
  );
  assert.match(sql, /\('fsanz', 'F1', 'Baker''s loaf', null, 1000, 8, 2, 45, 3, null\)/);
  assert.match(sql, /on conflict \(source, source_key\) do update/);
  assert.match(sql, /begin;[\s\S]*refresh_food_tags\(\)[\s\S]*commit;/);
});
