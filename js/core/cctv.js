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
    intersection: '羅斯福路二段 × 和平東路一段（古亭路口）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=290',
    fallbackUrl: 'https://twipcam.com/?lat=25.0268&lng=121.5229&zoom=17',
  },
  wanlong: {
    zoneId: 'wanlong',
    name: '萬隆站',
    cameraId: 'T000361',
    intersection: '羅斯福路五段 × 211巷口（萬隆站旁）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=361',
    fallbackUrl: 'https://twipcam.com/?lat=25.0019&lng=121.5391&zoom=17',
  },
  ntnu: {
    zoneId: 'ntnu',
    name: '師範大學',
    cameraId: 'T000417',
    intersection: '師大路 × 和平東路一段（師大路口）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=417',
    fallbackUrl: 'https://twipcam.com/?lat=25.0261&lng=121.5276&zoom=17',
  },
  ntu: {
    zoneId: 'ntu',
    name: '台灣大學',
    cameraId: 'T000171',
    intersection: '羅斯福路三段 × 新生南路三段（台大正門）',
    streamUrl: 'https://hls.bote.gov.taipei/live/index.html?id=171',
    fallbackUrl: 'https://twipcam.com/?lat=25.0173&lng=121.5338&zoom=17',
  },
};
