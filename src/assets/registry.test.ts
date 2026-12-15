import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTransformForCategory,
  getAssetCategory,
  listAssetCategories,
  registerAssetCategory,
  resolveCategoryData,
} from './registry';

test('registry provides all core MYTHFORGE FRONTIER asset categories', () => {
  const ids = listAssetCategories().map((c) => c.id);
  for (const required of [
    'character',
    'creature',
    'weapon',
    'tool',
    'armor',
    'accessory',
    'resource',
    'item',
    'furniture',
    'station',
    'structure',
    'environment',
  ]) {
    assert.ok(ids.includes(required), `Missing category: ${required}`);
  }
});

test('weapon and structure categories expose specialized defaults and fields', () => {
  const weapon = getAssetCategory('weapon');
  assert.deepEqual(weapon.defaultPivot, { x: 0, y: 2, z: 0 });
  assert.equal(weapon.defaultAnchors[0]?.kind, 'grip');

  const structure = getAssetCategory('structure');
  const fieldKeys = structure.fields.map((f) => f.key);
  assert.ok(fieldKeys.includes('moduleRole'));
  assert.ok(fieldKeys.includes('hingeAxis'));
  assert.ok(fieldKeys.includes('snapGridUnit'));

  const resolved = resolveCategoryData('structure', {
    moduleRole: 'door',
    hingeAxis: 'Y',
  });
  assert.equal(resolved.moduleRole, 'door');
  assert.equal(resolved.hingeAxis, 'Y');
  assert.equal(resolved.snapGridUnit, 8);
});

test('registerAssetCategory extends supported categories at runtime without modifying core', () => {
  registerAssetCategory({
    id: 'vehicle_mount',
    label: 'Montaria Mecânica',
    shortLabel: 'Montaria',
    description: 'Categoria de extensão para veículos/montarias.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 1, z: 0 },
    defaultAnchors: [],
    defaultColliders: [],
    fields: [{ key: 'seatCount', label: 'Assentos', type: 'number', min: 1, max: 4 }],
    defaultCategoryData: { seatCount: 1 },
  });

  const custom = getAssetCategory('vehicle_mount');
  assert.equal(custom.label, 'Montaria Mecânica');
  const transform = createDefaultTransformForCategory('vehicle_mount');
  assert.deepEqual(transform.pivot, { x: 0, y: 1, z: 0 });
});
