// What the visitor is looking at, such as filters and selections. Reset with the demo.
import { DRAFT_ID } from './config.js';
import { resolveScope } from './engine/index.js';

export function createUi(seed) {
  const [grant] = seed.deals.find((d) => d.id === DRAFT_ID).grants;
  return {
    intake: { dealId: DRAFT_ID, clauseId: null, field: null, editing: null },
    rights: {
      territory: 'all', media: 'all', group: `season-${grant.scope.seasons[0]}`, open: [],
      form: { assetId: resolveScope(grant.scope, seed.assets)[0], media: 'AVOD', territory: 'US', start: grant.exclusivity.start, end: grant.exclusivity.end },
      asked: null,
    },
    precedents: { format: 'longform', audience: seed.meta.audienceBand },
    tour: null,
  };
}
