const state = { catalog: null, selected: [], query: '', category: null, kind: 'all', requireAll: false };
const categoryNames = { wood: '木頭', food: '料理素材', mineral: '礦物', kibo: '奇波素材', uncategorized: '未分類' };
const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const normalize = (value) => String(value || '').trim().toLocaleLowerCase();
const imageHTML = (path, className) => path?.startsWith('/images/') ? `<img class="${className}" src=".${escapeHTML(path)}" alt="" loading="lazy">` : '';
const input = $('#material-input');
const suggestions = $('#suggestions');
const selectedBox = $('#selected-materials');
const resultsBox = $('#results');
let materials = [];
let producers = new Map();

function toggleMaterial(name, focusInput = true) {
  state.selected = state.selected.includes(name)
    ? state.selected.filter((selected) => selected !== name)
    : [...state.selected, name];
  state.category = null;
  state.query = '';
  input.value = '';
  suggestions.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  render();
  if (focusInput) input.focus();
}

function matchingMaterials(query) {
  const search = normalize(query);
  if (!search) return [];
  return materials.filter((entry) => normalize(entry.name).includes(search) || entry.aliases.some((alias) => normalize(alias).includes(search)))
    .sort((a, b) => Number(normalize(b.name) === search) - Number(normalize(a.name) === search) || a.name.length - b.name.length || a.name.localeCompare(b.name, 'zh-Hant'));
}

function renderSuggestions() {
  const matches = matchingMaterials(state.query).slice(0, 8);
  suggestions.innerHTML = matches.map((entry) => {
    const selected = state.selected.includes(entry.name);
    return `<button type="button" role="option" aria-selected="${selected}" data-name="${escapeHTML(entry.name)}">${imageHTML(entry.image, 'suggestion-image')}<span>${selected ? '－' : '＋'}</span>${escapeHTML(entry.name)}<small class="suggestion-category">${categoryNames[entry.category]}</small></button>`;
  }).join('');
  suggestions.hidden = !state.query || matches.length === 0;
  input.setAttribute('aria-expanded', String(!suggestions.hidden));
  $('#clear-search').hidden = !state.query && !state.selected.length;
}

function renderSelected() {
  selectedBox.innerHTML = state.selected.length
    ? `<span class="selected-label">已選材料</span>${state.selected.map((name) => `<button type="button" class="selected-chip" data-remove="${escapeHTML(name)}">${imageHTML(materials.find((entry) => entry.name === name)?.image, 'chip-image')}${escapeHTML(name)} <span aria-hidden="true">×</span><span class="sr-only">移除</span></button>`).join('')}`
    : '';
  $('#match-switch').hidden = state.selected.length < 2;
}

function findPath(record, target, visited = new Set()) {
  if (visited.has(record.id)) return null;
  const nextVisited = new Set(visited).add(record.id);
  for (const material of record.materials) {
    if (material.name === target) return [record];
  }
  for (const material of record.materials) {
    for (const producer of producers.get(material.name) || []) {
      const previous = findPath(producer, target, nextVisited);
      if (previous) return [...previous, record];
    }
  }
  return null;
}

function matchedTargets() {
  if (state.category === 'mineral') return state.catalog.mineralBonusMaterials.filter((name) => materials.some((entry) => entry.name === name));
  if (state.category) return materials.filter((entry) => entry.category === state.category).map((entry) => entry.name);
  if (state.selected.length) return state.selected;
  const candidates = matchingMaterials(state.query);
  const exact = candidates.find((entry) => normalize(entry.name) === normalize(state.query) || entry.aliases.some((alias) => normalize(alias) === normalize(state.query)));
  return exact ? [exact.name] : candidates.map((entry) => entry.name);
}

function recipeMaterials(record) {
  return record.materials.map((material) => `<span class="ingredient" data-category="${material.category}">${imageHTML(material.image, 'ingredient-image')}<span>${escapeHTML(material.name)}</span><strong>×${material.quantity}</strong><small class="material-tag">${categoryNames[material.category]}</small></span>`).join('');
}

function fullRecipeSteps(record, visited = new Set(), steps = []) {
  if (visited.has(record.id)) return steps;
  visited.add(record.id);
  for (const material of record.materials) {
    const producer = producers.get(material.name)?.[0];
    if (producer) fullRecipeSteps(producer, visited, steps);
  }
  steps.push(record);
  return steps;
}

