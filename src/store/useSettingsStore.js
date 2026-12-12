import { create } from 'zustand';
import {
  estimateStorage,
  getSetting,
  isPersistentStorage,
  requestPersistentStorage,
  setSetting,
} from '../data/localDb';
import { wallpaperApi } from '../api/wallpaperApi';
import { DEFAULT_WORKSPACE_FX_MODE, WORKSPACE_FX_MODE_VALUES } from '../config/workspaceFxModes';

const DEFAULT_BG = null;
const DESKTOP_AMBIENCES = ['aurora', 'grid', 'warm', 'pure'];

function preferredTheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function legacyValue(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function persistSetting(key, value) {
  try {
    await setSetting(key, value);
  } catch (error) {
    console.error(`Failed to persist setting: ${key}`, error);
  }
}

export const useSettingsStore = create((set, get) => ({
  bg: DEFAULT_BG,
  username: 'Creator',
  theme: preferredTheme(),
  ambience: 'aurora',
  activeSection: 'widgets',
  isEditMode: false,
  initialized: false,
  wallpaperAssetId: null,
  storagePersisted: false,
  storageEstimate: null,
  workspaceFxEnabled: false,
  workspaceFxMode: DEFAULT_WORKSPACE_FX_MODE,
  editorGlowCaretEnabled: true,
  editorCaretGlowIntensity: 1,

  initializeSettings: async () => {
    if (get().initialized) return;

    const [
      storedBg,
      storedUser,
      storedTheme,
      storedAmbience,
      storedSection,
      storedWallpaperKind,
      storedWallpaperAssetId,
      persistentRequested,
      storedWorkspaceFxMode,
      storedEditorGlowCaretEnabled,
      storedEditorCaretGlowIntensity,
    ] = await Promise.all([
      getSetting('bg'),
      getSetting('username'),
      getSetting('desktopTheme'),
      getSetting('desktopAmbience'),
      getSetting('activeSection'),
      getSetting('wallpaperKind'),
      getSetting('wallpaperAssetId'),
      getSetting('persistentStorageRequested', false),
      getSetting('workspaceFxMode', DEFAULT_WORKSPACE_FX_MODE),
      getSetting('editorGlowCaretEnabled', true),
      getSetting('editorCaretGlowIntensity', 1),
    ]);

    const wasDefaultWallpaper = !storedWallpaperKind && storedBg === '/wallpapers/alpine.svg';
    let bg = storedWallpaperKind === 'ambience' || wasDefaultWallpaper
      ? DEFAULT_BG
      : storedBg || legacyValue('glass_bg') || DEFAULT_BG;
    const username = storedUser || legacyValue('glass_user') || 'Creator';
    const activeSection = storedSection || legacyValue('glass_section') || 'widgets';
    let wallpaperAssetId = storedWallpaperAssetId || null;

    if (storedWallpaperKind === 'asset' && wallpaperAssetId) {
      const assetUrl = await wallpaperApi.getObjectUrl(wallpaperAssetId);
      if (assetUrl) bg = assetUrl;
      else wallpaperAssetId = null;
    }

    if (!storedBg && bg && storedWallpaperKind !== 'asset') await persistSetting('bg', bg);
    if (!storedUser) await persistSetting('username', username);
    if (!storedSection) await persistSetting('activeSection', activeSection);

    let storagePersisted = await isPersistentStorage();
    if (!persistentRequested && !storagePersisted) {
      storagePersisted = await requestPersistentStorage();
      await persistSetting('persistentStorageRequested', true);
      await persistSetting('persistentStorageGranted', storagePersisted);
    }

    const storageEstimate = await estimateStorage();
    const workspaceFxMode = WORKSPACE_FX_MODE_VALUES.has(storedWorkspaceFxMode)
      ? storedWorkspaceFxMode
      : DEFAULT_WORKSPACE_FX_MODE;
    const editorCaretGlowIntensity = Math.min(
      1.8,
      Math.max(0.35, Number(storedEditorCaretGlowIntensity) || 1),
    );

    set({
      bg,
      username,
      theme: storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : preferredTheme(),
      ambience: DESKTOP_AMBIENCES.includes(storedAmbience) ? storedAmbience : 'aurora',
      activeSection,
      wallpaperAssetId,
      storagePersisted,
      storageEstimate,
      workspaceFxEnabled: false,
      workspaceFxMode,
      editorGlowCaretEnabled: storedEditorGlowCaretEnabled !== false,
      editorCaretGlowIntensity,
      initialized: true,
    });
  },

  setBg: (bg) => {
    set({ bg, wallpaperAssetId: null });
    persistSetting('bg', bg);
    persistSetting('wallpaperKind', 'url');
    persistSetting('wallpaperAssetId', null);
  },

  setWallpaperAsset: (assetId, objectUrl) => {
    set({ bg: objectUrl, wallpaperAssetId: assetId });
    persistSetting('bg', null);
    persistSetting('wallpaperKind', 'asset');
    persistSetting('wallpaperAssetId', assetId);
  },

  setTheme: (theme) => {
    set({ theme });
    persistSetting('desktopTheme', theme);
  },

  setAmbience: (ambience) => {
    if (!DESKTOP_AMBIENCES.includes(ambience)) return;
    set({ ambience, bg: null, wallpaperAssetId: null });
    persistSetting('desktopAmbience', ambience);
    persistSetting('bg', null);
    persistSetting('wallpaperKind', 'ambience');
    persistSetting('wallpaperAssetId', null);
  },

  setUsername: (username) => {
    set({ username });
    persistSetting('username', username);
  },

  toggleSection: () => {
    const activeSection = get().activeSection === 'widgets' ? 'work' : 'widgets';
    set({ activeSection });
    persistSetting('activeSection', activeSection);
  },

  setSection: (activeSection) => {
    set({ activeSection });
    persistSetting('activeSection', activeSection);
  },

  setWorkspaceFxEnabled: (workspaceFxEnabled) => {
    set({ workspaceFxEnabled });
  },

  setWorkspaceFxMode: (workspaceFxMode) => {
    if (!WORKSPACE_FX_MODE_VALUES.has(workspaceFxMode)) return;
    set({ workspaceFxMode });
    persistSetting('workspaceFxMode', workspaceFxMode);
  },

  setEditorGlowCaretEnabled: (editorGlowCaretEnabled) => {
    set({ editorGlowCaretEnabled });
    persistSetting('editorGlowCaretEnabled', editorGlowCaretEnabled);
  },

  setEditorCaretGlowIntensity: (editorCaretGlowIntensity) => {
    const nextValue = Math.min(1.8, Math.max(0.35, Number(editorCaretGlowIntensity) || 1));
    set({ editorCaretGlowIntensity: nextValue });
    persistSetting('editorCaretGlowIntensity', nextValue);
  },

  toggleEditMode: () => set((state) => ({ isEditMode: !state.isEditMode })),
}));

export { DEFAULT_BG };
