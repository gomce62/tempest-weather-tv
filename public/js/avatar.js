import { getWeatherIconSvg } from './icons.js';

function expandSpokenToken(word) {
  let w = String(word || '');
  w = w.replace(/(-?\d+(?:\.\d+)?)°F\b/gi, '$1 degrees');
  w = w.replace(/(-?\d+(?:\.\d+)?)°C\b/gi, '$1 degrees Celsius');
  w = w.replace(/(-?\d+(?:\.\d+)?)°(?=[.,!?;:]|$)/g, '$1 degrees');
  w = w.replace(/\bmph\b/gi, 'miles per hour');
  w = w.replace(/\bkm\/h\b/gi, 'kilometers per hour');
  w = w.replace(/(\d+)%/g, '$1 percent');
  const cardinals = {
    N: 'north',
    NNE: 'north-northeast',
    NE: 'northeast',
    ENE: 'east-northeast',
    E: 'east',
    ESE: 'east-southeast',
    SE: 'southeast',
    SSE: 'south-southeast',
    S: 'south',
    SSW: 'south-southwest',
    SW: 'southwest',
    WSW: 'west-southwest',
    W: 'west',
    WNW: 'west-northwest',
    NW: 'northwest',
    NNW: 'north-northwest',
  };
  w = w.replace(/^([NSEW]{1,3})([.,!?;:]*)$/, (m, dir, punc) =>
    cardinals[dir] ? `${cardinals[dir]}${punc}` : m
  );
  return w;
}

function getStationHourForEpoch(epochSec, tz) {
  try {
    const h = Number(
      new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hour12: false,
        timeZone: tz || undefined,
      }).format(new Date(epochSec * 1000))
    );
    return Number.isNaN(h) ? new Date(epochSec * 1000).getHours() : h % 24;
  } catch {
    return new Date(epochSec * 1000).getHours();
  }
}

function getLocalDateKey(epochSec, tz) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: tz || undefined,
    }).format(new Date(epochSec * 1000));
  } catch {
    const d = new Date(epochSec * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

function skyDesc(cond, isNight = false) {
  const c = String(cond || '').toLowerCase();
  if (c.includes('thunder')) return 'thunderstorms and gusty skies';
  if (c.includes('snow') || c.includes('sleet') || c.includes('wintry')) return 'wintry showers';
  if (c.includes('rain') || c.includes('shower')) {
    return c.includes('possible') || c.includes('light') ? 'scattered light showers' : 'steady rain';
  }
  if (c.includes('fog')) return 'coastal fog and marine layer clouds';
  if (c.includes('partly')) return isNight ? 'partly cloudy skies' : 'a mix of sunshine and coastal clouds';
  if (c.includes('cloud')) return 'mostly cloudy skies';
  if (c.includes('wind')) return 'breezy skies';
  if (c.includes('clear') || c.includes('sun')) return isNight ? 'clear, starry skies' : 'bright, sunny skies';
  return c ? `${c} conditions` : 'fair skies';
}

function summarizeHourlyWindow(hours) {
  if (!hours || !hours.length) return null;
  const temps = hours.map((h) => h.tmp ?? h.air_temperature).filter((v) => typeof v === 'number');
  const pops = hours.map((h) => h.p ?? h.precip_probability ?? 0).filter((v) => typeof v === 'number');
  const winds = hours.map((h) => h.w ?? h.wind_avg).filter((v) => typeof v === 'number');
  const mid = hours[Math.floor(hours.length / 2)] || hours[0];
  return {
    avgTemp: temps.length ? Math.round(temps.reduce((a, b) => a + b, 0) / temps.length) : null,
    maxTemp: temps.length ? Math.round(Math.max(...temps)) : null,
    minTemp: temps.length ? Math.round(Math.min(...temps)) : null,
    maxPop: pops.length ? Math.round(Math.max(...pops)) : 0,
    avgWind: winds.length ? Math.round(winds.reduce((a, b) => a + b, 0) / winds.length) : null,
    maxWind: winds.length ? Math.round(Math.max(...winds)) : null,
    icon: mid.i ?? mid.icon ?? '',
    cond: mid.c ?? mid.conditions ?? mid.i ?? mid.icon ?? '',
  };
}

function getTimeOfDayIntro(hr) {
  const greeting = hr >= 5 && hr < 12 ? 'Good morning' : hr >= 12 && hr < 17 ? 'Good afternoon' : 'Good evening';
  const prefix = `${greeting}, I'm Indie, your Morro Bay Alta Court weather girl. `;
  if (hr >= 5 && hr < 12) return `${prefix}Today's forecast calls for `;
  if (hr >= 12 && hr < 17) return `${prefix}This afternoon's forecast calls for `;
  if (hr >= 17 && hr < 21) return `${prefix}This evening's forecast calls for `;
  return `${prefix}Tonight's forecast calls for `;
}

export function isDarkForAvatar(data, iconCode = '') {
  const sr = data?.astronomy && typeof data.astronomy.sunriseEpoch === 'number' ? data.astronomy.sunriseEpoch : null;
  const ss = data?.astronomy && typeof data.astronomy.sunsetEpoch === 'number' ? data.astronomy.sunsetEpoch : null;
  if (sr && ss && ss > sr) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - sr) < 129600 && Math.abs(nowSec - ss) < 129600) {
      return nowSec < sr || nowSec >= ss;
    }
  }
  const code = String(iconCode || '').toLowerCase();
  if (code.includes('night')) return true;
  if (code.includes('day')) return false;
  const hr = getStationHourForEpoch(Math.floor(Date.now() / 1000), data?.station?.timezone);
  return hr >= 18 || hr < 6;
}

export function getAvatarVariant(data, iconCode = '', condText = '') {
  const dark = isDarkForAvatar(data, iconCode);
  const code = String(iconCode || '').toLowerCase();
  const cond = String(condText || data?.current?.conditions || '').toLowerCase();
  const isPrecip = typeof data?.current?.precipRate === 'number' && data.current.precipRate > 0;
  const isRain =
    isPrecip ||
    code.includes('rain') ||
    code.includes('shower') ||
    code.includes('thunder') ||
    code.includes('drizzle') ||
    cond.includes('rain') ||
    cond.includes('shower') ||
    cond.includes('drizzle') ||
    cond.includes('thunder');
  if (isRain) return dark ? 'rain-night' : 'rain-day';
  return dark ? 'night' : 'day';
}

export function buildIndieForecastFromDashboard(data, fallbackText = '') {
  if (!data || !data.current) {
    return formatIndieForecastScript(fallbackText, data?.station?.timezone);
  }

  const cur = data.current || {};
  const daily = Array.isArray(data.daily) ? data.daily : [];
  const hourly = Array.isArray(data.hourly) ? data.hourly : [];
  const tz = data.station?.timezone;
  const isMetric = data.units === 'metric';
  const tu = isMetric ? '°C' : '°F';
  const wu = isMetric ? 'km/h' : 'mph';
  const today = daily[0] || null;
  const tomorrow = daily[1] || null;

  const nowSec = Math.floor(Date.now() / 1000);
  const nowHr = getStationHourForEpoch(nowSec, tz);
  const intro = getTimeOfDayIntro(nowHr);
  const todayKey = getLocalDateKey(nowSec, tz);
  const tomorrowKey = getLocalDateKey(nowSec + 86400, tz);

  // Filter only upcoming hourly buckets (30-min cushion for current hour) so morning data never leaks into afternoon/evening
  const upcomingHours = hourly.filter((h) => {
    const t = h.t ?? h.time;
    return typeof t === 'number' && t >= nowSec - 1800;
  });
  const todayHours = upcomingHours.filter((h) => {
    const t = h.t ?? h.time;
    return getLocalDateKey(t, tz) === todayKey;
  });
  const overnightHours = upcomingHours.filter((h) => {
    const t = h.t ?? h.time;
    if (t > nowSec + 14 * 3600) return false;
    const key = getLocalDateKey(t, tz);
    const hr = getStationHourForEpoch(t, tz);
    if (nowHr < 5) {
      return key === todayKey && hr < 6;
    }
    return (key === todayKey && hr >= 22) || (key === tomorrowKey && hr < 6);
  });

  const midAfternoonSlice = todayHours.filter((h) => {
    const hr = getStationHourForEpoch(h.t ?? h.time, tz);
    return hr >= Math.max(13, nowHr) && hr <= 16;
  });
  const restAfternoonSlice = todayHours.filter((h) => {
    const hr = getStationHourForEpoch(h.t ?? h.time, tz);
    return hr >= nowHr && hr <= 17;
  });
  const eveningSlice = todayHours.filter((h) => {
    const hr = getStationHourForEpoch(h.t ?? h.time, tz);
    return hr >= Math.max(17, nowHr) && hr <= 21;
  });

  const midAft = summarizeHourlyWindow(midAfternoonSlice);
  const restAft = summarizeHourlyWindow(restAfternoonSlice);
  const evening = summarizeHourlyWindow(eveningSlice);
  const overnight = summarizeHourlyWindow(overnightHours);

  // 1. Lead & Current Conditions
  const curTemp = typeof cur.temperature === 'number' ? Math.round(cur.temperature) : null;
  const curCond = cur.conditions || today?.conditions || 'Fair';
  const curSky = skyDesc(curCond, nowHr >= 18 || nowHr < 6);
  const curWind = typeof cur.windSpeed === 'number' ? Math.round(cur.windSpeed) : null;
  const curDir = cur.windCardinal || '';

  const leadParts = [];
  leadParts.push(`${curSky}.`);
  if (curTemp !== null) {
    const windBit =
      curWind !== null && curWind >= 2
        ? ` with ${curDir ? `${curDir} ` : ''}winds around ${curWind} ${wu}`
        : ' with calm winds';
    leadParts.push(`It is currently ${curTemp}${tu} and ${String(curCond).toLowerCase()}${windBit}.`);
  }

  // 2. Afternoon outlook (adapts cleanly as morning transitions to early/late afternoon)
  const todayHi = typeof today?.high === 'number' ? Math.round(today.high) : typeof cur.todayHigh === 'number' ? Math.round(cur.todayHigh) : null;
  const todayPop = typeof today?.precipProbability === 'number' ? Math.round(today.precipProbability) : 0;

  if (nowHr >= 5 && nowHr < 12) {
    const aftTemp = midAft?.maxTemp ?? todayHi;
    const aftSky = skyDesc(midAft?.cond || today?.conditions || curCond, false);
    const aftPop = Math.max(midAft?.maxPop ?? 0, todayPop);
    const aftWind = midAft?.maxWind;
    const popTxt = aftPop >= 25 ? ` and a ${aftPop}% chance of rain` : '';
    const windTxt =
      typeof aftWind === 'number' && aftWind >= 4
        ? ` with a breeze near ${aftWind} ${wu}`
        : '';
    const uvTxt = typeof cur.uv === 'number' && cur.uv >= 6 ? ' Keep sunglasses and SPF handy for high UV.' : '';
    leadParts.push(
      `You can expect ${aftSky} for mid-afternoon${aftTemp !== null ? ` with temperatures climbing near ${aftTemp}${tu}` : ''}${windTxt}${popTxt}.${uvTxt}`
    );
  } else if (nowHr >= 12 && nowHr < 14) {
    const aftTemp = midAft?.maxTemp ?? restAft?.maxTemp ?? curTemp;
    const aftSky = skyDesc(midAft?.cond || restAft?.cond || curCond, false);
    const aftPop = midAft?.maxPop ?? restAft?.maxPop ?? 0;
    const aftWind = midAft?.maxWind ?? restAft?.maxWind;
    const popTxt = aftPop >= 25 ? ` and a ${aftPop}% chance of rain` : '';
    const windTxt =
      typeof aftWind === 'number' && aftWind >= 4
        ? ` with a breeze near ${aftWind} ${wu}`
        : '';
    const uvTxt = typeof cur.uv === 'number' && cur.uv >= 6 ? ' Keep sunglasses and SPF handy for high UV.' : '';
    leadParts.push(
      `For mid-afternoon, expect ${aftSky}${aftTemp !== null ? ` with highs near ${aftTemp}${tu}` : ''}${windTxt}${popTxt}.${uvTxt}`
    );
  } else if (nowHr >= 14 && nowHr < 17) {
    const restTemp = restAft?.maxTemp ?? curTemp;
    const restSky = skyDesc(restAft?.cond || curCond, false);
    const restPop = restAft?.maxPop ?? 0;
    const restWind = restAft?.maxWind;
    const popTxt = restPop >= 25 ? ` and a ${restPop}% chance of showers` : '';
    const windTxt =
      typeof restWind === 'number' && restWind >= 4
        ? ` with winds near ${restWind} ${wu}`
        : '';
    leadParts.push(
      `Through the rest of the afternoon, expect ${restSky}${restTemp !== null ? ` holding near ${restTemp}${tu}` : ''}${windTxt}${popTxt}.`
    );
  }

  // 3. Evening (spoken before 9 PM)
  const hasEveningClause = nowHr >= 5 && nowHr < 21;
  if (hasEveningClause) {
    const eveTemp = evening?.avgTemp ?? (nowHr >= 17 ? curTemp : null);
    const eveSky = skyDesc(evening?.cond || (nowHr < 12 ? today?.conditions : null) || curCond, true);
    const evePop = evening?.maxPop ?? 0;
    const eveRain = evePop >= 25 ? ` with a ${evePop}% chance of passing showers` : '';
    const eveIntro = nowHr >= 17 ? 'Through the rest of the evening, expect' : 'Moving into the evening, expect';
    const tempClause =
      eveTemp !== null
        ? nowHr >= 17
          ? ` with temperatures settling near ${eveTemp}${tu}`
          : ` as temperatures cool toward ${eveTemp}${tu}`
        : '';
    leadParts.push(`${eveIntro} ${eveSky}${tempClause}${eveRain},`);
  }

  // 4. Overnight
  const todayLo = typeof today?.low === 'number' ? Math.round(today.low) : typeof cur.todayLow === 'number' ? Math.round(cur.todayLow) : null;
  const nextNightLo = nowHr >= 18 && tomorrow && typeof tomorrow.low === 'number' ? Math.round(tomorrow.low) : todayLo;
  const nightLo = overnight?.minTemp ?? nextNightLo;
  const nightSky = skyDesc(overnight?.cond || (nowHr < 12 ? today?.conditions : null) || curCond, true);
  const nightPop = overnight?.maxPop ?? 0;
  const nightRain = nightPop >= 30 ? ` and a ${nightPop}% chance of showers` : '';
  if (hasEveningClause) {
    leadParts.push(
      `with overnight calling for ${nightSky}${nightLo !== null ? ` and a low dipping near ${nightLo}${tu}` : ''}${nightRain}.`
    );
  } else {
    leadParts.push(
      `Overnight calls for ${nightSky}${nightLo !== null ? ` with temperatures settling near ${nightLo}${tu}` : ''}${nightRain}.`
    );
  }

  // 5. Next-day quick look (if before 5 AM, preview later today; otherwise preview tomorrow)
  if (nowHr < 5 && today && typeof today.high === 'number') {
    const daySky = skyDesc(today.conditions, false);
    const dayRain = todayPop >= 35 ? ` (${todayPop}% chance of rain)` : '';
    leadParts.push(`Later today brings ${daySky}${dayRain} with a high near ${Math.round(today.high)}${tu}.`);
  } else if (tomorrow && typeof tomorrow.high === 'number') {
    const tomSky = skyDesc(tomorrow.conditions, false);
    const tomPop = typeof tomorrow.precipProbability === 'number' ? Math.round(tomorrow.precipProbability) : 0;
    const tomRain = tomPop >= 35 ? ` (${tomPop}% chance of rain)` : '';
    leadParts.push(`Looking ahead, tomorrow brings ${tomSky}${tomRain} with a high near ${Math.round(tomorrow.high)}${tu}.`);
  }

  leadParts.push('Here are the current detailed conditions on Alta Court along with a 10-day Forecast. I hope you have a great rest of your day.');
  return `${intro}${leadParts.join(' ')}`;
}

