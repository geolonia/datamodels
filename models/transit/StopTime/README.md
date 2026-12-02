# StopTime

停車時刻 / Stop time

One row of stop_times.txt of a GTFS-JP feed: when one trip arrives at and departs from one stop, and whether riders may board and alight there. Times belong to the service day, so after midnight they are 24:00:00 or later.

GTFS-JP の停車時刻（stop_times.txt の 1 行）です。1 つの便が 1 つの停留所に着く時刻と出る時刻、そこで乗り降りできるかを表します。時刻は運行日の時刻で、運行日のうち 0 時を過ぎた時刻は 24:00:00 以上になります。

- Type IRI: `https://datamodels.jp/ns/transit/StopTime`
- Context: `https://datamodels.jp/context/transit/v1.jsonld` (version alias), `https://datamodels.jp/context/transit/v1.1.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/transit/StopTime/v1.json` (version alias), `https://datamodels.jp/schema/transit/StopTime/v1.1.0.json` (exact)
- Page: https://datamodels.jp/models/transit/StopTime/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
