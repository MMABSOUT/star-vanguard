const HIGH_SCORES_KEY = 'star_vanguard_high_scores_v1';
const MUTED_KEY = 'star_vanguard_muted_v1';
const MAX_HIGH_SCORES = 5;

const DEFAULT_HIGH_SCORES = Object.freeze([
  Object.freeze({ initials: 'ACE', score: 12000, wave: 4 }),
  Object.freeze({ initials: 'ZAP', score: 8500, wave: 3 }),
  Object.freeze({ initials: 'VEX', score: 5400, wave: 2 }),
  Object.freeze({ initials: 'KAI', score: 3200, wave: 2 }),
  Object.freeze({ initials: 'ION', score: 1500, wave: 1 }),
]);

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeInitials(raw) {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  return cleaned || 'AAA';
}

function cloneDefaults() {
  return DEFAULT_HIGH_SCORES.map((entry) => ({
    initials: entry.initials,
    score: entry.score,
    wave: entry.wave,
  }));
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  const score = Number(entry.score);
  if (!Number.isFinite(score) || score < 0) {
    return null;
  }
  const wave = Number(entry.wave);
  const safeWave = Number.isFinite(wave) && wave >= 1 ? Math.floor(wave) : 1;
  return {
    initials: sanitizeInitials(entry.initials),
    score: Math.floor(score),
    wave: safeWave,
  };
}

function sortAndTrim(entries) {
  return entries
    .slice()
    .sort((a, b) => (b.score - a.score) || (b.wave - a.wave))
    .slice(0, MAX_HIGH_SCORES);
}

/**
 * Retrieve the top 5 high scores sorted descending by score.
 * Falls back to classic seeded arcade entries if storage is unavailable or empty.
 */
export function getHighScores() {
  const storage = getStorage();
  if (!storage) {
    return cloneDefaults();
  }
  try {
    const raw = storage.getItem(HIGH_SCORES_KEY);
    if (!raw) {
      return cloneDefaults();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return cloneDefaults();
    }
    const normalized = parsed.map(normalizeEntry).filter(Boolean);
    if (normalized.length === 0) {
      return cloneDefaults();
    }
    return sortAndTrim(normalized);
  } catch {
    return cloneDefaults();
  }
}

/**
 * Returns true if the given score qualifies for the top 5 leaderboard.
 */
export function isHighScore(score) {
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore) || numericScore <= 0) {
    return false;
  }
  const scores = getHighScores();
  if (scores.length < MAX_HIGH_SCORES) {
    return true;
  }
  return Math.floor(numericScore) > scores[scores.length - 1].score;
}

/**
 * Sanitizes initials (uppercase A-Z0-9, max 3, default 'AAA'), saves the new entry
 * into localStorage safely, and returns the updated top 5 leaderboard.
 */
export function saveHighScore(initials, score, wave) {
  const safeScore = Number.isFinite(Number(score)) && Number(score) > 0
    ? Math.floor(Number(score))
    : 0;
  const safeWave = Number.isFinite(Number(wave)) && Number(wave) >= 1
    ? Math.floor(Number(wave))
    : 1;
  const newEntry = {
    initials: sanitizeInitials(initials),
    score: safeScore,
    wave: safeWave,
  };

  const updated = sortAndTrim([...getHighScores(), newEntry]);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(HIGH_SCORES_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota or privacy-mode storage errors
    }
  }
  return updated;
}

/**
 * Reads persisted audio mute preference.
 */
export function getMutedPref() {
  const storage = getStorage();
  if (!storage) {
    return false;
  }
  try {
    return storage.getItem(MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Persists audio mute preference safely.
 */
export function setMutedPref(muted) {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(MUTED_KEY, String(Boolean(muted)));
  } catch {
    // Ignore storage errors
  }
}
