import assert from 'node:assert/strict';
import {readAppearanceSettings as read} from '../src/lib/themeService';

assert.equal(read('dark').accent,'orange');
assert.equal(read('invalid').accent,'orange');
assert.equal(read('light').theme,'light');
assert.equal(read('{"theme":"dark","accent":"lime"}').accent,'orange');
assert.equal(read('{"theme":"forest","accent":"lime"}').accent,'lime');
assert.equal(read('{"theme":"dark","accent":"cyan"}').accent,'cyan');
const choice={...read('dark'),paletteVersion:2,accent:'lime',compactMode:true};
assert.deepEqual(read(JSON.stringify(choice)),choice);
