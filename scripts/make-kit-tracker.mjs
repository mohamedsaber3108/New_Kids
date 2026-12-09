// Writes docs/execution/KIT_TRACKER.md from kit/12_EXECUTION/task_index.json (all unticked).
import { readFileSync, writeFileSync } from 'node:fs';

const idx = JSON.parse(readFileSync('kit/12_EXECUTION/task_index.json', 'utf8'));
const lines = [
  '# KIT_TRACKER',
  '',
  `Source: kit/12_EXECUTION/task_index.json (${idx.tasks.length} tasks). Tick [x] only after the PR is merged and deployed.`,
  'Blocked tasks are written as `blocked: D-x`.',
  '',
];
let phase = '';
for (const t of idx.tasks) {
  if (t.phase !== phase) {
    phase = t.phase;
    lines.push('', `## ${t.phase} (${t.phase_name})`);
  }
  const req = t.requires.length ? ` (requires ${t.requires.join(', ')})` : '';
  lines.push(`- [ ] ${t.id} ${t.prompt} ${t.title}${req}`);
}
writeFileSync('docs/execution/KIT_TRACKER.md', lines.join('\n') + '\n');
console.log(`tracker: ${idx.tasks.length} tasks`);
