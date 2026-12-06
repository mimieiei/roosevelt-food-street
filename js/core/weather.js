import { getDayPeriod } from './clock.js';

// Subtle Taipei weekday climate variations (sun=0 .. sat=6) — used as offline/other-day fallback
const DAY_PROFILES = [
  { tempBias: 1.0, rainBias: 10, afternoonDrizzle: false }, // 週日
  { tempBias: 0.0, rainBias: 5, afternoonDrizzle: false },  // 週一
  { tempBias: -0.5, rainBias: 15, afternoonDrizzle: true }, // 週二（午後短暫雷陣雨）
  { tempBias: 0.5, rainBias: 5, afternoonDrizzle: false },  // 週三
  { tempBias: 1.0, rainBias: 0, afternoonDrizzle: false },  // 週四（晴朗清爽）
  { tempBias: 0.5, rainBias: 10, afternoonDrizzle: false }, // 週五
  { tempBias: -1.0, rainBias: 20, afternoonDrizzle: true }, // 週六（傍晚偶有細雨）
];

// Roosevelt Road (Taipower / Gongguan corridor), Taipei
const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=25.0215&longitude=121.5290&current=temperature_2m,weather_code,precipitation&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Asia%2FTaipei&forecast_days=2';

let liveWeatherCache = null;

function mapWmoCode(code, isNight, precipitation = 0) {
  const c = Number(code);
  if (precipitation > 0.05 || (c >= 51 && c <= 67) || (c >= 80 && c <= 82)) {
    const label = c >= 63 || c >= 81 ? '陣雨' : '微雨';
    return { condition: 'drizzle', label };
  }
  if (c >= 95 && c <= 99) {
    return { condition: 'drizzle', label: '雷陣雨' };
  }
  if (c === 45 || c === 48) {
    return { condition: 'cloudy', label: '有霧' };
  }
  if (c === 3) {
    return { condition: 'cloudy', label: '陰天' };
  }
  if (c === 1 || c === 2) {
    return { condition: isNight ? 'cloudy' : 'partly', label: isNight ? '多雲' : '多雲時晴' };
  }
  return {
    condition: isNight ? 'clear-night' : 'sunny',
    label: isNight ? '晴夜' : '晴',
  };
}

/**
 * Fetch real-time & hourly Taipei weather from Open-Meteo (free, no API key, CORS enabled).
 * Returns true if live data was loaded and cached.
 */
export async function fetchLiveTaipeiWeather() {
  try {
    const res = await fetch(OPEN_METEO_URL, { cache: 'no-store' });
    if (!res.ok) return false;
    const json = await res.json();
    if (!json?.current || !json?.hourly?.time) return false;

    const now = new Date();
    const todayDayIndex = now.getDay();
    const fetchedMinutes = now.getHours() * 60 + now.getMinutes();

    // Parse first 24 hours (today 00:00..23:00 in Asia/Taipei)
    const hourlyByHour = new Map();
    const times = json.hourly.time || [];
    const temps = json.hourly.temperature_2m || [];
    const probs = json.hourly.precipitation_probability || [];
    const codes = json.hourly.weather_code || [];

    const todayStr = typeof json.current.time === 'string' ? json.current.time.slice(0, 10) : '';
    for (let i = 0; i < times.length; i++) {
      const tStr = String(times[i] || '');
      if (todayStr && !tStr.startsWith(todayStr)) continue;
      const h = Number(tStr.slice(11, 13));
      if (Number.isInteger(h) && h >= 0 && h <= 23) {
        hourlyByHour.set(h, {
          tempC: Number(temps[i]),
          rainProb: Number(probs[i]),
          code: Number(codes[i]),
        });
      }
    }

    liveWeatherCache = {
      todayDayIndex,
      fetchedMinutes,
      current: {
        tempC: Number(json.current.temperature_2m),
        code: Number(json.current.weather_code),
        precipitation: Number(json.current.precipitation || 0),
      },
      hourlyByHour,
    };
    return true;
  } catch {
    return false;
  }
}

