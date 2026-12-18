# Design: datamodels.jp

| | |
|---|---|
| Status | Pre-release on datamodels.jp since 2026-09-24; official launch pending ([launch plan #30](https://github.com/geolonia/datamodels/issues/30)) |
| Author | Daniel Kastl |
| Decisions | Domain `datamodels.jp` (2026-09-18); Cloudflare Workers static assets; repository `geolonia/datamodels`; Apache-2.0 code, CC0 machine-readable model files and CC BY 4.0 prose (2026-09-28, #83); every subject restarts at 1.0.0 at launch |
| History | Started 2026-09-17 as `geonicdb-docs/design/ngsi-ld-data-models-catalog.md` for a GeonicDB catalog at `models.geonicdb.com`; moved here and rewritten for the product-neutral catalog on 2026-09-24 |

## Summary

A public, versioned, bilingual catalog of data models that work in practice in Japan, usable as plain JSON (JSON Schema), as linked data (JSON-LD, RDFS) and as they are with NGSI-LD, which shapes their conventions, run as a digital commons rather than a product feature. Machine-readable files (JSON-LD `@context`, JSON Schema, RDFS vocabularies, examples) are served from URLs that never change, so anyone can reference them from stored entities. The catalog extends and maps existing standards (Smart Data Models, the Digital Agency's GIF and 自治体標準オープンデータセット, RFC 8984) instead of copying them. It is generated from a public repository that accepts contributions in Japanese and English. Broker-specific files, such as GeonicDB Custom Data Model definitions, are produced by adapters outside the catalog core.

## Problem

- NGSI-LD only pays off when entity types and attributes are shared vocabulary. Implementers who invent their own types lose interoperability with tools and with each other.
- Global Smart Data Models are documented in English, follow Western address and identifier conventions and are hard to discover from Japan. Most of them stay drafts, and their canonical URLs point at a mutable branch, so a version cannot be pinned.
- Japanese government data standards (GIF, 自治体標準オープンデータセット) are published as XSD, Excel and CSV, not as JSON-LD or JSON Schema. Nobody bridges them to NGSI-LD.
- Referencing third-party `@context` URLs makes stored data depend on infrastructure the implementer does not control; a moved or edited context silently changes the meaning of stored data.

## Goals

1. Stable URLs for contexts, schemas, vocabularies and type IRIs, with a written immutability policy enforced by CI.
2. A searchable catalog, Japanese first and English second, that helps people find, understand and adopt a model.
3. Extend the global ecosystem, never fork it: reuse upstream IRIs where a model fits, follow the Smart Data Models file layout so models can go upstream.
4. Japanese coverage: shared building blocks such as the address, and mappings to the Japanese standards municipalities already procure against.
5. A machine-readable index (`catalog.json`) for brokers, tools and agents.
6. Product neutrality: no product in any IRI, schema or core script; products are served by adapters.
7. An open repository with a clear contribution path.

## Non-goals

- Replacing Smart Data Models or running a general ontology registry.
- A general validation service or SPARQL endpoint. The site is static files, with two exceptions run by a small Worker script (see "Hosting"): content negotiation on the term IRIs (`/ns/*`, #196), and the read-only MCP server at `/mcp` (#223). The MCP server's `validate` tool is an aid for agents, not a validation service: it is rate limited per address, bounds the size and depth of what it checks, and its answer is advisory; the published JSON Schemas are the reference.
- Breadth for its own sake. Models come from real implementations.

## Decision 1: Domain name

**Decision (2026-09-18, Slack thread with Hal Seki and 宮内さん): `datamodels.jp`, the permanent IRI base for every subject.** No look-alike domain is held as a typo guard: `datamodel.jp` was once named for that, but it was never registered, and the plan to register it was dropped (2026-11-23, #299).

The first choice, `models.geonicdb.com` (morning of 2026-09-18), tied a commons to one product. Once the catalog was framed as a digital commons usable by other brokers and by Japanese standard datasets, a product domain would have been wrong in every IRI. "smart" was avoided: `smartdatamodels.org` is the name of the FIWARE / TM Forum initiative, and a `.jp` variant would read as its Japan branch. `datamodels.org` is taken. `.jp` states who operates the catalog, requires a Japanese registrant (Geolonia) and says nothing about the protocol, so the name survives a move away from NGSI-LD.

The domain is permanent: every IRI under `datamodels.jp` that someone stores must resolve for the lifetime of their data. That obligation is accepted knowingly; it is smaller than pointing people at third-party URLs nobody here can keep alive.

- Registration: Route 53 in the GeonicDB AWS account (decided 2026-09-24), name servers delegated to Cloudflare.
- Zone and Worker: Geolonia's Cloudflare account, the same as `status.geonicdb.com`.
- `models.geonicdb.com`, the pre-launch preview, was retired at the launch. Nothing ever consumed it, so it neither redirects nor keeps serving.

## Decision 2: Extend, do not duplicate

Three kinds of entries, in decreasing order of preference:

| Kind | Type IRI | Example | What the catalog adds |
|---|---|---|---|
| **Curated global model** | upstream (`https://smartdatamodels.org/dataModel.X/Type`) | none yet | Japanese description, Japanese example values, guidance. No copy. *Planned.* |
| **Profile of a global model** | upstream for the base type; `https://datamodels.jp/ns/<subject>/...` for added attributes | none yet | A context that imports the upstream context by commit-pinned URL and adds terms. *Planned.* |
| **Model minted here** | `https://datamodels.jp/ns/<subject>/Type` | `common`, `task`, `disaster`, `transportation` | The full model, with mapping tables to the published standards it was designed from ([rules](https://datamodels.jp/en/guide/rules#mapping)). |

So far every model is minted here (`"source": "minted"` in `catalog.json`). Upstream IRIs are reused at the attribute level where the meaning matches: `roadName`, `validFrom` and `validTo` from Smart Data Models, `name` from NGSI-LD, and schema.org terms for addresses, authors and others.

Anyone can also extend a catalog model outside the catalog, with the same profile pattern (`/guide/extend`, the extension builder). The added terms then get IRIs under a domain the extender controls; the `datamodels.jp` namespaces belong to the catalog, and the builder rejects them.

Rules:

- Never redefine an upstream attribute with a different meaning or type. Add attributes instead.
- Never redefine a protected term of the NGSI-LD core context (`status`, `description`, `location`, ...). The validator rejects it.
- Namespaces are organised by subject (`task`, `disaster`, `common`), never by region, language, customer or project. There is no `/jp/` segment: whether a model is Japan-specific is catalog metadata, not part of a permanent identifier.
- Shared building blocks (the address, codes) live once in `common`, are referenced from schemas with `$ref` and composed into contexts by listing the context URL.
- **Alias** (`x-alias-of`): another name for a type the catalog already defines, with the same IRI, attributes and required fields. An alias owns no IRI and no class; use it when a domain names an existing type differently.
- **Subclass** (`x-subclass-of`): an own type IRI whose attributes of the same name keep the parent's IRIs and NGSI type, with the parent's required attributes still required. Use it when a domain needs its own type, for example for its own access rules or extra attributes. The relation is published as `rdfs:subClassOf` in the subject's vocabulary, so tools other than this validator see it. The parent may also be a type outside the catalog when ours is narrower or adds terms (common's ContactPoint, JapaneseAddress and OpeningHours are subclasses of schema.org types). Such a parent must be in a short list of namespaces (`EXTERNAL_PARENT_NAMESPACES` in scripts/lib/models.mjs: schema.org, Smart Data Models, NGSI-LD core), so a typo in the namespace fails, and its name must start with a capital letter, as class names do (schema.org `ContactPoint`, not the property `contactPoint`). CI does not know which classes exist, so a misspelled class name passes: open the IRI before adding it. The attribute rules above apply only to catalog parents.
- Record the upstream candidates considered, and why they did not fit, in each model's `notes.yaml`.

## Conventions borrowed

Researched 2026-09-17 and 2026-09-18.

- **Smart Data Models**: per-model folder (`schema.json`, `examples/`, `notes.yaml`, `ADOPTERS.yaml`, `README.md`, `LICENSE.md`), one context per subject, key-values schemas with `x-ngsi` annotations, and promotion by real adoption. Adopted verbatim so a folder can move upstream unchanged.
- **ETSI NGSI-LD core context**: versioned, immutable file names with an alias for the latest.
- **schema.org**: every term IRI resolves to a human page; pinnable releases.
- **Digital Agency GIF** (repository CC0 1.0; core data model schema CC BY 4.0) and **自治体標準オープンデータセット** (公共データ利用規約 PDL1.0, the successor of the 推奨データセット since 2023-03-31): the Japanese source of truth for addresses and municipal datasets. Mapped field by field, never copied as a competing model. The IMI 共通語彙基盤, which GIF succeeded, is not a mapping target.

## URL scheme and hosting contract

```text
https://datamodels.jp/                                   catalog (ja at the root, English under /en/)
https://datamodels.jp/models/<subject>/<Type>/            model page
https://datamodels.jp/context/<subject>/vX.Y.Z.jsonld     context, exact version, immutable
https://datamodels.jp/context/<subject>/vX.jsonld         alias: latest X.y.z
https://datamodels.jp/schema/<subject>/<Type>/vX.Y.Z.json JSON Schema, exact version, immutable
https://datamodels.jp/schema/<subject>/<Type>/vX.json     alias
https://datamodels.jp/vocab/<subject>/vX.Y.Z.jsonld       RDFS vocabulary, exact version, immutable
https://datamodels.jp/examples/<subject>/<Type>/example.json                examples: key-values
https://datamodels.jp/examples/<subject>/<Type>/example-normalized.jsonld  and NGSI-LD normalized (entity types)
https://datamodels.jp/ns/<subject>/<Term>                 type and attribute IRIs, redirect to the page
https://datamodels.jp/catalog.json                        machine-readable index (catalog.schema.json)
https://datamodels.jp/adapters/<name>/<subject>/<Type>.<ext>  adapter output (.json, .csv, .tableschema.json, .ai.json, .sql)
```

Contract:

1. **Immutability.** A published exact-version file never changes and is never removed. Every published version is a release snapshot in `models/<subject>/releases/`; CI fails when a snapshot differs from the sources, when the current version has none, or when a pull request changes or removes a published version (`datamodels check --base --all-released`, compared with main and with the live site), and `pnpm run check:live` compares the served bytes after every deploy. When the live site cannot be reached, the pull request check still compares the snapshots with main and notes that the online comparison was skipped. The hash manifest that did this before was retired on 2026-10-14, after its 28 hashes were found equal to the snapshots (#226). For consumers, `catalog.json` lists a SHA-256 digest of every exact-version file (`digests`, #295), computed at build time from the files written to `dist/`; `pnpm run check:live` checks that the snapshots, the digests and the served bytes agree. There are no signatures (/guide/urls#verify).
2. **Headers.** `.jsonld` as `application/ld+json`, schemas as `application/schema+json`, CORS open, `Cache-Control: public, max-age=31536000, immutable` for exact versions and a short max-age for aliases. During the pre-release, when exact versions may still be corrected in place, the build gives them the aliases' short max-age instead (`prerelease` in `node.yaml`, `scripts/lib/cache.mjs`).
3. **Term IRIs resolve** to the documenting page, and the namespace IRI to the subject page: a browser gets a 302 to the page (from `_redirects`). A GET or HEAD from a client that ranks JSON-LD (or plain JSON) above HTML in `Accept` gets a 303 See Other to the subject's vocabulary, `/vocab/<subject>/vX.jsonld`, which defines every type and attribute IRI of the subject (#196). Only types named exactly count: a wildcard such as `*/*` or `application/*` is ignored, so a client that sends only wildcards gets the page. An unknown `/ns/` path stays a 404.
4. **Term IRIs never change meaning.** A breaking change mints a new IRI; the old one stays published and documented.
5. **Upstream IRIs are never re-minted.**
6. **Data names the alias.** Stored data, `Link` headers, the examples and adapter output use the alias `vX.jsonld`: within a major version a term's meaning never changes, so data only gains new terms. The exact version is for audits and for reproducing a result (decided 2026-09-30, #117).

## External definitions: reference, do not copy

A context is an array that lists other contexts by URL and adds inline terms, so nothing is copied and the referenced meaning cannot drift. The `transportation` context (shortened) imports `common` and maps attributes whose meaning matches upstream to the upstream IRIs:

```json
{
  "@context": [
    "https://datamodels.jp/context/common/v1.0.0.jsonld",
    {
      "transportation": "https://datamodels.jp/ns/transportation/",
      "RoadRestriction": "transportation:RoadRestriction",
      "restrictionStatus": "transportation:restrictionStatus",
      "roadName": "https://smartdatamodels.org/dataModel.Transportation/roadName",
      "validFrom": "https://smartdatamodels.org/validFrom",
      "validTo": "https://smartdatamodels.org/dataModel.Alert/validTo"
    }
  ]
}
```

A profile of an upstream model imports the upstream context the same way, by a commit-pinned URL (`https://raw.githubusercontent.com/smart-data-models/dataModel.<Domain>/<commit>/context.jsonld`), never `master`.

A byte-identical pinned mirror under `/context/mirror/<subject>/<commit>.jsonld` is possible for users who cannot depend on GitHub availability; it would need a guard of its own, and is not needed for 1.0.0.

## Repository layout

```text
models/<subject>/
  subject.yaml  context.jsonld
  releases/vX.Y.Z/          context.jsonld, vocab.jsonld, schema/<Type>.json (snapshots of published versions)
  <Type>/
    schema.json  catalog.yaml  notes.yaml  ADOPTERS.yaml  README.md  LICENSE.md
    examples/               example.json (key-values), example-normalized.jsonld
    mapping/*.yaml          correspondence to external standards, rendered on the page, published at /mapping/<subject>/<Type>/
adapters/<name>/            broker- or tool-specific output; the core never imports it
scripts/                    validate, build, publish, live check (the rest is datamodels-toolkit)
site/                       VitePress; model pages are generated
docs/design.md              this document
```

CI on every pull request validates:

- key-values examples against the schema, and the key-values projection of the normalized example;
- NGSI-LD representation rules, including multi-valued attributes with `datasetId`;
- JSON-LD expansion and compaction of every example with the subject context and the ETSI core context, failing on any term that does not expand or any key lost on the round trip;
- context coverage of every attribute, no redefinition of core terms, unique type IRIs, alias equality and subclass consistency;
- the vocabulary's subclass relations;
- no product-specific keys in schemas;
- schema `$ref`s only to `https://datamodels.jp/schema/` or inside the same file (#292);
- every published version against its release snapshot; then a dry-run deploy.

Every validator rule has a test proving that it fires.

## Versioning and lifecycle

- One semantic version per subject, shared by its context, vocabulary and schemas. Adding attributes is a minor version; renaming or removing is a major version. Superseded attributes are marked `x-deprecated` for at least one minor version.
- `pnpm exec datamodels release <subject>` snapshots the version into `releases/`; every published version keeps being served.
- Every model carries a status: `draft`, `experimental`, `stable` or `deprecated`. `experimental` (in use, to learn from, may be replaced) is the same stage as on the other nodes of the web of data models; on datamodels.jp it will be rare (decided 2026-10-10, #200). A model becomes `stable` once implementations from two different organisations are recorded in its `ADOPTERS.yaml`. Separate systems, customers or tenants of one organisation count as one. Entries are self-reported with a link; CI checks for two different organisations with a url, and the reviewer of the promoting pull request checks that they are real and independent (decided 2026-09-28, #38). The operator, Geolonia, may be one of the two on the same terms, and the other must be a different organisation; one organisation counts once, whatever the customer (decided 2026-09-30, #125). There is no `retired` status: a deprecated model stays published.
- Pre-release history on models.geonicdb.com (2026-09-17 to 2026-09-24) was dropped: every subject restarted at 1.0.0 on `datamodels.jp`, with all models as drafts.
- The catalog stays in pre-release until the official launch: the site shows a banner, and published files, `v1.0.0` included, may still be corrected in place under the README's documented procedure. CI compares the published versions with main's (#76, `datamodels check --base` since #226): during the pre-release it lists in-place corrections, and once the official launch sets `prerelease: false` in `node.yaml` it rejects any changed or removed published file. The banner and the README exception are removed at the launch. The rules as a site page: /guide/urls#versions.
- Decided 2026-09-24, under the pre-release exception: `DisasterEvent`, `IncidentReport`, `IncidentResponseAction`, `IncidentHandoverNote` and `IncidentPhoto` were removed from `disaster` 1.0.0 in place, without a version bump, because none of them had an external standard behind it. The catalog publishes models built on an existing standard or guideline; `RoadClosure` and `EvacuationShelter` (now `ShelterOperation`) stay and are rebuilt on national guidelines. On 2026-09-25, also in place, `RoadClosure` moved to a new `transportation` subject as `RoadRestriction` (`closureStatus` → `restrictionStatus`), since with the national restriction categories it is no longer specific to disasters (#55).
- Decided 2026-12-18 by the Takamatsu team, under the pre-release exception: in `disaster` 1.0.0, `EvacuationShelter` was renamed `ShelterOperation` and `EvacuationSite` was renamed `DesignatedEmergencyEvacuationSite`, in place (#387). Next to `DesignatedShelter`, people read `EvacuationShelter` as a second kind of shelter; `DesignatedEmergencyEvacuationSite` is the government's English term for 指定緊急避難場所. Attribute names stay. The old model pages and type IRIs redirect to the new pages; old schema, example, mapping and adapter URLs return 404, because their content names the new type.

## Adapters

An adapter turns catalog models into files a particular broker or tool consumes, under `/adapters/<name>/`, listed per model in `catalog.json`. The core discovers adapters at build time and never imports them; an adapter may add files but cannot change a context, schema or IRI. Adapter output is regenerated on every build and is not part of the release snapshots. The first adapter is GeonicDB (Custom Data Model request bodies, plus a CLI for tenant-specific variants with prefixes, aliases and extra attributes). Other brokers can follow in the same place. The four generic adapters of datamodels-toolkit (a CSV template, its Table Schema, a structured output schema for AI, a PostgreSQL / PostGIS table) are wrapped in `adapters/` from the pinned toolkit package, so both repositories make the same files (2026-10-12, #226).

Brokers integrate from the other side: GeonicDB, for example, can read `catalog.json` at startup with a bundled fallback, pre-warm its context cache from the listed URLs and offer the models in its console and CLI. That work belongs to each broker's roadmap, not to the catalog.

## Products in the site text

Decided 2026-09-29 (#121). The site credits Geolonia, which runs the catalog, and GeonicDB, Geolonia's broker, as facts and as a contribution, not as promotion:

- `/about` and the footer name Geolonia as the operator.
- A page about a single product sits under "Using the models", after the steps that work with any broker, and says who makes the product. Other products get a page on the same terms when someone contributes one.
- General pages (the start page, `/guide/use`, `/guide/extend`, `/guide/catalogs` and the others) describe NGSI-LD and brokers in general terms. Where they name a product, they say what was tried with it and what was not tried, and they do not present one product as the only choice.
- No sales wording, rankings or comparisons between products.
- Model pages do not name a product. A model that a product adapter serves has an "Adapters" sentence under "Using this model" that links the part of `/adapters/` about files for particular products (decided 2026-09-30, #123). The files of the generic adapters, which name no product, are buttons in a "Download" row, as on the toolkit's node pages (2026-10-12, #226).
- `/adapters/` explains each adapter (what the file is, how to use it, where to get it) and does not list files by model, so it does not grow with the catalog. The generic files are on the model pages; only a product adapter keeps a list by model, at `/adapters/<name>/` (`/adapters/geonicdb/`), because the model pages cannot link its files. The lists of the generic adapters were removed and redirect to their sections (2026-10-12).

## Hosting

Cloudflare Workers static assets, deployed by Cloudflare Workers Builds from `main`; no deploy credential is stored in GitHub, and CI only runs a dry-run deploy. `_headers` and `_redirects` carry the URL contract: one `*` per rule, headers from several matching rules are joined unless detached with `! Header`, so the exact-version cache rules are generated per file. A Worker script runs only for `/ns/*` and `/mcp` (`run_worker_first` in `wrangler.jsonc`), so `_headers` and `_redirects` keep applying to every other path, and only those two count towards the Workers request quota. On `/ns/*` the script takes the static answer from the assets binding, `_redirects` included, and only replaces it with the 303 for JSON-LD clients; `/mcp` sets its own headers. A new path for the script must be added to `run_worker_first`, and any host-level redirect belongs in a Redirect Rule on the zone. Cloudflare Pages was not chosen because Cloudflare directs new projects to Workers; GitHub Pages cannot set response headers.

## Licensing and contribution

- Code: Apache-2.0. Machine-readable model files (schemas, contexts, vocabularies, examples, `catalog.yaml`, mappings, `catalog.json`, the published adapter files under `/adapters/`): CC0 1.0; the adapter code in `adapters/` is code. Prose (notes, READMEs, the site's pages): CC BY 4.0. Decided on 2026-09-28 (#83): attribution works where people read and does not survive a schema pasted into another repository, so credit is asked only for prose. The canonical URL inside each file (`$id`, the `@context` URL, the IRIs) gives the traceability neither licence does.
- Content copied from a CC BY source (Smart Data Models, the GIF core schema) keeps CC BY 4.0 and is listed per file in the model folder's `LICENSE.md`; reused IRIs are unaffected. Today nothing is copied. 自治体標準オープンデータセット material (PDL1.0) is credited in the mapping files.
- Planned (launch plan Phase 2): a contributing guide in both languages, a schema proposal form asking what real data exists, which standard it extends and who the second implementer is, DCO sign-off instead of a contributor agreement, per-subject editors in CODEOWNERS and a small steering group for new subjects and major versions.

## Internationalisation

Japanese is the default language, English the second; both are mandatory for every title, description and attribute, enforced by the validator. There is no machine translation of model semantics: attribute descriptions are normative. Type and attribute names stay ASCII camelCase; Japanese appears in descriptions, labels, mappings and examples.

## Open questions

1. The municipal disaster-response application: running on these models or an experiment, and whether the municipality needs types of its own (launch plan #30).
2. Which curated global models and profiles come first, and from which implementations.
3. Whether the pinned mirror of upstream contexts is needed.

## References

- Smart Data Models: https://smartdatamodels.org/ and https://github.com/smart-data-models
- ETSI NGSI-LD core context files: https://uri.etsi.org/ngsi-ld/v1/
- RFC 8984, JSCalendar: https://www.rfc-editor.org/rfc/rfc8984.html
- Digital Agency GIF: https://www.digital.go.jp/policies/data_strategy_government_interoperability_framework and https://github.com/digital-go-jp/GIF
- 自治体標準オープンデータセット: https://www.digital.go.jp/resources/open_data/municipal-standard-data-set-test
- Cloudflare Workers static assets, headers and redirects: https://developers.cloudflare.com/workers/static-assets/
