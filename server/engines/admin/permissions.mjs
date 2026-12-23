// T016 (P-63): the one permission matrix of the admin area. Pure: no database, no clock.
// Every /api/admin/ and /api/moderation/ route maps to one permission (ROUTES). A route that is not listed needs 'admin.all'
// (deny by default for the narrow roles). A role holds a list of permissions, or '*' for everything.

export const STAFF_ROLES = Object.freeze(['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR', 'SUPPORT', 'FINANCE', 'SAFETY_MODERATOR']);
/** The roles that may change roles and use the vault. SUPER_ADMIN is the old name of the owner and keeps working. */
export const TOP_ROLES = Object.freeze(['OWNER', 'SUPER_ADMIN']);

/** Permissions only the top roles hold. ADMIN has every other permission, as it has every admin route today. */
const TOP_ONLY = new Set(['secrets.manage', 'roles.manage', 'prices.write', 'flags.manage']);

const SELF = 'security.self';
export const ROLE_PERMISSIONS = Object.freeze({
  OWNER: ['*'],
  SUPER_ADMIN: ['*'],
  ADMIN: ['@all-but-top-only'],
  CONTENT_LEAD: ['overview.read', 'catalog.read', 'content.draft', 'content.cms', 'generators.read', SELF],
  CONTENT_EDITOR: ['catalog.read', 'content.draft', SELF],
  SUPPORT: ['overview.read', 'guardians.read', SELF],
  FINANCE: ['finance.read', SELF],
  SAFETY_MODERATOR: ['moderation.work', SELF],
});

/**
 * Route table: [method or '*', RegExp for the path, permission]. First match wins, so specific rows come before general ones.
 * 'security.self' routes are open to every staff role (a person manages their own second factor and step-up).
 */
export const ROUTES = Object.freeze([
  ['*', /^\/api\/admin\/security(\/|$)/, SELF],
  ['*', /^\/api\/admin\/secrets(\/|$)/, 'secrets.manage'],
  // T017: turning one of the control center flags on or off (production behaviour) is a top role action and needs a fresh step-up.
  ['*', /^\/api\/admin\/control-flags(\/|$)/, 'flags.manage'],
  // VP-9: the demo family has a login and a password, so only a top role makes it (the owner), like a flag.
  ['*', /^\/api\/admin\/demo-family$/, 'flags.manage'],
  ['GET', /^\/api\/admin\/staff$/, 'roles.read'],
  // ADMIN reaches the handler, which answers 403 super_admin_required (the answer that existed before). Narrow roles are refused here.
  ['PUT', /^\/api\/admin\/staff\/[^/]+\/role$/, 'roles.write'],
  ['*', /^\/api\/admin\/staff(\/|$)/, 'roles.manage'],
  ['*', /^\/api\/admin\/(prices|plans|coupons)(\/|$)/, 'prices.write'],
  // VP-3: a refund gives money back, so it is a top role action with a fresh step-up, like a price change. Reading the orders is finance work.
  ['*', /^\/api\/admin\/orders(\/|$)/, 'prices.write'],
  ['GET', /^\/api\/admin\/finance\/orders$/, 'finance.read'],
  // Finance staff read only; a write falls through to 'admin.all' (not theirs).
  ['GET', /^\/api\/admin\/finance(\/|$)/, 'finance.read'],
  ['*', /^\/api\/admin\/content(\/|$)/, 'content.cms'],
  ['GET', /^\/api\/admin\/overview$/, 'overview.read'],
  // T017: live overview and alerts are readable with overview.read; engine room, automation and alert writes are for ADMIN and the top roles.
  ['GET', /^\/api\/admin\/live$/, 'overview.read'],
  ['GET', /^\/api\/admin\/alerts(\/|$)/, 'overview.read'],
  ['*', /^\/api\/admin\/alerts(\/|$)/, 'alerts.manage'],
  ['GET', /^\/api\/admin\/engines(\/|$)/, 'engines.read'],
  ['*', /^\/api\/admin\/engines(\/|$)/, 'engines.manage'],
  ['*', /^\/api\/admin\/automation(\/|$)/, 'automation.manage'],
  // T018: the generator registry and the coverage gate. ADMIN, the top roles and CONTENT_LEAD read; ADMIN and the top roles switch generators.
  ['GET', /^\/api\/admin\/generators(\/|$)/, 'generators.read'],
  ['*', /^\/api\/admin\/generators(\/|$)/, 'generators.manage'],
  ['GET', /^\/api\/admin\/guardians\/pending$/, 'guardians.read'],
  ['*', /^\/api\/admin\/guardians(\/|$)/, 'guardians.manage'],
  ['GET', /^\/api\/admin\/curriculum$/, 'catalog.read'],
  // VP-8: the content dashboard and the preview as a child read the catalog and never write (the preview scores an answer and forgets it).
  ['GET', /^\/api\/admin\/curriculum\/dashboard$/, 'catalog.read'],
  ['*', /^\/api\/admin\/preview(\/|$)/, 'catalog.read'],
  ['GET', /^\/api\/admin\/catalog$/, 'catalog.read'],
  ['POST', /^\/api\/admin\/curriculum\/drafts$/, 'content.draft'],
  ['GET', /^\/api\/admin\/audit$/, 'audit.read'],
  ['*', /^\/api\/moderation(\/|$)/, 'moderation.work'],
]);

