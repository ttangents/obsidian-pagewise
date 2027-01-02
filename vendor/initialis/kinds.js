import { NAMES, FOLLOWS, HEADS } from './kinds/names.js';
import rosettes from './kinds/corner/rosettes.js';
import rosette from './kinds/flower/rosette.js';
import star from './kinds/flower/star.js';
import rect from './kinds/frame/rect.js';
import rounded from './kinds/frame/rounded.js';
import scallop from './kinds/frame/scallop.js';
import heart from './kinds/leaf/heart.js';
import ovate from './kinds/leaf/ovate.js';
import halftone from './kinds/pattern/halftone.js';
import cells from './kinds/texture/cells.js';
import stipple from './kinds/texture/stipple.js';

export { NAMES, FOLLOWS, HEADS };

const registry = new Map([rosettes, rosette, star, rect, rounded, scallop, heart, ovate, halftone, cells, stipple].map(m => [m.family + '/' + m.name, m]));

export function kind(family, name) {
	return registry.get(family + '/' + name) || null;
}
