// The catalog's own rules, on top of the toolkit's `datamodels check` (decided
// on #226, 2026-10-13): how a model gets into datamodels.jp and stays there.
// The toolkit checks what every node needs (schemas, examples, JSON-LD,
// @contexts, mapping files, aliases and subclasses); this checks what only
// this catalog asks for.
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { attributesOf, resolveContextTerms, expandTerm, CORE_TERMS, CORE_CONTEXT_TERMS, isCatalogIri, externalParentProblem, BASE_URL } from './models.mjs';
import { resolveContextDocument, listReleases } from './releases.mjs';
import { extensionProblems } from './extensions.mjs';
import { DATA_KEYWORDS, SCHEMA_MAPS } from './file-limits.mjs';

const isLink = (u) => { if (typeof u !== 'string') return false; try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') && x.hostname !== ''; } catch { return false; } };
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// DATA_KEYWORDS (values that are data, not schemas) and SCHEMA_MAPS (names mapped to schemas;
// draft-07 dependencies may also map a name to a list of names, which holds no reference)
// are shared with the limits in file-limits.mjs.
const SCHEMA_PREFIX = `${BASE_URL}/schema/`;
const isCatalogSchemaRef = (ref) => {
  if (ref.startsWith('#')) return true;
  // Absolute and already normalised (no "../", default port or upper-case host), so the text shows where it points;
  // no query, and no encoded slash or backslash that another resolver could decode into a path outside /schema/.
  try { const u = new URL(ref); return u.href === ref && u.href.startsWith(SCHEMA_PREFIX) && !ref.split('#')[0].includes('?') && !/%2f|%5c/i.test(u.pathname); } catch { return false; }
};
/**
 * A schema references only this catalog's schemas or a place inside the file
 * (threat model P-REFS-CATALOG-ONLY, #292): a validator that follows a
 * reference to another site checks data against rules this catalog does not
 * control, and the offline build cannot compile such a schema, so its examples
 * would go unvalidated. Returns one message per `$ref` / `$dynamicRef` that breaks it.
 */
export function schemaRefProblems(schema) {
  const out = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) { node.forEach((v, i) => walk(v, `${path}/${i}`)); return; }
    if (!isObject(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (DATA_KEYWORDS.has(k) || k.startsWith('x-')) continue;
      if (k === '$ref' || k === '$dynamicRef') {
        if (typeof v !== 'string' || !isCatalogSchemaRef(v)) out.push(`${path}/${k} ${JSON.stringify(v)} must be a "#" pointer or an absolute ${SCHEMA_PREFIX} URL in normalised form`);
      } else if (SCHEMA_MAPS.has(k) && isObject(v)) {
        for (const [name, sub] of Object.entries(v)) walk(sub, `${path}/${k}/${name}`);
      } else walk(v, `${path}/${k}`);
    }
  };
  walk(schema, '');
  return out;
}

/**
 * The keys of the JSON objects inside an attribute's value (a route's stops, a
 * stop time update's arrival) are terms of the subject's @context as well, and
 * each schema property says the IRI it expands to in x-iri, as an attribute does
 * (#380): otherwise JSON-LD expands the key into the NGSI-LD default context
 * (https://uri.etsi.org/ngsi-ld/default-context/<key>). The toolkit checks the
 * attributes only. A key whose value is a URI is an id: its term has
 * "@type": "@id", and no key is a JSON-LD keyword (id, type). Not looked
 * into: GeoProperty values (GeoJSON, from the core context), JsonProperty
 * values (opaque by definition) and $refs to other catalog schemas (a value
 * type, whose keys are checked as that model's attributes); a "#" pointer
 * inside the schema is followed.
 * `terms`: the subject's resolved term definitions. Returns one message per problem.
 */
