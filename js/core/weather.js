import { getDayPeriod } from './clock.js';

// Subtle Taipei weekday climate variations (sun=0 .. sat=6)
const DAY_PROFILES = [
  { tempBias: 1.0, rainBias: 10, afternoonDrizzle: false }, // 週日
  { tempBias: 0.0, rainBias: 5, afternoonDrizzle: false },  // 週一
  { tempBias: -0.5, rainBias: 15, afternoonDrizzle: true }, // 週二（午後短暫雷陣雨）
  { tempBias: 0.5, rainBias: 5, afternoonDrizzle: false },  // 週三
  { tempBias: 1.0, rainBias: 0, afternoonDrizzle: false },  // 週四（晴朗清爽）
  { tempBias: 0.5, rainBias: 10, afternoonDrizzle: false }, // 週五
  { tempBias: -1.0, rainBias: 20, afternoonDrizzle: true }, // 週六（傍晚偶有細雨）
];

export function getWeatherForTime(dayIndex, minutes) {
  const day = ((Math.floor(Number.isFinite(dayIndex) ? dayIndex : 0) % 7) + 7) % 7;
  const mins = ((Number.isFinite(minutes) ? minutes : 820) % 1440 + 1440) % 1440;
  const hour = mins / 60;

  const profile = DAY_PROFILES[day];
  const period = getDayPeriod(mins);

  // Diurnal Taipei temperature curve: coolest ~05:00 (21.5°C), warmest ~14:30 (29°C)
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
    // Daytime Taipei pattern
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
  };
}
