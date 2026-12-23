# WaterLevelGauge

水位観測所 / Water level gauge

One water level gauge on a river or channel. Both standard gauges and crisis-management gauges, which measure only during floods, are this type; gaugeType tells them apart. The name, position, river and reference levels (水防団待機水位, 氾濫注意水位, 避難判断水位, 氾濫危険水位, and for crisis-management gauges the observation start and flood start levels) stay on the entity; the measured water level (waterLevel) is written over time with its observation time. Corresponds to EEI's river water level item (河川水位および危険度情報).

河川や水路の水位観測所 1 か所のデータです。通常型の水位計と、洪水時だけ観測する危機管理型の水位計の両方を表し、gaugeType で区別します。名前、位置、河川名、基準水位（水防団待機水位、氾濫注意水位、避難判断水位、氾濫危険水位、危機管理型の観測開始水位、氾濫開始水位など）は、変わらない情報としてエンティティに持ちます。測った水位（waterLevel）は、観測日時付きの値として履歴に書きます。内閣府の災害対応基本共有情報（EEI）の「河川水位および危険度情報」に対応しています。

- Type IRI: `https://datamodels.jp/ns/environment/WaterLevelGauge`
- Context: `https://datamodels.jp/context/environment/v1.jsonld` (version alias), `https://datamodels.jp/context/environment/v1.0.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/environment/WaterLevelGauge/v1.json` (version alias), `https://datamodels.jp/schema/environment/WaterLevelGauge/v1.0.0.json` (exact)
- Page: https://datamodels.jp/models/environment/WaterLevelGauge/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
