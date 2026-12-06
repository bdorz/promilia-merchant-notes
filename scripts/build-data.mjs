import { mkdir, stat, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import * as OpenCC from 'opencc-js';
import { applyMaterialCategories } from './material-categories.mjs';

const toTraditional = OpenCC.Converter({ from: 'cn', to: 'tw' });
const qualityPattern = /^(普通|优质|卓越|完美|臻品)/;
const cleanName = (value) => String(value || '').replace(qualityPattern, '').trim();
const tw = (value) => toTraditional(String(value || '')).replaceAll('巖', '岩');
const homeOrigin = 'https://promilia.wiki';
const troveOrigin = 'https://trovebbs.com';
const imageJobs = new Map();

async function loadJSON(url, gz = false) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      return JSON.parse((gz ? gunzipSync(buffer) : buffer).toString('utf8'));
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

const [recipeIndex, troveItems, homeCatalog] = await Promise.all([
  loadJSON(`${troveOrigin}/game-data/client-3217420/details/index.json`),
  loadJSON(`${troveOrigin}/wiki-data/item.json`),
  loadJSON(`${homeOrigin}/content/v2/catalogs/home.json.gz`, true),
]);

const files = [...new Set(Object.values(recipeIndex.categories.recipes.index))];
const shards = await Promise.all(files.map((name) => loadJSON(`${troveOrigin}/game-data/client-3217420/details/${name}`)));
const allFoodRecipes = shards.flatMap((shard) => Object.values(shard.records));
const itemById = new Map(troveItems.map((item) => [String(item.id), item]));
const itemByName = new Map(troveItems.map((item) => [item.name, item]));
function registerImage(scope, id, fallbackImage, originalName) {
  const item = itemById.get(String(id)) || itemByName.get(originalName);
  const source = item?.image ? new URL(item.image, `${troveOrigin}/`).href
    : fallbackImage?.url ? new URL(fallbackImage.url, `${homeOrigin}/`).href : null;
  if (!source) return null;
  const extension = new URL(source).pathname.toLowerCase().endsWith('.png') ? 'png' : 'webp';
  const fileName = String(id || item?.id || createHash('sha256').update(source).digest('hex').slice(0, 12)).replace(/[^a-zA-Z0-9_-]/g, '-');
  const path = `images/${scope}/${fileName}.${extension}`;
  imageJobs.set(path, source);
  return `/${path}`;
}
const foodGroups = new Map();
for (const recipe of allFoodRecipes) {
  const name = recipe.groupName || cleanName(recipe.name);
  const ingredients = recipe.ingredients.map((group) => ({
    name: tw(cleanName(group.eligibleItems[0]?.name)),
    originalName: cleanName(group.eligibleItems[0]?.name),
    quantity: group.amount,
    affectsQuality: group.affectsQuality,
    image: registerImage('materials', group.eligibleItems[0]?.id, null, group.eligibleItems[0]?.name),
  }));
  const signature = JSON.stringify(ingredients);
  const key = `${name}|${signature}`;
  if (!foodGroups.has(key)) {
    foodGroups.set(key, {
      id: `food-${recipe.configId}`,
      name: tw(name),
      originalName: name,
      kind: recipe.hasFoodTableRecord ? 'food' : 'ingredient',
      image: registerImage(recipe.hasFoodTableRecord ? 'products/food' : 'materials', recipe.configId, null, recipe.name),
      quantity: recipe.productQuantity || 1,
      materials: ingredients,
      qualities: [],
      source: `${troveOrigin}/recipe/${recipe.configId}/`,
    });
  }
  const group = foodGroups.get(key);
  group.qualities.push(tw(recipe.name.replace(name, '') || '單一'));
}

const homeProducts = homeCatalog.items.filter((entry) => entry.category === '家园产品' && entry.tags?.includes('物品'));
const details = [];
let cursor = 0;
async function worker() {
  while (cursor < homeProducts.length) {
    const entry = homeProducts[cursor++];
    const detail = await loadJSON(new URL(entry.detailUrl, homeOrigin).href, true);
    details.push({ entry, detail });
  }
}
await Promise.all(Array.from({ length: 10 }, () => worker()));

const itemGroups = new Map();
for (const { entry, detail } of details) {
  if (!detail.materials?.length || !detail.rewards?.length) continue;
  const itemId = detail.rewards[0].href?.split('/').at(-1);
  const item = itemById.get(itemId);
  const kind = item?.tags?.includes('工艺品') ? 'craft' : 'ingredient';
  const name = cleanName(entry.title);
  const materials = detail.materials.map((material) => ({
    name: tw(cleanName(material.name)),
    originalName: cleanName(material.name),
    quantity: material.quantity,
    affectsQuality: false,
    image: registerImage('materials', material.href?.split('/').at(-1), material.image, material.name),
  }));
  const key = `${name}|${JSON.stringify(materials)}`;
  if (!itemGroups.has(key)) {
    itemGroups.set(key, {
      id: entry.id,
      name: tw(name),
      originalName: name,
      kind,
      image: registerImage(kind === 'craft' ? 'products/craft' : 'materials', itemId, detail.rewards[0].image, entry.title),
      quantity: detail.rewards[0].quantity || 1,
      materials,
      qualities: [],
      source: new URL(entry.href, homeOrigin).href,
    });
  }
  itemGroups.get(key).qualities.push(tw(entry.title.replace(name, '') || '單一'));
}

const records = [...foodGroups.values(), ...itemGroups.values()]
  .filter((record) => record.materials.every((material) => material.name && material.quantity > 0))
  .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'zh-Hant'));
const deduped = new Map();
for (const record of records) {
  const key = `${record.kind}|${record.name}|${JSON.stringify(record.materials)}`;
  if (!deduped.has(key)) deduped.set(key, record);
}
const catalog = {
  generatedAt: new Date().toISOString(),
  sourceVersion: 'CN PC 1.0.0.30 / 3217420',
  sources: [troveOrigin, homeOrigin],
  records: [...deduped.values()],
};
applyMaterialCategories(catalog);
await mkdir('data', { recursive: true });
for (const scope of ['materials', 'products/food', 'products/craft']) await mkdir(`images/${scope}`, { recursive: true });
const jobs = [...imageJobs];
let imageCursor = 0;
const missingImages = [];
async function imageWorker() {
  while (imageCursor < jobs.length) {
    const [path, source] = jobs[imageCursor++];
    try {
      if ((await stat(path).catch(() => null))?.size > 0) continue;
      const response = await fetch(source);
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`${response.status} ${source}`);
      await writeFile(path, Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      missingImages.push({ path, source, error: String(error) });
    }
  }
}
await Promise.all(Array.from({ length: 10 }, () => imageWorker()));
await writeFile('images/sources.json', JSON.stringify(Object.fromEntries(jobs), null, 2));
await writeFile('data/catalog.json', JSON.stringify(catalog, null, 2));
console.log(`Saved ${catalog.records.length} grouped recipes from ${allFoodRecipes.length} food recipes and ${details.length} home item products.`);
console.log(catalog.records.reduce((counts, record) => (counts[record.kind] = (counts[record.kind] || 0) + 1, counts), {}));
console.log(`Images: ${jobs.length} files, ${missingImages.length} failed.`);
if (missingImages.length) {
  console.error(missingImages.slice(0, 10));
  process.exitCode = 1;
}
