const TEAM_ALIASES = {
  ind: ['india', 'ind'],
  aus: ['australia', 'aus'],
  eng: ['england', 'eng'],
  pak: ['pakistan', 'pak'],
  sa: ['south africa', 'sa', 'rsa'],
  nz: ['new zealand', 'nz'],
  sl: ['sri lanka', 'sl'],
  ban: ['bangladesh', 'ban'],
  wi: ['west indies', 'wi'],
  afg: ['afghanistan', 'afg'],
  ire: ['ireland', 'ire'],
  zim: ['zimbabwe', 'zim'],
  ned: ['netherlands', 'ned'],
  sco: ['scotland', 'sco'],
  nep: ['nepal', 'nep'],
  uae: ['united arab emirates', 'uae'],
  usa: ['united states', 'usa'],
  thai: ['thailand', 'thai'],
  uzb: ['uzbekistan', 'uzb'],
  phi: ['philippines', 'phi'],
  bhu: ['bhutan', 'bhu'],
  ina: ['indonesia', 'ina'],
  ser: ['services', 'ser'],
  har: ['haryana', 'har'],
};

function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandToken(token) {
  if (TEAM_ALIASES[token]) return TEAM_ALIASES[token];
  for (const aliases of Object.values(TEAM_ALIASES)) {
    if (aliases.includes(token)) return aliases;
  }
  return [token];
}

export function scoreMatchSearch(match, rawQuery) {
  const cleaned = normalizeText(rawQuery)
    .replace(/\b(vs|v|versus)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 1;

  const tokens = cleaned.split(' ').filter(Boolean);
  const nameNorm = normalizeText(match.name);
  const venueNorm = normalizeText(match.venue);
  const teamsNorm = (match.teams || []).map(normalizeText);
  const shortsNorm = (match.team_info || []).map((t) => normalizeText(t.short));
  const haystack = `${nameNorm} ${venueNorm} ${teamsNorm.join(' ')} ${shortsNorm.join(' ')}`.trim();

  // Exact full phrase boost
  if (nameNorm === cleaned) return 1000;

  let matchedCount = 0;
  let score = 0;

  for (const token of tokens) {
    const variants = expandToken(token);
    const exactTeamHit = variants.some(
      (v) => teamsNorm.includes(v) || shortsNorm.includes(v)
    );
    const wordBoundaryHit = variants.some((v) =>
      new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(haystack)
    );
    const partialHit = variants.some((v) => haystack.includes(v));

    if (exactTeamHit) {
      matchedCount += 1;
      score += 120;
    } else if (wordBoundaryHit) {
      matchedCount += 1;
      score += 60;
    } else if (partialHit) {
      matchedCount += 1;
      score += 25;
    }
  }

  // Require ALL query tokens to match so unrelated matches never leak in
  if (matchedCount < tokens.length) return 0;

  if (nameNorm.includes(cleaned)) score += 80;
  if (venueNorm.includes(cleaned)) score += 40;
  return score;
}

export function filterAndRankMatches(matches, rawQuery, format = 'all') {
  const filtered = matches.filter((m) => format === 'all' || m.match_type === format);
  if (!rawQuery || !rawQuery.trim()) return filtered;

  return filtered
    .map((m) => ({ match: m, score: scoreMatchSearch(m, rawQuery) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.match);
}
