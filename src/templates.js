// Cache Dash: 1-Tap Built-In Starter Course Templates (100% offline)
import { generateRandomCaches } from './random_caches.js';
import { optimizeSequentialRoute } from './geo.js';

export const COURSE_TEMPLATES = [
  {
    id: 'park-hunt',
    title: 'Family Park Hunt',
    badge: '8 Caches · Easy',
    desc: 'Relaxed free-roam neighborhood or park treasure hunt.',
    count: 8,
    radiusMiles: 0.35,
    baseName: 'Park Stash',
    baseDesc: 'Spot the nearest landmark and claim this family treasure!',
    points: 15,
    settings: {
      narrativeGoal: 'Family Park Treasure Hunt',
      narrativeStory: 'Explore the park together and secure all 8 hidden stashes in any order.',
      playMode: 'race',
      isSequential: false,
      targetTimeMinutes: 0,
      triggerRadiusFt: 75,
      hotDropsEnabled: true,
      adversaryLevel: 0
    }
  },
  {
    id: 'trail-5k',
    title: '5K Trail Loop',
    badge: '12 Stops · Opt.',
    desc: 'Auto-optimized sequential loop built for brisk walks or runs.',
    count: 12,
    radiusMiles: 1.1,
    baseName: 'Trail Marker',
    baseDesc: 'Stay on pace and tag this checkpoint in sequence.',
    points: 20,
    settings: {
      narrativeGoal: '5K Trail Checkpoint Loop',
      narrativeStory: 'Follow the numbered, 2-opt optimized loop and chase a new Personal Best!',
      playMode: 'race',
      isSequential: true,
      targetTimeMinutes: 45,
      triggerRadiusFt: 75,
      hotDropsEnabled: true,
      adversaryLevel: 0
    }
  },
  {
    id: 'audio-tour',
    title: 'Guided Audio Tour',
    badge: '6 Stops · Tour',
    desc: 'No timer or score pressure — relaxed stops with story cards.',
    count: 6,
    radiusMiles: 0.45,
    baseName: 'Heritage Stop',
    baseDesc: 'Pause here, look around, and tap Read Aloud to hear your stop notes.',
    points: 10,
    settings: {
      narrativeGoal: 'Neighborhood Heritage Audio Tour',
      narrativeStory: 'Take an unhurried walk through 6 local stops with voice narration on arrival.',
      playMode: 'tour',
      isSequential: true,
      targetTimeMinutes: 0,
      triggerRadiusFt: 90,
      hotDropsEnabled: false,
      adversaryLevel: 0
    }
  },
  {
    id: 'hunter-sprint',
    title: 'Hunter Escape Sprint',
    badge: '10 Caches · 3 mph',
    desc: 'High-stakes race with Stalker pursuit & 5x Hot Drops armed.',
    count: 10,
    radiusMiles: 0.55,
    baseName: 'Drop Zone',
    baseDesc: 'Grab the cache fast and keep moving before The Hunter closes in!',
    points: 25,
    settings: {
      narrativeGoal: 'Hunter Escape Sprint',
      narrativeStory: 'Outrun the 3 mph Stalker while chaining 2x/3x combos and 5x Hot Drops!',
      playMode: 'race',
      isSequential: false,
      targetTimeMinutes: 20,
      triggerRadiusFt: 75,
      hotDropsEnabled: true,
      adversaryLevel: 1
    }
  }
];

export function buildTemplateCourse(templateId, centerLat, centerLng, cacheIcons) {
  const tpl = COURSE_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) throw new Error(`Unknown course template "${templateId}".`);
  if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) {
    throw new Error('Valid center coordinates are required to build a template course.');
  }

  let caches = generateRandomCaches(
    centerLat,
    centerLng,
    cacheIcons,
    tpl.count,
    tpl.radiusMiles,
    tpl.baseName,
    tpl.baseDesc,
    tpl.points,
    1
  );

  // Auto-optimize sequential templates into a smooth minimal-distance loop
  if (tpl.settings.isSequential && caches.length >= 3) {
    const opt = optimizeSequentialRoute(caches, { lat: centerLat, lng: centerLng });
    const rank = new Map(opt.orderedIds.map((id, idx) => [id, idx + 1]));
    caches = caches
      .map((c) => ({ ...c, sequenceNum: rank.get(c.id) || c.sequenceNum }))
      .sort((a, b) => a.sequenceNum - b.sequenceNum);
  }

  return {
    template: tpl,
    caches,
    settings: { ...tpl.settings }
  };
}
