# FareAttribute

運賃 / Fare attribute

One row of fare_attributes.txt of a GTFS-JP feed (Fares V1): the amount of one fare, when it is paid, how many transfers it allows and the IC card fare, a Google extension GTFS-JP recommends. Which trips it applies to is set in fare_rules.txt (FareRule).

GTFS-JP の運賃（fare_attributes.txt の 1 行、Fares V1）です。運賃の金額、払う時、乗換の回数と、GTFS-JP が推奨する Google の拡張の IC カード運賃を表します。どの区間やルートに当てはまるかは fare_rules.txt（FareRule）で決めます。

- Type IRI: `https://datamodels.jp/ns/transit/FareAttribute`
- Context: `https://datamodels.jp/context/transit/v1.jsonld` (version alias), `https://datamodels.jp/context/transit/v1.0.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/transit/FareAttribute/v1.json` (version alias), `https://datamodels.jp/schema/transit/FareAttribute/v1.0.0.json` (exact)
- Page: https://datamodels.jp/models/transit/FareAttribute/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
