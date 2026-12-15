// Added lines of this branch versus the merge base with origin/main, for the lint scripts.
import {execFileSync} from 'node:child_process';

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
    if (!inHunk && raw.startsWith('+++ ')) { file = raw.startsWith('+++ b/') ? raw.slice(6) : ''; continue; }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) { lineNo = Number(hunk[1]); inHunk = true; continue; }
    if (inHunk && raw.startsWith('+')) {
      if (file && extensions.test(file)) result.push({file, line: lineNo, text: raw.slice(1)});
      lineNo++;
    }
  }
  return result;
}