export function formatIndieForecastScript(rawText, tz) {
  const clean = String(rawText || '').trim().replace(/\s+/g, ' ');
  const nowHr = getStationHourForEpoch(Math.floor(Date.now() / 1000), tz);
  const intro = getTimeOfDayIntro(nowHr);
  const outro = 'Here are the current detailed conditions on Alta Court along with a 10-day Forecast. I hope you have a great rest of your day.';
  if (!clean) {
    return `${intro}mild coastal weather. ${outro}`;
  }
  if (/^(?:hi|good (?:morning|afternoon|evening)),\s*i['’]m indie/i.test(clean)) {
    return /great rest of your day/i.test(clean) ? clean : `${clean.replace(/\.?\s*$/, '.')} ${outro}`;
  }
  let body = clean
    .replace(/^Good morning!\s*Expect\s+/i, '')
    .replace(/^This afternoon brings\s+/i, '')
    .replace(/^Good evening!\s*Expect\s+/i, '')
    .replace(/^Tonight brings\s+/i, '');
  if (/^[A-Z][a-z]/.test(body)) {
    body = body.charAt(0).toLowerCase() + body.slice(1);
  }
  const withOutro = /great rest of your day/i.test(body) ? body : `${body.replace(/\.?\s*$/, '.')} ${outro}`;
  return `${intro}${withOutro}`;
}

export function buildSpeechScript(displayText) {
  const clean = formatIndieForecastScript(displayText);
  if (!clean) return { displayWords: [], spokenText: '', wordBounds: [] };
  const displayWords = clean.split(' ');
  const spokenParts = [];
  const wordBounds = [];
  let cursor = 0;
  for (let i = 0; i < displayWords.length; i++) {
    const sp = expandSpokenToken(displayWords[i]);
    const start = cursor;
    const end = cursor + sp.length;
    wordBounds.push({ wordIdx: i, start, end });
    spokenParts.push(sp);
    cursor = end + 1;
  }
  return {
    displayWords,
    spokenWords: spokenParts,
    spokenText: spokenParts.join(' '),
    wordBounds,
  };
}

const INDIE_PORTRAIT_DATA_URI = 'data:image/webp;base64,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';
const INDIE_NIGHT_PORTRAIT_DATA_URI = 'data:image/webp;base64,UklGRoJyAABXRUJQVlA4IHZyAACw/QGdASrgAeABPlEkjkUjoialKTJrwNAKCWVquuXPA39add5onP/f8WuQpgDZHDUEGiNsOAG8T/ncYA5+f+X5Ifru4Kd3/V1cMl/P/8Hny8k+Mf2P8P52vAftnzdupfnD+XPpx8yb9lOp75xP3S9T/1P+gf+m/XuelV5tHraY11Mb6B46+rcZXyE1L/n/6p/ueiHhXwDvzj+3f8TxnftF5XNxvIQ/Ef9//Keoj+n6L/cDy3f7xzM/5z/0ewf/SP8t/8PZt/3fNR+jf8b2E/59/gf/DwMB7sfIWsooYMklmMrhS07b86LSqqkFMUrCktX2ewbiEkktLPlsjRzaazlQUrN++U0zDwehME3JyKxFhfA3706fui/1i+atrJuMK1s/7B8nchxOrakaPy7XcIcnQ7HDIdCvBTlFZUiyr08McgCA12s6AEr4Nqpxkq34CZV+xksDqLpXi/gtxHK73Ux8AFQw1kIIYOW6KfYKiMYYu7aNNfTT07iJvLG7Qw0b6lQS6xow5VzEp5Wg4DvnvPL/yw0qFpkK2QS4cfWTWZxvcvE9NM+viZKhyolqLE2K7Mkr8IMxqx01vI1/zOh2NwdTsU//bjh+KXpz/8z1mcoAlzF+rCadRo0W3Y/5fPex6mY7HIjDccaB8irOqDGsZlXB9ZpdrIRW32GN/H2ZwA028tD4yIoVQWTfZaaudZdMau0yDqAN4ou0P/QxuCUcpkhz9ER3mKD4dLc483lVeveb1nZLD1KNpjRTdieH9ig/+Fhk0UO/zsLFjMYdlmua8bwNufXfdbx9D/tkXVfj4wQ6l3ed4iRvjiwkHHLtks6T5ZnQw6CKmPFY+cSLfcd+klZDDyGa5ZqmVrF4yYtNbR1Sq/UopteHyfp5jcUF1u2qfNtqndWaWX96oa/8c9SjI/SJRU/3G93K4DI1Q2RRGs2/qKyQv7Lmqnf3+Qhtvzk5nNzy9/sITqWAGHzY7c6uCHKho2XXIGet0oZX++nUlRLoz5MCgbuBKlKzanUzlY0UvljZIOd/hlFtEPpDT9zFgaNh5tuldjXqI/AGWtOYAZWhJA9N3C6kq8S8JFxjnPzfsAxzagxGTbGpO3zufnDNlR2UCK4WNzsVP2oimTBCGgcK+t2LbfUz52RO8qgDtm3t+DbFJvSuKNol0B1oubmNUyoH1K59U66LePxUw/a/SwH0hHjwrE+Tmbwkaa/3k0wXqU0ahNeIT+mo3lpDiuiK7il9DginEqrFQ1aZZaJBr5C/v6iB4qLikui29axRIxrVZfj0P56MHj5+9oDmdhZ4bPg1LpR9bX6+5727G0RwnP7yzBjRBsM8Vm1YaNKLv6KlV9yDL11MfvjbGI54qDiIAxgKeuc5YjDETnn08NOuop3foiLwLNFiQoJ60utaWjF0JCkqhk8Np7Cre/FTTY9W2dtkJGZlp/QLzasEi3lqlAjsjfR/dJoqMw79iT93JB0ZinTC66SQlW69SqhA52mQR/G7jbM7cRig/iGSrqmbBHDtxBtNqXd1wUaW5LttmPcIQBFSr/O4Wa7Jw6BBFH5itMxbsmJpmIK1UqpDcg02D6AqEhUBU+IluFgpPSEHglbpAlDOEJvjIE0wdvDOFePvImHTxDFjw9nQ09EMxVOaywdIa1DqfwafrPyYnJ/hdAiByl2VI4J20MWMh/VgkvdyUe4LM+Ea5h5hrjogw3yczInMNxuQtern6DyJqahv0vU9/+xFHBn7C+iBI0VcCFB7/pAfG56uqvH9NGP4kSS0F0uc6eY/YvTtq5eoXIYtzuOiyswPR/6SnSwuj1+bLMhLhuIVVaEHa0Q9SHQBY/59ShkomCJ3MeOXXfoLe8nTOhx5R6S5f+9tvzqXFUIO5S+MOdcmJJtoykUO+lxxjyjFtiE0tEGug5VPXBUMSvDmvIcOLuId5TJehUQ3kd7KViE71wcbjFb/pqacP1YL2MiLcxF+9lxFLc3VaF43Lhnn1P7typucfv0aXgi+X+ipBqoeM3TC9ascV4CiORFlyY2I7vrPcIM1cAPXw6+9/MSLIPGvOMYdrLmQ84dhCQBOTd9GBDGx8I6K0F1y5EVOGWwpT9F4h9xy+orQUMpZ/Pu6A/E7QGxfMOla+WnuFim73fk2B7j+vORHHK0/mBT2PVS/QTVB06LmnhDdlp5YRfQsG93S+lTF4XhKAijJmL/Rj3R2LrcEEOKuxPyX3u1TMY/ouj6n1JaLFlzKrgfhWPRk8x+xoreTFNUg1h86y2uyXuaP3T/3JhhjLrO/28szzs71J+iC4AqYICvYCNLr0vQLxDfSOMCozzkSN9KUHMrE8fZY0bkW6SxZALhuPo1B3Y1ogr8obppBJdAU6IV3veS/3m5XCPmeRXnk/doreHS2NuAkCdXpww+fCV/7Kdk5jodD9fwMJ/l70sOQlVt0OFRsViXMMMfP9+BqI7q3K4SHR1AdZzUJ9JZURNqbHCN7dpvlM2NJTU3dfTBv+mDdXjRj2q93qCGXnELeW4kCl0dAFBvXn5UWP8R/rISz3BRjKcl191G0qyRwh1b4RbzOowYAHsTvgTdoomF383+Me7wFB5GE69TSlOQTpVlegV0fdQsl0wVT99FO00UjuWPH+eRQL60PE5QCaZVd+hDN9rz19nUdX2ZbFx0JhfVjS2iZpxP1TevwLcOMCbeQgxD4rQae2aTSpwbr7SUVDg1LZbSarzXHNkVlGBNXC8Fyw/v7Zgb5BhwVl88+i9WnQudIc3KT4gyi5yyY8lIeu6UbHTIEVRX/NpzkxlC/+KMmjOgvlh//1Lbjsouu0PGMTtQhqk381Mu/iqz9uDOb4RrT3r5Iiw3/v/DwPI6hNK6iZr9f5xI/a5jzHB+po2kT6IoPbVmzbg11vkBLenvEDwd3jjn+LlKMrKYTY05igKdEmYUpQdBGzFOF3j5Ct+RnRrLOqLxl61MLu3gyYzHxgP1/E7Hp5t1WJzRvf/li/Q6dkF3qZyqmphz3qs4/U1OP0E81kg09UrG3kGbVX4Q6bQd0kTH3X4ItI0YNCDvPLbE7svPaxiY2Z7wbr3TI0PTHSptnAuukinsKHea1fjI2VLMpYN17DPmU0q62RvQQNusBW16Pr3R41roa16bKE9Llm5X90HN4uQeWKyeM7rY+Y43Mj+uFEj4A5I2aMlx8Hrf1/Y4JzrPjkXIAH+e9OrLOaS865X+56krVjlW7LjlRkFNRU/sQomeY6gxKfyfpqOIcgSm+/xGLjFDEE+mwEf9wZzsZTOCOvqP8hFySwobt1q9q0VflFX+Eeftu9v1tuEw2TYtmf4Nc/TVTyLoVzfupxp5WbuM3rO3qCKVA7xpPP8UVha0QU+52kwYGwZNzqMF4GE8SsCv2i63XA30I8vlv5NBnd0vu67FA1Zs4hSvM/x+EaK7FgS/zz4Fk/jbieL6AlpS9L7rkgCbyjX5lJ7aTJ7Kwc2OdDAVmfJufp/3GQgq4g7F+g51u7vYA7PO+acPjfJPOnN6KDKBKfUmEcXdOqBaJdoI6PdUAMNqMEltpvhrkTb2OnnnQq0ntel3Q93UX4ZTTwO+Qk1suaLWZPG69Zckd/WfX6mAcJr8MeCLXOnAwtzfQSZFjekCIrY4+CdAa8DWpsQz16MsU9fPyeVgZuG19BIculGbGfcTltPr2xW8/nlJAzYGRc7UJq178CeqTkGvRHV/0wd4GJncjeoz5lZ1/amrewf6p9etbxtdi7MtKU61p9e0ZsRP/MIlnimLP4YMdLSTs1lNpQD9kfFbF2vKEpFKScfR4Tfv/PkCMivRkMDpRp7pbnfikjF4cg2NJp5fHgnp4ft6zwgq1IeJmwtZf2WCYyjAv55OCJeyuKug+fW0yfRbq1uoNFaiffiEl8OfWlf/0tCK5foGiAwLc5SYo4bN36u7Zu+B/je5GpGIA7cCBs1kuIkVwY/GWMgVHf+mymu9OojkGf+7DmbJwHqc1Qk4U/Lilq1WVrKIQ7dlZus7tRYt/M+oJvpR11xNNRAiEakqD76sLLEI626Ef3bPs+anqkexauBRlb22Q7LkGaKGVeD/sZIcaPqbBWgPDhbKGEV6NgK+yCp4yDyQWLYj6+aPvCVPF9z6W4ZrkUm3szXBEr22jBJPhZ9fUL6ru8k/YucSxO5DB2IRx9+yhX7Uvkai82aCCOOTou1VS4zNEi2ZG3Oo8jeE9BDi3/+Eq5PM79PLWWfI/a1LUbzwYwtgu89876RrIpaKzaUCs7zRe3zPphnmKN8AEoepgdLRBUgj9dHRX+GaeBHNvIoTf60qIWPSF4UqOwWNOnZHvn4895sXzKuJgPZwC7VSN1UHQuttNqxQgu37WIh/qsu3dmWPOAwfUjvK5N4MSc7AwFJnof7kazNwXIoT8y1iWT0JZmM8YfX+66PFihzUEBajOvCmvH39toHwcXuLW8WyiDoGZ29ueIBl1AZF1RLztybwhItYcyhclTDLqdWjLWkLLeROUp6Am/0SG79Ej4Xppr5/L0vAKLx37vVo2RelZ45icX/gY//rCzccjQTy1NzO1EwEGcT2lHiJPtEk6jdegzwASiEJBpnp0jDef+IgbQBszFe2bvC6TC8mFR10S6v9NX8JNZzaF9EmNHegsAn8I9K6LR0Odf34rsexMhnCUll5M+eVbQumB+sbrtkzGLd7U5h8fWBvpKwxcLFQ6T0bZKZt2Q0ln8tHML5gBiAKszZECjGcc99EWAy0QVWixdqKPEcB/qakDVkGCVfDB2//GR1twt1y7AGz+4yTGT3++8yB9MST9qsL9kb7fSdeHnCyxI0JOPJCUAaFN+xhAfvCIlyu9fvFbGJFr9o/M8/HAlQsl5k3U+rRdNuuw2Oh9xejt3dAt7LUVBgHS6FtGGDt//rj7j9vavS1f+Q0yT2lVx5/+OBAwvsHnvGovRy1QLDgfnADHq2XmSgtWKTRzbxBbB0F1Q1+vHZ5HEDjnplvADBYDa+wkyV9SbzcKjIWJrFbe5ILC8OWDmFCTpT71shXi/l1h8Fx9t7P//qZmsf54VOJVkB4G3w0ma6RPdEgB//xJY2cKgsdbUHFjG68tMLWD4DUVzpJUT6pVDPeuY3CIUlabeWxsHtBH0zG7PtUs9AILyDRnODM1ulVHnjyQUMcXcejNjWnNNo3dpA2j4eeZSN3xHjFZvTKjpuhgfbjCCGg/8/eV//9QeTWauX/Vpjv6UjnKne6I9PrFT97h8AfH6QwDSwTBacuym5gpA1zoONFlDp8MChELnhusrOrAgcOIQMitT5rgvMwDXeSBPhQsY2tTyJAUSHuQIPls+XohyCu921D5d37aaOOcwk1wqzeo8qhF5GM3xlV+LHztqLtAOuf4Wj/1T+MPLvWrdyrUff9gboQwiaLVoH/vB1Gd0PMrrjuTIABkYqBjJ5nuSC4ANlp1SO///kmOYIfxiAp3zOi8vF/2uWwrqrQmFVSGEq7tFsAA/lHaEwiRUS3+jfkhxbbl+N7m0swq3x6iPYreeoclmI/hQGs//OVxE12HQK0IAMS+V1l7elbg2nfo2ZlTIPklY29qpz0LmTdIFFejTzhdQwMWyxZszIH7LUC8x+mJ7SjTPtONUhh3+0u1iYBa5EHa3/y8tcBgS5D62sJ2q8Cw76WSVcHyBMsETGJXJJ90iCIEoRUFJkiqvP6F+6FPU4VlrY/qFS+H/CCrhTdhcHMIRv2gb0Wh5CpYqNPDfd6m2NFmB5xIfeThKvJwFPP311ZOVuA1iEktG3c64wcgUXnYwkIHvyyIAUcl8zq0/FS3WYXNCyniZcMw+miUWxM4E4nc2NFPUj+nqVqx2orLP1sWhawYiaxioW7Ne/ZPpAqyBvh6FBlXAJ3TmFRA6nx/ihI8+Rx/a9KKJyFiwpJBhTo+UwneAWPSSvyaO079p5iYbngkIckFJItTFolqlx9E3hMBHtXvT1eei9CISF1voW8OQcyGr2urxd29GzhLm5xKdDV1r55JG7CXODfta+z6+GRp487oPaJJILW9lsegTzc3HN2y6d6+nrfTfO9ps/fp/f3BfuZTNNH3aMzj2IMoGQ7vgCwBGHPtdJfBFDOLT8x019edjsQ3QaPUR+Pgd9FVmDuYoKtTStMX3DTffKHNl26KTcrZmcDSmVU+VS2n3l/3mhW5W8eVnU9dVRVRW2LBms11YtEm9Uw+xcPjAgy4CeStjc3P0UHCiN9KwqoLi3d2B6yhEOY4Aur/lxsUo/N/ZXIRnWXwaklopDgr2YqJsniSfUH5LSy+H5Xt9ipYWfTAOlrku5kG3LEIzoFN+E2zp/J1W4sREFuaRxDsHRCG9knZpOaBy1lZ9/t0XzD8xabllSIQ9n1+McKEvEVRrYiXuF7jL9NR7uY9Sgg2pL3okGrDJUZiakc9ppQQTXILLJ420fTu6d4/5x2GeEtXXVuWu0K39su1a2jr7A0PeVymwv61EYDhaQcbc+FHsPrrFnN8CgQphEjX6N3DHkE5L6aKXSE36lWr7flR6uDrghQa9GJLmmcyDbNKW8gMDg6SZFOX3QnCgXRs0bBj5pF6EQTlLCRaLMd8mELoibRSGV8lu22mswIU7lPxksYO9LfIL27oeAEoKT5r3pqykyCE9iqlu5wZ8yCXx8mwWJUs/aJ9ZFBtpZ1mwbqnsMLLd1Rs5o562xOXG1Rt0KhQ4Ak8YQ6zqHJ4ilCqdtBZdBXJuhuFOxy+FqC1v8XwScT9aHKuQucaZIFzsqFy3wo9EYAXMEGi0JmnmZZtNNVYoaiPKMqCcNN3+lCiemy/q9sY5KhtsabE80/0JyE7rj55rPcasTGRH6Y4Qe5UJqSU1Pwf4qr8QTFPSXjn0jgmuvNmz5Zvf5fzPojI30NcCl1rxqJK2Q62RSU+zUmDtEjfXINTnsh26SZAWFHux87yR+uU3q8Q039luW8O92+NZ0lbqTrpuk7w9ZAtSv5PW+UohCBB+d0hsgzFzvoWhyNkxoa5HtTIbMmy4g1j1XLVcsLr9m+vDJe5HEp+XUzXqHbm674mBb7MgZd1N8b8I0e9ExkCRJzSKn3txH+0pBJ1g7Av/m+5zIYq++icc4PC4ChEL08axv18zxGekLSy8EpeN7Tly/9Qx8C+Zbzn9pDhua1hlFytIKdjc22wgRBXDBTA3hnG62XBnYGu1nKSFBGMg59rfT8tHQtBBcv4taP3MT62J19L2jDgkdc0ym9N+N1AKOlWUwjcccIQ1LdjMzDQ5rKh05Sl6lpGWodBTa/e1HDaBv7fHsBh/Mv61o5fThDJP0uLioR6DwRr17MwRNMeXiLR7gAIfCgNXPuf9wWPV0OLF2BLJ1oV1LnVq2E4OB7RrGP3Cmfl+0PEbkxfe4b1GjnzA6UVPiOMDtD+K5ZA78g8jNZqL4MQ/BtO4SQf4t2gVdzB4xNX0eburZKp5ca3XZLttytf0quj6+MG6VYV2krfODCydsmDL6TD4mIpTbWUW9GUC7fibr/CLGhwxtcL55pQi2WDRzFA9xO0gHQLXa7blXuUTaQm0AhwTlvEtU3xXOIyDfMzqxr72p6oGgI8F2YVFAJlJcpprWaP6U/7/YfwZxMgoDaGEQDxIsjaUbDK6JBQ2M7bj3CQypV0u0n7UTZ6vHyt8BRhNk1UTmf8ZWTYK2qwrQFVZ8YrL8a+XcLy/xw7wDd3fZnNM+XYutDD1eSvUFhAT3erPQF87cVM17AlDyY0P0kPpx9VejpF/HdBZ5+ZG0+R9K+gzLM2yFt35wLKg9z451rh40mc8bDfJTySVY1v1EDbm9Xk7OlRK5y4TSNWtp6d3uUDbwcKQZtpnIyN/UaN2SyrxPxRpYUPtCkvstkyhL7r+RHgYtSuqOjMCgUmppMeXGH5bH0FiN9WAuEC8OC+AKR39fHhkZLaK4xyH/3Nh4T7SlsgWx2GDbnpQFBcRyqY3hIdOIQ2HvERsdxMU30t8pimCXNSbMhVUX8C8j4C2fck3pW1rWwqtL6Sy5QpuzeswS4zMcr54i7vTvWiulnnUCu+mW3U8Wiu2t+cQ+GuuJhe6czrouYgKkpGXgbXMHOk9svirTNIFshGzw9Fa1d20krZf7rXB4O9DfltRBqwSdAI/4mCI1uGHsgq3uy2YIDZJOLrer3gMw0ICNqdLZW/8uDJxoXwnsYxLPCf6GxJcWAY/4p6UoWqcOl9MaFqpq0bonhsbSIxl3NA9w7iml2HdyRS8pHhJinBcz/7ZPixO2JzwIv28fmIne89crVuCd3/5kZtbetju9nAxN96dcodKVwuKiyGa07WTD+99PgwR47X/Pj87W3Qdkz6f9/yCZbsQ2pvUyT5X0urzk4TJTE5NBdS62pvhxqpMI1cQGNDTH+4Zzoo1DSuDXnZQPyeuq2fWeZqPJsyRQCn2KfxY7kAKpUS4eOdAT1h/krPDvhvOtBUhXFMXNFlJzz4HBX6HiZ2ZSopAZuMCL/bdpV1B+FtzuDuIjW/icez7uqJOzozXha8NXyI6+50+LFgAw199/DW6zXiqe06Fv112bBsSm2b4HOKKwgt8LLJ8YgJtxT+Efzu36X3SSs3K4jcke18LCYoH+BFRqGQLhoINS1ePSoZbZMhr4gHycT/nTIewozphQGhXfhmCsD01KlIdBlbyYVU7ApsG5bVs24wGgAM3GUnH0PdM+O6sHWK+0PYr6hyUkf2hKocZaa9WUp+07BUw62s4NDJU20CgdTQp5Fa0DKraSmwqz20zk1D2owLOuJlM1mpCDjMUIp17QqO4olaOV8SPG3D5pKYNZSo+VzHGm2XcYwJ5CFx5XR6+D+/4l6l7tsZecmna1SFsO006vEWQYKfaIgvxU8SDg3B73cKeFnVwMxP9qCC0B/AOIz1+HMTY/YrhD8FOiqmxJ0+Sbln73nAIe3LbJBUgMwn34Ze9ghXUFAsQXIpYKOmWCtBIVAm+4mT+5iZfY2fxLZEhad421BlFpT1UOklJVCUntFSEot+uKINFZVykRLM+FbAiagHmtYJsEt12pKsX/+pFt/+P4I/UPlZaBI+Iy0AHB+jtWwixeAjSMceqoGM8DvgB26PeAb77+j0bzVApjJo4K8cORp9TuEitmVAPYO0DTMkkQb7amYiwwULC0HMN54X2NytkABh0qrLLnKcbA/iDNF9aO+SjVBbZ47aCCUf2hYUe2t3svgxCVZxqWnOVED/lRC1gBBKtSwSpM4FtkdHJUqn5ocCdk271GID4Q2leCySZAV4/H5YyTbcqDAG8Uaxb2w6EGhJCF6MGkHvflq5Zd5TPsKzixH+fy98soiyUBMNQex2/FKGpIeo75+rgjZX1Es6+Pb1gU/aTXvNFqwL24UmonFwDH69CrpN908x6W6uuo/VqIHHddEA3B1bortVKNnL2X86mKTxU6qOTM/3jlGsrI01SGztUpT6xIDgi5SXVRMccE5vNNmhQ9qQ0rWas1yqq2f83xxr7/dTFycJOeT/DHKZYwHCfHXRMOjyGCpalYZQBHVX6nm0khFY2CuShJYJkVgK5jkWODyeHEGb+50ZMg2KI1M55U5sZGz/nE3B8RFIHectaj7uxFr833Ez/YLuENdd5rYykL666Xqxau5n3FTcvwPOTzQ6OAlmBkJQHdkgptEAqc7vEZsG2md9HIxA+ZDXkK2/vcfYAa4Oh++L8CRdCcPn9ahxKu3SUL5LdNB9HVtq6CVHKcU30YIM25KJZnb/n1nUH5MZdS/KjPWsE8rHeT2tTetxgg2WZ7OodYBvscGga9TCo3+tFWFUw82wDe2R5oXjvhKhXdG4/UraFYI4Cq8RrH2rVmdJyNpdeSLf6YtVWCTSwT5aZpYCS0KazAg+pZfHqbYThLCbR38SQle2MkHJokbExxzP5h1nT9sBiNAmKfqG1E8Z5JIU7cCmUO46hzHuBZch0gsoL1YNQ5262ZxwMYhYkZICyMrgZ//nXtmfmy+oBBfyUpxbzUPmjNo2/Rl0ZXeyHRV3RWwSR+T4EI+oOfWT0k/tA7NhbmrAPsZcH2iC1caGz5PO9BqY2pVuJMXjM0vFg0Gf4lIbD+o4fzFI8td++NlhQ3c5gwdZyX869I8wBuOHc4Ni4Se9C5a6LBI8Gbq+2DHG288F9u+6f5si+x7HD6qqa6GY8lBi6Tr+oIe39uMpaNiV2jwL5W35hYDsqrHdpKpKSvgpts2Kw7kHspOKoa4UHfVW2Q/96UrTkFhYojgH35+yA8mRD6BZ5Dub+de2x3NiHZiIeGqe0KT/VWrxuoxdJyGB5a2MhxOI1sNs0b3kFNVJYijvhTuaiprTBTD0v3aeRUrHaOEFN6gYuEGZFV+qtycsSdgmqGIks0SfqJ0oE8xpfNiGTVpng9XhPF16Xq3rkx7jqeagebvgwHNh974jRYfaf4sjMCuutnMp2YQiJtyffK+vZSnAhjYkIETY8wlbrHjgE1510rMeB6Ur3P5FRzJJHV9lzwZj3tguu+2TMk4HlSRAU1JzbkqqP9gnQa7RuIgPzkbc19gPwWmlmInkgkrB6NJine5eqYXne+IOHSrEIxKEkwpQHwe7bqkG1qmo+HRo7vwo6+yfvCSmwgexrsZHbg5sxRqenP4Zr3yV1iZoggqpUnbkAKC56ziHCNYYQm7FlVaklDKhyq2UI2B2qBhYFNXiA5Ufo5ywHuqPvzpQudAxvUkslacEwmJaJqW3/K38KQwI0u7+UTqV7sMi6usrBax5pdfpaydoxNl05wakMMvY+6pklzAV0fzF8/4nZDuK8/1TRlEEK/elgu9EZIDYu7BstwMjTBLtdhaczJVCbvd5S7w3ivjAln1ZiK/nG9+kFQGuRGlBpI4COTyyj+ysBGsXDxKxY0x2/gIwJh2rUVuf1/5qy+yWHnhgZG1pqF6aHmMV9GnzsAglMp3o9jtQsjLVNJSotZZngTkbXrHwNeX9q9ZZdnWUyLGPvCMBpNmw0pIEbhsYrWDSaB2y4caU44UEKThjYbR8oJJodicxImRfiSaIV6vp0Uo6nxQR4LzfHRhXAcqfwslrGLyF/cWPb2NoX0//Bo8nN/QOliBU5MOu85yUIi3xX/KTfFnKt6HcsQuYOgB1yfUnxWd33UGxOthPV5Gdm6yskwTJ8LTRI52/PlmqEb0lXWsjog6QBXeNUtOrpZeQEl8IcKjOh13HPLBV5Sxn1UR2m/uECj8tv8/8G8dfVqH3fbc3VM8w0j1hsY/dL7UA7/paPSL+2suN2N8XPB0WFlJnHjOriyE+lotluB3Ns3CwdLRqhC/w1uqgYIEVZBZGuq3/r2kLtGpI9PAPw+kzT1CMbCu5qZR/RwVA8AvmIf97eKzhtAIejdKZlh9jeVVObF4nbHRWK6tx8EcV2r8A/syEEi59+s7Ijplob+SCCs8vuAQRuVwMu+PkwWuKpdrB030jgqAnSHKtEvQIGpHr7RXxYvsIusBpwcWoJ/zii3nkqHH8cN/50+XegUaOIq95YDz/dQ4OKga+yszsYaas/gF2XL7wRGsQzXl2YLgcdT9qP6keJYrxXhYJzTHAuQiWEz1aQPw0ylGhlLXT3baqs3boI2vzX0Q+0gIpMHuCk5P13u8TdUNg2GgZgC7wdLz1KY4gZhLaDx5GDtxlTTfnZkxI320vv7y0O8v44Xp6WCFj845oMIv+TQ/yg4YXfso+huRFhvBLObomTbFye5ypCd7a3Z3qMY1SxNfRTBsAyMmKeKlPyQcENNVXhG/A/B//DjBiPmv9xFh9NOCNSr8SIHMFP/a8d/19f2XN6xGO/qeJTqbuTbMz79t6rYNoQnYfxfxyuS1OaaZpGw76MQoZVfpU857XBrooXXFpth4m7osCLYYdzZqI4kL7M7V7KwgK7tdkUjoiLXZe+F/b/9AMEK8MGvEIcWYV4g/FHKTkPcDqgnHdeVw3gUT3Mh96a2SS0jjWHPLYKiZnKKZTA/uy4gryoBDlC1UHfrLBfEcLEqZIxVrpfHWcO3tFdhBvLoNCzwzGfMD0jKmzqbVDqJHn2IRBl9UdED8bEYb9HFh396wuxhSManpxuw1tch5Z1edbTUN6NnznX2vo3SMgWRd+6kAwoUGCSuTBVOzLf9cpjzdm0FC2wEIjPj7mdInJNFGu3zaATmNlu4MEVdJOQkDz5LUxFxxuqhrWpkuEDqnT3euzEoXQtDi060hPKtidepSoNHmd/fcBEJQjIo2mzklf2ZdoQueAvutgJz3mGEB71Ke3IJ6vh9hIzJp4zQAbicRPnBmGdrTka8slCwz0shOybOomBaUGvKy2V22uZk2PYT3DjdI+q/21aJqXaL6af6LeA3Eb1VjNf3j2BSmWpeFdGOSjHcfTribJi2fqTuUqcm7RcTwPOUItgJA03UkNTLeyWaZSOJczRE3+0+lTqVL26oBP9DuqTREOM1QLDmljtJrP0Ts3qZvHA9tVqTwUZvreJurkzYli/3zeLlLssfzXbKjLc/7SMd1gt+CApzXE/vwqlTQbBn3FHqBkseWUP8C0LNgtsQUqW9Xi78XAas4vDnc9sNMt7p0fQJGsAa3dCUEChrQc7zhZlHCwmB7mBtp3nUGX973xAWdtGJVYxrpodFq1jMRWLsbjup7gyf7901MAxuS6FOJO/QnvfxtW9SxUMiRAd/Vz2Gj7H7ei4VUk0q+OV2o+hrwAUgZeVzdpQhmY2DxMVumSPKySh70kVqYy+NiGBFoewducVkMRW+f7KsHihGOFuvPHZN0eqxdjeOJE8BhB7OVsYZakrqWY8Rq6pDBM29TOCMES7nhS+aTwGUNfEIEvEbGNZ8Hq3YE4Y8YapBrHPZTO4Gk/4HekV+wTH80vUEWPDA3vpkLvYyLMcW1an8MvGstB1SrASRINri9F3mUcp+2C+TPAHDj6gDx8UyQXHpKau2egtoo6f1briEXNtxtPXEktHUZDO/c8K+c5+++P8sa1o6Nfgto5l5ruFMIcJYaYu5cSCKH6QxNcafAni8899bUqBbEHeRiIYeKbgaluvHAj0TmrG0/C8YepkqMBnOEqBa50cty/t6r4GEwWQTlPotBnnhwnURNFyLyMSOUGrELQUb7hh+tVH8U43RMBZeqVtXla27o+wgPB1/858pIn12pCaY0grtFCai1dKUyRbaRZP6LFgcv3XRNswq3eEq9fhzuLUGA0ON6SqoW63YgUBvMpFDzuhq/NVxIETV667klYNpIgs2+58uvUjJRjQmqn7ABEr1Bu42uIt+kCGHuiOCrtbWPakNfVLA58/d1RcdyTMueQruo7lvjWLX7vL974wFARdijeEkhj6XWyrZaERR6QkdSvORkE4ldTCHEFDc5+ELMxaVLdwjmEllLMeJdqpB8KY04jWsAGEKVAoxWwAc9jRlTbEkKeYPDXMO2T1hSbAjwLuFiBvVf03XEuXlhpuU643+MjJ0V28iARL7nzg5vnd43ZpBt7Uyp7GvW7Tp8ffO7ErIm38tWRA1vg5sNRXbH6oO8WXeLFFxdpUVV81NL/P4WvFhcxd9OLIUBGPInv2Zku00/1D6P3VQoXD4XCugkQaXhVAc/0y2R0P0EEwihJdtGWS+rTI1C69l/z0tHIkSOMO5hcPC9S57UiFaRCyEP0bOiAgXJDe4g+RoYzqCa9K0VZdC7DGoPQd1ufS8iA7XWOrxJGtLp6qZHz3wKFMC60RK7TgcD0rl6Nf04w5mMwX0wqUVe4HYbFpFbCPTzwRM4KyzSfgifSg6nDIXQQmAUzFQObhrNQdoHYWxj1O3bs/r9wTg0tnTRZ9PJcwFTtO3Q1CEOpmB1FPfXwMHksT4+Wleeu+zOpqTIsQjNNCiUjrynZcBVK7lRSKz5dmLdFSU1a35ebMD6UBijFZsOtVFXvMfjVrGCDteEeb6Ufev1HksMXdWfhMMyFEK2ejYiTDmxqZtc17Exr/nFH9awqw9Ev7PD0v95HFy+CWfzWcQoymMdc5G2dYQ7P2WU0HuPDmqg8FdjIdm01P8a6Flv0gdTbMGf4XGzjC3GTBS9pBmF0CHpdkjmT9TST3puzCa5gQgsfcc9jrcwlCe3s+vrN7IVudrNPa9s8GzMaTnUu/z4o+ZqphWDB+z8b3/0ZnEHxPGXGDRCD/FudeCaJs5I42L/qry2sdLVMJfTuALm8Z7ix2m8iUMMX/c0rYNIUAWnhmYEKHQxtFiYbwDDhqsuCJk9+Uz+jA0Y5XbXbvKsvs83VvPUqs6ZFCh0F6JFwm6ipMW4q8CqtJZ6EPJY8/kENgp60lLvZGlHuviRzoek7i1+LKWPyRJGpDB5s6vQW5uqEAsRE0WQqcqaJsfLEcCKsO+bWcQA6MiFWzpMn+51/6UAiFVCA6jEOD3naWWFCeI9fp6jrvdE9ObqPpb9nw3SIK3vyWp290AMtt/PiQ8ogPvC/jvH0ZU1avsM6Gm+XhjiAMBfawhZ7qIPy62RZEgBirXXXb3SOpeq9qYph2qsGsmw0t2QMuOOiZSI6Liro73OwXLEd/EYztY0NtUEo+IAFUK1Jv/Jnvtw2ul0gkjklEcJGHXSBAy7U8tVe8GvF17phjBapQ27S0l5CLEQRO3umnZB1pfrzhePSL5xDzuvj5wwgXW7Tf9IcOQMddNCBqSzmhApq154Y/qhpv24ZIk/REoZq+gwkyphRDahVQlvHbHU+pF/K1qpxXE9PCEjj6OGk9mzu+FA9f3FbjOniz/v8mewh0Z7ErWeEofMQ8/p1w0bDw6op3Q8LCihapl7bjZ3rU1aR85awvzYVOKiz9i0IP2Q2gnAESqzGIm0WEwnO4EIylz6iY4Rnp2X4bZKuY1x3k7r0j913VBGAkw7wBhy2QDfUpcnIaJKxpl10NTfI1nRhkUeNUGltdmTkMgE/z+iShe6lnIs0nGs7gYbsRZV0Rx+mdVH/RQe5daWH7zININvs3NMBAm+7Z8mngvdS1xijdeLi+Wl6nHuXRNfDpibKzeGLbAkoJrkszCreGveyAqfMgvJ8rq3XauemxXKcO7mqqYuEA95hJj6CdvT8OnS1leVYlhJQkGbu/FSO5eQM+E4ZKESqj5k28mxBals60G54fHsoUIrZGzqS6x7AeZ967SkVelqfi6V2aJohuHZuqelF47GgCGwUtumrL3NW6Ho5kKRdzUb5wIQoVBJagivVcW0whpmTPqSX44bYBOX8pI/5urNDQ0km9FQd2ibpf5HqN211gMSFWSlnTUXKpZKv1y2n2rn58b4TwT620X8/HSxkSJhxk9a39PYihzlACQuP2Dl7PKu7aIUYRrKEIbaozVbbDgEcoP4efnUmiXwehLcoqsKgRdZEClCJmgJndttN/f8hTri3fSF8mct9ab3TevUsyOSDUHRfdXD/f0ux2SSxoLuR00l+xjP48GTWfXShGo9y8AW+zXNajSnoUjXRrDl8O4LR5+zx/IfYhBMeW7gdxFD99axM4t/OXrubHI9JmkLrHxiKCkWs0BJ9NhYOnSD6v45P4ilvkfrmDVdbMdLwVIoKtmD71AHgSBntGKtLUHiEgpiHO4LVzFtAMY71QuBjSKrRHJYCRLBFVu8VlARvWsZeIOFlhH4cavri94ErCkpQuers9x4iNdR5TfrvNceI9MjCNYoDqWiNOmuwwz/v0zcWqi3X1SoZCXZzD4ZNEJH1s9jMPrdSuBsRrU4OPdQCDg6rVi3AGsGOk368xcaMTlD74eBU6XKXKxpBtPfaF1AYzCFLTFiVkdThRv9xIvuE1Vqzu1We1p2TCKyz4X4fZIEUHfuiS9pSXSPccIewRT7kLvowPrE3L/Q32G0jA29mDY6rnznmU+fQK2uPqk1fQQLsD2vG3txZ35UP/J3BuvS2aSl6vOCAoXimEyztFuFu7ilZvqpLIOTEaaJNhNw+xC0FfQ5EQGfPWiYHr+QRBqoLLtfogXEfPW/V4ownmyh3tgDJZ/4NRfuNa0Ectwok0zliBftHirZkMlZn+qJPr59p20ky9dvA9KK/fJFdXihImHeEafsavqOsxpu5boVpp0LyIBs8mVYG5TsjDfJ/ysvw/9H5Dc4ik/G85JNAJijQaqhYqwUJJPOho30ze6Yot7oYO6lvzCg+k0oBiG7lsLaMIzSYyxgpXkNcZo9PmnS/FCDJlvl0dicUJLbOs6BGVroCCECRf3RCHCsl/fkWPahrbR7I7VivmbiRes2NoCDSlD4m+9A+32V/1gnWHyL57thxuw2TSTkLivvX9J1zf+DMhe7tm/gMWF+NWuZrclA7hOip3kQXYgdSqPcOvDT9XrOcnOpSmzkAoje3rDLfBotz81RrBDQU2paIpC1uma0orK9u/hHgM/iw9h+CtjH6W2EEdWSI5+5bDL5xQ9Li55GfqME9AJBJp8+sD/L1qLciX3BGxDNb19rQ1pvQ9ciRIYSUhijxgKZwe4tu5Z3KLsqDc8VA0PU9bzDWovsTbN/nSXxGlUirA51KvlnK9tjdE6LG3q+MqZ5Q+HE3Wt0ecAHYY3c3cdQfj4kXGPyps5OJs7ej8VlHRc6oLTlv+o78+fMQ/jiX3rSXqJf5VxlIWUzKb2Z8BPw58wQIB/4rnWUZCVkVIcZKzKRghdEFuKl1nPDKCGxJVEiNUCYPPaQYZcbwuVoirVOVmerzMabJZVvvO4z139dAecQXp9ScPEHeXMNkOqyZSFzuZ5cOJ98KG5+WxtRF8vOvSI5w6o7fBQT77VVuTHmbHrFd3T1crKnspGmyXZwrus2pb1xG/hll4dyGvX6E1HBur31lZ6v/lBGKr1vYCqskMYZymwX46SIspvWWxdYm4aNZXCpbkzC5/mMssZioNARyTsD8dbw0Vlq4R8TP7GqzS0w2v/RWw/F4dKvDUVNNztq2ZTTmVbYSLhurGsJhyBAp1ztb7xFuI6w9FmeoWoKQguRVDM+PV+uqLGjSdUNbPUMuuPyRovoaTXhpXXAZqcGMBz6UoCLmoyi3STFnvOa7NzBbAGkonAcezvU72GDNXNua3iDAKly797a32C/Xm2Isj1YA0D7zE9r2yBD6ukdRxBnEDj+bvNdnJ/CJRV6jQu7OSDvl6xcKY46wH+uvgXGWUHxRwjI7CHRwLqmAeeVAb5C1wZ/hQMO6sPGWRJRxYlQfNKg+pTCJj5fMgdrU2nR/RbgUA8koUjuTDXzVBBh0fIH6ydwcBPZ5zUtwRJ2tPNiMSO8B2lEKV4yk5L9icKxJ31JztyqKofOtYJtwGWROkP+Id3oG9d2XdaZVTdR8ki/y6lawdyTSEpXUBMjwp/IqO9FvFozgi5fDyXXe0lhmzlXe9/z2j4tpUzkazNOS7mzDT7EJl2ukgz/50TpAFmfVTEDDUbaoyiWkZTYQeiIOqLE68MfJ7r0QNo30hw8deTQeoJS7b41skOF/o7HETuncl4Clb4FLvbj5aWcyV+XRH6to/tGpOvHP56yq9SgXR2c4E8a0Mvk6Be1+db3Q1zfoxFPr9li/5BH/c51v2Uo/1thMiAWzh+Tf7Qit3V4JneAl9olVcpZKQT4zi/j1mQgCGKSBi/yOuCRzo8vL6xMK4GXiw9DpwldnUSNS7UTRGu0LDvge+vNv38O8j0TqgRuA1f+J8rl+tLnxuMWV8LfaLiPv0zWk7g70oIW+F8crX/KoJSzQZGYJNDO2l4aDJQZ3HTXr0Lq/7cjFSroGGSiDANDyGsV3+5hKwgyvoy4NR0xeak5ZZl9/rZDzY0WScitntzr/1Vxno59Tz0s02i+tU7V351en2DkZx3O55MlvwedKE0Jtq9Yj3MWATnhqursb+7CjsE1rOhJxjw8XeKtwJ3ZLxTGR1mLnBkkgfZ485fYWGHldK7ttd4uybraXKxQaxKdD8jRCcod2V7xu3oJBqLCOxos8Z5wDmQ3bi2Dotex37YWcs4mASrIQCArOGmMFd1qGFZj8R3j67nQ+khU31qToWcAYfdPOznPMnW71yqsG2DgLFfd4d46MQ8iZcZ/diaAWW95IFHLbmke1mphmC0bR5+ox6masXpaKKaKPeU4CBoRQYyoTIXn7lRV50JSneUTpdgJ4Beg1RZp73KvyM3C6+zg5KdotrsTDsXPaC7JBimhTBtddiQ7Wu9N7SyrWGCfbxxXyiSR5jqaDMA0aB1+/jQeXRv6NpnpawuXxMCwHEZW5ZPLum3xwpr/ZpchfJQghVFO0xUw+5BMd5O4/24fPrhmkFX3UuZRpkIUsHaEn8VVtTVt+cNER1y9sZZ+uLHtsdNNS8KsYL7oGp8Wh1T4rTJxPjaSVAFaBpbRj7UrL84dCXqP/QdnOAzNgFcfkWBxqSKp3Q3Qu9em9ifBgeSo1EhCU3mQsRjoTa3p+672sSwRimAAxidDuLcaXs3eHKMdKi6T8tmw6gxytSc8S9KE8wrNtOGiZ4VkdBQa0tvDPOElnqF8a6KlIlYTFomjB/4nz4c1GvUmd6ELOV7fFgXdV3dSTHvGqlGpDOcqSwnt6eX65H+RX9HHBsGlLVu7uXr+RBqQb/DnNIZ7mtLqQblN04RMuzOk85kk6o/APcDpCVXHvGmjfVHckvyVa2lOqN+dBC4qcGmHMU9BQMaBS4nIzST7MNCTDmNK/FJKnxGCeJKKKHHuWVlqzjshM47XMQ5HfiuXwpVwMEQYXZ8newEwtniSZBA8TvPFnt32cz9GTKAhUuyxxBa8cR5q5K+MiXIS84i9+bhbPNpqpm9NHoNut8eOpoK4hBQgaeGFstpdM8MTqVQ6CEzhK/5/9W8Z9A68dkr3pt2vjQN2vChl1VSMLlZpLd/LboO4jwx4ESOZlgBA4RHn+q/sWA/JTchwXVeItFMZgSoAJs5LhJ2BP+S8DUrjPDpzu5k3Y23K15OewjpAR2aDXmnS7NEX/tKTS7TnH+n3sz3bFnpMFHgvC7VMhC9ib0C3k+23ZIZdhDi/j1e6bYMNSxgGy4q7JVzZ4Jtzkl8pFCrR8wJ7+In2lNy8lx5c2wzrqA7vJ0STp16T3Cc5t1v1c/z09Lqd6xWoDBV6yT83xtpXsDUwHNrIfS5gyscGNDXtg++smboBGe3raXzABlffQtLq9hyQS9iCwx6w/2d2fzlOsvYYy/28HxNx3Wqlz6bKb6fxNOJ/Ed4NUHKVTFH/EliEfNHf8extmHSBKNRQZGBtzRDirNZsc5gTQIdvyfcELHn0Tmpcvs6+9VObVZEKEOaIEEuc+X9+rS8RuSceSpX+DwDj5ENjcf/uNVAl2JaoC7fqfnjlOieKKav57RffkqMPOUvkGJ199xUmV+TySVkakR6ICXb9v8DTu1uiy29lN5bGRj+Q9d5XGo+wcHogNHPlToPJmIk+GzRsaRZrl3j29Grbo9bWc+nk9vRTO/bPssPyq8BLpbW1nrceQz3egOg/va2V15SPj45KMXFMT5IQOpPfIcH6R/xs/8cobtpurO4CDQ0Ro7AtOG+8w/XMiXujgjPL15QzPIN/HvSHdA4BrHjjjH+nASjYRX5NCf6TJBy3CpMcQYcHEXW4qdbzVgy9UQBLfcYF/qUz4X3ygk5SzMnw6etwckf5TjnbPjh3noVBhBz7cN8P8oEM0czDFaEebntcY1NPDuAcb15rWGQ4Ri5uq4cHcATxeMA7ugyG1EOrIhI3V0ThWP/7yCkn6F+mGvttEHqqfQ5omt0Qk8kBHVsd6dZl8zDfcgJd1lftur2KlLQ3Il2CLOD42UWTiMPTZyidotqxmu61hH6QonDqp4r4OLGzTVILZXR0JJB0Dr/T7dGvSqVj9AIsDlvjomx2Bm/AeihnJSbgXOVk/SzgOycPz0JeCObQLw1aTR3tsV1Sat/fkRPr7ucHxL5sJhGrbl7CiT0c5VrEhI9Iqq6yBFe6aYb+jlh7UleVBaVnNO4SCFy64RdXiO0NWFGnWzESaXhLc189M3aTYHyPl5akKIADL0YVXIWkrGilqyzbmR6lzPwOC0wbjRoOeBjVT+5oX3m7JjNppKd4kg39h6/JO5sCzl9ocMyIxfFuil567z609NbVtBGrKcJs3zs2dnNE+bjkCcIFKwlwapVr0q5sXBapqlLBi/KWm9T1qprmscv4bnfl5+l/y0tin3mp1rL1yPGT9M5TMvog+B2Jzhdh0AOTGIcZA72q2aUB3gluCf0ByLRMk/6hXJjsEO0XGNkzcKZxEwDH7wb8oyRxTx4XITlH1jvjc4CLZI989uhOec5R4kU6Yf42FU4T7wjqUbjliFp1e/SKxC3GSUufupcrniozCSXnzbNKxIFFkhvuLP78aKEpZRWbElmqVOIUfuVraiGd6aIhVDGbKjKhUtV2ugfnlL0CQxoGkGJb5I+Ttvq8/1oESl+jRGkZBdycIR1RoPbTXNuTyJwUyD+nvfLch/SVVj0QUjWP+1OIwtaweSz7cCt92MAxx24qvgsjYQbWmQg286zNfuN3Q9wUBOLv8boQWqHIdktBYpGINV6bPbH2i/G5ILnKYsLUIy2q03BkcyP7KA+8K5ALf9j1zzUs/DNy04W3orTEqOb7BXqyQ4mn9JfXjr3pVTTxHcofWPIJW1xxN5ZF63d7mJXH+99ERV27dNrU2HKI+l9QiiO/KLdRhLuuhT6VC399s5l/YsTUSeXA/gQ95HG6O4H2Df433fr/Mul/G9LdaOC/XGluahPq5cd0LPz7hQ3VEJoPgTl09Vo8aYTYJ4xltNHJr56WYTdDzClXX3SsNpPvfprtwSw/g7QfNLA8N0wNuplu1USMvjbgxNVrQQKpWPYZcYfr3rPYpxmN8cqjrhWa7uG/IkGfLiD3d98ciKTwx76CEnbpv/vGyEfCuEbCMF16b5FHfKZ7hglA7yj20N3jqe2KglORU6Wh9Q+LgAxmQmGHoUKRV5NYhvoNHTv14fFgeXBICKdLKgsrv0qSehxJ3aNuit58r9Ld3HghvYVeVIPIotCenb7yy0bOAKAsHqVHy3tczy04JvzpbsAyzEb6hMWZp2N8vU2X66ZHRv1OQLmvUYZSsTeRT5YkcMjyqSF/QdScywroPiubRB6G2RcwqpOhTgszTst1JMcFknS4puRYVN/r0DWL1i4IE14mYwPfTO4HlU5cbDkovrEYHZFjKdK5xT8MKCAp+Bu/f1JxUCAfnyn8sbvm0razRe39t/EKfbkYTMackxOEHrq3mt8T0xPOE+GMcw7KZyQPetbpp/Bs/DlGThZ4HLVekY3hUFtMH5Ua8M2HJETwiUYmOt1/DBoR8bNHufa8gDTZ9KmD4N0t3EsL6eOsqQMz/8hSVXBU+3+0/Yg4E7yl/FaUqnfjdoh7oJwFuGwssBsbHTxzKuoicx28t62dJQfWwZRiboqe2KO2lBhd10VwLAwu3+60hvV8D6LVGGBgbRqa7n1BDFl5O30bQO96udmzfdqCZ6nXnnrqquXHGvt/bq/di4HtJFAGF53xs21YjtRQHeqO4eAi4NzOizDFTpOQ2ZrdmuJl4hsOIM2Uf6cwTN/DL2RDXiiIyDr4dTm4Lg8+/Y6DkZa/sP6WjPLvn7JAj3KxccCr9ralsNoAkjHuHnXdnTlbT2OTqb0v8Kvho3uQsxvV7+yVx8K1+nZgmJoZ483H5TRUO9oJiPMOAM+XpByXxlaYDHe5/v0qXnS6laka9j8thWe5bLNZD/qkI83w442HsvWo32tL9nRKrMBeTUgyET2jnYdAjtO8iUez6FxSeC6PJLkIfX4z8hebrkO9hGYgbMybrX0STU+uhBJqs3q+8BwM0bKov97Xir3r6a8Z+C7KJZvFJ+wyd7gF2546XMsRCo5N5h+FLmqRfNBiEZynOyKB7wGQjddv7Vj/+8dxVcOfw35/aI+LLRZZnvKwjwx7Pm6Fe0FXDmkq4qsadLEUpOrT1FmAkNpnoLQ1wM5jR/OrrJsQQ4YrIH2YeatEX8JsTVuqHput82kdnxOq05vePsd3UYnVg69olzlumlsZ1NOJEUs/dQr2Nd7Q5XLSU4m+3/RSJGdUSYwI1KxzW+l6QELnjv7D1lMsMxfA6fMUvkurpubp+OuM8p/PN8OMy6YNaHWgxS41bh1gpQYc+MJpsJyHXjqpj92YuyhNd2D//gPknLuCxwam7PAa7xCssbDBd/Lgir/E7kkpiKg1R0yJ+ZQzi3I6hLRVAqZ8lCrs22BeX1gXQTGhwxveJmNaPgPiN6YkZ3O29ph1fhaA4xaqhdSqWYQW6Y+80Z5R/coAjude0Gi1AXrc03slGGg7XslSqG80lEpD5rDiZ+KbPc4jmlSwIWSEyj65mf+wSedFH1KVS2c+gADMzkgtDi6E2zFV/ei9zalhBqpLALXBVEh+AugEtzJWa/q8QHw2fkIzlLX4WIn+MBtUbLttbPe+g+1vGxHniyY8Vu7ckd7trzPPwRqf88W80IqLCNWYfnu2ogga8cagvJatLhWyO+vRWUzal/WU89xvOgK1UugPn+q5FRhX1Gdg0i0t+Fio10lyVBMErOAwa6hXcuRycEYZ5e9dj3udxaNQAdgr69oihx5MOx26SFApvN7sQwA/Naof+G6tSExq/l9Q6817YxSoD/TdXa1dIA1eZ/OM1pFJSyz1LTCmf4HMB0RiQ7pTfdtjB8mp+Vn8OoUQi65MrBzS+DKeZECM1iUpAA1Tw0D48tUfFRer3u76FYltPo2cThmXFrPahAjxA4k2T2NgncrAo15+NlYd2sOk65o911tZ8W5QYXgFM7uV2L1ZI2gXWWiipdiWCgwqId6OvjxnSWWE1z87+tPcWBtD31CRR7QBasxfG9fitCMtSUN+w5B6gduC7GhtP/4/HcvjOH29Ckk0p6ahe1F/4Mn58gCGM4aVZlaqcETA37oCTcmn4cy1mM8O+Omy7/0P8Hjdl9kGfvaFz3mI8gid5J3I3exGhcUQB/AVtg0c5HRC9xD7aDOUHsmdLjpHxfQz0aQEJp1J7UUjO3njWNyS5fMEDTiA4ADArYADyKF80xi0fgQzPdInVLN5SNYRTDxth6NCuotPsTsYg4RD6i01jWKGwdqiTM9OEKC0LZb4+MD+kiUW6ojHbR8UFovyRa+WTdgoYP2bME6oT9vEB5ePjNNzK1IoLHb1z5t55/WKYz7bcyfuLWwd62ooeERbtPCsqi8DVap3gUUXZkmyObBEc4wjENgYa1KW8Q8O/rN1xRunILQvkdR8ghhU1TY9PeapMHFVS+svRi2Qrt/dLe/PBKdGV2Ksf3FdN0vUeo+5LE16SACM6ihRPtQVfIzw1bjX1b2EwXjXYUkHS2N7AuILZZYOfHCzC62WUwtUQH7vPnBcQbEEZLiDKqU9zSKo7UD0ZIUK/OWFO/psnEuW7QvSSUXI4VGd/iJCoqbNwMhnOQxwjlaut8Cjs9uDZnScZHaRf8mEsTSb38uZ0ssCDB/OveBOHF/IyX8ytcDJzJJSNWRVjdMLMR0pS7sQyLrduYj0I4khfeoOuyJohERE+PiZx3LiAlTaHoF9MzBDNcFiH9YCaFZpAZsQY6ZN5M1ijQcddl2403mgh90H9/I19yArMBchfGl71ZBaZDBkNc42jX95gYF0sxean0S1z6KLl78TpsjUZ5V7V6zFDydwCbKHgBpE+Y2wa7M6Vm6Os6bkzhOLzvEcUQlcMLbmFTRt3lQtGJufBJuUJzufDHKq1PTbd/wfYPvXyyEtbRalNdVcxXr+Ab+8R0833OfyoBUCTG/HaYH+VcOMPbxTFV3SQhJNyo9ZvUFIwE+7mJCRadJPJWRkeT4S/+lGWj21/sTGbFiU9UVACtmNp6g9+84xwCQk6NbLkjJo/jp4yUPAmqclFkpowcfwk8yY6HTnahElIuvtDN95niuY8BhI7l+8cqNAEbQTgG5qifQ3B6jIibh2yoB+WgDQlGOCCEhpzHOxo4Wr0U2dCKUx5skQDEz38/5bcF9ESNrVTCAEh+cbsKDpOewu/TCVD9DtpQ9zKjQ3uKTplxThQ0Rns5c9JMkwWTXJOzSsarhP+zfZ0/6bLeTpSIKAAnFDHpXFiMVfNfTbMGNOHEBDAYZfn1Kge2Xj0JuMVxJkwAAmi1I8WXSE7d8unRbDDgmHhFxv63eaFcVNObGEnoletJpJ4W08cK9r9g+tre/6Oy6N58qp9VKoN407baQwC97kTHN5LAKW7lmUWOBck2dJkECqfbCO5eyxglVj2cwTTTN8TE/LRsuEem9jlH1dnrLGdFvSieFbsR/jruXmfnjA70ODcFHT/ohA0mQqq89+CjhhyR+pJe0qgLHWiF2/CNHaZHSviHkB1KESAltq8cPZD8J24iK5K9ouXNHHVMek4I6N2HNwppzA89NjpvaxzkY37atsW5+OPMt3BFNcdJKQg89R0XLarTdlOqhwZ86OC2DUO+xEOnI3mthyHG9O3gz9IEN1DYuj1RZfVKfkrJu1oxSZt+lqWC8s6dGXtYjUZvnufiNTco85VfNqTVOABp7m2PnkvJPCMlaPNC3BNK+TPDJoFIqHeDYMZ4+08l0enNvSQDPAZBDHXwvy3s20cacRUyaQ7pLbfz43JevEZPC2ZJhC25iQMYhQ0U1p7qlBmpRT8G+1Vg9BPhPL2tea7e5kqGy487NSTZ7EVok7dexyLgrlTUQgwbriZUapFF1LQS1CrV0Xurcce1yzoJJ5D2pAEWAc5bBkSOERvhlv78LC55fHfSVxkUmMVSZfNKuqCSizHwZCrF2QbVCGjYKjMuKMsilMeWhLiu6gEDoT63xvUEb3xEys1R73rwXGfL3WyHbx04TE8DTrlM32/lGRwG1xdUlfA+Rlg9V5SkvnjBW1j+B3PN8cOXWR1OSlGIx0Sn1vab4HJHol+yNNq19Xeh5MymDU+hWz5YcBKRMeDx0kOuPUya+dR7cUrPqK/gcHyyJLOY6hykjuQt4ltzlaihgLOdQwRdjutmAyu+vXFA669veNBtaJajPa6L8MofXk8ZA/0E8qK4EhfZLNK7yG7nlYWUO6qDYSZpeZA2J1Z1GHpkJoaNAK6CtZnPe5OYslP+Eh/mC623790+xHn+v3iz6cwEIgNkqyj46JJPlajRkO11c486Yy91Ajjl4RKvsPIiIRk3p/B+vpSRQ0FtfzvISs0yj/K4RA1MyQsuRO9iQte4RX9yJ2xCY2Rzmtgf60+j2bJS3psCn72l+cvQL99pA4N/MBIR8lAV61qagzA+KV9bH1l3I5B6iDCvYaEnhD5mOH5igKnrPoChsRrxKuospUz2zucZXrnFPnPiAhCwVxA8d6tyYJn0ZKUn4duFBo3H+g6BK0KyqvZ4/a7ZJBEie9GlksK9dxX6Hin5DDoAcXiv/MGx0IDtS1hiUst96JEcTQD78DrlM6/GYvh/ercfwnSPLJ9J0aq7iH/xzaH2o3reoo/9vL6Ls2Om5zymd6UG3Nsm1uL4QzcfMJk0h6vC2IcC0Gqiukn/bem66nRm4Hk2UtJZLV5hVh+p1hGkpn33MeUvcIZtYfBtqs8bC1GIcng8269dAv8NNvB5L4BHNU4vUq4SLFyNl8qSWNYlT+9SV7Ph9JyejrOuFYFV3wBK6HG9vB9ZlG/aDf1H82ApMqXMW6lwF/aifNneYreK6glhwvAgPDdiieyPtbVoe48rfg20pTtUxWIYYfUpp0k5/QsicBx4OXKSSnqsteOAm8ch94/im2LrCyH8aPDGdC+b0u4C4m3Srfm0GQSZai30I0sfjexXQ9ThMrnLkgRPx+oAkMahAec5/9G1yqI+bIuS8GrijLdC9c7MDohJJViguXZfcRXIsoNIyMobsxjHQobLZBCZaM/iJ8KymWFghn3bZwofAK5cjkoErQnBh0lLlyulzBZx7m/JkDc2Rkwi/UR/K2xvHL/XwA/lHe4HMRPCj+cNl2UxpDrZdkI2bz4YAuT8pXl+q3Ic0UwhPmazKpDfFV3kS6mCruVbrERLrApgUkCTANudww5DkgOovB8GCssKt9VKX+eI2R98XyT5o7ACzJ1oYavSBA6kVratvaLKfmAng6r+GdcDLJru5xR35pX23kXLtEntG82o4it2JT0TcsL5zdwD71tqB/hxvVGdk7gCWrECDfwfCaYUg6CVa2g5yRxBaiDg1aZlr7mr0JxFgcWcG4hF5QCwQNcP7wVlQyMj8Of2sydqrLkH/SOhs3NC68fXbbUx9SMCpMILt49D6J3FfcZnPGya3h1UyqmgvEQF76PY5AWg2KAdVS7lCmSjVWVXsYjWmxiZmx5bGsASmZiWziofmeljjRGESYeGG0tX3K3mboYtA/XWARWj0ObtJKx/ze2Z7AB/hMTit0XI3bu0qWn07t5/9BIH7V4MJ2kZtd3hbuXXd5VOW20/rV1LQAqqDksgOooeFSOo6sZxi/nibYMLdsXkxthhoAgIpGA8lBr8AvhLbK+iPAMYgr5clHvGMzzFpH8uPQZ9RDGcrIsbaDHq4SmvEG4gfaAD9eLAzUagfhL4gLWvZaxFWQXtLvWohxVFDfTp1KztflFolX72iGi1nEigq7t4AWlCirf3mQQeAjPlGWPSvKTfLudbDJQL5Hk3i/3Ck3sf77C+cdmWjqsyE+OGgkXAzfr5WXFUjazP4vTpH6VghhyX0F0WL3Ae4XWUEtuv0AwcDxYGamLhGUIpf6JMDWExTQKbdftGlUh4Gf+7Wy7DcC3PB2ZRbuTXQarj3sgsaGmchTQ+EG3HeKtUugas95vrIhqxuMS+bjx1uS1Nth8jBXvuK+aZVQ6DigFFyqU6pDVqFHMXbVMfQzyjHXs2TMe9f72cb2u+9DtIp7ip8l90qXj8SPVV+AFgsXKAs9e0Q6lnmflE+oHF+/pR/AvzNhNZh1NauGHn/D6gBinN0Mr4aWm2hTmIUaAsuDW5eAvVNVWYhB3m0UZO87/VgMZMigiKk1gYBSzlGzR8L+qzq0mNet6EHXJDqU/8MOYc0yaOyj9vC3eN2IjyyV4oxvBW6JDjho9eJeQF84nYZUTjCSgkimQuQdf9m2nF/n5rfNpBzgWn5qUd2D0XwWr2K8dHZ9vbUrUA1v69NhJ4ySdgrsepwyOeJDuGLaV5bb3V1LlonoopRlYvgabaOtVZ0lh0BYfOZZUqGDC7wYKQWtl4hOx7csYxGmIfEQrmIMd2EavtcbPTvHuYrOJFmWHE+OxnKMNT2ZCxQE9s4o6rBhl/OzmzxPCVxEEGXnDQ0Yr1z0QFvwz+7jXcU6eMIY5YCE/Byz903aujT5FOTFE3FTCT66J6Y9xCmBfoJJYm0P0yD+UFDRrfi96HVEgwf6Pw+SO9WfQFRqAR67rbrvqrGvS/sKWq48VnQmeIwdiXLDvzchIkJse1tBNoSR5PX9M1f2B5dJMRv9xQwH1PDckzl7feWE7CVbWYNIKNrbWD5w8eF2MIDFEkICaaoN7hoT+dA2iKP6kAz++DFBhnIznpaP8Y9Wnq3n01A4iqfWGf+d+3NWgvI9GH07vriT35dltzHPChETYOY8SEqUY18q+9HnGD251ewG0qgW2/8AVa/TVKpUeMI76GdVvvgFNWHZsu6yURj5b9iOKl0D2N5irfK2NVfvUzMXf/h/B9t+nkglleNw5wXOlJk07xN534p/SQsZ9BSzwhFMYg8nhmotBfyWGdUT7Tzrk2qbE7LxwDW3zClMcj4EyapN6XyOtXMCJLb97zVlxAIlv9c3Cg12eGpsP7CaOgP9IYMAoDCKE+MFi6cbbVY/O1oB0lQCMYtchV8ItUusZ9z/apYftYVRGp/B9qXtqd/aIV76qvGtENRccfjh0EHHCIGKQXpOVcqzjW9vI4+cPk+JUhZnpkQP89LskI54M2p/cvHso0BJ72HKKzPlIB0kYPDHmyu9zndOLWnkBaeZO7rZZtAF9pC4/c0p6ZoKiILtU5UauvW1Nn6R1XSXxj5ys2H5HxlMv+BC1XXkLLtrlDWtnMTzX+C985Yoba8pnPhMV+EBg5ZSdmSmtyC4Xgsf/z6cSzN3fvzCeGsuSDvrqBdN3JxAoyucjaTotRylKNLrhNuq7oAmpc7WmBaKM2hKT4onnd07tuhLWMj9IBh/uQ58Ppk5CFsiQeyNmZOMXBMsDTsKIOxkbOBsBHlfvOcnLQDuyUlfC+GqgEU0kR1Bj/Z6uf6KU2yHIpoignLrDqwYQjQypxIxNGlfiOQQVrDSyzTIAdAXdu9t+JlyDFcZ9BHsJPkJi/qogU4Cy5BQ5rd3FdokxUQCipoMfdNXudmuWDj3JU3913G1d5G4LOZ3823gkBy/kcghAGJGhm6FErHEWbCN7IheK29jjUyQ7nvCVj72fFoA6YVHcoVKDkeqQpKqSvvtHilIFxmb9oETkxWplIikmZYxBBuzcOQ7JI9uBhGS2TiO+lr2NApZVcPVwh7VLv78o+Aiw/PeCTXWZng+FifQyz272dOoHBVJMI6ifX7Nl4IKSKB5MOTtjT3BQ6NEu0axgK3m322KeK7wy+mJPARBl1yhnyubFoUTxjTAxk9RKdJccmQ2GT810XEGX1pA4j8ny+W2nBKQUuUEtCNUmDaMOWqQtmU6GNHQlJVYkVBLcNARdZSY2rAaU82whM8AcA/Y5wexqHnOFfo4+U6Wk/JBNWE8zVuSx0dXKKClzG5W4VYw7C3tE5FXQBJmhYJ4Tal/wmLhHzG3I6igjUvh8iM+E2G/Ml9+h1BXhf2O+0Zzb9s0KNoCrQY0LEZvtPMByAYaszgzpRAGjq20CfUJGlp36mUI1EhvQSyUfrQrG5N4T5RfkgE4FZ5wQ02zUTrt6Hg09l6b14zIdwAitoHPdgzo1kdZkg64AHJvCmVZuzDKi8L9/+3veuqzoyRqvB7P+Q1rKKXsfl/Rzirs0JriBW1kNB6IMBe2B5GOlpLBrUs9kyWizAM8bHTsIiR1/VZn3l1mF30ck2tJzax6xJtw/a2B3snjTRIhjC87ulBd+s48Sa8AI98nnN2X/yXuifmN0o8qCteMt+dBOSXBYq7Aa8/bB+DCGDh7zEdArg8auG4crwh5XxvHd9P8ye1arzQQUUbZMg+BGvj6FLcPYd8fvx8Qjr8CfTJ8tiDT0/f5gLsWul2ofGsGyfLyDUny26rMybDtbmMXc2b0jqtvmLuhRwndHO7pReNHerfZCY6fa7kYvU0z4u5NAFiCmtxObYUeXnwd+3Aaqr2xdIYYwJskdZbXxg4LRNDKwxVfK51jXmMAJo6HkH0xmwUd+CzY7eJD9E5KetDp3a//Jy2mbMDog50MxrezTdcCi5dm1dbqOUKeQvh94OYjGhQ+KLXqGxFtA/C1LkVP/xD5vB+bYuzoQ8fRc0r+HNkE5RSNn5xtjq7QCODXzCwVlG0J6sZbELSowGWJ57jqv8ILo5o8EwxfTwpTg+8H4o4ayMnK1kPaoTRhz5Zi1CbVndXxT2oTpd62lkg79FZy2UEAevho53pY9SF4Q2laT01mueHthyuYek1WMmUAmrlGj4BbwkukTC+Rl58WvTKU3lTj8z0eeWX7A0/AKV/zFqXKTgdvuirXmpBADu1cPOxJ+QfpwKVjIwYwEj4jztlmmhTHTh87E1TjU0fc8w370F3rdTFs5Z+E7scl2ikMJzU1GqnQD0jn3iaJF3nDt2aHakI8AdeaViLcJsJReK2XUowni/wxhy2d+Uz5JoyS+s1F9b5RiwSm+BZrOcLIhJP6dIdr0vtwGTtFON0GuFlX5CjmslV0GdPKaeOHsW0PGnhFwwqJjJmLSXcupZQj8apOW2nbgAWLxawT2YBwzOgwVSNfBAVdGb1AWj3XZMG8nNnK4p7JPUliY3TRy4XtMESt/R9CRdKM70NhKDsxr+jJfiTs44WfAo8kTpovI8xJ4WlKyo+j2VpxByM/0gKIF9avHXM1p1K9ulLjoA+D5LNoz3Pf8OcA10mCXle3ro0WpwiMz8Un5FwuJffechiDnEmnKnpn8pyWy0qACXc59rMV7/ijYelaE3n8TfFaj30Jv9RVcqI8Rv1Agcgre/HAPsgOicsaG3wp4hYHeeFX0Knv1ybP/mdNS+fX+nFzf7idD02g/ob6E5msJI64/OGge9SybTXX4w7UQDAQMIvTXiXWbgGZ7ZY+hrKAAdFhNQ2dJFHcCmuv9PPJvH/SljmVtsFD6fLhLkgP1r0D0dFXfRDG+LSBvdlX/Ur8Qw7SGvU8NkH3x+vie1yQGAklKUmAv2ZiwF2kgWjwTyTxX96b2lgOYKXJgq11sLiuE6dS00ArVJZwX4x+QXvodTxDpRaSzbCbArF6pergE3qtYSZwmxqV8ozcalbm3YN5on82mZorOJldbpb1BpvhCWhVLufn8FjyjT5rz8JCku8QkKBhI8PLcjnrHJ7tZeqDtX3aoyJhlE+z7iVgzQ6aLN4B+czgI9Dc98bY+S8x6eYxrvWX0RWVXFykZ5l19JQJOBUt9oYc8iPvICXxxui8rv5XFGlxtVrp1CWCUqv7sOtakMyie+Xjl5Pp03swufXzxm8F6OWJwAoP55l8uf7iVDJRCRnS4S/LnTTLHsrUCzst0lZtorqtNO1BDOvO/E3pb58FpB97Pwl+jJhKJ0lHaNv/Bc4MDkiUESXEjvEZt6qWJx9qHZSqocnUkLjxDh9yWR9UCkYbD1lCuHVnhfmLT1btXXofsk5WAbU+rSa2TRp1TtdNBLSCX2TjEtSlMhHPkf4sLI1VgmZj5usEFzwHRfegd9DnYpA06Oldj3TIGX/NXAJ3i6hfFxilVQE2Lv8KycyNS2EZW8PMKIxmCbM/m+iMAffW8L3Qh7fa6cEbJOR9x7xIKwLaotD5nJw/rchcxXMUxYRzWW2FC8DdlLeesrzXt5INUoZDwI1ucxX6sx6YBJDAR8kABKMYYHPqYC+JXGJ6BPohJIZrlBvqrMv26EjkYVySdKKWpfkvGS3e/t6xUH0ABYtUNElYUfR7SK3gh1WXQ51y5n44otBd+72I01fsg7KP/nLh2p/XFJYOHnTEHbT1IZO3v9qddTTeJi0njXhd/yLykLXkI3T5p5a5c3xOCACAa5JCdT573t86sUIRyUpk+mfszZyYaCgAGnJin0h/15DJFKWpHK0ef0LEn74W7SLOGdDurFj7sWaUjyoLcgudUSRtdV7i8J+n3N3IofoCN0rIuD4cZuc9o5YCID9Xk7fVpb3pCoAf83neNJy3Ck27nkFnw0aWo5k2RIiEwllhekWibw4Q1dJ4M9kW/e6pWbu4EK52H/zluv6ZJ1fbcEpaQjyM9/n/Qy+fh/dmM7dPUgE3rcvThi+r90gAox691pAqtiH3e7rjmVZ3MJTEeaJ40cOWo6u7IVm4fW52F1LQOAQtp6CqVe7ey8SCj/5cdIWHB4gDtSdDO+j3zkjdN2SBU6dcdNhLMCub5TDtDtLnKSUy0XrWyTabD681pZVYIr/JaQRv1MXJBYlnupJMcgsOU9Xw7D1cpFHvabU+UO55czJHJ4w6vM8656MGq4S9RgBBxaDoI2v0S4vUQ9hfso/AFmWCrqG30V9hvIJsErrAvKvxlxqYo8ur5OLd64B+nP7sW2kElNSWhUfl0AH8npDvEGtwJaQaSZrzVUdRI2YBS9buVzKSW7U0cwAt/M71SiHRv/s0RlJ0eePlksMKcp6/Mwo3nq/Xd1oPWKP7b8yuY8Txbn2iUgk+Sc3EPayp0HL2MyzDVI/WRG93xAwS8Y5mUtcIB4oe0yCz+9zyRyRi2V6lJQdfpnx6LIBimw5kKg/v4dEcf3s2qhP9n69u06U/hgL3mRhb7NtwZr58SWRarqrjsmmpuvneQw4IrYfWQggt8AweyuITbuyJ3wcQ7rf6jpZT02dch0e0yChOfcqI8ma36eWNpEsxsKI6ua5tn+Z+x/4PFh75rFYSGhP47TwhGjXUIPScNeXImJtu1HulO5XV2NzvU+Iw52PUXY4EbpXacAJnI/Q9ebr9g2PTutGCWiJvQPGeVmUIrl2eZH+NCCoiqZr8rAyBQal07PL4pqvJ2s1IeMyeJSNDjwezblIoeqQeN9TX6tIheV9HcFq7GDS2xv4KA4hsba/U4NnuFEJXofJAb66LNSjSubgNmfgG+NOCv629zZU7wFwOY4TBPqm2be/NxJCQdEydS/szhtz6rnPgrTWKqyMkcpQVxomrzgPbK+6VYFjdVm+g21Tetvr2vNReNDt8d65+YD1UdYvvh5++rm4w4t3ctsxqjiSdScYdUlhD9PmsjayIH9bQnblVg8iK/WwfDFuVcOEX2VG0sphibF2VIkpJJL7N48PS3a5PjMEXymoxaWJVp5w7FWq1HtlDsarxxj7ijT26IMNtbBSkRx/WfpvasWD2bdG4ToVOvbZyqtOUi6NknQoGrC66v2i2GJowSOZgcg3NqTWe4F3mIbRDLirDMvSib8vVC43kOc7eUTEA/Wzf1uqOv40L8rlaiFQ8rXoohROvKdPuYKO54nzsydHKR1v8jUSrN3zRWEwu/KC0TWEUnqDDHZus9oNTjVSJhUEqlMDU1441hdOsYLYKQa63uEC8tAiU33H8jh9TWbpeIZCaoK+6qEXRHYt4GvF0m6n8e20BGWvf5O/LK0/5C+U/K2HgH5i4Cku3nbq4QRXtotflIdGp2nJRc5dDMw/G49P8M+UD8R0/em5/tVUmgc3K8aRBwIXebxq8Khs64b4IsSIym0Ltjiivah6LI5V6m1+N+1ub2gPeY/wEj6sMlCtmkYU5j7J5P+ldgLVxT4xoA8KgZKfPpZ8dro7NxkuJHu70VUsoapYVsQ9/wo3l9ZiFJ9dgq6jOn9y9Y9iaXohfz+p3sFB9DsZCrm+Bxw4V5QQ/zf0boX4jK+g8Iwy2kbv2JmXhWz2IJNFaGr0/I31zIdH2dmsvyvlarKcIBTkjzKxn6y1fQgnDiDom2Ge00X+sN5eWc565HvUDMI8/2nNCDVxWBt8N3aFrsB8OyDVgWvvtwSOJV3uX+w5gkbXeCXPZq1K5Qnp4bOwK2oWSZ4927X4P/daehu+Ja3ftEqK6YOvRqjeKBT2Az6TusegZTey372IwQzUFsTYPw5wAC6mycnW7zxKkjPoTFeuT7vS1VPmuVB3GBAjCJfXm3yyk0dZKMqxyL7sVLo4djTGfg0uf4SykAWsuX4qNnBqxGWe/Ga71erHWm/sM6FpBc7Qu8GNZc7FFylZSmD1AXhunE2OGdMvufYMuJOggVFKEbg8C14cA2gF8DbZjyP4QlIqOlTix0llhu5GFka/VUy09TkBG1DQt8sY9HCckPu7tPTbC6UEQzMtEPPhlzE3WqadwEzaoTC5ABB1wbMZ8nORr2ekUcIUjMlAVK3beIIWKyTLMddqsB+MuhXTZAQG8P5XgbO3Pmg1NS65MXq1Y4+O6qcsYr7Q/PFWBUXGAerBEMBmp6dJqSAB8lqBPJi8oScGo1pvJhzk9NCqQ3F+rirYfcHzU8l0soBAol8J5dsFhODPcplC2S5ec/A7dkoTQ+2iIcL655Jl6UjZ7deu3M9D1J5KQlta2Zt/ZBfkhDRK7q4XxXgO/DPIsR7md7LQXciPBDSjAY6pxXMCOgbfTxK065gKBfTOaqyahXF49CMLIST/PAb0zE5CjAbmWO0/WV6NCc6USCWegPiy5wIlg5SEc1xvDLnsOVQ1qP4hXQPtmfaoTS/9Vj3hmGre1UQ1ov56VU5EnH7+hwnqLtmJfVUIsKZFlCNWMrH1TjtxWUEoW8xw4QUx/BxO1rZATbiKgcRG9X4CleFFtBirAT5klyR8ita8wlg3GUnGodPuGT/AMdmQQZZsVHv/Eqj7jjkvdt6mZqiLlX1k7vMC5SWHJr67awElcp84uLQb5dHlAb3b5XvZfP2kgi0Ll6iGFDa/qCuW4NKQ0z0gnH99ob7BpVYt6IozeBCHUegh1AYIvUQvYBdhQDqYrH1N4XJUFjlAHYPmUA/7YsOfbJdZtqFsVCcW9PpAtvBzZ33jSJRqb1UN/ItyGf3kODm/9xPwgBbMwYtGnE0Lz1s1OUHDBkItTkdgmu7EwSLz0KdRzyO6usl1QPFPw/qw9b2gx9fr4lu6qPrkZySsQH2L+7/+L52P3Qbg6YnEWIOb/WbwRB2f6EVpHLVfyI5OsDc49FbKA+Kmv6Cgz8EfLBeT/AgbGtp/G/3hsKSfC4OHit76gAu3zG2LM36olyedGXQh/lGHL9RlmIbWtvn2psy6nd49eNdYnJ07bZ4985SSbFgd5ZJ+WzCGFTIYjcrlZbZhDtOJW67+rpwwHBXhOHKqIYI7c7/+Q1+RCRaREkFEtK1OfvMZ8IzZ1c/rVOKJaPCb37mAfUA7TbzMYMeHbAfPS7dm+kbCUg+WG8ZogBqp4fBfdl8eR7Rg7l3QBL5huLj4aL3MiMxk9TMu5uShlyjlI218gT7ugvJQkBA2cZ0ufUP1pxDHFBDt2ctO5QVh0M+TktW19RDwQpTQvB1Q7vdyxmdFGrlnz0LTicmgrlOJtfO4v3JtYKghQ/ajZC3HvrHvwwvZkQP8YSRZInMZLPR2uTKQN5yEi0lVz0CS3dSPwxC0zuYI0L7A4jrkxLAXFEW8ISf5ivVbp0K21tqx00IxRjZo5YSxCe4YWneLJsWIb43ghgmEEkFB50cs6my1QlhitYzhc5Fko1nC+y1bD+c4Xj04fC1+vw4S9+dcWuN+XJIpHaVMrx85Oz5TR0QdMh8KtzDL06u04VfqnSqr+K69nOKYhLaWoacdsmKiSOgr4vSkOoHHnP7i6pGD9xzbqTR68cRpMjv/e61RON2lyDLIyTHaTTRg1Vbi7SnXKf3nRucaPz07EnEJSqy9YhScV2HGmOoBw/Y3aG7NHDA0T5Rfd4sjYJvcyytVqbiPJIHVfI4iSwH/5bo/ZGVNq3fNoVU6QxHOROfRNFYVgNt3IZKZcoWSWxFPGeQ1v7hDOhp/NCf/zKlgaEARefWXsK55EAOhAR68eMOarm0UfJNgkSKvwG9wdUKkHY+N1zBpDU4w8YWELCACCGekTolFxXlWgdeJes/2nQS/uLlpX6GLj2BmfyaQvWE42D4nI9m7E1fzRoogOYTlZUZVZlv5UMlkLhyBs45RPTHs6YHm/W+h+cyXGatS0+3406OFGbgERbcvovkcE+/R+Fcx4L1wU5ahoAwGbQrtoBPYuiy3yMzTQHZPyIp7xST/08eeZ+IvshKM/hpJdpUZtzioP9jPLpQp0uRQIavsxBRLVS4X6Jxwng6chvDO5jk+/1a1rOocU1h2JzjZY+hU3Jr2aJKcz7aiZ7Pnxg1vAiUnb8ib3+lclqdNs8TkOBJpCNVLGpU+yD4vzPFrbfofbNi04QbhBuLaVUyi+fDsckPPiVD39f3tIaAKY5Xxkh9wJ4QK+ZdDK148UJZO1EjWqXtRMpgR1IpR3ACIPuBs/262Y07wJtw4QlBndRrcoDye68Oy+nPfpeVFVpzfhCBCeHYOeCtXwh2AXZkcEBCjJWNKl9ZIghRxa6cQIfuN7HWtuZUzunbfMKXhW4bckrXVJxogwVnDaeiEoLVD8JHe5pJqFJyL6+tIEBcpDV25dFbazIuYR9wI2R8x5g4PfTC7zSgsHXaYeJi2AQI4I+ssd69n/8vgJ6wUIkwpj6sbQxTRPdKXgwvEXPCeR14Qyrsh7UyaXn/U2QsEv09XtEFRPWlECSjO5XnLKvkdeZskaV0tI6Wwx0GtsfLVeKADDDxrr2iIIoaUxNbrpcneXIKV3n+ewqvbYFKdwVE421droCF4gI+U0fpLIRXcRZ2vvX2A9C8w3Llsk9E7Yov/H8REw0LufSuI/WZP5ppbr6WLBXIkSRZdNtdwDYpt7bClx6ihStxvKT0rzEdFD7Wd3cltMoZ6OBEUd/fYIXvFTTqe5b+XzkkkPCYGfRXoGZ4njej4rj9C0n4k7EgJ33GLyDyU45nyLORoaICW6D8HGSVTkuA+HoLvuCt1TKIEPmbgvSraJDRT+1we4O29KtpEmS/upPFt6FbrcsLztQYc0cHr2lNmndNY5v/Qsg7guCfuSqFE7VB+7qUf69LfsPrxxSjdkn9zJl3zjRwviBs2cragxW07M/zo6yRa0LV4Ijr/J8p6Z4no2yITgdV9FKs+K/Pyw7RQilaESsoLiyOtiJ8cZhpFE4QLj7l3l8d1eTW2Fl8vJ8fVTOuH2FI6Jqko6Z3w2Y3AqFq5vqEyj0p/iDjnSi5Ddz/84bkXq1Jsp9fSWIWu3fIUzvJi4ORAFMy9F83munut/Lh4IbKit8LUwafshixXiJA/YgFFitki453nsSPA/iy7jOGvm/SE65GKfkDQZJlNweABjlQx5zCETNBin/GYup5+EJi+gziAJYV1NGOOlSGL0dCe9aPqROcjqEEEjTY8gLtd0JfdlsjZDPkAPdGi/zrxoJHk2T2vIMAUUUDPUQ9aIQisEciYdossvm5C5mIWCuOjVj369/RHMx23jbf0vwT/5VZmQLYD90pyrIgfEuxAcIbILFtiVVkhPPK4nDHWfFeW59AaeJsvXcX7SNnXmWY4OVEKunBZgzD/Xy+N1EIzogDOMl7nOYVDVcH4SFVFNTh8E7lJchQLspHIpY2YifGCsFt0/hErTLCMKe00jIMBXYhOBj+hjjc8zIe8N7acMH0hCg0Da0ii4jKVqRjNVSPwYjFia/ANRApoDwZKYtnEqPyHVfOvois9XA7wfD6QScMl5TC1qtkd5nt6xcML7JIdsYMfeEQvCVUg6Su62kUgMij9uzHHJMQ02nOXTR/SxOBQ8gPEErNcD16AMsavMTPkeUuGAl4dsU4MWXckXzwDAAw+oWmDpGABKIsGgHkh0vb4elrlzKRa9CS3Udr3G02Osut6SthrhF3AUH2SREWeArx4FVauLeDbVXGAIcQoU/mwqJlGseBSHaxgqrfJQExK7SqryEBrPPWblNw6brs7Kz/ZHgmkeCrNemTYoM3q4Jlh5eQQb4cJtEdzNCB5tSztl5v6cRCcBdfz/PH0meP8J+hoQ5qUmZMqC+MnOIWE2rEjBNTbBVRN9+kDFFrRdG62J33jxZYG0bkfol0vJtrEDCmwlN3zFHjFTsTlIALAJuiM2/SGCLOd77BOjxRNVBbVaKpX+pOTHT3VXOF+XY3qw57qHm7x6iNva8QXpdxP4Ydg21DavxsCZOEVDC+XrATZj6LrZw3BxHhs0clZhLKg20Yg1kIZ2D+KZ/3AHQQV/DbloSC25sRCEwvHa1XBK5RbN0i56VkHXb3AIz9Q1mpF1hRWLJ4Eu9KqBpyh75causTpQVK+spALS2bMXQkXEkukWa/7/Sjiyot04qOsp+W0LH7/FwBiHZl2N3/DQxncvJrGy+Frzn46ASQy4clXmEuf8H6mu2li1GtM46vYaKE7pyS+U3oVhqnuLtWdskB+pK4qr3r2ALOGXwCCJ9rvpoQOGCh50XfhhphH8sJtC9z5dXw+8DiDgJhuI6VGNnkB/idOUPw+Maq+mpY9gRh3O5TPYrLCqqwEJw+XFf4aLlcVrG1XOvSNbLk9P4VGKHVF6PB38Ls3uoILF6CEJ+nZXaSgPT2galQQPFl+17pPokrUeaA8Vv+tll3QFiRrxpFoagWTlYljSgHhJt/BYwylSnrUte/QJLG/m7C8F3Su5fVLFJCxL3zFKyKdVQ5n+eVyy2PwdTCzP91ryf5YH1jGebP/s9YWzSERFdSj4V+ejWYbQsXOOdvf3OuNMOODE+jAq3C0JOVedTYrVxWvOIQQW6ILjDktFNf/2+OSnT/KtEXKpC6ZsafufTlq+wLncgdZrLdWo6ONaxPbOnFEFhHIi/5DFN5pkMXIPA32obfPEznvl63SnEsPPkPKBTwJtw5OS3Aj//nGFxSq1z1+2e4TwmqnDNxm1N33yyzwGj6pKVwzEjf94uabrJ7q4oHbHveLmYuv3gQXSpqPVfXnW/8Z/+AZtlgcFPg444knmgOQi20BLExq7C4fnKj+erqWL1ItKWgF1uUNrPAOFxfNz9Q/RekkIg6JMKiK0M9KI9ylBDccnkHQAPChAp5I0K/uobjhNZW1Tu6Hw8EAi366aj4gqpw4vDzM7nJydjEHdLuE+Op2yxyaKr7/agPtv6nLAzQhB1FbnBaknPShNr31sJL1uERjwnM2uf7U3u8beV23PYQDJS9W0xhQGn4O8ZsAIbZqDx3fJVbVGFvpcRPH8d5W2wth+fjUyQvwTFIff1F8UvPR15cvx0mpiVIT+G9YkhLHIoFCA6h0r79D2vNfLZTnKs5Haf4ORcP32hICvlc45aDcxb2lM7rQ2E5IRe67/0Gdh84siDyK9pZy5ERhSOd7QuSMrrWRq6RBWuYIntIul9lNhmGcMS+AXzw+0X39kzYqh1hVzgMd42X060IV3zh9CLJgNkkgUIli6mjvYShaT4oCmh9QFfrCmcVKm5XIesw2FqRaJp1Wr5DRi2JnbXB1P7n5xuuQ8awI4yXOa7NR2MYSoO3JtXeHMXvZRclRr8ZqI+pca+u6S/nVaF6DS532utGf7Z8IQj3oOftot6sD0bSvCPh0DwkLoPczjZJfGgCL6McTwuKnOWcOl2wP6Av3ghSsuMzTb22fMdxngOPSTrHNkYYJumHfkpLFUvgC5z/5Kg0u+09BxJm0W5ooEAriSffp47B3kRVIgD/qo7bcWRItKVfTxRfhOMnqSnp9Vfye8/FhaCZZXLe8cYPv80wp4+lrGXZZKpv+PDLgY7Jjv2Q54Pqx2A+aopEf9pc3I1On3rL2Z2DWUesyVNYwLBn0qDMrXlmpZXJK9MKfQF6EflHVM4zWZdBrC14gIAjIuFeBFBMq6db8jeFI2a0XNBzjQgNZGU7cljy744iQ/FucOlFnQsLnfmauyf8c41FXe3WA9BLWfsaP5GH2S6jyZEFdHiaikMC7ul3r1qEyburj7irSbz1vUyy3A9EGqzkSj5yc0WdlD4s2FcHI55DVd2UvsXsDyMjrPrbLZviFhJ+XpnUC7oxMMbptob+0wsdAJl+sAi8kbzqHsv3RDDR59zmvojMi7UcPLv6JIs7WbDM29IZeGcdtheE21bOC8nR61fX7Fsgo5lDrkKQ+ktKy+LJWYjAoL45oo/ApeM+MAwN/CKLUfD9iJM6Ygr2GTVN4ncUdmL6fohGLGHV97dYeUm82YWE+QYuAcFZG8tHBlHLEpY/q6Lp6AL5Z8rB53yi75VeprIQIvDJRuMRbOVttFdiDh0vJYhpwGy5MZvHqxc3uVcNE0jL4b405M+DYSNoVBeRzuMnwC2/A273fsJBiJ6LCQXgAAA';
const INDIE_RAIN_DAY_PORTRAIT_DATA_URI = 'data:image/webp;base64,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';
const INDIE_RAIN_NIGHT_PORTRAIT_DATA_URI = 'data:image/webp;base64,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';

const MOUTH_SCALE = 480 / 280;
const MOUTH_X0 = 198;
const MOUTH_Y0 = 212;
const MOUTH_W = 90;
const MOUTH_H = 73;

const ONES_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_WORDS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberToSpeechWords(numStr) {
  const n = Number(numStr);
  if (!Number.isFinite(n) || n < 0 || n >= 1000) {
    return String(numStr).split('').map((d) => ONES_WORDS[Number(d)] || d).join(' ');
  }
  if (n < 20) return ONES_WORDS[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const r = n % 10;
    return r ? `${TENS_WORDS[t]} ${ONES_WORDS[r]}` : TENS_WORDS[t];
  }
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return rem ? `${ONES_WORDS[h]} hundred ${numberToSpeechWords(rem)}` : `${ONES_WORDS[h]} hundred`;
}

function wordToPhonemes(rawWord) {
  let w = String(rawWord || '').toLowerCase();
  const hasEndPause = /[.!?]$/.test(w);
  const hasCommaPause = /[,;:]$/.test(w);
  w = w.replace(/\d+/g, (n) => ` ${numberToSpeechWords(n)} `).replace(/[^a-z\s]/g, '').trim();
  const out = [];
  if (!w) {
    out.push({ open: 0.04, round: 0, ms: hasEndPause ? 440 : 220 });
    return out;
  }
  let i = 0;
  while (i < w.length) {
    const ch = w[i];
    if (ch === ' ') { i += 1; continue; }
    const pair = w.slice(i, i + 2);
    if (pair === 'oo' || pair === 'ou' || pair === 'ow' || pair === 'oh') {
      out.push({ open: 0.68, round: 0.90, ms: 132 });
      i += 2;
    } else if (pair === 'ai' || pair === 'ay' || pair === 'ae') {
      out.push({ open: 0.88, round: 0.0, ms: 132 });
      i += 2;
    } else if (pair === 'ee' || pair === 'ea' || pair === 'ie' || pair === 'ey') {
      out.push({ open: 0.54, round: 0.0, ms: 120 });
      i += 2;
    } else if (ch === 'o') {
      out.push({ open: 0.66, round: 0.86, ms: 126 });
      i += 1;
    } else if (ch === 'a') {
      out.push({ open: 0.90, round: 0.0, ms: 132 });
      i += 1;
    } else if (ch === 'u') {
      out.push({ open: 0.58, round: 0.45, ms: 120 });
      i += 1;
    } else if (ch === 'e' || ch === 'i' || ch === 'y') {
      out.push({ open: 0.50, round: 0.0, ms: 112 });
      i += 1;
    } else if (ch === 'm' || ch === 'b' || ch === 'p') {
      out.push({ open: 0.03, round: 0.04, ms: 68 });
      i += 1;
    } else if (ch === 'w') {
      out.push({ open: 0.34, round: 0.85, ms: 82 });
      i += 1;
    } else if (ch === 'f' || ch === 'v') {
      out.push({ open: 0.14, round: 0.0, ms: 68 });
      i += 1;
    } else {
      if (!out.length || out[out.length - 1].open > 0.30) {
        out.push({ open: 0.22, round: 0.08, ms: 64 });
      }
      i += 1;
    }
  }
  if (!out.length) out.push({ open: 0.38, round: 0.1, ms: 115 });
  if (hasEndPause) out.push({ open: 0.02, round: 0.0, ms: 440 });
  else if (hasCommaPause) out.push({ open: 0.04, round: 0.0, ms: 250 });
  return out;
}

function getAvatarPortraitSrc(variant) {
  if (variant === 'rain-night') return INDIE_RAIN_NIGHT_PORTRAIT_DATA_URI;
  if (variant === 'rain-day') return INDIE_RAIN_DAY_PORTRAIT_DATA_URI;
  if (variant === 'night' || variant === true) return INDIE_NIGHT_PORTRAIT_DATA_URI;
  return INDIE_PORTRAIT_DATA_URI;
}

const indieMouthEngine = {
  img: null,
  ready: false,
  currentVariant: null,
  baseData: null,
  restImgData: null,
  outImgData: null,
  loadCallbacks: [],
  warmup(variant = 'day') {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return;
    const target = typeof variant === 'boolean' ? (variant ? 'night' : 'day') : (variant || 'day');
    if (this.img && this.currentVariant === target) return;
    this.currentVariant = target;
    this.ready = false;
    if (!this.img) {
      this.img = new Image();
      this.img.onload = () => {
        try {
          const off = document.createElement('canvas');
          off.width = 480;
          off.height = 480;
          const octx = off.getContext('2d');
          octx.drawImage(this.img, 0, 0, 480, 480);
          this.restImgData = octx.getImageData(MOUTH_X0, MOUTH_Y0, MOUTH_W, MOUTH_H);
          this.baseData = new Uint8ClampedArray(this.restImgData.data);
          this.outImgData = octx.createImageData(MOUTH_W, MOUTH_H);
          this.ready = true;
          const cbs = this.loadCallbacks.splice(0);
          cbs.forEach((fn) => fn());
        } catch {}
      };
    }
    this.img.src = getAvatarPortraitSrc(target);
  },
  bindCanvas(canvas, openAmt = 0, roundAmt = 0, smileAmt = 0, variant = 'day') {
    if (!canvas) return;
    this.warmup(variant);
    const drawBase = () => {
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx || !this.img) return;
        ctx.drawImage(this.img, 0, 0, 480, 480);
        if (openAmt > 0.004 || smileAmt > 0.004) this.render(canvas, openAmt, roundAmt, smileAmt);
      } catch {}
    };
    if (this.ready) {
      drawBase();
    } else {
      this.loadCallbacks.push(drawBase);
    }
  },
  render(canvas, openAmt, roundAmt, smileAmt = 0) {
    if (!this.ready || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (openAmt <= 0.004 && smileAmt <= 0.004) {
      ctx.putImageData(this.restImgData, MOUTH_X0, MOUTH_Y0);
      return;
    }
    const base = this.baseData;
    const out = this.outImgData.data;
    const dropMax = openAmt * 4.7;
    const liftMax = openAmt * 0.50 * (1 - roundAmt * 0.45);
    const halfW = 19.6 * (1 - roundAmt * 0.28);
    const warpHw = 22.5 * (1 - roundAmt * 0.14);
    const teethVis = Math.max(0, Math.min(1, (openAmt - 0.14) * 1.35)) * (1 - roundAmt * 0.45);
    const tongueAmtMax = Math.max(0, Math.min(1, (openAmt - 0.22) * 1.4));
    const tHw = halfW * 0.72;
    const cx = 142.2;
    const openFeather = Math.min(1, openAmt * 6.0);
    const hasOpen = openAmt > 0.004;

    for (let px = 0; px < MOUTH_W; px++) {
      const x280 = (MOUTH_X0 + px) / MOUTH_SCALE;
      let u = (x280 - cx) / warpHw;
      if (u < -1) u = -1; else if (u > 1) u = 1;
      const wx = 0.5 * (1 + Math.cos(Math.PI * u));
      const wShape = Math.pow(wx, 0.85);
      let t = (x280 - 122.0) / 40.5;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const omt = 1 - t;
      const sy = omt * omt * 133.8 + 2 * omt * t * 140.2 + t * t * 135.4;
      const liftX = liftMax * wShape;
      const dropX = dropMax * wShape;
      const upperLim = sy - liftX;
      const lowerLim = sy + dropX;
      const gap = Math.max(1e-4, lowerLim - upperLim);
      const colPuck = roundAmt * openAmt * 2.8 * Math.sin(Math.PI * u) * (1 - u * u);
      const au = Math.abs(u);
      const smLobe = smileAmt > 0.004
        ? Math.exp(-Math.pow((au - 0.72) / 0.24, 2)) * Math.max(0, 1 - Math.pow(Math.max(0, (au - 0.65) / 0.35), 2))
        : 0;
      const cornerLift = smileAmt * 2.1 * smLobe;
      const cornerPull = smileAmt * 1.15 * smLobe * (u > 0 ? -1 : 1);
      const tu = Math.max(-1, Math.min(1, (x280 - cx) / tHw));
      const tMaskX = Math.abs(tu) < 1 ? Math.max(0, 1 - Math.abs(tu * tu * tu)) : 0;
      const cosTu = Math.cos(0.5 * Math.PI * tu);
      const teethBot = upperLim + (1.1 + 1.55 * teethVis) * cosTu;
      const toothGap = 1 - 0.08 * Math.pow(Math.cos(tu * Math.PI * 5.0), 8);
      const colTongueX = Math.exp(-Math.pow((x280 - cx) / (halfW * 0.45), 2));
      const upSpan = Math.max(1e-3, upperLim - (sy - 10.0));
      const dnSpan = Math.max(1e-3, (sy + 25.0) - lowerLim);

      for (let py = 0; py < MOUTH_H; py++) {
        const y280 = (MOUTH_Y0 + py) / MOUTH_SCALE;
        let srcY = sy;
        if (y280 <= upperLim) {
          let v = (y280 - (sy - 10.0)) / upSpan;
          if (v < 0) v = 0; else if (v > 1) v = 1;
          v = v * v * (3 - 2 * v);
          srcY = y280 + liftX * v;
        } else if (y280 >= lowerLim) {
          let v = ((sy + 25.0) - y280) / dnSpan;
          if (v < 0) v = 0; else if (v > 1) v = 1;
          v = v * v * (3 - 2 * v);
          srcY = y280 - dropX * v;
        }
        const dyFromSeam = (y280 - sy) / 6.5;
        let srcX = x280 + colPuck * Math.exp(-dyFromSeam * dyFromSeam);
        if (smLobe > 0.001) {
          const dySm = (y280 - (sy - 0.3)) / 6.2;
          const smileV = Math.exp(-dySm * dySm);
          srcY += cornerLift * smileV;
          srcX += cornerPull * smileV;
        }

        let sxf = srcX * MOUTH_SCALE - MOUTH_X0;
        let syf = srcY * MOUTH_SCALE - MOUTH_Y0;
        if (sxf < 0) sxf = 0; else if (sxf > MOUTH_W - 1.001) sxf = MOUTH_W - 1.001;
        if (syf < 0) syf = 0; else if (syf > MOUTH_H - 1.001) syf = MOUTH_H - 1.001;
        const xi = sxf | 0;
        const yi = syf | 0;
        const fx = sxf - xi;
        const fy = syf - yi;
        const i00 = (yi * MOUTH_W + xi) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + MOUTH_W * 4;
        const i11 = i01 + 4;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        let r = base[i00] * w00 + base[i10] * w10 + base[i01] * w01 + base[i11] * w11;
        let g = base[i00 + 1] * w00 + base[i10 + 1] * w10 + base[i01 + 1] * w01 + base[i11 + 1] * w11;
        let b = base[i00 + 2] * w00 + base[i10 + 2] * w10 + base[i01 + 2] * w01 + base[i11 + 2] * w11;

        if (hasOpen && wx > 0.005 && y280 > upperLim - 0.8 && y280 < lowerLim + 0.8) {
          const distMin = Math.min((y280 - upperLim) * MOUTH_SCALE, (lowerLim - y280) * MOUTH_SCALE);
          let ia = distMin / 1.15;
          if (ia > 0) {
            if (ia > 1) ia = 1;
            ia *= Math.min(1, wx * 2.4) * openFeather;
            if (ia > 0.005) {
              const vCav = Math.max(0, Math.min(1, (y280 - upperLim) / gap));
              let cr = 38 + 34 * vCav;
              let cg = 11 + 14 * vCav;
              let cb = 13 + 15 * vCav;
              if (tongueAmtMax > 0.01) {
                const tv = (vCav - 0.80) / 0.28;
                const ta = tongueAmtMax * colTongueX * Math.exp(-tv * tv);
                cr = cr * (1 - ta) + 148 * ta;
                cg = cg * (1 - ta) + 64 * ta;
                cb = cb * (1 - ta) + 62 * ta;
              }
              if (teethVis > 0.01 && tMaskX > 0.01) {
                const taTop = Math.max(0, Math.min(1, (y280 - (upperLim + 0.35)) * MOUTH_SCALE * 0.9));
                const taBot = Math.max(0, Math.min(1, (teethBot - y280) * MOUTH_SCALE * 0.9));
                const ta = taTop * taBot * tMaskX * teethVis;
                if (ta > 0.005) {
                  const vSh = Math.max(0.55, Math.min(1.0, 0.65 + 0.35 * ((y280 - upperLim) / 2.2)));
                  const shadeT = (0.72 + 0.28 * cosTu) * vSh * toothGap;
                  cr = cr * (1 - ta) + 228 * shadeT * ta;
                  cg = cg * (1 - ta) + 213 * shadeT * ta;
                  cb = cb * (1 - ta) + 204 * shadeT * ta;
                }
              }
              r = r * (1 - ia) + cr * ia;
              g = g * (1 - ia) + cg * ia;
              b = b * (1 - ia) + cb * ia;
            }
          }
        }
        const outIdx = (py * MOUTH_W + px) * 4;
        out[outIdx] = r;
        out[outIdx + 1] = g;
        out[outIdx + 2] = b;
        out[outIdx + 3] = 255;
      }
    }
    ctx.putImageData(this.outImgData, MOUTH_X0, MOUTH_Y0);
  },
};

