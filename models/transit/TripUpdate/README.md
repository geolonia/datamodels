# TripUpdate

便の運行状況 / Trip update

How one run of a trip on one day differs from the timetable, from a GTFS Realtime TripUpdate: its delay and the predicted or actual arrival and departure at each stop, updated in place each time the feed is fetched.

GTFS Realtime の TripUpdate にあたる、ある日の 1 便の、時刻表と比べた運行状況です。遅れと、停留所ごとの到着・出発の予測時刻（または実績）を持ち、フィードを取得するたびに同じエンティティを更新します。

- Type IRI: `https://datamodels.jp/ns/transit/TripUpdate`
- Context: `https://datamodels.jp/context/transit/v1.jsonld` (version alias), `https://datamodels.jp/context/transit/v1.1.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/transit/TripUpdate/v1.json` (version alias), `https://datamodels.jp/schema/transit/TripUpdate/v1.1.0.json` (exact)
- Page: https://datamodels.jp/models/transit/TripUpdate/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
