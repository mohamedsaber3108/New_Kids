// Added lines of this branch versus the merge base with origin/main, for the lint scripts.
import {execFileSync} from 'node:child_process';

// `+++ b/path` can end with a tab (path with a space) or be quoted (path with a quote).
function headerPath(value) {
  let v = value.replace(/\t$/, '');
  if (v.startsWith('"')) { try { v = JSON.parse(v); } catch { return ''; } }
  return v.startsWith('b/') ? v.slice(2) : '';
}

export function addedLines(pathspec, extensions) {
  let diff;
  try {
    const base = execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], {encoding: 'utf8'}).trim();
    diff = execFileSync('git', ['-c', 'core.quotepath=off', 'diff', '--no-color', '--no-ext-diff', '--unified=0', base, '--', pathspec], {encoding: 'utf8', maxBuffer: 1 << 28});
  } catch (e) {
    console.error('ui-gate: cannot diff against origin/main (' + String(e.message).split('\n')[0] + '). Run `git fetch origin main` first.');
    process.exit(2);
  }
  const result = [];
  let file = '', lineNo = 0, inHunk = false;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('diff --git ')) { inHunk = false; continue; }
    if (!inHunk && raw.startsWith('+++ ')) { file = headerPath(raw.slice(4)); continue; }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) { lineNo = Number(hunk[1]); inHunk = true; continue; }
    if (inHunk && raw.startsWith('+')) {
      if (file && !file.startsWith('src/kit/') && extensions.test(file)) result.push({file, line: lineNo, text: raw.slice(1)});
      lineNo++;
    }
  }
  return result;
}
