import assert from 'node:assert/strict';
import {API_ENTRIES,searchApi} from '../src/api-dictionary.mjs';
assert.equal(API_ENTRIES.length,6);
for(const e of API_ENTRIES){assert(e.source.startsWith('https://'));assert(e.version&&e.meaning&&e.condition);}
assert(searchApi('clear')[0].condition.includes('解決'));
assert(searchApi('abs')[0].meaning.includes('Integer.MIN_VALUE'));
assert.equal(searchApi('prototype').length,2);
assert.equal(searchApi('myUnknownLibrary').length,0);
assert.deepEqual(searchApi(''),[]);
console.log('API dictionary 6 entries, applicability and unknown cases PASS');
