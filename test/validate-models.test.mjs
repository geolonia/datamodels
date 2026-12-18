// The validator must fail on the mistakes the URL contract exists to prevent.
// Each case copies models/ to a temp dir, mutates one file, runs the validator
// and expects a specific failure message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = join(fileURLToPath(import.meta.url), '..', '..');

async function withMutatedModels(mutate, expectMessage, { pass = false, resnapshot = [] } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'geonicdb-models-'));
  try {
    await cp(join(root, 'models'), dir, { recursive: true });
    await mutate(dir);
    // A correction during the pre-release gets a new snapshot (remove it, then datamodels release): here the snapshot goes.
    for (const subject of resnapshot) {
      const { version } = YAML.parse(await readFile(join(dir, subject, 'subject.yaml'), 'utf8'));
      await rm(join(dir, subject, 'releases', `v${version}`), { recursive: true, force: true });
    }
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'validate-models.mjs')], { env: { ...process.env, DATAMODELS_MODELS_DIR: dir }, encoding: 'utf8' });
    if (pass) { assert.equal(r.status, 0, r.stderr); return; }
    assert.equal(r.status, 1, `validator should fail\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
    assert.match(r.stderr, expectMessage);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
// The inline term object of a context that may be an array (imports first).
const inlineTerms = (c) => (Array.isArray(c['@context']) ? c['@context'].find((p) => typeof p === 'object') : c['@context']);
async function editJson(file, fn) { const o = JSON.parse(await readFile(file, 'utf8')); fn(o); await writeFile(file, JSON.stringify(o, null, 2)); }

// The disaster subject dropped its last x-alias-of/x-subclass-of models
// (DisasterEvent, IncidentReport/IncidentHandoverNote/IncidentPhoto) on
// 2026-09-24. These two probes are throwaway models added to the temp copy
// only, so the alias and subclass validator rules below stay covered without
// resurrecting tenant-specific models in the real catalog.
//
// v1.0.0 is both disaster's current and its recorded version, so
// resolveContextDocument (releases.mjs) resolves the exact context/vocab URL
// to the frozen releases/v1.0.0/ snapshot, not to the live, probe-mutated
// source. Deleting that snapshot from the temp copy (harmless: this suite
// runs only validate-models) makes it fall back to
// the live source, which is what these probes need to be seen at all.
async function dropFrozenSnapshot(d) { await rm(join(d, 'disaster', 'releases', 'v1.0.0'), { recursive: true, force: true }); }

async function addAliasProbe(d) {
  await dropFrozenSnapshot(d);
  const projectSchema = JSON.parse(await readFile(join(root, 'models', 'task', 'Project', 'schema.json'), 'utf8'));
  const probeSchema = { ...projectSchema, $id: 'https://datamodels.jp/schema/disaster/AliasProbe/v1.0.0.json', title: 'AliasProbe', 'x-alias-of': 'https://datamodels.jp/ns/task/Project', properties: { ...projectSchema.properties, type: { ...projectSchema.properties.type, const: 'AliasProbe' } } };
  const dir = join(d, 'disaster', 'AliasProbe');
  await mkdir(join(dir, 'examples'), { recursive: true });
  await writeFile(join(dir, 'schema.json'), JSON.stringify(probeSchema, null, 2));
  await cp(join(root, 'models', 'task', 'Project', 'catalog.yaml'), join(dir, 'catalog.yaml'));
  const kv = JSON.parse(await readFile(join(root, 'models', 'task', 'Project', 'examples', 'example.json'), 'utf8'));
  await writeFile(join(dir, 'examples', 'example.json'), JSON.stringify({ ...kv, id: 'urn:ngsi-ld:AliasProbe:1', type: 'AliasProbe' }, null, 2));
  const norm = JSON.parse(await readFile(join(root, 'models', 'task', 'Project', 'examples', 'example-normalized.jsonld'), 'utf8'));
  await writeFile(join(dir, 'examples', 'example-normalized.jsonld'), JSON.stringify({ ...norm, '@context': ['https://datamodels.jp/context/disaster/v1.jsonld', 'https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.8.jsonld'], id: 'urn:ngsi-ld:AliasProbe:1', type: 'AliasProbe' }, null, 2));
  // AliasProbe reuses every attribute of task/Project verbatim, so its context
  // terms are resolved by importing task's context rather than duplicating them.
  await editJson(join(d, 'disaster', 'context.jsonld'), (c) => {
    if (!c['@context'].includes('https://datamodels.jp/context/task/v1.jsonld')) c['@context'].splice(1, 0, 'https://datamodels.jp/context/task/v1.jsonld');
    inlineTerms(c).AliasProbe = 'https://datamodels.jp/ns/task/Project';
  });
}

async function addSubclassProbe(d) {
  await dropFrozenSnapshot(d);
  const subclassSchema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://datamodels.jp/schema/disaster/SubclassProbe/v1.0.0.json',
    title: 'SubclassProbe',
    description: 'Probe subclass of Task, for validator tests only.',
    'x-version': '1.0.0',
    'x-subclass-of': 'https://datamodels.jp/ns/task/Task',
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uri', description: 'Entity id (URN)' },
      type: { type: 'string', const: 'SubclassProbe', description: 'Entity type' },
      name: { type: 'string', description: 'Name', 'x-ngsi': { type: 'Property' }, 'x-iri': 'https://uri.etsi.org/ngsi-ld/name' },
      progress: { type: 'string', enum: ['needs-action', 'in-process', 'completed', 'failed', 'cancelled'], description: 'Progress', 'x-ngsi': { type: 'Property' }, 'x-iri': 'https://datamodels.jp/ns/task/progress' },
    },
    required: ['id', 'type', 'name', 'progress'],
    additionalProperties: false,
  };
  const dir = join(d, 'disaster', 'SubclassProbe');
  await mkdir(join(dir, 'examples'), { recursive: true });
  await writeFile(join(dir, 'schema.json'), JSON.stringify(subclassSchema, null, 2));
  await writeFile(join(dir, 'catalog.yaml'), 'title:\n  ja: "テスト"\n  en: "Probe"\ndescription:\n  ja: "テスト"\n  en: "Probe"\nstatus: draft\ntags: [probe]\nattributes:\n  name:\n    ja: "名前"\n    en: "Name"\n  progress:\n    ja: "状態"\n    en: "Progress"\n');
  await writeFile(join(dir, 'examples', 'example.json'), JSON.stringify({ id: 'urn:ngsi-ld:SubclassProbe:1', type: 'SubclassProbe', name: 'Probe', progress: 'in-process' }, null, 2));
  await writeFile(join(dir, 'examples', 'example-normalized.jsonld'), JSON.stringify({
    '@context': ['https://datamodels.jp/context/disaster/v1.jsonld', 'https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.8.jsonld'],
    id: 'urn:ngsi-ld:SubclassProbe:1', type: 'SubclassProbe',
    name: { type: 'Property', value: 'Probe' },
    progress: { type: 'Property', value: 'in-process' },
  }, null, 2));
  await editJson(join(d, 'disaster', 'context.jsonld'), (c) => {
    const t = inlineTerms(c);
    t.SubclassProbe = 'disaster:SubclassProbe';
    t.name = 'https://uri.etsi.org/ngsi-ld/name';
    t.progress = 'tm:progress';
  });
}

test('unmodified models validate', () => {
  const r = spawnSync(process.execPath, [join(root, 'scripts', 'validate-models.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /models ok/);
});

test('redefining a protected core term fails', () =>
  withMutatedModels((d) => editJson(join(d, 'disaster', 'context.jsonld'), (c) => { inlineTerms(c).status = 'disaster:status'; }),
    /redefines core context term "status"/));

// #292: the offline build only notes a schema on another site, so the catalog refuses the reference.
test('a schema $ref to another site fails', () =>
  withMutatedModels((d) => editJson(join(d, 'facility', 'MedicalInstitution', 'schema.json'), (s) => { s.properties.address.$ref = 'https://example.org/address.json'; }),
    /facility\/MedicalInstitution\/schema\.json: \/properties\/address\/\$ref "https:\/\/example\.org\/address\.json" must be a "#" pointer/));

// The release snapshots are published as well, so their schemas are checked too.
test('a $ref to another site in a release snapshot schema fails', () =>
  withMutatedModels((d) => editJson(join(d, 'common', 'releases', 'v1.0.0', 'schema', 'ContactPoint.json'), (s) => { s.properties.telephone.$ref = 'https://example.org/tel.json'; }),
    /models\/common\/releases\/v1\.0\.0\/schema\/ContactPoint\.json: \/properties\/telephone\/\$ref "https:\/\/example\.org\/tel\.json" must be a "#" pointer/));

test('an attribute missing from the context fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'context.jsonld'), (c) => { delete inlineTerms(c).roadName; }),
    /RoadRestriction: the attribute roadName is not in the @context/));

// #380: the keys inside an attribute's value are terms too, each with its x-iri.
test('a nested key missing from the context fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transit', 'context.jsonld'), (c) => { delete inlineTerms(c).uncertainty; }),
    /transit\/TripUpdate\/schema\.json: stopTimeUpdates\[\]\.arrival\.uncertainty: the key uncertainty is not a term of the @context/));

test('a nested key whose x-iri differs from its context expansion fails', () =>
  withMutatedModels((d) => editJson(join(d, 'fieldservice', 'RoutePlan', 'schema.json'), (s) => { s.properties.routes.items.properties.stops.items.properties.kind['x-iri'] = 'https://example.org/kind'; }),
    /RoutePlan\/schema\.json: routes\[\]\.stops\[\]\.kind: x-iri is https:\/\/example\.org\/kind, but the @context expands kind to https:\/\/datamodels\.jp\/ns\/fieldservice\/kind/));

test('a nested key without x-iri fails', () =>
  withMutatedModels((d) => editJson(join(d, 'fieldservice', 'ServiceRequest', 'schema.json'), (s) => { delete s.properties.scheduledWindow.properties.start['x-iri']; }),
    /ServiceRequest\/schema\.json: scheduledWindow\.start: no x-iri/));

test('a nested URI key whose term is not "@type": "@id" fails', () =>
  withMutatedModels((d) => editJson(join(d, 'fieldservice', 'context.jsonld'), (c) => { inlineTerms(c).request = 'fs:request'; }),
    /RoutePlan\/schema\.json: routes\[\]\.stops\[\]\.request: the value is a URI, but the term request has no "@type": "@id"/));

test('a key-values example violating the schema fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.restrictionStatus = '不明'; }),
    /example\.json: .*(enum|allowed values)/));

// Task.start may be a date or a date-time (team decision, 2026-10-09).
const setTaskStart = (kvValue, normValue) => async (d) => {
  await editJson(join(d, 'task', 'Task', 'examples', 'example.json'), (e) => { e.start = kvValue; });
  await editJson(join(d, 'task', 'Task', 'examples', 'example-normalized.jsonld'), (e) => { e.start.value = normValue; });
};

test('a date or date-time attribute accepts a plain date and a date-time', async () => {
  await withMutatedModels(setTaskStart('2026-07-08', { '@type': 'Date', '@value': '2026-07-08' }), null, { pass: true });
  await withMutatedModels(setTaskStart('2026-07-08T10:30:00Z', { '@type': 'DateTime', '@value': '2026-07-08T10:30:00Z' }), null, { pass: true });
});

test('a date or date-time attribute rejects an impossible time and a word', async () => {
  for (const bad of ['2026-07-11T25:00', 'tomorrow']) {
    await withMutatedModels(setTaskStart(bad, { '@type': 'DateTime', '@value': bad }), /Task\/examples\/example\.json: .*data\/start must match a schema in anyOf/);
  }
});

test('a normalized date typed as DateTime, or a date-time left untyped, fails', async () => {
  await withMutatedModels(setTaskStart('2026-07-08', { '@type': 'DateTime', '@value': '2026-07-08' }),
    /attribute "start": the value must be \{ "@type": "Date", "@value": "2026-07-08" \}/);
  await withMutatedModels(setTaskStart('2026-07-08T10:30:00Z', '2026-07-08T10:30:00Z'),
    /attribute "start": the value must be \{ "@type": "DateTime"/);
});

test('an out-of-vocabulary regulationCategory fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.regulationCategory = '全面通行止め'; }),
    /example\.json: .*(enum|allowed values)/));

test('a RoadRestriction example missing location fails now that it is required', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { delete e.location; }),
    /example\.json: .*required.*location/));

test('a RoadRestriction location as a bare polygon (no line/point alternative) still needs coordinates', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.location = { type: 'Polygon' }; }),
    /example\.json: .*location/));

test('a RoadRestriction polygon whose ring does not close fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => {
    e.location = { type: 'Polygon', coordinates: [[[134.04, 34.34], [134.05, 34.34], [134.05, 34.35], [134.04, 34.36]]] };
  }), /example\.json: .*polygon ring does not close/));

test('a RoadRestriction MultiLineString with no lines fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => {
    e.location = { type: 'MultiLineString', coordinates: [] };
  }), /example\.json: .*location/));

test('a DesignatedShelter location that is not a Point fails (narrowed shared Geometry)', () =>
  withMutatedModels((d) => editJson(join(d, 'disaster', 'DesignatedShelter', 'examples', 'example.json'), (e) => {
    e.location = { type: 'LineString', coordinates: [[134.04, 34.34], [134.05, 34.35]] };
  }), /DesignatedShelter\/examples\/example\.json: .*location/));

test('a Geometry value with an unknown geometry type fails', () =>
  withMutatedModels((d) => editJson(join(d, 'common', 'Geometry', 'examples', 'example.json'), (e) => { e.type = 'Circle'; }),
    /Geometry\/examples\/example\.json/));

test('a model title that is not a string fails', () =>
  withMutatedModels(async (d) => {
    const f = join(d, 'task', 'Milestone', 'catalog.yaml');
    const s = await readFile(f, 'utf8');
    await writeFile(f, s.replace(/^title:\n  ja: .*$/m, 'title:\n  ja: [マイルストーン]'));
  }, /Milestone\/catalog\.yaml: title needs a non-empty ja text/));

test('an example referencing a catalog type other than its example fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Milestone', 'examples', 'example.json'), (e) => { e.project = 'urn:ngsi-ld:Project:9999'; }),
    /Milestone\/examples\/example\.json: project: urn:ngsi-ld:Project:9999 should reference the Project example, urn:ngsi-ld:Project:heavy-rain-2026-07/));

test('a normalized example referencing a different target than example.json fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Milestone', 'examples', 'example-normalized.jsonld'), (e) => { e.project.object = 'urn:ngsi-ld:Project:9999'; }),
    /Milestone\/examples\/example-normalized\.jsonld: project: references urn:ngsi-ld:Project:9999, but example\.json references urn:ngsi-ld:Project:heavy-rain-2026-07/));

test('a reference of another type than the schema declares fails', () =>
  withMutatedModels(async (d) => {
    await editJson(join(d, 'task', 'Milestone', 'examples', 'example.json'), (e) => { e.project = 'urn:ngsi-ld:Task:1234'; });
    await editJson(join(d, 'task', 'Milestone', 'examples', 'example-normalized.jsonld'), (e) => { e.project.object = 'urn:ngsi-ld:Task:1234'; });
  }, /Milestone\/examples\/example\.json: project: urn:ngsi-ld:Task:1234 is a Task, but schema\.json declares a Project target/));

test('an example id not in the urn:ngsi-ld:<Type>:<local id> form fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Project', 'examples', 'example.json'), (e) => { e.id = 'urn:ngsi-ld:Proj:heavy-rain-2026-07'; }),
    /Project\/examples\/example\.json: id must be urn:ngsi-ld:Project:<local id>/));

test('a status example with neither the status nor statusLabel fails', () =>
  withMutatedModels(async (d) => {
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { delete e.restrictionStatus; delete e.statusLabel; });
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { delete e.restrictionStatus; delete e.statusLabel; });
  }, /RoadRestriction\/examples\/example\.json: .*(required|anyOf)/));

test('a Task subclass that drops the status-or-label requirement fails', () =>
  withMutatedModels(async (d) => { await addSubclassProbe(d); await editJson(join(d, 'disaster', 'SubclassProbe', 'schema.json'), (s) => { s.required = s.required.filter((r) => r !== 'progress'); }); },
    /a subclass of task\/Task keeps its anyOf \(progress or statusLabel\) or requires one of them/));

test('an empty statusLabel does not satisfy the status requirement', () =>
  withMutatedModels(async (d) => {
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { delete e.restrictionStatus; e.statusLabel = ''; });
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { delete e.restrictionStatus; e.statusLabel.value = ''; });
  }, /RoadRestriction\/examples\/example\.json: .*(fewer than 1|minLength)/));

test('a status example with only statusLabel validates', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'geonicdb-models-'));
  try {
    await cp(join(root, 'models'), dir, { recursive: true });
    await editJson(join(dir, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { delete e.restrictionStatus; });
    await editJson(join(dir, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { delete e.restrictionStatus; });
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'validate-models.mjs')], { env: { ...process.env, DATAMODELS_MODELS_DIR: dir }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a normalized attribute without value fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { e.description = { type: 'Property' }; }),
    /Property needs a value/));

test('an attribute whose context mapping is not an IRI fails', () =>
  withMutatedModels(async (d) => {
    // Declared everywhere, but the context maps it to a bare word, not an IRI.
    await editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s.properties.weird = { type: 'integer', 'x-ngsi': { type: 'Property' }, 'x-iri': 'weird' }; });
    await editJson(join(d, 'transportation', 'context.jsonld'), (c) => { inlineTerms(c).weird = 'weird'; });
    const cat = join(d, 'transportation', 'RoadRestriction', 'catalog.yaml');
    await writeFile(cat, (await readFile(cat, 'utf8')) + '  weird:\n    ja: "x"\n    en: "x"\n');
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { e.weird = { type: 'Property', value: 1 }; });
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.weird = 1; });
  }, /(did not expand|lost in expand\/compact round-trip|JSON-LD processing failed)/));

test('a type name not matching its folder fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s.properties.type.const = 'RoadRestrictio'; }),
    /properties\.type\.const must be "RoadRestriction"/));

test('a schema version diverging from the subject version fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s['x-version'] = '9.9.9'; }),
    /x-version must be 1\.0\.0/));

test('a normalized attribute whose wrapper type contradicts x-ngsi.type fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'examples', 'example-normalized.jsonld'), (e) => { e.project = { type: 'Property', value: e.project.object }; }),
    /attribute "project" is a Property, but schema\.json makes it a Relationship/));

test('a subject without an English title fails at load time', () =>
  withMutatedModels(async (d) => {
    const f = join(d, 'disaster', 'subject.yaml');
    await writeFile(f, (await readFile(f, 'utf8')).replace(/^  en: Disaster response$/m, ''));
  }, /subject\.yaml: title\.en is required/));

test('a nested address field the context does not define fails', () =>
  withMutatedModels(async (d) => {
    await editJson(join(d, 'common', 'JapaneseAddress', 'schema.json'), (s) => { s.properties.wardName = { type: 'string', 'x-iri': 'https://datamodels.jp/ns/common/wardName' }; });
    const cat = join(d, 'common', 'JapaneseAddress', 'catalog.yaml');
    await writeFile(cat, (await readFile(cat, 'utf8')) + '  wardName:\n    ja: "x"\n    en: "x"\n');
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example-normalized.jsonld'), (e) => { e.address.value.wardName = '中区'; });
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.address.wardName = '中区'; });
  }, /(the attribute wardName is not in the @context|"address\.value\.wardName" is lost)/));

test('a value-type example violating a code pattern fails', () =>
  withMutatedModels((d) => editJson(join(d, 'common', 'JapaneseAddress', 'examples', 'example.json'), (e) => { e.jisMunicipalityCode = '3720'; }),
    /JapaneseAddress\/examples\/example\.json: .*pattern/));

test('an entity example whose address violates the referenced value schema fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.address.postalCode = 'ABC'; }),
    /RoadRestriction\/examples\/example\.json: .*pattern/));

test('a context importing a version that is neither published nor current fails', () =>
  withMutatedModels((d) => editJson(join(d, 'disaster', 'context.jsonld'), (c) => { c['@context'][0] = 'https://datamodels.jp/context/common/v0.9.0.jsonld'; }),
    /version 0\.9\.0 of subject "common" is neither published/));

test('a multi-valued attribute the schema does not declare as multi fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'schema.json'), (s) => { delete s.properties.assignee['x-ngsi'].multi; }),
    /attribute "assignee" has several instances, but schema\.json does not declare x-ngsi\.multi/));

const NOTES_PROBLEM = /notes\[0\] (must be \{ ja, en \}|needs a non-empty (ja|en) text|has .*, which is not a language with a text)/;
test('a notes.yaml entry that is a plain string fails: notes are { ja, en } (#119)', () =>
  withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'notes.yaml'), 'notes:\n  - Upstream considered none\nlicense: CC BY 4.0\n'), NOTES_PROBLEM));

test('a note with one language, or cut at a comma, fails', async () => {
  await withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'notes.yaml'), 'notes:\n  - en: Upstream considered none\nlicense: CC BY 4.0\n'), NOTES_PROBLEM);
  await withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'notes.yaml'), 'notes:\n  - { ja: 上流なし, en: none, really }\nlicense: CC BY 4.0\n'), NOTES_PROBLEM);
});

test('a history entry with one language fails, like a note', () =>
  withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'notes.yaml'), 'notes:\n  - { ja: 上流なし, en: none }\nhistory:\n  - en: Added\nlicense: CC BY 4.0\n'), /history\[0\] needs a non-empty ja text/));

test('two instances of a multi-valued attribute without datasetId fail', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'examples', 'example-normalized.jsonld'), (e) => { e.assignee = [{ type: 'Relationship', object: 'urn:ngsi-ld:Team:a' }, { type: 'Relationship', object: 'urn:ngsi-ld:Team:b' }]; }),
    /only one instance of a multi-valued attribute may omit datasetId/));

test('two instances of a multi-valued attribute with the same datasetId fail', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'examples', 'example-normalized.jsonld'), (e) => { e.assignee = [{ type: 'Relationship', object: 'urn:ngsi-ld:Team:a', datasetId: 'urn:ngsi-ld:dataset:x' }, { type: 'Relationship', object: 'urn:ngsi-ld:Team:b', datasetId: 'urn:ngsi-ld:dataset:x' }]; }),
    /duplicate datasetId urn:ngsi-ld:dataset:x/));

test('a single instance of a multi-valued attribute projects to a one-element array', () =>
  withMutatedModels(async (d) => {
    await editJson(join(d, 'task', 'Task', 'examples', 'example-normalized.jsonld'), (e) => { e.assignee = { type: 'Relationship', object: 'urn:ngsi-ld:Team:a' }; });
    // The key-values example must then hold a one-element array; a bare string is the mistake.
    await editJson(join(d, 'task', 'Task', 'examples', 'example.json'), (e) => { e.assignee = 'urn:ngsi-ld:Team:a'; });
  }, /assignee must be array/));

// No remaining model has a oneOf whose branches can both match (Attachment's
// task-or-project owner was the last, removed on 2026-10-09); Decision's
// answers are a oneOf of answer kinds, so an answer of no known kind fails it.
test('a Decision answer of no known kind fails (oneOf)', () =>
  withMutatedModels((d) => editJson(join(d, 'decision', 'Decision', 'examples', 'example.json'), (e) => { e.answers.json[0].type = 'unknown'; }),
    /must match exactly one schema in oneOf/));

// Chains of decisions: the Decision examples with attributes set in both forms
// (key-values and normalized), so the two keep referring to the same entities.
const CHECK = 'urn:ngsi-ld:Decision:check-1';
const decisionExamples = (kv, norm) => async (d) => {
  const at = (f) => join(d, 'decision', 'Decision', 'examples', f);
  const merge = (set) => (e) => { for (const [k, v] of Object.entries(set)) { if (v === undefined) delete e[k]; else e[k] = v; } };
  await editJson(at('example.json'), merge(kv));
  await editJson(at('example-normalized.jsonld'), merge(norm));
};
const usesCheck = (required = [{ name: 'check', decision: CHECK }]) => [
  { wasInformedBy: [CHECK], requiredDecisions: { json: required } },
  { wasInformedBy: [{ type: 'Relationship', object: CHECK, datasetId: 'urn:ngsi-ld:dataset:wasInformedBy:1' }], requiredDecisions: { type: 'JsonProperty', json: required } },
];

// A decision made by rules only, from earlier decisions, has model none and no answers.
test('a Decision with model none and no answers is valid', () => {
  const [kv, norm] = usesCheck();
  return withMutatedModels(decisionExamples(
    { ...kv, model: 'none', answers: { json: [] } },
    { ...norm, model: { type: 'Property', value: 'none' }, answers: { type: 'JsonProperty', json: [] } },
  ), null, { pass: true });
});

test('a Decision with model none and answers fails', () =>
  withMutatedModels(decisionExamples({ model: 'none' }, { model: { type: 'Property', value: 'none' } }),
    /answers must NOT have more than 0 items/));

test('a Decision with no answers and a real model fails', () =>
  withMutatedModels(decisionExamples({ answers: { json: [] } }, { answers: { type: 'JsonProperty', json: [] } }),
    /model must be equal to constant/));

// Data written before wasInformedBy took several decisions: one instance, no datasetId.
test('a Decision with one wasInformedBy instance without datasetId is valid', () =>
  withMutatedModels(decisionExamples({ wasInformedBy: [CHECK] }, { wasInformedBy: { type: 'Relationship', object: CHECK } }), null, { pass: true }));

// wasInformedBy is multi-valued: a list of decisions in key-values form, even with one.
test('a Decision wasInformedBy that is a bare string in key-values form fails', () =>
  withMutatedModels(decisionExamples({ wasInformedBy: CHECK }, { wasInformedBy: { type: 'Relationship', object: CHECK } }),
    /wasInformedBy must be array/));

test('a Decision that replaces an earlier one is valid', () =>
  withMutatedModels(decisionExamples(
    { replaces: 'urn:ngsi-ld:Decision:earlier-1' },
    { replaces: { type: 'Relationship', object: 'urn:ngsi-ld:Decision:earlier-1' } },
  ), null, { pass: true }));

for (const [what, item, message] of [
  ['without name', { decision: CHECK }, /must have required property 'name'/],
  ['without decision', { name: 'check' }, /must have required property 'decision'/],
  ['with another key', { name: 'check', decision: CHECK, role: 'x' }, /must NOT have additional properties/],
]) {
  test(`a Decision requiredDecisions item ${what} fails`, () => withMutatedModels(decisionExamples(...usesCheck([item])), message));
}

test('a Decision with requiredDecisions but no wasInformedBy fails', () => {
  const [kv, norm] = usesCheck();
  return withMutatedModels(decisionExamples({ ...kv, wasInformedBy: undefined }, { ...norm, wasInformedBy: undefined }),
    /must have property wasInformedBy when property requiredDecisions is present/);
});

// A check that a newer decision made unnecessary has no result of a person.
test('a Decision whose check was superseded is valid without finalAction, but not with it', async () => {
  const supersede = (keep) => async (d) => {
    for (const f of ['example.json', 'example-normalized.jsonld']) {
      await editJson(join(d, 'decision', 'Decision', 'examples', f), (e) => {
        e.reviewStatus = f === 'example.json' ? 'superseded' : { type: 'Property', value: 'superseded' };
        if (!keep) for (const k of ['finalAction', 'reviewedBy', 'reviewedAt', 'corrections']) delete e[k];
      });
    }
  };
  await withMutatedModels(supersede(false), null, { pass: true });
  await withMutatedModels(supersede(true), /must NOT be valid/);
});

test('a geometry without coordinates fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Project', 'examples', 'example.json'), (e) => { e.location = { type: 'Polygon' }; }),
    /location/));

test('a notes.yaml whose root is a list fails', () =>
  withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'notes.yaml'), '- a note\n- another\n'),
    /notes\.yaml: must be a mapping with notes, history and license/));

test('an alias whose attributes differ from the aliased type fails', () =>
  withMutatedModels(async (d) => { await addAliasProbe(d); await editJson(join(d, 'disaster', 'AliasProbe', 'schema.json'), (s) => { delete s.properties.keywords; }); },
    /an alias of task\/Project has the same attributes, these differ: keywords/));

test('an alias of a type the catalog does not define fails', () =>
  withMutatedModels(async (d) => { await addAliasProbe(d); await editJson(join(d, 'disaster', 'AliasProbe', 'schema.json'), (s) => { s['x-alias-of'] = 'https://datamodels.jp/ns/task/Programme'; }); },
    /x-alias-of .* is not a type of this node/));

test('a second type claiming an existing IRI without x-alias-of fails', () =>
  withMutatedModels(async (d) => { await addAliasProbe(d); await editJson(join(d, 'disaster', 'AliasProbe', 'schema.json'), (s) => { delete s['x-alias-of']; }); },
    /the type expands to .*\/ns\/task\/Project, not .*\/ns\/disaster\/AliasProbe/));

test('a subclass attribute under a different IRI than the parent fails', () =>
  withMutatedModels(async (d) => { await addSubclassProbe(d); await editJson(join(d, 'disaster', 'SubclassProbe', 'schema.json'), (s) => { s.properties.progress['x-iri'] = 'https://datamodels.jp/ns/disaster/progress'; }); },
    /progress: a subclass of task\/Task uses its IRI/));

test('a subclass that drops a parent-required attribute fails', () =>
  withMutatedModels(async (d) => { await addSubclassProbe(d); await editJson(join(d, 'disaster', 'SubclassProbe', 'schema.json'), (s) => { s.required = s.required.filter((r) => r !== 'name'); }); },
    /a subclass of task\/Task keeps "name" required/));

// A subclass may name a type outside the catalog (common's ContactPoint is a
// schema.org ContactPoint), but only in a known vocabulary and only a class.
const setCommonParent = (type, parent) => (d) => editJson(join(d, 'common', type, 'schema.json'), (s) => { s['x-subclass-of'] = parent; });

test('a subclass of a Smart Data Models or NGSI-LD core type is accepted', async () => {
  await withMutatedModels(setCommonParent('ContactPoint', 'https://smartdatamodels.org/dataModel.PointOfInterest/PointOfInterest'), null, { pass: true, resnapshot: ['common'] });
  await withMutatedModels(setCommonParent('Geometry', 'https://uri.etsi.org/ngsi-ld/GeoProperty'), null, { pass: true, resnapshot: ['common'] });
});

test('a subclass of a type outside the known vocabularies fails', () =>
  withMutatedModels(setCommonParent('ContactPoint', 'https://example.org/ContactPoint'), /ContactPoint\/schema\.json: x-subclass-of https:\/\/example\.org\/ContactPoint is outside the known vocabularies/));

test('a subclass of a schema.org property instead of a class fails', () =>
  withMutatedModels(setCommonParent('ContactPoint', 'https://schema.org/contactPoint'), /x-subclass-of https:\/\/schema\.org\/contactPoint does not name a class/));

test('a subclass parent that is not an absolute http(s) IRI fails', () =>
  withMutatedModels(setCommonParent('JapaneseAddress', 'schema:PostalAddress'), /x-subclass-of schema:PostalAddress is not an absolute http\(s\) IRI/));

test('a subclass of a catalog type that does not exist fails', () =>
  withMutatedModels(async (d) => { await addSubclassProbe(d); await editJson(join(d, 'disaster', 'SubclassProbe', 'schema.json'), (s) => { s['x-subclass-of'] = 'https://datamodels.jp/ns/task/Tsak'; }); },
    /x-subclass-of https:\/\/datamodels\.jp\/ns\/task\/Tsak is not a type of this node/));

test('an alias with a different unknown-attribute policy fails', () =>
  withMutatedModels(async (d) => { await addAliasProbe(d); await editJson(join(d, 'disaster', 'AliasProbe', 'schema.json'), (s) => { s.additionalProperties = true; }); },
    /an alias of task\/Project has the same additionalProperties/));

test('an alias survives a different key and required order', () =>
  withMutatedModels(async (d) => {
    await addAliasProbe(d);
    await editJson(join(d, 'disaster', 'AliasProbe', 'schema.json'), (s) => {
      s.required = [...s.required].reverse();
      s.properties = Object.fromEntries(Object.entries(s.properties).reverse());
      // and break something unrelated so the run still fails where expected
      s['x-version'] = '9.9.9';
    });
  }, /x-version must be 1\.0\.0(?![\s\S]*alias of Project)/));

test('a product-specific annotation in a schema fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s.properties.roadName['x-geonicdb'] = { indexed: true }; }),
    /roadName: product-specific key x-geonicdb; move it into an adapter/));

// x-iri must be what a JSON-LD processor makes of the attribute name (#115):
// the core context maps location to ngsi-ld:location, not to a fragment of the
// context file's URL.
test('an x-iri that differs from the core context expansion fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s.properties.location['x-iri'] = 'https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.8.jsonld#location'; }),
    /RoadRestriction: location is https:\/\/uri\.etsi\.org\/ngsi-ld\/v1\/ngsi-ld-core-context-v1\.8\.jsonld#location in the schema, but the @context expands it to https:\/\/uri\.etsi\.org\/ngsi-ld\/location/));

test('an x-iri that differs from the subject context expansion fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'schema.json'), (s) => { s.properties.progress['x-iri'] = 'https://datamodels.jp/ns/disaster/progress'; }),
    /Task: progress is https:\/\/datamodels\.jp\/ns\/disaster\/progress in the schema, but the @context expands it to https:\/\/datamodels\.jp\/ns\/task\/progress/));

// /guide/use adds @context to key-values data; the closed entity schemas must accept it.
test('an entity schema that rejects @context in key-values data fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'schema.json'), (s) => { delete s.properties['@context']; }),
    /Task\/schema\.json: rejects example\.json with "@context"/));

test('a model folder without ADOPTERS.yaml fails; an empty list is fine (#156)', () =>
  withMutatedModels((d) => rm(join(d, 'disaster', 'DesignatedEmergencyEvacuationSite', 'ADOPTERS.yaml')), /DesignatedEmergencyEvacuationSite\/ADOPTERS\.yaml: file is required/));

// NGSI-LD 1.8 JsonProperty and VocabProperty: the schema describes the value;
// the examples carry the json / vocab member, also in key-values form.
// (Subject contexts are frozen at their recorded version, so the vocab value
// is a full IRI rather than a new context term.)
async function useJsonAndVocab(d, { wrapKeyValues = true, vocab = 'https://example.org/road-status/closedAtNight' } = {}) {
  const dir = join(d, 'transportation', 'RoadRestriction');
  await editJson(join(dir, 'schema.json'), (s) => {
    s.properties.address['x-ngsi'] = { type: 'JsonProperty' };
    s.properties.statusLabel['x-ngsi'] = { type: 'VocabProperty' };
  });
  await editJson(join(dir, 'examples', 'example.json'), (e) => {
    e.statusLabel = vocab;
    if (wrapKeyValues) { e.address = { json: e.address }; e.statusLabel = { vocab }; }
  });
  await editJson(join(dir, 'examples', 'example-normalized.jsonld'), (e) => {
    e.address = { type: 'JsonProperty', json: e.address.value };
    e.statusLabel = { type: 'VocabProperty', vocab };
  });
}

test('JsonProperty and VocabProperty attributes validate', () =>
  withMutatedModels((d) => useJsonAndVocab(d), null, { pass: true, resnapshot: ['transportation'] }));

test('a JsonProperty without its json member in key-values form fails', () =>
  withMutatedModels((d) => useJsonAndVocab(d, { wrapKeyValues: false }), /example\.json: attribute address: a JsonProperty is \{"json": \.\.\.\} in key-values form/));

test('an unknown x-ngsi.type fails', () =>
  withMutatedModels((d) => editJson(join(d, 'transportation', 'RoadRestriction', 'schema.json'), (s) => { s.properties.roadName['x-ngsi'] = { type: 'ListProperty' }; }),
    /roadName: x-ngsi\.type must be one of Property, Relationship, GeoProperty, (LanguageProperty, )?JsonProperty, VocabProperty/));

test('a VocabProperty value the contexts do not define fails', () =>
  withMutatedModels((d) => useJsonAndVocab(d, { vocab: 'closedAtNight' }), /attribute "statusLabel": the vocab value expands to https:\/\/uri\.etsi\.org\/ngsi-ld\/default-context\/closedAtNight/));

test('a key-values vocab that differs from the normalized example fails', () =>
  withMutatedModels(async (d) => {
    await useJsonAndVocab(d);
    await editJson(join(d, 'transportation', 'RoadRestriction', 'examples', 'example.json'), (e) => { e.statusLabel = { vocab: 'closedAtNight' }; });
  }, /attribute "statusLabel": vocab \["closedAtNight"\] differs from example-normalized\.jsonld/));

// #293: the limits on contributed files stop the run before anything else reads the files.
test('a file over the size limit fails, and nothing else runs', () =>
  withMutatedModels((d) => writeFile(join(d, 'task', 'Task', 'README.md'), 'x'.repeat(256 * 1024 + 1)),
    /^Model validation failed \(1\):\n {2}models\/task\/Task\/README\.md: is 262145 bytes; at most 262144 \(256 KB\)\n/));
test('an example nested deeper than 32 levels fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'examples', 'example.json'), (e) => { let v = 'x'; for (let i = 0; i < 32; i++) v = [v]; e.description = v; }),
    /models\/task\/Task\/examples\/example\.json: nests deeper than 32 levels/));
test('a nested quantifier in a schema pattern fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'schema.json'), (s) => { s.properties.name.pattern = '^(a+)+$'; }),
    /models\/task\/Task\/schema\.json: \/properties\/name\/pattern repeats a group whose length varies/));
test('a nested quantifier in a release snapshot patternProperties name fails', () =>
  withMutatedModels((d) => editJson(join(d, 'common', 'releases', 'v1.0.0', 'schema', 'ContactPoint.json'), (s) => { s.patternProperties = { '^(x-\\w*)*$': {} }; }),
    /models\/common\/releases\/v1\.0\.0\/schema\/ContactPoint\.json: \/patternProperties "\^\(x-\\\\w\*\)\*\$" repeats a group/));
// A snapshot context is resolved on its own, even when no current context imports that version.
test('a release snapshot context whose imports nest too deep fails', () =>
  withMutatedModels((d) => editJson(join(d, 'common', 'releases', 'v1.0.0', 'context.jsonld'), (c) => { c['@context'] = ['https://datamodels.jp/context/common/v1.0.0.jsonld', c['@context']]; }),
    /models\/common\/releases\/v1\.0\.0\/context\.jsonld: context imports nest deeper than 2 levels/));
// Task has one $ref of its own, so 100 more make 101.
test('more than 100 $refs in one schema fails', () =>
  withMutatedModels((d) => editJson(join(d, 'task', 'Task', 'schema.json'), (s) => { s.$defs = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`r${i}`, { $ref: '#' }])); }),
    /models\/task\/Task\/schema\.json: has 101 \$refs; at most 100/));
