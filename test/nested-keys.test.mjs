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

test('a URI inside allOf/anyOf or behind a "#" pointer needs "@type": "@id" too', () => {
  const m = model(obj({ plain: { allOf: [{ type: 'string', format: 'uri' }], 'x-iri': `${NS}plain` }, kind: { $ref: '#/$defs/Uri', 'x-iri': `${NS}kind` } }));
  m.schema.$defs = { Uri: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] } };
  const problems = nestedKeyProblems(m, terms).join('\n');
  assert.match(problems, /attr\.plain: the value is a URI, but the term plain has no "@type": "@id"/);
  assert.match(problems, /attr\.kind: the value is a URI, but the term kind has no "@type": "@id"/);
  assert.deepEqual(nestedKeyProblems(model(obj({ ref: { allOf: [{ format: 'uri' }], 'x-iri': `${NS}ref` } })), terms), []);
});

test('a list of URIs in prefixItems or tuple-form items needs "@type": "@id" too', () => {
  const problems = nestedKeyProblems(model(obj({
    plain: { type: 'array', prefixItems: [{ type: 'string', format: 'uri' }], 'x-iri': `${NS}plain` },
    kind: { type: 'array', items: [{ type: 'string' }, { type: 'string', format: 'uri' }], 'x-iri': `${NS}kind` },
  })), terms).join('\n');
  assert.match(problems, /attr\.plain: the value is a URI, but the term plain has no "@type": "@id"/);
  assert.match(problems, /attr\.kind: the value is a URI, but the term kind has no "@type": "@id"/);
});

test('the URI check does not depend on the order of the keys when references form a cycle', () => {
  const defs = { A: { $ref: '#/$defs/B' }, B: { anyOf: [{ type: 'array', items: { $ref: '#/$defs/A' } }, { type: 'string', format: 'uri' }] } };
  for (const order of [['plain', 'kind'], ['kind', 'plain']]) {
    const props = { plain: { $ref: '#/$defs/B', 'x-iri': `${NS}plain` }, kind: { $ref: '#/$defs/A', 'x-iri': `${NS}kind` } };
    const m = model(obj(Object.fromEntries(order.map((k) => [k, props[k]]))));
    m.schema.$defs = structuredClone(defs);
    const problems = nestedKeyProblems(m, terms).join('\n');
    assert.match(problems, /attr\.plain: the value is a URI/, order.join());
    assert.match(problems, /attr\.kind: the value is a URI/, order.join());
  }
});

test('a schema reached through many allOf branches is walked once per path, and a recursive one ends', () => {
  const m = model({ $ref: '#/$defs/D25' });
  const defs = { D0: obj({ kind: { type: 'string' } }) };
  for (let i = 1; i <= 25; i++) defs[`D${i}`] = { allOf: [{ $ref: `#/$defs/D${i - 1}` }, { $ref: `#/$defs/D${i - 1}` }] };
  m.schema.$defs = defs;
  const started = Date.now();
  assert.deepEqual(nestedKeyProblems(m, terms), [`attr.kind: no x-iri (the @context expands it to ${NS}kind)`]);
  assert.ok(Date.now() - started < 1000, 'took too long');
  const u = model(obj({ plain: { $ref: '#/$defs/U25', 'x-iri': `${NS}plain` } }));
  u.schema.$defs = { U0: { type: 'string', format: 'uri' } };
  for (let i = 1; i <= 25; i++) u.schema.$defs[`U${i}`] = { allOf: [{ $ref: `#/$defs/U${i - 1}` }, { $ref: `#/$defs/U${i - 1}` }] };
  const t = Date.now();
  assert.match(nestedKeyProblems(u, terms).join('\n'), /attr\.plain: the value is a URI/);
  assert.ok(Date.now() - t < 1000, 'the URI check took too long');
  const rec = model({ $ref: '#/$defs/Node' });
  rec.schema.$defs = { Node: obj({ list: { type: 'array', 'x-iri': `${NS}list`, items: { $ref: '#/$defs/Node' } } }) };
  assert.deepEqual(nestedKeyProblems(rec, terms), []);
});

test('GeoProperty, JsonProperty and $refs to other catalog schemas are not looked into', () => {
  const inner = obj({ nope: { type: 'string' } });
  for (const t of ['GeoProperty', 'JsonProperty']) assert.deepEqual(nestedKeyProblems(model({ ...inner, 'x-ngsi': { type: t } }), terms), []);
  assert.deepEqual(nestedKeyProblems(model({ $ref: 'https://datamodels.jp/schema/common/Geometry/v1.0.0.json' }), terms), []);
});
