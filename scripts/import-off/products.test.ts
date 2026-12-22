import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addsUp, buildSql, cleanBarcode, displayName, type Row, rowReader, toProduct } from './products.ts';
import { readableIngredients, tagsFor } from './tags.ts';

const YOGHURT: Row = {
  code: '9300000000017',
  product_name: 'Greek Yoghurt 907g',
  brands: 'chobani,Chobani Pty',
  countries_tags: 'en:australia',
  categories_tags: 'en:dairies,en:greek-yogurts',
  ingredients_text: '_Milk_, live cultures',
  allergens: 'en:milk',
  unique_scans_n: '12',
  'energy-kj_100g': '390',
  'energy-kcal_100g': '93',
  proteins_100g: '9.4',
  fat_100g: '4.5',
  carbohydrates_100g: '3.8',
  fiber_100g: '',
};
const tags = (name: string, ingredients = '') => tagsFor({ name, ingredients, categories: '', allergens: '' });

test('a complete product is kept, with its tags', () => {
  const result = toProduct(YOGHURT);
  assert.deepEqual(result, {
    ok: true,
    product: {
      barcode: '9300000000017', name: 'Greek Yoghurt (Chobani)', energyKj: 390, proteinG: 9.4, fatG: 4.5, carbsG: 3.8,
      fibreG: null, tags: ['dairy', 'lactose'], ingredients: 'milk , live cultures', popularity: 12,
    },
  });
});

test('nutrition that is missing, impossible or does not add up is dropped', () => {
  const reason = (change: Row) => {
    const r = toProduct({ ...YOGHURT, ...change });
    return r.ok ? 'kept' : r.reason;
  };
  assert.equal(reason({ fat_100g: '' }), 'nutrition missing');
  assert.equal(reason({ carbohydrates_100g: '120' }), 'nutrition impossible');
  assert.equal(reason({ 'energy-kj_100g': '1500', 'energy-kcal_100g': '' }), "nutrition doesn't add up");
  // kcal typed into the kJ box: the kcal figure is used instead
  assert.equal(reason({ 'energy-kj_100g': '93' }), 'kept');
  assert.equal(reason({ code: '123' }), 'barcode');
  assert.equal(reason({ product_name: '500g' }), 'no usable name');
  assert.equal(reason({ 'energy-kj_100g': '0', 'energy-kcal_100g': '0', proteins_100g: '0', fat_100g: '0', carbohydrates_100g: '0' }), 'nutrition all zero');
  assert.equal(reason({ 'energy-kj_100g': '4100', 'energy-kcal_100g': '', proteins_100g: '0', fat_100g: '100', carbohydrates_100g: '0' }), "nutrition doesn't add up");
  assert.ok(!addsUp(57, 0, 0, 0, 0));
});

test('products mainly sold overseas go last in the search', () => {
  const popularity = (change: Row) => {
    const r = toProduct({ ...YOGHURT, ...change });
    return r.ok && r.product.popularity;
  };
  assert.equal(popularity({ code: '7622210449283', countries_tags: 'en:australia,en:france' }), 0);
  assert.equal(popularity({ code: '7622210449283' }), 12);
  assert.equal(popularity({ countries_tags: 'en:australia,en:france' }), 12);
  assert.equal(popularity({ unique_scans_n: '' }), 1);
});

test('barcodes are stored one way', () => {
  assert.equal(cleanBarcode('9300652010374'), '9300652010374');
  assert.equal(cleanBarcode('012345678905'), '0012345678905');
  assert.equal(cleanBarcode('93456789'), '93456789');
  assert.equal(cleanBarcode('93-1'), null);
});

test('names get their brand, lose the pack size and stop shouting', () => {
  assert.equal(displayName('Vegemite 455g', 'Vegemite,Mondelez'), 'Vegemite');
  assert.equal(displayName('GREEK YOGHURT', 'COLES'), 'Greek Yoghurt (Coles)');
  assert.equal(displayName('Mac &amp; Cheese', ''), 'Mac & Cheese');
  assert.equal(displayName('12001262 Greek Yogurt', ''), 'Greek Yogurt');
  assert.equal(displayName('奶粉', 'X'), null);
});

test('tags come from the ingredients, not only the name', () => {
  assert.deepEqual(tags('Choc Bar', 'sugar, _wheat_ flour, soy lecithin, hazelnuts'), ['gluten', 'soy', 'tree_nut']);
  assert.deepEqual(tags('Party mix', 'glucose, sugar, gelatine'), ['meat', 'pork', 'red_meat']);
  assert.deepEqual(tags('Crackers', 'rice, salt. May contain milk1'), ['dairy', 'gluten', 'lactose']);
});

test('look-alikes are not tagged', () => {
  assert.deepEqual(tags('Coconut milk', 'coconut extract, water'), []);
  assert.deepEqual(tags('Peanut butter', 'peanuts, salt'), ['peanut']);
  assert.deepEqual(tags('Pickles', 'cucumber, white wine vinegar, eggplant, nutmeg, buckwheat'), []);
  assert.deepEqual(tags('Rice noodles', 'rice flour, water'), []);
  assert.deepEqual(tags('Plant-based chicken', 'pea protein, water'), []);
  assert.deepEqual(tags('Oyster mushrooms'), []);
});

test('a look-alike never hides the real thing', () => {
  assert.deepEqual(tags('Coconut milk drink', 'coconut milk, milk solids'), ['dairy', 'lactose']);
  assert.deepEqual(tags('Plant-based chicken', 'pea protein, chicken fat'), ['meat', 'poultry']);
  assert.deepEqual(tags('Goat cheese', "goat's milk, salt"), ['dairy', 'lactose']);
  assert.deepEqual(tags('Bites', 'rice flour, wheat flour'), ['gluten']);
});

test('lactose free products keep the dairy tag only', () => {
  assert.deepEqual(tags('Lactose Free Milk', 'milk, lactase'), ['dairy']);
});

test('an ingredient list we cannot read counts as missing', () => {
  assert.equal(readableIngredients('Sucre, farine de blé, lait'), null);
  assert.equal(readableIngredients(''), null);
  assert.equal(readableIngredients('Almonds (100%)'), 'almonds (100%)');
});

test('columns are found by name, and a missing one stops the import', () => {
  const header = Object.keys(YOGHURT).reverse().join('\t');
  const line = Object.values(YOGHURT).reverse().join('\t');
  assert.equal(rowReader(header)(line).product_name, YOGHURT.product_name);
  assert.throws(() => rowReader('code\tproduct_name'), /no "brands" column/);
});

test('quotes in names are safe in the SQL', () => {
  const r = toProduct({ ...YOGHURT, product_name: "Carman's Muesli", brands: '' });
  assert.ok(r.ok);
  assert.match(buildSql([r.product], 1, 1), /'Carman''s Muesli',390,9\.4,4\.5,3\.8,null,'\{dairy,gluten,lactose\}'/);
});