export function permissionFor(method, path) {
  for (const [m, pattern, permission] of ROUTES) if ((m === '*' || m === method) && pattern.test(path)) return permission;
  return path.startsWith('/api/moderation/') ? 'moderation.work' : 'admin.all';
}

export function can(role, permission) {
  // Own keys only: a role named __proto__ or constructor must never reach an inherited property.
  if (typeof role !== 'string' || !Object.hasOwn(ROLE_PERMISSIONS, role)) return false;
  const list = ROLE_PERMISSIONS[role];
  if (list.includes('*')) return true;
  if (list.includes('@all-but-top-only')) return !TOP_ONLY.has(permission);
  // Every top-only and unlisted permission needs an explicit entry for a narrow role.
  return list.includes(permission);
}

/**
 * The gate used for every staff request. A role of null (not staff) is decided by the route itself.
 * Moderation routes were open to SUPER_ADMIN, ADMIN and SAFETY_MODERATOR; the same set keeps them (OWNER is added).
 */
export function routeAllowed(role, method, path) {
  if (!role) return true;
  if (!path.startsWith('/api/admin/') && !path.startsWith('/api/moderation/')) return true;
  return can(role, permissionFor(method, path));
}

/** Permissions that need a fresh step-up (password, and the code when enrolled) before the action. */
export const STEP_UP_PERMISSIONS = Object.freeze(new Set(['secrets.manage', 'roles.write', 'roles.manage', 'prices.write', 'flags.manage']));

/**
 * The 14 sections of the control center (kit 06_ENGINES/02_admin_control_center.md section 3).
 * `ready` is true when a page exists today; the others show as "coming with" the named prompt and are not links.
 */
export const SECTIONS = Object.freeze([
  {id: 'overview', permission: 'overview.read', path: '/admin/control/live', ready: true, ar: 'النظرة العامة', en: 'Overview'},
  {id: 'users', permission: 'guardians.read', path: '/admin/guardians', ready: true, ar: 'المستخدمون', en: 'Users'},
  {id: 'invites', permission: 'admin.all', path: null, ready: false, soon: 'P-64', ar: 'الدعوات والإيميلات', en: 'Invites and emails'},
  {id: 'plans', permission: 'prices.write', path: '/admin/control/plans', ready: true, ar: 'الباقات والأسعار', en: 'Plans and prices'},
  {id: 'providers', permission: 'secrets.manage', path: '/admin/control/secrets', ready: true, ar: 'المزودون والمفاتيح', en: 'Providers and keys'},
  {id: 'studio', permission: 'content.cms', path: null, ready: false, soon: 'P-66', ar: 'استوديو التوليد', en: 'Generation studio'},
  {id: 'generators', permission: 'generators.read', path: '/admin/control/generators', ready: true, ar: 'سجل المولّدات', en: 'Generator registry'},
  {id: 'items', permission: 'content.cms', path: '/admin/content', ready: true, ar: 'العناصر', en: 'Items'},
  {id: 'voice', permission: 'content.cms', path: null, ready: false, soon: 'P-66', ar: 'الصوت', en: 'Voice'},
  {id: 'engines', permission: 'engines.read', path: '/admin/control/engines', ready: true, ar: 'غرفة المحركات', en: 'Engine room'},
  {id: 'automation', permission: 'automation.manage', path: '/admin/control/automation', ready: true, ar: 'الأتمتة', en: 'Automation'},
  {id: 'flags', permission: 'admin.all', path: '/admin/feature-flags', ready: true, ar: 'الأعلام والتجارب', en: 'Flags and experiments'},
  {id: 'safety', permission: 'moderation.work', path: '/moderator', ready: true, ar: 'الأمان والإشراف والخصوصية', en: 'Safety, moderation, privacy'},
  {id: 'audit', permission: 'audit.read', path: '/admin/audit', ready: true, ar: 'السجل والصحة والنسخ الاحتياطي', en: 'Audit, health, backups'},
]);

export const sectionsFor = role => SECTIONS.map(x => ({...x, allowed: can(role, x.permission)}));