export function renderAvatarSvg({ iconCode = 'partly-cloudy-day', tempText = '--°', condText = '', isNight = false, variant = null } = {}) {
  const weatherIcon = getWeatherIconSvg(iconCode, 34);
  const portraitSrc = getAvatarPortraitSrc(variant || (isNight ? 'night' : 'day'));

  return `
    <div class="avatar-svg" role="img" aria-label="Animated beach weathercaster avatar Indie">
      <div class="av-head">
        <img class="avatar-base-img" src="${portraitSrc}" alt="Indie weathercaster portrait" draggable="false"/>
        <canvas class="avatar-mouth-canvas" width="480" height="480"></canvas>
        <svg class="avatar-eyelids-svg" viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="avEyelid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#d79b77"/>
              <stop offset="100%" stop-color="#c38361"/>
            </linearGradient>
          </defs>
          <g class="av-eyelids">
            <path d="M114.5 92 Q124 86.5 133.5 92 Q124 97 114.5 92 Z" fill="url(#avEyelid)"/>
            <path d="M114.5 92 Q124 96.5 133.5 92" stroke="#2a160e" stroke-width="1.6" stroke-linecap="round" fill="none"/>
            <path d="M153.5 92 Q163 86.5 172.5 92 Q163 97 153.5 92 Z" fill="url(#avEyelid)"/>
            <path d="M153.5 92 Q163 96.5 172.5 92" stroke="#2a160e" stroke-width="1.6" stroke-linecap="round" fill="none"/>
          </g>
        </svg>
      </div>
      <svg class="avatar-card-svg" viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <g transform="translate(188, 10)">
          <rect x="0" y="0" width="82" height="52" rx="9" fill="rgba(14, 18, 26, 0.68)" stroke="rgba(246, 204, 123, 0.55)" stroke-width="1.2"/>
          <g transform="translate(6, 4) scale(0.84)">${weatherIcon}</g>
          <text x="41" y="25" fill="#f8fafc" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="600">${tempText}</text>
          <text x="41" y="44" text-anchor="middle" fill="#e5d7be" font-family="Inter, system-ui, sans-serif" font-size="7.8" font-weight="500">${String(condText || '').slice(0, 14)}</text>
        </g>
      </svg>
    </div>
  `;
}

