// VP-1: which addresses the web app really has. For any other address the server still sends the app (so the not-found page can show) but with status 404,
// so a wrong link is a real 404 for browsers, bookmarks and search. Addresses under the signed-in areas are decided inside the app.
const EXACT = new Set([
  '/', '/how-it-works', '/learn', '/worlds', '/characters', '/english', '/coding', '/ai-literacy', '/creativity', '/projects', '/voice', '/parents', '/safety',
  '/pricing', '/privacy', '/terms', '/cookies', '/help', '/faq', '/session-expired', '/unauthorized', '/application',
  '/login', '/signup', '/forgot-password', '/reset-password', '/forgot', '/recover', '/verify', '/who', '/curriculum',
]);
const PREFIXES = ['/app', '/guardian', '/admin', '/moderator'];

export function isKnownPage(path) {
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path;
  if (EXACT.has(p)) return true;
  return PREFIXES.some(x => p === x || p.startsWith(x + '/'));
}
