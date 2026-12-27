import test from 'node:test';
import assert from 'node:assert/strict';
import { GUESTS, missed } from '../js/guests.js';

const grin = { face: 'smile', smile: 0.95, deg: 42, at: 0.05 }, blank = { face: 'blank', smile: 0, deg: 42, at: null }, flat = { face: 'calm', smile: 0, deg: 4, at: null };
test('斬り直しの案内は、客の注文から外れた1本にだけ出る', () => {
  const says = (cut, before = []) => GUESTS.filter((g) => missed(g.id, [...before, cut])).map((g) => g.id).join();
  assert.equal(says(grin), 'monk,kid,oni');
  assert.equal(says(blank), 'granny,monk,kid');
  assert.equal(says(flat), 'granny,kid');
  assert.equal(missed('soba', [grin, blank]), true); // 1本目と違う顔
  assert.equal(missed('soba', [grin, blank, grin]), false);
});
