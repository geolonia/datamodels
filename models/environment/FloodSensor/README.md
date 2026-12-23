# FloodSensor

浸水センサ / Flood sensor

One sensor placed on a road or in low-lying land that reports whether there is flooding. Based on MLIT's common specification for flood sensors (浸水センサ共通仕様, the one-coin flood sensor trial, March 2026). The name, position, sensor ID and detection height stay on the entity; the flood status (floodStatus) and the device status (deviceStatus) are written over time with their observation time.

道路や低い土地に置き、浸水しているかどうかを知らせるセンサ 1 台のデータです。国土交通省の「浸水センサ共通仕様（改定案）」（ワンコイン浸水センサ実証実験、令和 8 年 3 月）に基づきます。名前、位置、センサID、浸水判定高さは、変わらない情報としてエンティティに持ちます。浸水状況（floodStatus）と機器状態（deviceStatus）は、観測日時付きの値として履歴に書きます。

- Type IRI: `https://datamodels.jp/ns/environment/FloodSensor`
- Context: `https://datamodels.jp/context/environment/v1.jsonld` (version alias), `https://datamodels.jp/context/environment/v1.0.0.jsonld` (exact)
- Schema: `https://datamodels.jp/schema/environment/FloodSensor/v1.json` (version alias), `https://datamodels.jp/schema/environment/FloodSensor/v1.0.0.json` (exact)
- Page: https://datamodels.jp/models/environment/FloodSensor/

Files follow the Smart Data Models layout: `schema.json`, `catalog.yaml` (Japanese and English descriptions), `examples/`, `mapping/`, `notes.yaml`, `ADOPTERS.yaml`. Writing examples: https://datamodels.jp/guide/rules#examples
