const woodMaterials = new Set(['軟木', '硬木', '軟木板', '硬木板', '木炭']);
const mineralMaterials = new Set(['風銅礦', '閃錫礦', '鏡鐵礦', '風銅錠', '青銅錠', '鏡鐵錠']);
const mineralBonusMaterials = ['風銅礦', '閃錫礦', '鏡鐵礦'];
const uncategorizedMaterials = new Set(['粗糙皮革', '精鞣皮革', '塵石', '堅岩', '塵石磚', '堅岩磚']);

export function applyMaterialCategories(catalog) {
  const producers = new Map(catalog.records.filter((record) => record.kind === 'ingredient').map((record) => [record.name, record]));
  const foodMaterials = new Set();
  function collect(name, visited = new Set()) {
    if (visited.has(name)) return;
    visited.add(name);
    foodMaterials.add(name);
    for (const material of producers.get(name)?.materials || []) collect(material.name, visited);
  }
  for (const record of catalog.records.filter((record) => record.kind === 'food')) {
    for (const material of record.materials) collect(material.name);
  }
  const categoryOf = (name) => {
    if (woodMaterials.has(name)) return 'wood';
    if (mineralMaterials.has(name)) return 'mineral';
    if (uncategorizedMaterials.has(name)) return 'uncategorized';
    if (foodMaterials.has(name)) return 'food';
    return 'kibo';
  };
  for (const record of catalog.records) {
    for (const material of record.materials) material.category = categoryOf(material.name);
  }
  catalog.mineralBonusMaterials = mineralBonusMaterials;
  return catalog;
}
