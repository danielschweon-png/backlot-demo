/** Ids of the content a scope covers. Seasons may be "all" or a list. */
export function resolveScope(scope, assets) {
  return assets.filter((a) => {
    if (a.series !== scope.series || !scope.kinds.includes(a.kind)) return false;
    if (scope.seasons !== 'all' && !scope.seasons.includes(a.season)) return false;
    return !(a.kind === 'clip' && scope.minClipSeconds && a.seconds < scope.minClipSeconds);
  }).map((a) => a.id);
}

export const sharedIds = (a, b) => a.filter((id) => b.includes(id));

/** Territories two lists share. WW contains every territory. */
export function sharedTerritories(a, b) {
  if (a.includes('WW')) return [...b];
  if (b.includes('WW')) return [...a];
  return a.filter((t) => b.includes(t));
}

/** True when an exclusivity window shuts out at least one of these media. */
export const covers = (exclusivity, media) =>
  exclusivity.against === 'ALL' || media.some((m) => exclusivity.against.includes(m));
