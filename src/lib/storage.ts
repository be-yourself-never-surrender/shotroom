import type { AIProvidersConfig, AspectRatio, FilmProject } from '../types/studio';
import { DEFAULT_PROVIDERS_CONFIG, getDefaultGatewayBaseUrl } from './aiProviders';

const DB_NAME = 'shotroom-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const LEGACY_ACTIVE_KEY = 'active-project';
const ACTIVE_ID_KEY = 'active-project-id-v2';
const INDEX_KEY = 'project-library-index-v2';
const PROVIDERS_STORAGE_KEY = 'shotroom-providers-v1';

export interface ProjectSummary {
  id: string;
  title: string;
  genre: string;
  aspectRatio: AspectRatio;
  shotCount: number;
  totalDuration: number;
  thumbnailUrl?: string;
  updatedAt: string;
}

function projectRecordKey(id: string): string {
  return `proj::${id}`;
}

function toSummary(project: FilmProject): ProjectSummary {
  const totalDuration = project.shots.reduce((sum, s) => sum + (s.duration || 0), 0);
  return {
    id: project.id,
    title: project.title || 'UNTITLED FILM',
    genre: project.genre || 'Film',
    aspectRatio: project.bible?.look?.aspectRatio || '16:9',
    shotCount: project.shots?.length || 0,
    totalDuration: Math.round(totalDuration * 10) / 10,
    thumbnailUrl: project.shots?.[0]?.mediaUrl,
    updatedAt: project.updatedAt || new Date().toISOString(),
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function dbPut(entries: [string, unknown][]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [key, val] of entries) {
        store.put(val, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota / private mode failures
  }
}

async function dbDelete(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage failures
  }
}

export async function listProjectLibrary(): Promise<ProjectSummary[]> {
  const list = await dbGet<ProjectSummary[]>(INDEX_KEY);
  if (Array.isArray(list) && list.length > 0) {
    return list
      .filter((item) => !item.id.startsWith('proj-station-nine'))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }
  return [];
}

export async function saveProjectToDb(project: FilmProject): Promise<ProjectSummary[]> {
  const existing = (await dbGet<ProjectSummary[]>(INDEX_KEY)) || [];
  const nextSummary = toSummary(project);
  const filtered = existing.filter((item) => item.id !== project.id);
  const nextIndex = [nextSummary, ...filtered].slice(0, 30);

  await dbPut([
    [projectRecordKey(project.id), project],
    [LEGACY_ACTIVE_KEY, project],
    [ACTIVE_ID_KEY, project.id],
    [INDEX_KEY, nextIndex],
  ]);

  return nextIndex;
}

export async function loadProjectFromDb(): Promise<FilmProject | null> {
  const activeId = await dbGet<string>(ACTIVE_ID_KEY);
  if (activeId && !activeId.startsWith('proj-station-nine')) {
    const byId = await dbGet<FilmProject>(projectRecordKey(activeId));
    if (byId && byId.bible) return byId;
  }
  const legacy = await dbGet<FilmProject>(LEGACY_ACTIVE_KEY);
  if (legacy && legacy.bible && !legacy.id?.startsWith('proj-station-nine')) {
    await saveProjectToDb(legacy);
    return legacy;
  }
  return null;
}

export async function loadProjectById(id: string): Promise<FilmProject | null> {
  const proj = await dbGet<FilmProject>(projectRecordKey(id));
  if (proj && proj.bible) {
    await dbPut([
      [ACTIVE_ID_KEY, proj.id],
      [LEGACY_ACTIVE_KEY, proj],
    ]);
    return proj;
  }
  return null;
}

export async function deleteProjectFromLibrary(id: string): Promise<ProjectSummary[]> {
  const existing = (await dbGet<ProjectSummary[]>(INDEX_KEY)) || [];
  const nextIndex = existing.filter((item) => item.id !== id);
  await dbDelete(projectRecordKey(id));
  await dbPut([[INDEX_KEY, nextIndex]]);
  return nextIndex;
}

function migrateStaleGatewayUrl(url?: string): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  // Migrate deprecated placeholder api.9router.com (returns 404 HTML) to the active gateway base URL
  if (/^https?:\/\/api\.9router\.com(\/|$)/i.test(clean)) {
    const replacement = getDefaultGatewayBaseUrl().replace(/\/v1\/?$/, '');
    return clean.replace(/^https?:\/\/api\.9router\.com/i, replacement);
  }
  return clean;
}

export function loadProvidersConfig(): AIProvidersConfig {
  try {
    const raw = localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROVIDERS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AIProvidersConfig>;
    const merge = <K extends keyof AIProvidersConfig>(k: K): AIProvidersConfig[K] => {
      const merged = { ...DEFAULT_PROVIDERS_CONFIG[k], ...(parsed[k] || {}) };
      if (merged.baseUrl) {
        merged.baseUrl = migrateStaleGatewayUrl(merged.baseUrl);
      }
      if (
        k === 'video' &&
        merged.provider === 'custom' &&
        merged.baseUrl?.includes('9router') &&
        merged.model === 'kling-v2-master'
      ) {
        merged.model = 'veoaifree-web/veo';
      }
      if (
        k === 'voice' &&
        merged.provider === 'custom' &&
        merged.baseUrl?.includes('9router') &&
        (!merged.model.includes('/') || merged.model === 'gpt-4o-mini-tts')
      ) {
        // 9router requires "provider/voice" on /v1/audio/speech; edge-tts is built-in free Neural TTS!
        merged.model = 'edge-tts/en-US-AriaNeural';
      }
      if (
        k === 'sfx' &&
        merged.provider === 'custom' &&
        merged.baseUrl?.includes('9router')
      ) {
        // 9router does not expose /v1/audio/sound-effects (404); use built-in procedural cinema foley engine
        merged.provider = 'demo';
        merged.model = 'procedural-foley-v1';
        merged.baseUrl = '';
      }
      if (
        (k === 'voice' && merged.provider === 'elevenlabs') ||
        (k === 'sfx' && merged.provider === 'elevenlabs-sfx')
      ) {
        // Clear stale 9router or duplicate ElevenLabs baseUrl so native xi-api-key routes always execute
        if (merged.baseUrl && /(9router|elevenlabs\.io)/i.test(merged.baseUrl)) {
          merged.baseUrl = '';
        }
      }
      return merged;
    };
    return {
      script: merge('script'),
      image: merge('image'),
      video: merge('video'),
      voice: merge('voice'),
      sfx: merge('sfx'),
    };
  } catch {
    return DEFAULT_PROVIDERS_CONFIG;
  }
}

export function saveProvidersConfig(config: AIProvidersConfig): void {
  try {
    localStorage.setItem(PROVIDERS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage failures
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportProjectJson(project: FilmProject): void {
  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'shotroom-film';
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${slug}.shotroom.json`);
}
