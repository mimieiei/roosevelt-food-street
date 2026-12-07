/**
 * Live Intersection CCTV Registry for Roosevelt Food Street
 * Official Taipei City Traffic Engineering Office (臺北市交工處) HLS live streams
 * discovered via TDX Open Data (zero runtime TDX API calls — 100% free & unlimited).
 */

export const ZONE_CCTV_META = {
  guting: {
    zoneId: 'guting',
    name: '古亭站',
    cameraId: 'T000290',
    intersection: '羅斯福路二段（距古亭站約 92m）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=290',
    fallbackUrl: 'https://twipcam.com/?lat=25.0268&lng=121.5229&zoom=17',
  },
  taipower: {
    zoneId: 'taipower',
    name: '台電大樓站',
    cameraId: 'T000010',
    intersection: '辛亥路一段 × 羅斯福路（距台電大樓站約 149m）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=010',
    fallbackUrl: 'https://twipcam.com/?lat=25.0206&lng=121.5282&zoom=17',
  },
  gongguan: {
    zoneId: 'gongguan',
    name: '公館站',
    cameraId: 'T000294',
    intersection: '汀州路三段・公館商圈（距公館站約 202m）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=294',
    fallbackUrl: 'https://twipcam.com/?lat=25.0149&lng=121.5342&zoom=17',
  },
  ntnu: {
    zoneId: 'ntnu',
    name: '師範大學',
    cameraId: 'T000417',
    intersection: '師大路 × 和平東路一段（距師大約 103m）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=417',
    fallbackUrl: 'https://twipcam.com/?lat=25.0261&lng=121.5276&zoom=17',
  },
  ntu: {
    zoneId: 'ntu',
    name: '台灣大學',
    cameraId: 'T000171',
    intersection: '羅斯福路三段 × 新生南路（距台大正門約 140m）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=171',
    fallbackUrl: 'https://twipcam.com/?lat=25.0173&lng=121.5338&zoom=17',
  },
};
