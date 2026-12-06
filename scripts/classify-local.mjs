import { readFile, writeFile } from 'node:fs/promises';
import { applyMaterialCategories } from './material-categories.mjs';

const file = 'data/catalog.json';
const catalog = JSON.parse(await readFile(file, 'utf8'));
applyMaterialCategories(catalog);
await writeFile(file, JSON.stringify(catalog, null, 2));
console.log('已更新本機素材分類。');
