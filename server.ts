import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import type {
  DpemAddressEntry,
  ScheduleDay,
  SchedulesApiResponse,
  SlotStatus,
  SourceScheduleData,
} from './src/types/schedule.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUBQUEUES = [
  '1.1',
  '1.2',
  '2.1',
  '2.2',
  '3.1',
  '3.2',
  '4.1',
  '4.2',
  '5.1',
  '5.2',
  '6.1',
  '6.2',
];

const CACHE_TTL_MS = 5 * 60 * 1000;
const MK_CACHE_FILE = '/tmp/lumika_mk_cache.json';

let cachedMk: {ts: number; data: SourceScheduleData} | null = null;
let cachedTimeSeries: Array<{id: number; start: string; end: string}> | null = null;
let cachedDpem: {ts: number; data: SourceScheduleData; addresses: DpemAddressEntry[]} | null = null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getKyivDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getKyivTimeIso(date: Date): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(' ', 'T');
  return parts;
}

async function fetchWithTimeout(url: string, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/html, text/plain, */*',
        'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8',
        Referer: url.includes('dpem.mk.ua')
          ? 'https://info.dpem.mk.ua/'
          : 'https://off.energy.mk.ua/',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function createEmptyDayQueues(): Record<string, SlotStatus[]> {
  const map: Record<string, SlotStatus[]> = {};
  for (const q of SUBQUEUES) {
    map[q] = Array<SlotStatus>(48).fill('ON');
  }
  return map;
}

async function loadMkSchedule(): Promise<SourceScheduleData> {
  const now = Date.now();
  if (cachedMk && now - cachedMk.ts < CACHE_TTL_MS) {
    return cachedMk.data;
  }

  try {
    const activeRes = await fetchWithTimeout('https://off.energy.mk.ua/api/v2/schedule/active');
    if (!activeRes.ok) {
      throw new Error(`HTTP ${activeRes.status}`);
    }
    const activeJson = (await activeRes.json()) as Array<{
      id: number;
      from: string;
      to: string;
      series: Array<{
        time_series_id: number;
        outage_queue_id: number;
        updated_at?: string;
        type: string;
      }>;
    }>;

    await sleep(350);
    const queuesRes = await fetchWithTimeout('https://off.energy.mk.ua/api/outage-queue/by-type/3');
    const queuesJson = queuesRes.ok
      ? ((await queuesRes.json()) as Array<{
          id: number;
          name: string;
          enabled: number;
          updated_at?: string;
        }>)
      : [
          {id: 14, name: '1.1', enabled: 0},
          {id: 15, name: '1.2', enabled: 0},
          {id: 16, name: '2.1', enabled: 0},
          {id: 17, name: '2.2', enabled: 0},
          {id: 19, name: '3.1', enabled: 0},
          {id: 20, name: '3.2', enabled: 0},
          {id: 21, name: '4.1', enabled: 0},
          {id: 22, name: '4.2', enabled: 0},
          {id: 24, name: '5.1', enabled: 0},
          {id: 25, name: '5.2', enabled: 0},
          {id: 26, name: '6.1', enabled: 0},
          {id: 27, name: '6.2', enabled: 0},
        ];

    if (!cachedTimeSeries) {
      await sleep(350);
      const slotsRes = await fetchWithTimeout('https://off.energy.mk.ua/api/schedule/time-series');
      if (slotsRes.ok) {
        cachedTimeSeries = (await slotsRes.json()) as Array<{
          id: number;
          start: string;
          end: string;
        }>;
      }
    }
    const slotsJson =
      cachedTimeSeries ||
      Array.from({length: 48}, (_, i) => ({
        id: i + 1,
        start: `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 === 1 ? '30' : '00'}:00`,
        end: '',
      }));

    const queueIdToName = new Map<number, string>();
    const liveOutageQueues: Record<string, boolean> = {};
    for (const q of queuesJson) {
      const cleanName = String(q.name || '').trim();
      if (cleanName) {
        queueIdToName.set(q.id, cleanName);
        liveOutageQueues[cleanName] = q.enabled === 1;
      }
    }

    const slotIdToIndex = new Map<number, number>();
    for (const s of slotsJson) {
      const parts = String(s.start || '00:00:00').split(':');
      const hh = parseInt(parts[0] || '0', 10);
      const mm = parseInt(parts[1] || '0', 10);
      const idx = hh * 2 + (mm >= 30 ? 1 : 0);
      if (idx >= 0 && idx < 48) {
        slotIdToIndex.set(s.id, idx);
      }
    }

    const days: ScheduleDay[] = activeJson.map((dayItem) => {
      const fromDate = new Date(dayItem.from);
      const dateStr = Number.isNaN(fromDate.getTime())
        ? getKyivDateString(new Date())
        : getKyivDateString(fromDate);

      const queues = createEmptyDayQueues();
      let latestUpdate = '';

      for (const item of dayItem.series || []) {
        const qName = queueIdToName.get(item.outage_queue_id);
        const slotIdx = slotIdToIndex.get(item.time_series_id);
        if (!qName || slotIdx === undefined) continue;
        if (!queues[qName]) {
          queues[qName] = Array<SlotStatus>(48).fill('ON');
        }
        const t = String(item.type || '').toUpperCase();
        if (t === 'OFF' || t === 'SURE_OFF') {
          queues[qName][slotIdx] = 'OFF';
        } else if (t === 'PROBABLY_OFF') {
          queues[qName][slotIdx] = 'MAYBE';
        } else {
          queues[qName][slotIdx] = 'ON';
        }
        if (item.updated_at && item.updated_at > latestUpdate) {
          latestUpdate = item.updated_at;
        }
      }

      for (const qName of Object.keys(queues)) {
        const arr = queues[qName];
        if (!arr) continue;
        for (let i = 0; i < 48; i++) {
          if (arr[i] === 'MAYBE') {
            const prevOff = i > 0 && arr[i - 1] === 'OFF';
            const nextOff = i < 47 && arr[i + 1] === 'OFF';
            if (prevOff || nextOff) {
              arr[i] = 'SWITCHING';
            }
          }
        }
      }

      return {
        date: dateStr,
        savedAt: latestUpdate || new Date().toISOString(),
        queues,
      };
    });

    days.sort((a, b) => a.date.localeCompare(b.date));

    const data: SourceScheduleData = {
      source: 'mk',
      title: 'АТ «Миколаївобленерго»',
      regionLabel: 'Миколаївська область',
      url: 'https://off.energy.mk.ua/',
      fetchedAt: new Date().toISOString(),
      liveOutageQueues,
      days,
    };

    cachedMk = {ts: now, data};
    try {
      fs.writeFileSync(MK_CACHE_FILE, JSON.stringify(data));
    } catch {
      // ignore tmp write errors
    }
    return data;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Помилка завантаження';
    if (cachedMk) {
      return {...cachedMk.data, isStale: true, error: msg};
    }
    try {
      if (fs.existsSync(MK_CACHE_FILE)) {
        const diskData = JSON.parse(fs.readFileSync(MK_CACHE_FILE, 'utf-8')) as SourceScheduleData;
        cachedMk = {ts: now - CACHE_TTL_MS + 30000, data: diskData};
        return {...diskData, isStale: true, error: msg};
      }
    } catch {
      // ignore disk fallback errors
    }
    return {
      source: 'mk',
      title: 'АТ «Миколаївобленерго»',
      regionLabel: 'Миколаївська область',
      url: 'https://off.energy.mk.ua/',
      fetchedAt: new Date().toISOString(),
      error: msg,
      days: [],
    };
  }
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDpemAddresses(html: string): DpemAddressEntry[] {
  const entries: DpemAddressEntry[] = [];
  for (let i = 0; i < 12; i++) {
    const queue = SUBQUEUES[i];
    const marker = `id="cherga-${i + 1}"`;
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) continue;
    const nextIdx = i < 11 ? html.indexOf(`id="cherga-${i + 2}"`, startIdx) : html.indexOf('footer', startIdx);
    const chunk = html.slice(startIdx, nextIdx > startIdx ? nextIdx : startIdx + 12000);
    const tableMatch = chunk.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
    if (!tableMatch || !tableMatch[1]) continue;
    const rows = tableMatch[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (const row of rows.slice(2)) {
      const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
      if (cells.length >= 5 && queue) {
        entries.push({
          queue,
          city: stripHtml(cells[0] ?? ''),
          substation: stripHtml(cells[1] ?? ''),
          streets: stripHtml(cells[4] ?? ''),
        });
      }
    }
  }
  return entries;
}

function extractDpemRecordsArray(html: string): Array<{date: string; saved_at?: string; data: string[]}> {
  let searchFrom = 0;
  let bestRecords: Array<{date: string; saved_at?: string; data: string[]}> = [];

  while (true) {
    const idx = html.indexOf('records =', searchFrom);
    if (idx === -1) break;
    const startBracket = html.indexOf('[', idx);
    if (startBracket === -1) break;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let endBracket = -1;

    for (let i = startBracket; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) {
            endBracket = i;
            break;
          }
        }
      }
    }

    if (endBracket !== -1) {
      try {
        const parsed = JSON.parse(html.slice(startBracket, endBracket + 1)) as Array<{
          date: string;
          saved_at?: string;
          data: string[];
        }>;
        if (Array.isArray(parsed) && parsed.length > bestRecords.length) {
          bestRecords = parsed;
        }
      } catch {
        // continue scanning
      }
      searchFrom = endBracket + 1;
    } else {
      break;
    }
  }
  return bestRecords;
}

function mapDpemCode(val: string): SlotStatus {
  if (val === '2') return 'OFF';
  if (val === '1' || val === '3') return 'SWITCHING';
  if (val === '4') return 'MAYBE';
  return 'ON';
}

async function loadDpemSchedule(): Promise<{data: SourceScheduleData; addresses: DpemAddressEntry[]}> {
  const now = Date.now();
  if (cachedDpem && now - cachedDpem.ts < CACHE_TTL_MS) {
    return {data: cachedDpem.data, addresses: cachedDpem.addresses};
  }

  try {
    const res = await fetchWithTimeout('https://info.dpem.mk.ua/off_graf.html');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const html = await res.text();
    const rawRecords = extractDpemRecordsArray(html);
    const addresses = parseDpemAddresses(html);

    const days: ScheduleDay[] = rawRecords.map((rec) => {
      const queues = createEmptyDayQueues();
      const rawData = rec.data || [];
      for (let qIdx = 0; qIdx < SUBQUEUES.length; qIdx++) {
        const qName = SUBQUEUES[qIdx];
        const slots: SlotStatus[] = [];
        for (let slotIdx = 0; slotIdx < 48; slotIdx++) {
          const cellVal = String(rawData[qIdx * 48 + slotIdx] ?? '0');
          slots.push(mapDpemCode(cellVal));
        }
        queues[qName] = slots;
      }
      return {
        date: rec.date,
        savedAt: rec.saved_at || new Date().toISOString(),
        queues,
      };
    });

    days.sort((a, b) => a.date.localeCompare(b.date));
    const recentDays = days.slice(-7);

    const data: SourceScheduleData = {
      source: 'dpem',
      title: 'ДПЕМ ПрАТ «Атомсервіс»',
      regionLabel: 'м. Південноукраїнськ (ДПЕМ)',
      url: 'https://info.dpem.mk.ua/off_graf.html',
      fetchedAt: new Date().toISOString(),
      days: recentDays,
    };

    cachedDpem = {ts: now, data, addresses};
    return {data, addresses};
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Помилка завантаження';
    if (cachedDpem) {
      return {
        data: {...cachedDpem.data, isStale: true, error: msg},
        addresses: cachedDpem.addresses,
      };
    }
    return {
      data: {
        source: 'dpem',
        title: 'ДПЕМ ПрАТ «Атомсервіс»',
        regionLabel: 'м. Південноукраїнськ (ДПЕМ)',
        url: 'https://info.dpem.mk.ua/off_graf.html',
        fetchedAt: new Date().toISOString(),
        error: msg,
        days: [],
      },
      addresses: [],
    };
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.get('/api/schedules', async (req, res) => {
    if (req.query.refresh === '1') {
      cachedMk = null;
      cachedDpem = null;
    }
    const [mk, dpemResult] = await Promise.all([loadMkSchedule(), loadDpemSchedule()]);
    const now = new Date();
    const payload: SchedulesApiResponse = {
      kyivNowIso: getKyivTimeIso(now),
      kyivDate: getKyivDateString(now),
      sources: {
        mk,
        dpem: dpemResult.data,
      },
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });

  app.get('/api/dpem/search', async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const {addresses} = await loadDpemSchedule();
    if (!q) {
      res.json(addresses.slice(0, 25));
      return;
    }
    const filtered = addresses.filter(
      (entry) =>
        entry.streets.toLowerCase().includes(q) ||
        entry.substation.toLowerCase().includes(q) ||
        entry.queue.includes(q),
    );
    res.json(filtered.slice(0, 30));
  });

  app.get('/api/mk/addr/filii', async (_req, res) => {
    try {
      const r = await fetchWithTimeout('https://off.energy.mk.ua/api/addr/filii');
      if (!r.ok) {
        res.status(503).json({error: 'CLOUDFLARE_PROTECTED'});
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch (err) {
      res.status(502).json({error: err instanceof Error ? err.message : 'Upstream error'});
    }
  });

  app.get('/api/mk/addr/filii/:id/ns', async (req, res) => {
    try {
      const id = encodeURIComponent(req.params.id);
      const r = await fetchWithTimeout(`https://off.energy.mk.ua/api/addr/filii/${id}/ns`);
      if (!r.ok) {
        res.status(503).json({error: 'CLOUDFLARE_PROTECTED'});
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch (err) {
      res.status(502).json({error: err instanceof Error ? err.message : 'Upstream error'});
    }
  });

  app.get('/api/mk/addr/ns/:id/street', async (req, res) => {
    try {
      const id = encodeURIComponent(req.params.id);
      const r = await fetchWithTimeout(`https://off.energy.mk.ua/api/addr/ns/${id}/street`);
      if (!r.ok) {
        res.status(503).json({error: 'CLOUDFLARE_PROTECTED'});
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch (err) {
      res.status(502).json({error: err instanceof Error ? err.message : 'Upstream error'});
    }
  });

  app.get('/api/mk/addr/street/:id/dom', async (req, res) => {
    try {
      const id = encodeURIComponent(req.params.id);
      const r = await fetchWithTimeout(`https://off.energy.mk.ua/api/addr/street/${id}/dom`);
      if (!r.ok) {
        res.status(503).json({error: 'CLOUDFLARE_PROTECTED'});
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch (err) {
      res.status(502).json({error: err instanceof Error ? err.message : 'Upstream error'});
    }
  });

  app.get('/api/mk/addr/dom/:id/queue', async (req, res) => {
    try {
      const id = encodeURIComponent(req.params.id);
      const r = await fetchWithTimeout(`https://off.energy.mk.ua/api/addr/dom/${id}/outage-queue`);
      if (!r.ok) {
        res.status(503).json({error: 'CLOUDFLARE_PROTECTED'});
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch (err) {
      res.status(502).json({error: err instanceof Error ? err.message : 'Upstream error'});
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumika server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
