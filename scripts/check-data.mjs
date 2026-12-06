import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const { records, mineralBonusMaterials } = JSON.parse(await readFile('data/catalog.json', 'utf8'));
const count = (kind) => records.filter((record) => record.kind === kind).length;
assert.ok(count('food') >= 45, '料理資料不足');
assert.ok(count('craft') >= 20, '工藝商品資料不足');
assert.ok(count('ingredient') >= 45, '加工材料資料不足');
assert.ok(records.every((record) => record.materials.length && record.materials.every((material) => material.quantity > 0)));
const find = (name) => records.find((record) => record.name === name);
assert.deepEqual(find('狼牙月薯').materials.map(({ name, quantity }) => [name, quantity]), [['狼椒粉', 2], ['新月薯', 4]]);
assert.deepEqual(find('森鏡木鼓').materials.map(({ name, quantity }) => [name, quantity]), [['軟木板', 5], ['粗糙皮革', 5]]);
assert.ok(find('狼椒粉').materials.some((material) => material.name === '狼椒'));
assert.ok(find('軟木板').materials.some((material) => material.name === '軟木'));
assert.equal(find('狼牙月薯').qualities.length, 5);
assert.deepEqual(mineralBonusMaterials, ['風銅礦', '閃錫礦', '鏡鐵礦']);
assert.ok(records.flatMap((record) => record.materials).every((material) => ['wood', 'food', 'mineral', 'kibo', 'uncategorized'].includes(material.category)));
assert.equal(find('森鏡木鼓').materials.find((material) => material.name === '軟木板').category, 'wood');
assert.equal(find('森鏡木鼓').materials.find((material) => material.name === '粗糙皮革').category, 'uncategorized');
for (const name of ['粗糙皮革', '精鞣皮革', '塵石', '堅岩', '塵石磚', '堅岩磚']) {
  assert.ok(records.flatMap((record) => record.materials).filter((material) => material.name === name).every((material) => material.category === 'uncategorized'));
}
const imagePaths = [...new Set(records.flatMap((record) => [record.image, ...record.materials.map((material) => material.image)]))];
assert.ok(imagePaths.every((path) => path?.startsWith('/images/')), '有配方缺少本機圖片');
await Promise.all(imagePaths.map(async (path) => assert.ok((await stat(`.${path}`)).size > 100, `圖片不存在或為空：${path}`)));
console.log(`資料檢查通過：${count('food')} 道料理、${count('craft')} 件工藝商品、${count('ingredient')} 種加工材料、${imagePaths.length} 張圖片。`);
