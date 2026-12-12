import test from 'node:test';
import assert from 'node:assert/strict';
import { wazeLink } from '../src/waze.js';

test('Waze accepts share links and builds navigation links for coordinates', () => {
  assert.equal(wazeLink('waze.com/ul/abc?from=share'), 'https://waze.com/ul/abc?from=share');
  assert.equal(wazeLink('3.1579, 101.7116'), 'https://www.waze.com/ul?ll=3.1579,101.7116&navigate=yes');
  for (const value of ['100,101', '1,-181', 'https://waze.com.example.org/ul/abc', 'https://waze.com/']) {
    assert.throws(() => wazeLink(value));
  }
});