export class WeatherAvatarController {
  constructor(opts) {
    this.stageEl = opts.stageEl;
    this.scriptEl = opts.scriptEl;
    this.statusPillEl = opts.statusPillEl;
    this.statusTextEl = opts.statusTextEl;
    this.btnToggleSpeak = opts.btnToggleSpeak;
    this.onAutoClose = typeof opts.onAutoClose === 'function' ? opts.onAutoClose : null;
    this.autoplayStorageKey = opts.autoplayStorageKey || 'tempest_avatar_autoplay';

    this.speaking = false;
    this.manualStop = false;
    this.scriptData = { displayWords: [], spokenWords: [], spokenText: '', wordBounds: [] };
    this.activeWordIdx = -1;
    this.autoCloseTimer = null;
    this.blinkTimer = null;
    this.rafId = null;
    this.lastRafMs = 0;
    this.curOpen = 0;
    this.curRound = 0;
    this.curSmile = 0;
    this.smileAtEnd = false;
    this.hadBoundary = false;
    this.lastBoundaryMs = 0;
    this.wordPhQueue = null;
    this.estTimeline = [];
    this.speechStartMs = 0;
    this.usingNativeTts = false;
    this.currentUtterance = null;
    this.autoPlayedOnce = false;
    this.hasPlayedOnce = false;
    this._startupWatchdog = null;
    this._gestureUnlockCleanup = null;

    indieMouthEngine.warmup();
    this._warmVoices();
    this._installGlobalNativeHooks();
    this._startBlinkLoop();
  }

