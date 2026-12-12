// The domains of the skill map and the world each one belongs to. One place, so the builders and the seeds agree.
// T003 seeded the five pillars; T004 adds math and life, and moves entrepreneurship to its own world
// (the kit's DOMAINS table: ent -> 'entrepreneurship (NEW world)').
export const PILLAR_DOMAINS = Object.freeze(['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);
// The skill domain of the kit and the world id of that domain. Existing world ids are kept.
export const DOMAIN_WORLD = Object.freeze({ai: 'ai', code: 'coding', eng: 'english', ent: 'entrepreneurship', ct: 'thinking', math: 'math', life: 'life'});
