export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const DAY_LABELS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

function normalizeDay(dayIndex) {
  const n = Number.isFinite(dayIndex) ? Math.floor(dayIndex) : 0;
  return ((n % 7) + 7) % 7;
}

function normalizeMinutes(minutes) {
  const m = Number.isFinite(minutes) ? minutes : 0;
  return ((m % 1440) + 1440) % 1440;
}

function cleanIntervals(raw) {
  if (!Array.isArray(raw)) return [];
  const list = [];
  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const open = Number(pair[0]);
    const close = Number(pair[1]);
    if (Number.isFinite(open) && Number.isFinite(close) && close > open) {
      list.push([open, close]);
    }
  }
  list.sort((a, b) => a[0] - b[0]);
  return list;
}

export function formatTime(minutes) {
  const m = normalizeMinutes(Math.round(Number.isFinite(minutes) ? minutes : 0));
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatHoursIntervals(intervals) {
  const valid = cleanIntervals(intervals);
  if (valid.length === 0) return '公休';
  return valid
    .map(([open, close]) => {
      if (open === 0 && close >= 1440) return '24 小時營業';
      return `${formatTime(open)}–${formatTime(close % 1440)}`;
    })
    .join(', ');
}

export function getStoreStatus(store, dayIndex, minutes) {
  if (!store || !store.hours || typeof store.hours !== 'object') {
    return {
      isOpen: false,
      label: '休息中',
      nextText: '今日公休',
      closesSoon: false,
    };
  }

  const day = normalizeDay(dayIndex);
  const mins = normalizeMinutes(minutes);
  const prevDay = (day + 6) % 7;

  // 1. Check previous day's overnight tail (intervals extending past midnight, close > 1440)
  const prevIntervals = cleanIntervals(store.hours[DAYS[prevDay]]);
  for (const [, close] of prevIntervals) {
    if (close > 1440) {
      const spilloverEnd = close - 1440;
      if (mins < spilloverEnd) {
        const remaining = spilloverEnd - mins;
        return {
          isOpen: true,
          label: '營業中',
          nextText: `${formatTime(spilloverEnd)} 打烊`,
          closesSoon: remaining <= 45,
        };
      }
    }
  }

  // 2. Check today's intervals
  const todayIntervals = cleanIntervals(store.hours[DAYS[day]]);
  for (const [open, close] of todayIntervals) {
    if (mins >= open && mins < close) {
      if (open === 0 && close >= 1440) {
        return {
          isOpen: true,
          label: '營業中',
          nextText: '24 小時營業',
          closesSoon: false,
        };
      }
      const remaining = close - mins;
      return {
        isOpen: true,
        label: '營業中',
        nextText: `${formatTime(close % 1440)} 打烊`,
        closesSoon: remaining <= 45,
      };
    }
  }

  // 3. Not currently open — find next opening slot today
  for (const [open] of todayIntervals) {
    if (open > mins) {
      return {
        isOpen: false,
        label: '休息中',
        nextText: `${formatTime(open)} 營業`,
        closesSoon: false,
      };
    }
  }

  // 4. Closed for the day (or closed all day)
  if (todayIntervals.length === 0) {
    return {
      isOpen: false,
      label: '休息中',
      nextText: '今日公休',
      closesSoon: false,
    };
  }

  // Already passed last closing time today: check upcoming days
  for (let offset = 1; offset <= 7; offset++) {
    const nextDay = (day + offset) % 7;
    const nextIntervals = cleanIntervals(store.hours[DAYS[nextDay]]);
    if (nextIntervals.length > 0) {
      const openTime = formatTime(nextIntervals[0][0]);
      const prefix = offset === 1 ? '明日' : DAY_LABELS[nextDay];
      return {
        isOpen: false,
        label: '休息中',
        nextText: `${prefix} ${openTime} 營業`,
        closesSoon: false,
      };
    }
  }

  return {
    isOpen: false,
    label: '休息中',
    nextText: '今日公休',
    closesSoon: false,
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getDayPeriod(minutes) {
  const m = normalizeMinutes(minutes);

  let zh = '下午';
  let en = 'afternoon';
  if (m < 300) {
    zh = '深夜';
    en = 'late night';
  } else if (m < 450) {
    zh = '清晨';
    en = 'early morning';
  } else if (m < 660) {
    zh = '上午';
    en = 'morning';
  } else if (m < 810) {
    zh = '中午';
    en = 'noon';
  } else if (m < 1020) {
    zh = '下午';
    en = 'afternoon';
  } else if (m < 1140) {
    zh = '傍晚';
    en = 'evening';
  } else if (m < 1380) {
    zh = '夜晚';
    en = 'night';
  } else {
    zh = '深夜';
    en = 'late night';
  }

  // Smooth nightFactor: 1 at night, 0 during day
  let nightFactor = 0;
  if (m < 315) {
    nightFactor = 1;
  } else if (m < 420) {
    nightFactor = 1 - smoothstep(315, 420, m);
  } else if (m < 1020) {
    nightFactor = 0;
  } else if (m < 1155) {
    nightFactor = smoothstep(1020, 1155, m);
  } else {
    nightFactor = 1;
  }

  // Golden-hour duskFactor (sunrise glow + sunset glow)
  let duskFactor = 0;
  if (m >= 315 && m <= 430) {
    const t = (m - 315) / (430 - 315);
    duskFactor = Math.sin(t * Math.PI) * 0.68;
  } else if (m >= 990 && m <= 1155) {
    const t = (m - 990) / (1155 - 990);
    duskFactor = Math.sin(t * Math.PI);
  }

  const isNight = nightFactor >= 0.5;
  return {
    zh,
    en,
    isNight,
    duskFactor: Number(duskFactor.toFixed(3)),
    nightFactor: Number(nightFactor.toFixed(3)),
  };
}
