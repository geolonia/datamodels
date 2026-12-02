// #380: the keys inside attribute values are context terms with x-iri (scripts/lib/catalog-rules.mjs nestedKeyProblems).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandTerm } from '../scripts/lib/models.mjs';
import { nestedKeyProblems } from '../scripts/lib/catalog-rules.mjs';

const NS = 'https://example.org/ns/';
const terms = { ex: NS, kind: 'ex:kind', at: 'https://example.org/at', ref: { '@id': 'ex:ref', '@type': '@id' }, refs: { '@id': 'ex:refs', '@type': '@id' }, plain: 'ex:plain', list: { '@id': 'ex:list', '@container': '@list' }, ex2: 'ex:', bare: { '@type': '@id' } };
const model = (prop) => ({ type: 'T', kind: 'entity', schema: { type: 'object', properties: { id: {}, type: {}, attr: { 'x-ngsi': { type: 'Property' }, ...prop } } } });
const obj = (properties) => ({ type: 'object', properties });

test('expandTerm: compact, absolute, @id objects, a term equal to its prefix, core terms, no @id', () => {
  assert.equal(expandTerm('kind', terms), `${NS}kind`);
  assert.equal(expandTerm('at', terms), 'https://example.org/at');
  assert.equal(expandTerm('ref', terms), `${NS}ref`);
  assert.equal(expandTerm('list', terms), `${NS}list`);
  assert.equal(expandTerm('ex2', terms), NS);
  assert.equal(expandTerm('ex', terms), NS);
  assert.equal(expandTerm('type', { type: '@type' }), '@type');
  assert.equal(expandTerm('bare', terms), undefined);
  assert.equal(expandTerm('missing', terms), undefined);
});

test('nested keys pass with matching x-iri, through items, allOf/anyOf/oneOf, prefixItems and local $ref', () => {
  const kind = { type: 'string', 'x-iri': `${NS}kind` };
  const schema = model({ type: 'array', items: { allOf: [obj({ kind })], anyOf: [obj({ list: { type: 'array', 'x-iri': `${NS}list`, items: { oneOf: [obj({ kind })] } } })] } });
  assert.deepEqual(nestedKeyProblems(schema, terms), []);
  const tuple = model({ type: 'array', prefixItems: [obj({ kind: { type: 'string' } })] });
  assert.match(nestedKeyProblems(tuple, terms).join('\n'), /attr\[0\]\.kind: no x-iri/);
  const withDefs = model({ $ref: '#/$defs/Item' });
  withDefs.schema.$defs = { Item: obj({ nope: { type: 'string' } }) };
  assert.match(nestedKeyProblems(withDefs, terms).join('\n'), /attr\.nope: the key nope is not a term/);
});

test('nested keys: missing term, wrong x-iri, URI (or list of URIs) without @id, JSON-LD keyword', () => {
  const problems = nestedKeyProblems(model(obj({
    nope: { type: 'string' },
    kind: { type: 'string', 'x-iri': 'https://example.org/other' },
    plain: { type: 'string', format: 'uri', 'x-iri': `${NS}plain` },
    refs: { type: 'array', items: { type: 'string', format: 'uri' }, 'x-iri': `${NS}refs` },
    type: { type: 'string' },
  })), terms).join('\n');
  assert.match(problems, /attr\.nope: the key nope is not a term of the @context/);
  assert.match(problems, /attr\.kind: x-iri is https:\/\/example\.org\/other, but the @context expands kind to https:\/\/example\.org\/ns\/kind/);
  assert.match(problems, /attr\.plain: the value is a URI, but the term plain has no "@type": "@id"/);
  assert.doesNotMatch(problems, /attr\.refs/);
  assert.match(problems, /attr\.type: the key type is the JSON-LD keyword @type/);
});

test('a key named again in a condition needs its x-iri in one place only', () => {
  const item = { ...obj({ kind: { type: 'string', 'x-iri': `${NS}kind` } }), if: obj({ kind: { const: 'a' } }), then: { required: ['kind'] } };
  assert.deepEqual(nestedKeyProblems(model({ type: 'array', items: item }), terms), []);
  const none = { ...obj({ kind: { type: 'string' } }), if: obj({ kind: { const: 'a' } }) };
  assert.deepEqual(nestedKeyProblems(model({ type: 'array', items: none }), terms), [`attr[].kind: no x-iri (the @context expands it to ${NS}kind)`]);
});

test('GeoProperty, JsonProperty and $refs to other catalog schemas are not looked into', () => {
  const inner = obj({ nope: { type: 'string' } });
  for (const t of ['GeoProperty', 'JsonProperty']) assert.deepEqual(nestedKeyProblems(model({ ...inner, 'x-ngsi': { type: t } }), terms), []);
  assert.deepEqual(nestedKeyProblems(model({ $ref: 'https://datamodels.jp/schema/common/Geometry/v1.0.0.json' }), terms), []);
});