function cardHTML(item) {
  const { record, matches } = item;
  const label = record.kind === 'food' ? '料理' : '工藝商品';
  const symbol = record.kind === 'food' ? '🍲' : '✧';
  const qualities = record.kind === 'craft' ? '固定配方' : record.qualities.length > 1 ? `${record.qualities.length} 種品質` : '單一版本';
  const visibleMatches = state.category ? [...matches].sort((a, b) => a.path.length - b.path.length).slice(0, 1) : matches;
  const pathRows = visibleMatches.map(({ target, path }) => `<div class="path-row"><span class="path-label">${state.category ? '示例路徑' : path.length === 1 ? '直接使用' : '加工路徑'}</span><span class="path-names">${escapeHTML(target)}${path.map((step) => `<span aria-hidden="true"> › </span>${escapeHTML(step.name)}`).join('')}</span></div>`).join('');
  const paths = state.category && matches.length ? `<div class="path-row"><span class="path-label">符合素材</span><span class="path-names">${matches.map(({ target }) => escapeHTML(target)).join('、')}</span></div>${pathRows}` : pathRows;
  const steps = fullRecipeSteps(record);
  const chains = steps.length > 1 ? `<div class="chain"><strong>從原料到成品</strong>${steps.map((step) => `<div class="chain-step"><span class="chain-product">${imageHTML(step.image, 'chain-image')}${escapeHTML(step.name)}</span><div class="chain-ingredients">${recipeMaterials(step)}</div></div>`).join('')}</div>` : '';
  return `<article class="result-card ${record.kind}"><div class="card-top"><span class="kind-icon" aria-hidden="true">${imageHTML(record.image, 'product-image') || symbol}</span><div class="card-title"><span class="kind-label">${label}</span><h3>${escapeHTML(record.name)}</h3></div><span class="quality-pill">${qualities}</span></div>${paths ? `<div class="paths">${paths}</div>` : ''}<div class="card-materials"><span class="mini-label">每次製作需要</span><div class="ingredient-list">${recipeMaterials(record)}</div></div>${chains ? `<details class="chain-details"><summary>查看完整加工步驟</summary>${chains}</details>` : ''}</article>`;
}

function renderResults() {
  if (!state.catalog) return;
  const targets = matchedTargets();
  const filtering = Boolean(state.query || state.selected.length || state.category);
  $('#results-toolbar').hidden = !filtering;
  let list = (filtering ? state.catalog.records.filter((record) => record.kind === 'food' || record.kind === 'craft') : []).map((record) => ({
    record,
    matches: targets.map((target) => ({ target, path: findPath(record, target) })).filter((match) => match.path),
  }));
  if (filtering) list = list.filter((item) => state.requireAll && state.selected.length > 1 ? item.matches.length === state.selected.length : item.matches.length > 0);
  const total = list.length;
  const counts = { food: list.filter((item) => item.record.kind === 'food').length, craft: list.filter((item) => item.record.kind === 'craft').length };
  $('#all-count').textContent = total;
  $('#food-count').textContent = counts.food;
  $('#craft-count').textContent = counts.craft;
  if (state.kind !== 'all') list = list.filter((item) => item.record.kind === state.kind);
  list.sort((a, b) => {
    const aLength = a.matches.length ? Math.min(...a.matches.map((match) => match.path.length)) : 99;
    const bLength = b.matches.length ? Math.min(...b.matches.map((match) => match.path.length)) : 99;
    return aLength - bLength || a.record.name.localeCompare(b.record.name, 'zh-Hant');
  });
  $('#result-summary').textContent = filtering ? `${state.category ? `${categoryNames[state.category]} · ` : ''}找到 ${total} 項相關成品，顯示 ${list.length} 項` : '選擇材料後，就能看到可製作的料理與工藝商品。';
  resultsBox.innerHTML = list.map(cardHTML).join('');
  $('#empty-state h3').textContent = filtering ? '還沒有找到符合的成品' : '從材料開始反查';
  $('#empty-state p').textContent = filtering ? '試著輸入較短的材料名稱，或改查另一種材料。' : '輸入材料名稱，或展開材料清單點選。';
  $('#empty-state').hidden = list.length > 0;
}

