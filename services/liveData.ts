// liveData.ts — live weather and news from keyless sources only.
// No API key is needed for either source, and no key is ever sent.
// Both functions return null on ANY failure (no network, bad response,
// empty result) — callers must say the live data could not be fetched and
// must never invent weather or headlines to fill the gap.
//
// Weather: Open-Meteo geocoding + forecast APIs (free, no key, CORS-open).
// News: Google News RSS converted to JSON by rss2json (free tier, no key,
// CORS-open). Headlines only — never invent a story that is not in the feed.

export interface LiveWeather {
  place: string;
  temperatureC: number;
  windKph: number;
  condition: string;
  fetchedAt: string; // ISO timestamp, so the answer can say when it was fetched
}

export interface NewsItem {
  title: string;
  source: string;
  link: string;
  publishedAt: string;
}

export type LiveIntent =
  | { kind: 'weather'; place: string }
  | { kind: 'news' };

const WEATHER_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Foggy with rime',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Snow',
  75: 'Heavy snow',
  80: 'Slight rain showers',
  81: 'Rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Thunderstorm with heavy hail',
};

function conditionFor(code: number): string {
  return WEATHER_CODES[code] ?? 'Unknown conditions';
}

/** Spot a weather or news request in the user's words. Returns null when
 *  the message is not asking for live data. */
export function detectLiveIntent(text: string): LiveIntent | null {
  const lower = text.toLowerCase();
  if (/\b(news|headlines?)\b/.test(lower)) {
    return { kind: 'news' };
  }
  if (/\bweather\b/.test(lower)) {
    const placeMatch = text.match(
      /\bweather\b(?:\s+(?:in|at|for)\s+([A-Za-z][A-Za-z .,'-]*))?/i
    );
    const place = (placeMatch?.[1] ?? '').trim() || 'Flint, Michigan';
    return { kind: 'weather', place };
  }
  return null;
}

export async function fetchWeather(place: string): Promise<LiveWeather | null> {
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const hit = geo?.results?.[0];
    if (!hit || typeof hit.latitude !== 'number') return null;

    const fcRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,wind_speed_10m,weather_code&wind_speed_unit=kmh&timezone=auto`
    );
    if (!fcRes.ok) return null;
    const fc = await fcRes.json();
    const current = fc?.current;
    if (!current || typeof current.temperature_2m !== 'number') return null;

    return {
      place: [hit.name, hit.admin1, hit.country].filter(Boolean).join(', '),
      temperatureC: current.temperature_2m,
      windKph: current.wind_speed_10m ?? 0,
      condition: conditionFor(current.weather_code ?? -1),
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchNews(): Promise<NewsItem[] | null> {
  try {
    const rssUrl = encodeURIComponent(
      'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en'
    );
    const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status !== 'ok' || !Array.isArray(data.items)) return null;
    return data.items.slice(0, 5).map((item: any) => ({
      title: String(item.title ?? '').trim(),
      source: String(item.author ?? item.source ?? 'Google News').trim(),
      link: String(item.link ?? ''),
      publishedAt: String(item.pubDate ?? ''),
    })).filter((item: NewsItem) => item.title.length > 0);
  } catch {
    return null;
  }
}

/** Turn fetched live data into the context block handed to the model, with
 *  the fetch time stamped on it. When a fetch failed, the block says so
 *  plainly so the model answers honestly instead of inventing data. */
export function formatLiveContext(
  intent: LiveIntent,
  weather: LiveWeather | null,
  news: NewsItem[] | null
): string {
  if (intent.kind === 'weather') {
    if (!weather) {
      return `\n[LIVE DATA — weather requested for "${intent.place}" at ${new Date().toISOString()}: the live weather fetch failed. Say plainly that you could not fetch live weather right now. Do not invent a temperature or conditions.]`;
    }
    return `\n[LIVE DATA — weather for ${weather.place}, fetched ${weather.fetchedAt}: ${weather.condition}, ${weather.temperatureC}°C, wind ${weather.windKph} km/h. Answer from this data and say when it was fetched.]`;
  }
  if (!news || news.length === 0) {
    return `\n[LIVE DATA — news requested at ${new Date().toISOString()}: the live headlines fetch failed. Say plainly that you could not fetch live headlines right now. Do not invent headlines.]`;
  }
  const lines = news
    .map((item, i) => `${i + 1}. ${item.title} (${item.source})`)
    .join('\n');
  return `\n[LIVE DATA — top headlines, fetched ${new Date().toISOString()}:\n${lines}\nAnswer from these headlines only. Do not invent any story that is not listed here.]`;
}
