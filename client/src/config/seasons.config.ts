export type SeasonId = 'winter' | 'spring' | 'summer' | 'rainy' | 'autumn';
export type SeasonMode = 'auto' | SeasonId;
export type SeasonPhase = 'falling' | 'building' | 'lingering' | 'clearing';

export const SEASON_STORAGE_KEYS = {
  enabled: 'researchlens-season-enabled',
  mode: 'researchlens-season-mode',
} as const;

/**
 * Editable month mapping (1 = January .. 12 = December).
 * Customize freely for your country/region.
 */
export const SEASON_MONTH_MAP: Record<SeasonId, number[]> = {
  winter: [12, 1, 2],
  spring: [3, 4],
  summer: [5, 6],
  rainy: [7, 8, 9],
  autumn: [10, 11],
};

export const SEASON_LIST: SeasonId[] = ['winter', 'spring', 'summer', 'rainy', 'autumn'];

export const SEASON_META: Record<
  SeasonId,
  { label: string; emoji: string; accent: string }
> = {
  winter: { label: 'Winter', emoji: '❄️', accent: '#7dd3fc' },
  spring: { label: 'Spring', emoji: '🌸', accent: '#f9a8d4' },
  summer: { label: 'Summer', emoji: '☀️', accent: '#fbbf24' },
  rainy: { label: 'Rainy', emoji: '🌧️', accent: '#38bdf8' },
  autumn: { label: 'Autumn', emoji: '🍂', accent: '#fb923c' },
};

/**
 * Duration (in ms) of each phase in the 4-phase seasonal cycle:
 * falling -> building -> lingering -> clearing -> repeat
 */
export const SEASON_PHASE_TIMINGS: Record<SeasonPhase, number> = {
  falling: 6800,
  building: 4600,
  lingering: 6200,
  clearing: 3200,
};

/**
 * Base particle counts for desktop (>900px). Tablet and mobile scale down automatically.
 */
export const SEASON_PARTICLE_COUNTS: Record<SeasonId, number> = {
  winter: 42,
  spring: 24,
  summer: 24,
  rainy: 52,
  autumn: 22,
};

/**
 * Detects the active season from a Date using SEASON_MONTH_MAP.
 * Falls back safely to 'winter' if the map has gaps.
 */
export function detectSeasonFromDate(date: Date = new Date()): SeasonId {
  const month = date.getMonth() + 1;
  for (const season of SEASON_LIST) {
    if (SEASON_MONTH_MAP[season].includes(month)) {
      return season;
    }
  }
  return 'winter';
}

export function resolveActiveSeason(mode: SeasonMode, date: Date = new Date()): SeasonId {
  return mode === 'auto' ? detectSeasonFromDate(date) : mode;
}

export function readStoredSeasonEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SEASON_STORAGE_KEYS.enabled);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function readStoredSeasonMode(): SeasonMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(SEASON_STORAGE_KEYS.mode);
    if (raw === 'auto' || SEASON_LIST.includes(raw as SeasonId)) {
      return raw as SeasonMode;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}
