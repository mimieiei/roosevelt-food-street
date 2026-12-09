/**
 * Live Taipei YouBike 2.0 Station Availability Fetcher
 * Uses official YouBike 2.0 public JSON endpoint (CORS: *).
 */

const YOUBIKE_API_URL = 'https://apis.youbike.com.tw/json/station-yb2.json';

// Iconic YouBike 2.0 station mapped to each of our 8 Roosevelt Road & Campus zones
export const ZONE_YOUBIKE_STATIONS = {
  cksm: { stationNo: '500106118', shortName: '中正紀念堂站 2 號出口' },
  guting: { stationNo: '500101110', shortName: '古亭站 6 號出口' },
  taipower: { stationNo: '500101207', shortName: '台電大樓站 2 號出口' },
  gongguan: { stationNo: '500101022', shortName: '公館站 2 號出口' },
  wanlong: { stationNo: '500105003', shortName: '萬隆站 1 號出口' },
  jingmei: { stationNo: '500105007', shortName: '景美站 2 號出口' },
  ntnu: { stationNo: '500101109', shortName: '師範大學圖書館' },
  ntu: { stationNo: '500101010', shortName: '台大正門・新生南路' },
};

const STATION_NO_TO_ZONE = new Map(
  Object.entries(ZONE_YOUBIKE_STATIONS).map(([zoneId, cfg]) => [cfg.stationNo, { zoneId, ...cfg }])
);

/**
 * Fetch live YouBike 2.0 availability for our 8 zones.
 * Returns Map<zoneId, { stationNo, stationName, shortName, bikes, docks, eyb, updatedAt }> or null on failure.
 */
export async function fetchLiveYouBike() {
  try {
    const res = await fetch(YOUBIKE_API_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list)) return null;

    const result = new Map();
    for (const st of list) {
      const no = String(st?.station_no || '');
      const match = STATION_NO_TO_ZONE.get(no);
      if (!match) continue;

      const bikes = Number(st.available_spaces ?? 0);
      const docks = Number(st.empty_spaces ?? 0);
      const eyb = Number(st.available_spaces_detail?.eyb ?? 0);
      const rawUpdated = String(st.updated_at || st.time || '');
      const hhmm = rawUpdated.length >= 16 ? rawUpdated.slice(11, 16) : '';

      result.set(match.zoneId, {
        stationNo: no,
        stationName: st.name_tw || match.shortName,
        shortName: match.shortName,
        bikes: Number.isFinite(bikes) ? bikes : 0,
        docks: Number.isFinite(docks) ? docks : 0,
        eyb: Number.isFinite(eyb) ? eyb : 0,
        updatedAt: hhmm,
      });

      if (result.size === STATION_NO_TO_ZONE.size) break;
    }

    return result.size > 0 ? result : null;
  } catch {
    return null;
  }
}
