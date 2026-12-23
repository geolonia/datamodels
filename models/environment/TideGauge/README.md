# TideGauge

潮位観測所 / Tide gauge

One tide gauge at a port or on a coast. The name, position, datum and reference tide levels (通報潮位, 警戒潮位, 高潮特別警戒水位) stay on the entity; the measured tide level (tideLevel) and the astronomical tide (astronomicalTideLevel) are written over time with their time. A JMA tide station that only provides the astronomical tide is this type too.

港や海岸の潮位観測所 1 か所のデータです。名前、位置、基準面、基準潮位（通報潮位、警戒潮位、高潮特別警戒水位）は、変わらない情報としてエンティティに持ちます。測った潮位（tideLevel）と天文潮位（astronomicalTideLevel）は、日時付きの値として履歴に書きます。気象庁の検潮所も、天文潮位だけを持つこの型で表せます。

- Type IRI: `https://datamodels.jp/ns/environment/TideGauge`
- Context: `https://datamodels.jp/context/environment/v1.jsonld` (version alias), `https://datamodels.jp/context/environment/v1.0.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/environment/TideGauge/v1.json` (version alias), `https://datamodels.jp/schema/environment/TideGauge/v1.0.0.json` (exact)
- Page: https://datamodels.jp/models/environment/TideGauge/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
