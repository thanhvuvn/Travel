# Vivu AI road network

The bundled database in `src/data/roads.json` is derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The input is the [Vietnam extract from Geofabrik](https://download.geofabrik.de/asia/vietnam.html) dated 2026-12-29. The derived database is distributed under the same license.

Run `python -m pip install osmium` and then `python tools/roads.py vietnam-latest.osm.pbf` from the mobile directory to regenerate the data. The script clips roads to the region around Đà Nẵng and Hội An, selects drivable ways, keeps the largest connected component, and simplifies short, nearly straight edges. It encodes coordinates in units of 0.00001 degrees, with two bits per link for allowed directions.

The app estimates distance along the shortest road route. It projects the origin and destination onto nearby segments and includes the length of both access offsets. If a point is over 350 m from a covered road or the network has no route, no distance is reported. This model does not account for turn restrictions, traffic, live closures, or vehicle-specific detours. For navigation, use the directions link.