export function getWeatherForTime(dayIndex, minutes) {
  const day = ((Math.floor(Number.isFinite(dayIndex) ? dayIndex : 0) % 7) + 7) % 7;
  const mins = ((Number.isFinite(minutes) ? minutes : 820) % 1440 + 1440) % 1440;
  const hour = mins / 60;
  const period = getDayPeriod(mins);

  // Use real Open-Meteo Taipei weather whenever viewing today
  if (liveWeatherCache && day === liveWeatherCache.todayDayIndex) {
    const now = new Date();
    const realNowMins = now.getHours() * 60 + now.getMinutes();
    const isNearRealNow = Math.abs(mins - realNowMins) <= 35;
    const hIdx = Math.min(23, Math.max(0, Math.floor(hour)));
    const hData = liveWeatherCache.hourlyByHour.get(hIdx);

    if (isNearRealNow && Number.isFinite(liveWeatherCache.current.tempC)) {
      const mapped = mapWmoCode(
        liveWeatherCache.current.code,
        period.isNight,
        liveWeatherCache.current.precipitation
      );
      const rainProb = Number.isFinite(hData?.rainProb)
        ? hData.rainProb
        : liveWeatherCache.current.precipitation > 0
          ? 80
          : 10;
      return {
        condition: mapped.condition,
        label: mapped.label,
        tempC: Math.round(liveWeatherCache.current.tempC),
        rainProb: Math.round(rainProb / 5) * 5,
        isLive: true,
        isForecast: false,
      };
    }

    if (hData && Number.isFinite(hData.tempC)) {
      const mapped = mapWmoCode(hData.code, period.isNight, 0);
      return {
        condition: mapped.condition,
        label: mapped.label,
        tempC: Math.round(hData.tempC),
        rainProb: Number.isFinite(hData.rainProb) ? Math.round(hData.rainProb / 5) * 5 : 10,
        isLive: true,
        isForecast: true,
      };
    }
  }

  // Fallback diurnal Taipei climate model for other weekdays / offline mode
  const profile = DAY_PROFILES[day];
  const diurnal = Math.sin(((hour - 8.5) / 24) * Math.PI * 2);
  let tempC = 25.0 + diurnal * 3.6 + profile.tempBias;

  let condition = 'sunny';
  let label = '晴';
  let rainProb = Math.max(0, Math.min(100, 5 + profile.rainBias));

  if (period.isNight) {
    if (profile.afternoonDrizzle && hour >= 18.5 && hour <= 20.5) {
      condition = 'drizzle';
      label = '微雨';
      rainProb = 65;
      tempC -= 1.4;
    } else if (day === 2 && hour >= 20.5 && hour < 22) {
      condition = 'cloudy';
      label = '多雲';
      rainProb = 30;
    } else {
      condition = 'clear-night';
      label = '晴夜';
      rainProb = Math.max(0, 5 + Math.floor(profile.rainBias / 2));
    }
  } else {
    if (profile.afternoonDrizzle && hour >= 15.25 && hour <= 17.5) {
      condition = 'drizzle';
      label = '午後陣雨';
      rainProb = 70;
      tempC -= 2.2;
    } else if (hour >= 14.5 && hour <= 18.0 && profile.rainBias >= 10) {
      condition = 'cloudy';
      label = '多雲';
      rainProb = 25 + profile.rainBias;
      tempC -= 0.6;
    } else if (hour < 9.5 || (hour >= 16.5 && hour < 18.5)) {
      condition = 'partly';
      label = '多雲時晴';
      rainProb = 10 + profile.rainBias;
    } else {
      condition = 'sunny';
      label = '晴';
      rainProb = Math.max(0, profile.rainBias);
    }
  }

  return {
    condition,
    label,
    tempC: Math.round(tempC),
    rainProb: Math.round(rainProb / 5) * 5,
    isLive: false,
    isForecast: false,
  };
}
