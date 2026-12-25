// Plain words for the codes in the data. No page access here, so the engine can use them too.
const MEDIA = {
  FAST: 'free ad-supported channels',
  SVOD: 'subscription streaming',
  AVOD: 'ad-funded video',
  VIDEO_PLATFORM: 'video platforms',
  BRAND_SOCIAL: 'brand social channels',
  INFLIGHT: 'inflight entertainment',
};
const TERRITORY = { WW: 'Worldwide', US: 'United States', CA: 'Canada', GB: 'United Kingdom' };
const CATEGORY = { energy_drink: 'energy drink' };

export const MEDIA_CODES = Object.keys(MEDIA);
export const TERRITORY_CODES = Object.keys(TERRITORY);
export const mediaLabel = (m) => MEDIA[m] ?? m;
export const territoryLabel = (t) => TERRITORY[t] ?? t;
export const categoryLabel = (c) => CATEGORY[c] ?? c.replaceAll('_', ' ');

export function joinWords(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** "in the United States and Canada", or "worldwide". */
export const inTerritories = (list) => (list.includes('WW')
  ? 'worldwide'
  : `in ${joinWords(list.map((t) => (['US', 'GB'].includes(t) ? `the ${territoryLabel(t)}` : territoryLabel(t))))}`);

/** "Season 3, episodes 1 to 6", grouping whole runs of episodes. */
export function describeAssets(ids, assets) {
  const picked = assets.filter((a) => ids.includes(a.id));
  const seasons = [...new Set(picked.filter((a) => a.kind === 'episode').map((a) => a.season))];
  const parts = seasons.map((s) => {
    const all = assets.filter((a) => a.kind === 'episode' && a.season === s);
    const nums = all.flatMap((a, i) => (ids.includes(a.id) ? [i + 1] : []));
    const run = nums.at(-1) - nums[0] === nums.length - 1;
    if (nums.length === 1) return `Season ${s}, episode ${nums[0]}`;
    return `Season ${s}, episodes ${run ? `${nums[0]} to ${nums.at(-1)}` : joinWords(nums.map(String))}`;
  });
  return joinWords([...parts, ...picked.filter((a) => a.kind !== 'episode').map((a) => a.title)]);
}