  _warmVoices() {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.getVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', () => {
          window.speechSynthesis.getVoices();
        });
      }
    } catch {}
  }

  _waitForFemaleVoice(timeoutMs = 700) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve(null);
        return;
      }
      const existing = this._pickBestBrowserVoice();
      if (existing && (window.speechSynthesis.getVoices() || []).length > 0) {
        resolve(existing);
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearInterval(pollId);
        clearTimeout(timerId);
        resolve(this._pickBestBrowserVoice());
      };
      const pollId = setInterval(() => {
        if ((window.speechSynthesis.getVoices() || []).length > 0) finish();
      }, 45);
      const timerId = setTimeout(finish, timeoutMs);
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      }
    });
  }

  _readWindowPref() {
    try {
      const raw = typeof window !== 'undefined' ? window.name : '';
      if (raw && raw.startsWith('__tempest_prefs__:')) {
        const parsed = JSON.parse(raw.slice('__tempest_prefs__:'.length));
        if (parsed && typeof parsed[this.autoplayStorageKey] === 'string') {
          return parsed[this.autoplayStorageKey];
        }
      }
    } catch {}
    return null;
  }

  _writeWindowPref(val) {
    try {
      if (typeof window === 'undefined') return;
      let parsed = {};
      if (window.name && window.name.startsWith('__tempest_prefs__:')) {
        try {
          parsed = JSON.parse(window.name.slice('__tempest_prefs__:'.length)) || {};
        } catch {
          parsed = {};
        }
      }
      parsed[this.autoplayStorageKey] = val;
      window.name = '__tempest_prefs__:' + JSON.stringify(parsed);
    } catch {}
  }

  _readAutoPlayCookie() {
    if (typeof document === 'undefined') return null;
    try {
      const parts = (document.cookie || '').split(';');
      for (const part of parts) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        if (part.slice(0, idx).trim() === this.autoplayStorageKey) {
          return decodeURIComponent(part.slice(idx + 1).trim());
        }
      }
    } catch {}
    return null;
  }

  _writeAutoPlayCookie(enabled) {
    if (typeof document === 'undefined') return;
    try {
      const val = enabled ? 'true' : 'false';
      const expires = new Date(Date.now() + 365 * 86400000).toUTCString();
      const isHttps = typeof location !== 'undefined' && location.protocol === 'https:';
      const attrs = isHttps ? '; SameSite=None; Secure' : '; SameSite=Lax';
      document.cookie = `${this.autoplayStorageKey}=${encodeURIComponent(val)}; expires=${expires}; path=/${attrs}`;
    } catch {}
  }

  isAutoPlayEnabled() {
    try {
      const val = localStorage.getItem(this.autoplayStorageKey);
      if (val !== null) return val === 'true';
    } catch {}
    try {
      const sval = sessionStorage.getItem(this.autoplayStorageKey);
      if (sval !== null) return sval === 'true';
    } catch {}
    const cookieVal = this._readAutoPlayCookie();
    if (cookieVal !== null) return cookieVal === 'true';
    const winVal = this._readWindowPref();
    if (winVal !== null) return winVal === 'true';
    return true;
  }

  setAutoPlayEnabled(enabled) {
    const val = enabled ? 'true' : 'false';
    try {
      localStorage.setItem(this.autoplayStorageKey, val);
    } catch {}
    try {
      sessionStorage.setItem(this.autoplayStorageKey, val);
    } catch {}
    this._writeAutoPlayCookie(Boolean(enabled));
    this._writeWindowPref(val);
  }

  _installGlobalNativeHooks() {
    window.__onNativeTtsStart = () => {
      if (!this.usingNativeTts) return;
      this.hasPlayedOnce = true;
      this._clearStartupWatchdog();
      this._setSpeakingState(true);
    };
    window.__onNativeTtsRange = (start) => {
      if (!this.usingNativeTts) return;
      this._handleCharBoundary(start);
    };
    window.__onNativeTtsEnd = () => {
      if (!this.usingNativeTts) return;
      this.usingNativeTts = false;
      const shouldAutoClose = !this.manualStop;
      this._setSpeakingState(false);
      if (shouldAutoClose) this._scheduleAutoClose();
    };
  }

  _scheduleAutoClose() {
    this._clearAutoClose();
    if (!this.onAutoClose) return;
    this.autoCloseTimer = setTimeout(() => {
      this.autoCloseTimer = null;
      if (!this.speaking && !this.manualStop) {
        this.onAutoClose();
      }
    }, 1800);
  }

  _clearAutoClose() {
    if (this.autoCloseTimer) {
      clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
  }

  _startBlinkLoop() {
    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2800;
      this.blinkTimer = setTimeout(() => {
        const svg = this.stageEl?.querySelector('.avatar-svg');
        if (svg) {
          svg.classList.add('is-blinking');
          setTimeout(() => svg.classList.remove('is-blinking'), 160);
        }
        scheduleBlink();
      }, delay);
    };
    scheduleBlink();
  }

  _getCanvas() {
    return this.stageEl?.querySelector('.avatar-mouth-canvas') || null;
  }

  _buildEstimatedTimeline() {
    const words = this.scriptData.spokenWords || [];
    const items = [];
    let tMs = 0;
    for (let i = 0; i < words.length; i++) {
      const phs = wordToPhonemes(words[i]);
      for (const p of phs) {
        items.push({ wordIdx: i, open: p.open, round: p.round, startMs: tMs, endMs: tMs + p.ms });
        tMs += p.ms;
      }
      items.push({ wordIdx: i, open: 0.08, round: 0, startMs: tMs, endMs: tMs + 60 });
      tMs += 60;
    }
    this.estTimeline = items;
  }

  updateVisual({ text, iconCode, tempText, condText, isNight = false, variant = null }) {
    this.smileAtEnd = false;
    this.curSmile = 0;
    this.scriptData = buildSpeechScript(text);
    this._buildEstimatedTimeline();
    const resolvedVariant = variant || (isNight ? 'night' : 'day');
    if (this.stageEl) {
      this.stageEl.innerHTML = renderAvatarSvg({ iconCode, tempText, condText, isNight, variant: resolvedVariant });
      indieMouthEngine.bindCanvas(this._getCanvas(), this.curOpen, this.curRound, this.curSmile, resolvedVariant);
    }
    this._renderWords();
    this._setMouth(0, 0, 0);
  }

  _renderWords() {
    if (!this.scriptEl) return;
    if (!this.scriptData.displayWords.length) {
      this.scriptEl.textContent = 'Forecast briefing unavailable.';
      return;
    }
    this.scriptEl.innerHTML = this.scriptData.displayWords
      .map((w, i) => `<span class="av-word" data-widx="${i}">${this._escapeHtml(w)}</span>`)
      .join(' ');
    this.scriptEl.scrollTop = 0;
  }

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  _setMouth(openAmt, roundAmt, smileAmt = 0) {
    this.curOpen = openAmt;
    this.curRound = roundAmt;
    this.curSmile = smileAmt;
    indieMouthEngine.render(this._getCanvas(), openAmt, roundAmt, smileAmt);
  }

  _ensureMouthLoop() {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastRafMs = performance.now();
    const step = (now) => {
      const dtMs = Math.min(64, Math.max(4, now - this.lastRafMs));
      const dt = dtMs / 1000;
      this.lastRafMs = now;

      let targetOpen = 0;
      let targetRound = 0;
      const targetSmile = !this.speaking && this.smileAtEnd ? 1.0 : 0.0;

      if (this.speaking) {
        const boundaryFresh = this.hadBoundary && (now - this.lastBoundaryMs) <= 950;
        if (boundaryFresh && this.wordPhQueue) {
          this.wordPhQueue.elapsed += dtMs;
          while (
            this.wordPhQueue.idx < this.wordPhQueue.items.length - 1 &&
            this.wordPhQueue.elapsed >= this.wordPhQueue.items[this.wordPhQueue.idx].ms
          ) {
            this.wordPhQueue.elapsed -= this.wordPhQueue.items[this.wordPhQueue.idx].ms;
            this.wordPhQueue.idx += 1;
          }
          const ph = this.wordPhQueue.items[this.wordPhQueue.idx];
          if (ph && this.wordPhQueue.elapsed <= ph.ms + 180) {
            targetOpen = ph.open;
            targetRound = ph.round;
          } else {
            const holdT = (now - this.lastBoundaryMs) / 1000;
            targetOpen = 0.14 + 0.22 * (0.5 + 0.5 * Math.sin(holdT * 13.0));
            targetRound = 0.10;
          }
        } else if (this.estTimeline.length) {
          const elapsed = now - this.speechStartMs;
          const totalEnd = this.estTimeline[this.estTimeline.length - 1].endMs;
          if (elapsed <= totalEnd) {
            for (let i = 0; i < this.estTimeline.length; i++) {
              const ev = this.estTimeline[i];
              if (elapsed <= ev.endMs) {
                if (!this.hadBoundary) this._highlightWord(ev.wordIdx, false);
                targetOpen = ev.open;
                targetRound = ev.round;
                break;
              }
            }
          } else {
            // Continue natural conversational articulation if TTS speaks slower than estimated timeline
            const tSec = (now - this.speechStartMs) / 1000;
            const syl = 0.5 + 0.5 * Math.sin(tSec * 14.2 + 0.65 * Math.sin(tSec * 3.7));
            const phrase = 0.5 + 0.5 * Math.cos(tSec * 1.9);
            const gate = phrase < 0.08 ? 0.14 : 1.0;
            targetOpen = (0.10 + 0.54 * syl) * gate;
            targetRound = Math.max(0, 0.50 * Math.sin(tSec * 5.2 + 0.4));
          }
        }
      }

      const openSpeed = targetOpen > this.curOpen ? 26 : 19;
      const aOpen = 1 - Math.exp(-openSpeed * dt);
      const aRound = 1 - Math.exp(-16 * dt);
      const aSmile = 1 - Math.exp(-9 * dt);
      this.curOpen += (targetOpen - this.curOpen) * aOpen;
      this.curRound += (targetRound - this.curRound) * aRound;
      this.curSmile += (targetSmile - this.curSmile) * aSmile;

      indieMouthEngine.render(this._getCanvas(), this.curOpen, this.curRound, this.curSmile);

      if (!this.speaking && this.curOpen < 0.005 && Math.abs(targetSmile - this.curSmile) < 0.008) {
        this.curOpen = 0;
        this.curRound = 0;
        this.curSmile = targetSmile;
        indieMouthEngine.render(this._getCanvas(), 0, 0, this.curSmile);
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  _scrollToActiveWord(wordEl) {
    const box = this.scriptEl;
    if (!box || !wordEl) return;
    const viewH = box.clientHeight;
    if (!viewH || box.scrollHeight <= viewH + 2) return;
    const wordTop = wordEl.offsetTop;
    const wordBottom = wordTop + wordEl.offsetHeight;
    const viewTop = box.scrollTop;
    const pad = Math.min(48, viewH * 0.25);
    if (wordBottom > viewTop + viewH - pad || wordTop < viewTop + pad * 0.4) {
      const targetScroll = Math.max(0, wordTop - viewH * 0.35);
      if (typeof box.scrollTo === 'function') {
        box.scrollTo({ top: targetScroll, behavior: 'smooth' });
      } else {
        box.scrollTop = targetScroll;
      }
    }
  }

  _highlightWord(idx, queuePhonemes = true) {
    if (!this.scriptEl || idx === this.activeWordIdx) return;
    const prev = this.scriptEl.querySelector('.av-word.is-active');
    if (prev) prev.classList.remove('is-active');
    this.activeWordIdx = idx;
    if (idx >= 0) {
      const next = this.scriptEl.querySelector(`.av-word[data-widx="${idx}"]`);
      if (next) {
        next.classList.add('is-active');
        this._scrollToActiveWord(next);
      }
      if (queuePhonemes) {
        const spokenWord = (this.scriptData.spokenWords && this.scriptData.spokenWords[idx]) || this.scriptData.displayWords[idx] || '';
        this.wordPhQueue = { items: wordToPhonemes(spokenWord), idx: 0, elapsed: 0 };
      }
    }
  }

  _handleCharBoundary(charIndex) {
    const bounds = this.scriptData.wordBounds;
    if (!bounds.length) return;
    this.hadBoundary = true;
    this.lastBoundaryMs = performance.now();
    for (let i = 0; i < bounds.length; i++) {
      if (charIndex <= bounds[i].end) {
        this._highlightWord(bounds[i].wordIdx, true);
        return;
      }
    }
  }

  _clearStartupWatchdog() {
    if (this._startupWatchdog) {
      clearTimeout(this._startupWatchdog);
      this._startupWatchdog = null;
    }
  }

  _clearGestureUnlock() {
    if (typeof this._gestureUnlockCleanup === 'function') {
      this._gestureUnlockCleanup();
      this._gestureUnlockCleanup = null;
    }
  }

  _armGestureUnlock() {
    if (this._gestureUnlockCleanup) return;
    const onFirstGesture = (e) => {
      const target = e.target;
      if (target && typeof target.closest === 'function') {
        if (target.closest('#avatar-close, #avatar-autoplay-toggle, .avatar-autoplay-label, #avatar-autoplay-btn')) {
          this._clearGestureUnlock();
          return;
        }
        if (target.closest('#avatar-toggle-speak')) {
          // Let the Play Briefing button's own click handler call speak() once
          this._clearGestureUnlock();
          return;
        }
      }
      this._clearGestureUnlock();
      if (!this.speaking && this.stageEl?.offsetParent !== null) {
        this.speak();
      }
    };
    document.addEventListener('click', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
    this._gestureUnlockCleanup = () => {
      document.removeEventListener('click', onFirstGesture, true);
      document.removeEventListener('keydown', onFirstGesture, true);
    };
  }

  _setSpeakingState(isSpeaking, statusOverride = null) {
    this.speaking = isSpeaking;
    const svg = this.stageEl?.querySelector('.avatar-svg');
    if (svg) svg.classList.toggle('is-speaking', isSpeaking);
    if (this.statusPillEl) this.statusPillEl.classList.toggle('is-live', isSpeaking);
    if (this.statusTextEl) {
      this.statusTextEl.textContent =
        statusOverride || (isSpeaking ? 'ON AIR · INDIE LIVE' : 'READY · INDIE ON ALTA CT');
    }
    if (this.btnToggleSpeak) {
      this.btnToggleSpeak.textContent = isSpeaking
        ? 'Stop Briefing'
        : this.hasPlayedOnce
          ? 'Replay Briefing'
          : 'Play Briefing';
    }

    if (isSpeaking) {
      this.smileAtEnd = true;
      this.hadBoundary = false;
      this.lastBoundaryMs = performance.now();
      this.wordPhQueue = null;
      this.speechStartMs = performance.now();
      this._ensureMouthLoop();
    } else {
      this.wordPhQueue = null;
      this._highlightWord(-1, false);
      this._ensureMouthLoop();
    }
  }

  _pickBestBrowserVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const malePattern = /\b(male|david|mark|guy|daniel|alex|fred|aaron|arthur|ryan|andrew|brian|christopher|eric|steffan|george|james|richard|rishi|oliver|thomas|albert|bruce|ralph|iol|iom|tpd)\b/i;
    const isFemaleSafe = (v) => !malePattern.test(v.name || '');
    const isEnUs = (v) => /^en[-_]US(?:$|[-_])/i.test(v.lang || '');
    const isEn = (v) => /^en(?:$|[-_])/i.test(v.lang || '');

    const usFemalePrefs = [
      /\bmicrosoft aria\b/i,
      /\bmicrosoft jenny\b/i,
      /\bmicrosoft ava\b/i,
      /\bmicrosoft emma\b/i,
      /\bgoogle us english\b/i,
      /\bsamantha\b/i,
      /\bava\b/i,
      /\ballison\b/i,
      /\bvictoria\b/i,
      /\bzira\b/i,
      /\b(female|woman)\b/i,
    ];
    const enUsVoices = voices.filter((v) => isEnUs(v) && isFemaleSafe(v));
    for (const pat of usFemalePrefs) {
      const match = enUsVoices.find((v) => pat.test(v.name || ''));
      if (match) return match;
    }
    if (enUsVoices.length) {
      return enUsVoices.find((v) => v.default) || enUsVoices[0];
    }

    const enVoices = voices.filter((v) => isEn(v) && isFemaleSafe(v));
    const otherEnPrefs = [/\bkaren\b/i, /\bserena\b/i, /\btessa\b/i, /\bmoira\b/i, /\b(female|woman)\b/i];
    for (const pat of otherEnPrefs) {
      const match = enVoices.find((v) => pat.test(v.name || ''));
      if (match) return match;
    }
    return enVoices.find((v) => v.default) || enVoices[0] || null;
  }

  speak() {
    this.stop();
    if (this.scriptEl) this.scriptEl.scrollTop = 0;
    this.manualStop = false;
    this._clearAutoClose();
    this._clearGestureUnlock();
    const spoken = this.scriptData.spokenText;
    if (!spoken) return;

    // 1. Prefer Native Android TTS Bridge when inside Sony Bravia TV APK
    if (window.AndroidTTS && typeof window.AndroidTTS.isAvailable === 'function') {
      try {
        if (window.AndroidTTS.isAvailable()) {
          this.usingNativeTts = true;
          this.hasPlayedOnce = true;
          this._setSpeakingState(true);
          const ok = window.AndroidTTS.speak(spoken, 0.90, 0.94);
          if (ok) return;
          this.usingNativeTts = false;
        }
      } catch {}
    }

    // 2. Browser Web Speech API — speak synchronously when voices are already loaded so user gestures stay intact
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      if (this.statusTextEl) {
        this.statusTextEl.textContent = 'SPEECH UNAVAILABLE ON THIS DEVICE';
      }
      this._setSpeakingState(false);
      return;
    }

    const voicesNow = window.speechSynthesis.getVoices() || [];
    if (voicesNow.length > 0) {
      this._speakWithVoice(spoken, this._pickBestBrowserVoice());
      return;
    }

    this._waitForFemaleVoice(700).then((voice) => {
      if (this.manualStop) return;
      this._speakWithVoice(spoken, voice);
    });
  }

  _speakWithVoice(spoken, voice) {
    try {
      this._clearStartupWatchdog();
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(spoken);
      utt.rate = 0.90;
      utt.pitch = 0.94;
      if (voice) {
        utt.voice = voice;
        utt.lang = voice.lang || 'en-US';
      } else {
        utt.lang = 'en-US';
      }

      let started = false;
      const handleBlockedAutoplay = () => {
        if (started || this.manualStop) return;
        this._clearStartupWatchdog();
        try {
          window.speechSynthesis.cancel();
        } catch {}
        this.currentUtterance = null;
        this._setSpeakingState(false, 'AUTO-AUDIO BLOCKED · TAP TO PLAY');
        this._armGestureUnlock();
      };

      utt.onstart = () => {
        started = true;
        this.hasPlayedOnce = true;
        this._clearStartupWatchdog();
        this._clearGestureUnlock();
        this._setSpeakingState(true);
      };
      utt.onboundary = (e) => {
        if (typeof e.charIndex === 'number') this._handleCharBoundary(e.charIndex);
      };
      utt.onend = () => {
        this._clearStartupWatchdog();
        this.currentUtterance = null;
        const shouldAutoClose = !this.manualStop;
        this._setSpeakingState(false);
        if (shouldAutoClose) this._scheduleAutoClose();
      };
      utt.onerror = (e) => {
        this._clearStartupWatchdog();
        this.currentUtterance = null;
        if (e && e.error === 'not-allowed') {
          handleBlockedAutoplay();
          return;
        }
        this._setSpeakingState(false);
      };

      this.currentUtterance = utt;
      this._setSpeakingState(true);
      window.speechSynthesis.speak(utt);

      // Watchdog catches Safari & Chrome when autoplay policy silently ignores un-gestured speak()
      this._startupWatchdog = setTimeout(() => {
        this._startupWatchdog = null;
        if (started || this.manualStop || this.currentUtterance !== utt) return;
        const synthBusy = Boolean(window.speechSynthesis?.speaking || window.speechSynthesis?.pending);
        if (!synthBusy) {
          handleBlockedAutoplay();
        } else {
          this._startupWatchdog = setTimeout(() => {
            this._startupWatchdog = null;
            if (!started && !this.manualStop && this.currentUtterance === utt) {
              handleBlockedAutoplay();
            }
          }, 1200);
        }
      }, 550);
    } catch {
      this._clearStartupWatchdog();
      this._setSpeakingState(false);
    }
  }

  stop() {
    this.manualStop = true;
    this._clearAutoClose();
    this._clearStartupWatchdog();
    this._clearGestureUnlock();
    if (this.usingNativeTts && window.AndroidTTS && typeof window.AndroidTTS.stop === 'function') {
      try {
        window.AndroidTTS.stop();
      } catch {}
    }
    this.usingNativeTts = false;

    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.currentUtterance = null;
    this._setSpeakingState(false);
  }
}
