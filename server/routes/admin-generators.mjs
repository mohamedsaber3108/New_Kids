// T018 (P-69): admin data endpoints for the generator registry and the coverage gate.
// The permission matrix decided who may reach these paths: generators.read for GET (ADMIN, top roles, CONTENT_LEAD), generators.manage for writes (ADMIN, top roles).
import {coverageMatrix, levelGate, BANDS} from '../engines/generators/coverage-gate.mjs';
import {REQUIRED_SEEDS, GENERATOR_KINDS} from '../engines/generators/generator-registry.mjs';
import {DOMAINS} from '../engines/generators/mandatory-types.mjs';

const KNOWN = {not_found: 404, reason_required: 400, tests_required: 409, invalid_run: 400, invalid_level: 400};

/** h: s, method, p, req, res, json, fail, body, limited, generators */
export async function handleAdminGeneratorRoutes(h) {
  const {s, method, p, req, res, json, fail, body, limited, generators} = h;
  const match = p.match(/^\/api\/admin\/generators(?:\/(gate)(?:\/([a-z]+)\/(\d{1,2}))?|\/([a-z][a-z0-9_.-]{2,59})\/(enable|disable))?$/);
  if (!match) return false;
  if (!s || s.learner_id) return fail(res, 401, 'sign_in_required'), true;
  // users.role is the coarse role (every staff role except the moderator is ADMIN there); the permission matrix already decided which staff role may reach which path.
  if (!['ADMIN', 'MODERATOR'].includes(s.role)) return fail(res, 403, 'forbidden'), true;
  res.setHeader('Cache-Control', 'no-store');
  const [, gate, domain, level, id, action] = match;
  const fromError = e => { const status = Object.hasOwn(KNOWN, e?.code) ? KNOWN[e.code] : 0; if (status) return fail(res, status, e.code), true; throw e; };

  if (method === 'GET') {
    try {
      if (!gate) {
        const matrix = coverageMatrix(generators.eligible());
        return json(res, 200, {generators: generators.list(), requiredSeeds: REQUIRED_SEEDS, kinds: GENERATOR_KINDS, domains: DOMAINS, bands: BANDS, cells: matrix.cells, totals: matrix.totals}), true;
      }
      if (domain) {
        const g = levelGate({domain, level: Number(level), eligible: generators.eligible()});
        return json(res, 200, {gate: g, allowed: g.green}), true;
      }
      return json(res, 200, coverageMatrix(generators.eligible())), true;
    } catch (e) { return fromError(e); }
  }
  if (method !== 'POST' || !id) return false;
  if (limited('generator-write:' + s.user_id, 60)) return fail(res, 429, 'rate_limited'), true;
  const b = (await body(req)) || {};
  try { return json(res, 200, {generator: generators.setEnabled(id, action === 'enable', {actor: s.user_id, reason: b.reason})}), true; } catch (e) { return fromError(e); }
}
