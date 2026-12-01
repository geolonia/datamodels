# FareRule

運賃の適用 / Fare rule

One row of fare_rules.txt of a GTFS-JP feed (Fares V1): which fare (FareAttribute) applies to which route, from which fare zone to which, or through which zone. A network with one flat fare does not need the file.

GTFS-JP の運賃の適用（fare_rules.txt の 1 行、Fares V1）です。どの運賃（FareAttribute）が、どのルート、どの運賃エリアからどの運賃エリアまで、どの運賃エリアを通る乗車に当てはまるかを表します。全線が同じ均一運賃なら、このファイルは要りません。

- Type IRI: `https://datamodels.jp/ns/transit/FareRule`
- Context: `https://datamodels.jp/context/transit/v1.jsonld` (version alias), `https://datamodels.jp/context/transit/v1.0.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/transit/FareRule/v1.json` (version alias), `https://datamodels.jp/schema/transit/FareRule/v1.0.0.json` (exact)
- Page: https://datamodels.jp/models/transit/FareRule/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