function render() {
  renderSuggestions();
  renderSelected();
  document.querySelectorAll('#base-materials [data-base]').forEach((button) => {
    const active = state.selected.includes(button.dataset.base);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('#category-list [data-category]').forEach((button) => {
    const active = button.dataset.category === state.category;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  renderResults();
}

function initialize(catalog) {
  state.catalog = catalog;
  const byName = new Map();
  for (const record of catalog.records) {
    if (record.kind === 'ingredient') {
      if (!producers.has(record.name)) producers.set(record.name, []);
      producers.get(record.name).push(record);
    }
    for (const material of record.materials) {
      if (!byName.has(material.name)) byName.set(material.name, { aliases: new Set(), image: material.image, category: material.category });
      if (material.originalName) byName.get(material.name).aliases.add(material.originalName);
      if (!byName.get(material.name).image && material.image) byName.get(material.name).image = material.image;
    }
  }
  const reachableMaterials = new Set();
  const visitedRecipes = new Set();
  function collectMaterials(record) {
    if (visitedRecipes.has(record.id)) return;
    visitedRecipes.add(record.id);
    for (const material of record.materials) {
      reachableMaterials.add(material.name);
      for (const producer of producers.get(material.name) || []) collectMaterials(producer);
    }
  }
  for (const record of catalog.records) {
    if (record.kind === 'food' || record.kind === 'craft') collectMaterials(record);
  }
  materials = [...byName]
    .filter(([name]) => reachableMaterials.has(name))
    .map(([name, info]) => ({ name, aliases: [...info.aliases], image: info.image, category: info.category }));
  $('#data-stamp').textContent = `資料版本 ${catalog.sourceVersion}`;
  const featuredMinerals = new Set(catalog.mineralBonusMaterials);
  const browseMaterials = materials.filter((entry) => !producers.has(entry.name) || featuredMinerals.has(entry.name));
  $('#base-count').textContent = `(${browseMaterials.length})`;
  $('#base-materials').innerHTML = ['wood', 'food', 'mineral', 'kibo', 'uncategorized'].map((category) => {
    const entries = browseMaterials.filter((entry) => entry.category === category).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    return entries.length ? `<section class="base-group"><h3>${categoryNames[category]} <span>${entries.length}</span></h3><div class="base-list">${entries.map((entry) => `<button type="button" data-base="${escapeHTML(entry.name)}" aria-pressed="false">${imageHTML(entry.image, 'base-image')}${escapeHTML(entry.name)}</button>`).join('')}</div></section>` : '';
  }).join('');
  render();
}

input.addEventListener('input', () => { state.query = input.value.trim(); state.category = null; render(); });
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    const match = matchingMaterials(state.query)[0];
    if (match) { event.preventDefault(); toggleMaterial(match.name); }
  }
  if (event.key === 'Escape') { suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); }
});
suggestions.addEventListener('click', (event) => { const button = event.target.closest('[data-name]'); if (button) toggleMaterial(button.dataset.name); });
selectedBox.addEventListener('click', (event) => { const button = event.target.closest('[data-remove]'); if (button) { state.selected = state.selected.filter((name) => name !== button.dataset.remove); render(); } });
$('#base-materials').addEventListener('click', (event) => { const button = event.target.closest('[data-base]'); if (button) toggleMaterial(button.dataset.base, false); });
$('#category-list').addEventListener('click', (event) => { const button = event.target.closest('[data-category]'); if (!button) return; state.category = state.category === button.dataset.category ? null : button.dataset.category; state.selected = []; state.query = ''; input.value = ''; render(); });
$('#clear-search').addEventListener('click', () => { state.query = ''; state.selected = []; state.category = null; input.value = ''; render(); input.focus(); });
document.querySelectorAll('.tab').forEach((button) => button.addEventListener('click', () => { state.kind = button.dataset.kind; document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab === button)); renderResults(); }));
$('#match-all').addEventListener('change', (event) => { state.requireAll = event.target.checked; renderResults(); });
document.addEventListener('click', (event) => { if (!$('#search-box').contains(event.target)) { suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); } });

fetch('./data/catalog.json').then((response) => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); }).then(initialize).catch(() => {
  $('#result-summary').textContent = '無法讀取配方資料。請使用 npm start 啟動本機預覽。';
  $('#empty-state').hidden = false;
});