export function nestedKeyProblems(model, terms) {
  const out = [];
  const all = { ...CORE_CONTEXT_TERMS, ...terms };
  const root = model.schema;
  // A "#/..." pointer inside the same schema, or undefined.
  const local = (ref) => {
    if (typeof ref !== 'string' || !ref.startsWith('#')) return undefined;
    let node = root;
    for (const part of ref.slice(1).split('/').filter(Boolean)) node = node?.[decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~')];
    return node;
  };
  // Whether a "format": "uri" can be reached through items, prefixItems, allOf/anyOf/oneOf and "#" pointers: one search per
  // key with its own visited set (linear, ends on cycles), and only the answer for the node asked about is kept.
  const uriOf = new Map(); // schema node -> boolean
  const isUri = (start) => {
    if (!isObject(start)) return false;
    if (uriOf.has(start)) return uriOf.get(start);
    const visited = new Set();
    const todo = [start];
    let yes = false;
    while (todo.length && !yes) {
      const s = todo.pop();
      if (!isObject(s) || visited.has(s)) continue;
      visited.add(s);
      if (s.format === 'uri' || uriOf.get(s) === true) { yes = true; break; }
      if (isObject(s.items)) todo.push(s.items);
      for (const arr of [s.prefixItems, Array.isArray(s.items) ? s.items : undefined]) if (Array.isArray(arr)) todo.push(...arr);
      if (s.$ref !== undefined) todo.push(local(s.$ref));
      for (const k of ['allOf', 'anyOf', 'oneOf']) if (Array.isArray(s[k])) todo.push(...s[k]);
    }
    uriOf.set(start, yes);
    return yes;
  };
  const keys = new Map(); // path of a nested key -> { iri, hasXiri }
  // Each schema node is walked once per data path: a schema that reaches the same node through many
  // allOf/$ref branches is not expanded again and again (a cycle reaches it at the same path too).
  const visited = new Map(); // schema node -> Set of paths
  // `stack`: the nodes on the way here, so a recursive schema (a key whose value refers back) ends.
  const walk = (node, path, stack = new Set()) => {
    if (!isObject(node) || stack.has(node)) return;
    const paths = visited.get(node) ?? visited.set(node, new Set()).get(node);
    if (paths.has(path)) return;
    paths.add(path);
    stack = new Set(stack).add(node);
    // Another schema of the catalog is a value type, checked as that model's attributes; a pointer inside this file is followed.
    if (node.$ref !== undefined) walk(local(node.$ref), path, stack);
    for (const k of ['allOf', 'anyOf', 'oneOf']) if (Array.isArray(node[k])) node[k].forEach((sub) => walk(sub, path, stack));
    for (const k of ['if', 'then', 'else', 'not']) walk(node[k], path, stack);
    if (isObject(node.items)) walk(node.items, `${path}[]`, stack);
    for (const arr of [node.prefixItems, Array.isArray(node.items) ? node.items : undefined]) if (Array.isArray(arr)) arr.forEach((sub, i) => walk(sub, `${path}[${i}]`, stack));
    if (!isObject(node.properties)) return;
    for (const [key, sub] of Object.entries(node.properties)) {
      const at = `${path}.${key}`;
      const iri = expandTerm(key, all);
      if (iri === undefined) out.push(`${at}: the key ${key} is not a term of the @context`);
      else if (iri.startsWith('@')) out.push(`${at}: the key ${key} is the JSON-LD keyword ${iri} and changes the structure of the value; rename it`);
      else {
        // A condition (if, allOf) may name the key again with only a const: the x-iri is on one of its places, not on each.
        const seenKey = keys.get(at) ?? keys.set(at, { iri, hasXiri: false }).get(at);
        if (sub?.['x-iri'] !== undefined) {
          seenKey.hasXiri = true;
          if (sub['x-iri'] !== iri) out.push(`${at}: x-iri is ${sub['x-iri']}, but the @context expands ${key} to ${iri}`);
        }
        if (isUri(sub) && all[key]?.['@type'] !== '@id') out.push(`${at}: the value is a URI, but the term ${key} has no "@type": "@id"`);
      }
      walk(sub, at, stack);
    }
  };
  for (const [name, prop] of attributesOf(model)) {
    if (['GeoProperty', 'JsonProperty'].includes(prop?.['x-ngsi']?.type)) continue;
    walk(prop, name);
  }
  for (const [at, { iri, hasXiri }] of keys) if (!hasXiri) out.push(`${at}: no x-iri (the @context expands it to ${iri})`);
  return [...new Set(out)];
}

/** The problems of the catalog's own rules, as "models/<subject>/...: <problem>" lines. */
export async function catalogRuleProblems(subjects) {
  const out = [];
  const fail = (where, msg) => out.push(`${where}: ${msg}`);
  for (const subject of subjects) {
    const where = `models/${subject.name}`;
    // A context imports catalog contexts by version, also an older major one; what that URL really serves must exist.
    let ctxTerms = {};
    try { ctxTerms = await resolveContextTerms(subject.context, subjects, resolveContextDocument); } catch (e) { fail(`${where}/context.jsonld`, e.message); }
    // The core terms are left to the broker: the catalog redefines none of them, not even with the same IRI.
    for (const term of Object.keys(subject.inlineTerms)) if (CORE_TERMS.has(term)) fail(`${where}/context.jsonld`, `redefines core context term "${term}" (protected)`);
    const releases = await listReleases(subject);
    const published = [subject.version, ...releases.map((r) => r.version)];
    // A snapshot's context is published too: its imports resolve and nest at most two levels (#293),
    // also when no current context imports that version.
    for (const release of releases) for (const f of release.files) {
      if (!f.url.startsWith(`${BASE_URL}/context/`)) continue;
      const file = `${where}/${relative(subject.dir, f.path)}`;
      try { await resolveContextTerms(JSON.parse(await readFile(f.path, 'utf8')), subjects, resolveContextDocument); } catch (e) { fail(file, e.message); }
    }
    // The release snapshots are published too: their schemas follow the same reference rule (#292).
    for (const release of releases) for (const f of release.files) {
      if (!f.url.startsWith(SCHEMA_PREFIX)) continue;
      const file = `${where}/${relative(subject.dir, f.path)}`;
      try { for (const msg of schemaRefProblems(JSON.parse(await readFile(f.path, 'utf8')))) fail(file, msg); } catch (e) { fail(file, `cannot be read (${e.message})`); }
    }

    for (const model of subject.models) {
      const mwhere = `${where}/${model.type}`;
      const { schema } = model;
      // Every schema says its version, so a copied file shows where it came from (a wrong one the toolkit reports).
      if (schema['x-version'] === undefined) fail(`${mwhere}/schema.json`, `x-version must be ${subject.version} (subject version)`);
      // References stay inside the catalog: the offline build would only note a schema on another site, not validate it.
      for (const msg of schemaRefProblems(schema)) fail(`${mwhere}/schema.json`, msg);
      // A value type is a term of the context too, as every entity type is.
      if (model.kind === 'value' && !ctxTerms[model.type]) fail(`${where}/context.jsonld`, `does not define type "${model.type}"`);
      // Another vocabulary's class only from the known namespaces: a typo in its IRI cannot be checked by fetching it.
      const parent = schema['x-subclass-of'];
      if (typeof parent === 'string' && !isCatalogIri(parent)) { const p = externalParentProblem(parent); if (p) fail(`${mwhere}/schema.json`, `x-subclass-of ${parent} ${p}`); }
      // The keys inside attribute values expand into the subject's vocabulary too (#380).
      if (model.kind === 'entity') for (const msg of nestedKeyProblems(model, ctxTerms)) fail(`${mwhere}/schema.json`, msg);
      for (const [name, prop] of attributesOf(model)) {
        // The catalog states the NGSI-LD type of every attribute; a node may leave Property out.
        if (model.kind === 'entity' && !prop?.['x-ngsi']?.type) fail(`${mwhere}/schema.json`, `${name}: missing x-ngsi.type`);
        // Schemas are product-neutral: broker-specific hints belong in adapters/.
        for (const k of Object.keys(prop ?? {})) if (/^x-(geonicdb|orion|scorpio|stellio)/i.test(k)) fail(`${mwhere}/schema.json`, `${name}: product-specific key ${k}; move it into an adapter`);
      }

      // Both examples are part of every model the catalog publishes.
      if (!model.examples['example.json']) fail(mwhere, 'examples/example.json is required');
      if (model.kind === 'entity' && !model.examples['example-normalized.jsonld']) fail(mwhere, 'examples/example-normalized.jsonld is required');

      // `pnpm run new-model` leaves TODO markers; a model is not done while any remain.
      // A missing README is fine; an unreadable one must not skip the check.
      const readme = await readFile(join(model.dir, 'README.md'), 'utf8').catch((e) => { if (e.code !== 'ENOENT') fail(`${mwhere}/README.md`, `cannot be read (${e.code ?? e.message})`); return null; });
      for (const [file, value] of [['schema.json', schema], ['catalog.yaml', model.catalog], ['notes.yaml', model.notes], ['README.md', readme], ['examples/example.json', model.examples['example.json']], ['examples/example-normalized.jsonld', model.examples['example-normalized.jsonld']]]) {
        if (value != null && /\bTODO\b/.test(typeof value === 'string' ? value : JSON.stringify(value))) fail(`${mwhere}/${file}`, 'fill in the TODO markers');
      }

      // Listed extensions render on the model page and in catalog.json; the owner's IRIs, never datamodels.jp's.
      for (const ext of model.extensions ?? []) for (const msg of extensionProblems(ext, model, subject, published)) fail(`${mwhere}/extensions/${ext.name}.yaml`, msg);

      // Status and adopters (decided in #38): stable needs two independent
      // implementations, self-reported with a link and checked by a reviewer in
      // the pull request that sets it; CI checks the mechanics only.
      const status = model.catalog?.status === undefined ? 'draft' : model.catalog.status;
      const list = model.adopters?.adopters;
      // Required in every model folder (and in a proposal bundle, CONTRIBUTING); an empty list is fine for a draft.
      if (model.adopters == null) fail(`${mwhere}/ADOPTERS.yaml`, 'file is required (an empty "adopters: []" is fine for a draft)');
      else if (!isObject(model.adopters) || !Array.isArray(list)) fail(`${mwhere}/ADOPTERS.yaml`, 'root value must be a mapping with an adopters list');
      else {
        list.forEach((a, i) => {
          if (!a || typeof a !== 'object' || typeof a.name !== 'string' || !a.name.trim() || typeof a.organization !== 'string' || !a.organization.trim()) fail(`${mwhere}/ADOPTERS.yaml`, `entry ${i + 1}: needs name and organization`);
          else if (a.url !== undefined && !isLink(a.url)) fail(`${mwhere}/ADOPTERS.yaml`, `entry ${i + 1}: url must be an http(s) URL with a host, got ${JSON.stringify(a.url)}`);
        });
        if (status === 'stable') {
          const orgs = new Set(list.filter((a) => a && typeof a.organization === 'string' && isLink(a.url)).map((a) => a.organization.trim().toLowerCase().replace(/\s+/g, ' ')));
          if (orgs.size < 2) fail(`${mwhere}/ADOPTERS.yaml`, `status stable needs two implementations from different organisations, each with a url; found ${orgs.size}`);
        }
      }
    }
  }
  return out;
}
