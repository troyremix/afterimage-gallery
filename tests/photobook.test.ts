import test from 'node:test';
import assert from 'node:assert/strict';
import { composePhotobook } from '../lib/photobook';

const landscape = (id: string) => ({ id, width: 1800, height: 1200 });
const portrait = (id: string) => ({ id, width: 1200, height: 1800 });

test('book pages preserve the exact saved order, references and lightbox indices', () => {
  const works = Object.freeze([landscape('opening'), portrait('one'), portrait('two'), landscape('three'), portrait('four')]);
  const spreads = composePhotobook(works);
  assert.deepEqual(spreads.map(spread => spread.layout), ['opening', 'pair', 'wide', 'portrait']);
  const entries = spreads.flatMap(spread => spread.entries);
  assert.deepEqual(entries.map(entry => entry.work.id), works.map(work => work.id));
  entries.forEach((entry, index) => {
    assert.equal(entry.index, index);
    assert.equal(entry.work, works[index]);
  });
});

test('only neighboring portraits can share a spread, including the opening two prints', () => {
  const works = [portrait('opening'), portrait('neighbor'), landscape('divider'), portrait('next'), portrait('last')];
  const spreads = composePhotobook(works);
  assert.deepEqual(spreads.map(spread => spread.entries.map(entry => entry.work.id)), [
    ['opening', 'neighbor'], ['divider'], ['next', 'last'],
  ]);
  assert.equal(spreads[0].layout, 'pair');
  assert.deepEqual(composePhotobook([portrait('alone'), landscape('divider'), portrait('last')]).map(spread => spread.entries.length), [1, 1, 1]);
});

test('large books keep every entry exactly once and introduce quiet pauses', () => {
  const works = Array.from({ length: 1000 }, (_, index) => index % 5 < 2 ? portrait(String(index)) : landscape(String(index)));
  const spreads = composePhotobook(works);
  const entries = spreads.flatMap(spread => spread.entries);
  assert.equal(entries.length, 1000);
  assert.deepEqual(entries.map(entry => entry.index), Array.from({ length: 1000 }, (_, index) => index));
  assert.equal(new Set(entries.map(entry => entry.work.id)).size, 1000);
  assert.ok(spreads.some(spread => spread.pause));
});

test('empty and malformed dimensions do not omit works or invent portrait pairs', () => {
  assert.deepEqual(composePhotobook([]), []);
  const works = [landscape('opening'), { id: 'zero', width: 0, height: 1200 },
    { id: 'infinite', width: 500, height: Infinity }, { id: 'nan', width: NaN, height: 1200 }, portrait('last')];
  const spreads = composePhotobook(works);
  assert.equal(spreads.length, works.length);
  assert.deepEqual(spreads.flatMap(spread => spread.entries.map(entry => entry.work.id)), works.map(work => work.id));
  assert.ok(spreads.every(spread => spread.entries.length === 1));
});
