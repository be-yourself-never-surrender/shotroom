import type { AIProvidersConfig, FilmProject } from '../types/studio';
import { DEFAULT_PROVIDERS_CONFIG } from './aiProviders';

const DB_NAME = 'shotroom-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const ACTIVE_PROJECT_KEY = 'active-project';
const PROVIDERS_STORAGE_KEY = 'shotroom-providers-v1';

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

export async function saveProjectToDb(project: FilmProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(project, ACTIVE_PROJECT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export async function loadProjectFromDb(): Promise<FilmProject | null> {
  try {
    const db = await openDb();
    return await new Promise<FilmProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_PROJECT_KEY);
      req.onsuccess = () => resolve((req.result as FilmProject) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function loadProvidersConfig(): AIProvidersConfig {
  try {
    const raw = localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROVIDERS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AIProvidersConfig>;
    return {
      script: { ...DEFAULT_PROVIDERS_CONFIG.script, ...(parsed.script || {}) },
      image: { ...DEFAULT_PROVIDERS_CONFIG.image, ...(parsed.image || {}) },
      video: { ...DEFAULT_PROVIDERS_CONFIG.video, ...(parsed.video || {}) },
      voice: { ...DEFAULT_PROVIDERS_CONFIG.voice, ...(parsed.voice || {}) },
      sfx: { ...DEFAULT_PROVIDERS_CONFIG.sfx, ...(parsed.sfx || {}) },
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
  const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shotroom-film';
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${slug}.shotroom.json`);
}
