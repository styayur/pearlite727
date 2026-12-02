import { stockMass } from './contact.js';
import { density, startThermal } from './materials.js';

// Upright rectangular cavities, internal dimensions in cm. One whole batch
// fills from the floor up at the room-temperature reference density.
export const castingMolds = Object.freeze({
  block: Object.freeze({name:'方锭模', length:5, width:4, depth:5}),
  rod: Object.freeze({name:'长条模', length:10, width:2, depth:3}),
  sheet: Object.freeze({name:'平板模', length:8, width:6, depth:1.5}),
});

// Called on the workshop's transaction copy. Placement and collider refresh
// belong to the scene; neither an additional item nor a mold body is created.
export function castInMold(item, mold) {
  if (!item || item.parent || item.stored || !['stock','punch'].includes(item.kind))
    throw Error('请选择台面上独立的材料或压头');
  if (!Object.hasOwn(castingMolds, mold)) throw Error('请选择已有模具');
  if (item.thermal.solidFraction !== 0) throw Error('材料完全熔清后才能浇铸');
  if (item.thermal.process || item.thermal.front) throw Error('请在熔清的加热过程结束后浇铸');

  const { name, length, width, depth } = castingMolds[mold];
  const grams = stockMass(item);
  const volume = grams / density(item.recipe);
  const height = volume / (length * width);
  // The save and contact models both assume a minimum dimension of 0.1 cm.
  // Allow round-off at the two boundaries (e.g. density multiplication/division).
  if (!Number.isFinite(height) || height < 0.1 - 1e-12) throw Error('此模具中料层不足 0.1 cm，请选较小的模底');
  if (height > depth + 1e-12) throw Error('整批材料超过模具容量，请选更大的模具');

  startThermal(item, 'slow', { target:20 });
  const source = item.name;
  item.size = [length, height, width];
  item.kind = 'stock';
  item.name = item.recipe.name;
  item.shape = mold;
  item.marks = [];
  delete item.plastic;
  delete item.support;
  delete item.cutOffset;
  delete item.domain;
  item.materialOrigin=item.id;
  item.thermal.coldWork = 0;
  item.thermal.lastSolidification = null;
  item.history.push({action:'浇铸', detail:source + ' → ' + name + ' · ' + grams.toFixed(3) + ' g'});
  if (item.history.length > 48) item.history.shift();
  return item.id;
}
