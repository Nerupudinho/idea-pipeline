#!/usr/bin/env node
/**
 * Create evaluation files for IdeaBank items that don't have one.
 * Run after git pull. Output: evaluations/{id}.md with 5-criterion framework and weighted total.
 * Usage: node scripts/evaluate-new-ideas.js (from Initatives/ideas or repo root).
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const IDEA_BANK = path.join(REPO_ROOT, 'IdeaBank.md');
const EVALS_DIR = path.join(REPO_ROOT, 'evaluations');

const SECTIONS = ['Ideas', 'Tasks', 'Content'];

function parseIdeaBank() {
  if (!fs.existsSync(IDEA_BANK)) return [];
  const content = fs.readFileSync(IDEA_BANK, 'utf8');
  const items = [];
  for (const section of SECTIONS) {
    const re = new RegExp(`^## ${section}\\n([\\s\\S]*?)(?=^## |\\Z)`, 'm');
    const block = content.match(re);
    if (!block) continue;
    for (const line of block[1].split('\n')) {
      const m = line.match(/^-\s+\[([^\]]+)\]\s+`([^`]+)`\s+(.+)$/);
      if (!m) continue;
      const status = m[1];
      if (status.toLowerCase().startsWith('done')) continue;
      items.push({
        id: m[2],
        section,
        status,
        text: m[3].trim(),
      });
    }
  }
  return items;
}

const SUBSTANTIVE_KEYWORDS = /\b(job|application|resume|PM|product|linkedin|portfolio|build|tool|app|demo|extension|post|video|content|explore|learn|series|template)\b/;

function heuristicScores(item) {
  const t = item.text.toLowerCase().trim();
  const len = item.text.length;
  const wordCount = t ? t.split(/\s+/).length : 0;

  // Test/debug/noise: very short or no substantive content → score 1 everywhere (weighted total 9)
  const isNoise = wordCount <= 2 || (len < 30 && !SUBSTANTIVE_KEYWORDS.test(t));
  if (isNoise) {
    return { career: 1, artifact: 1, effortShape: 1, momentum: 1, safety: 1 };
  }

  let career = 2;
  if (/\b(job|application|resume|PM|product|linkedin|portfolio)\b/.test(t)) career = Math.min(5, career + 2);
  else if (/\b(explore|learn|try)\b/.test(t) && !/\b(job|application|resume)\b/.test(t)) career = 3;
  if (/\b(order|medicine|rent|policy|form|naukri|drive)\b/.test(t) && !/\b(job|build|content)\b/.test(t)) career = Math.max(1, career - 1);

  let artifact = 2;
  if (/\b(build|tool|app|demo|extension|post|video|short)\b/.test(t)) artifact = Math.min(5, artifact + 2);
  if (/\b(linkedin post|youtube)\b/.test(t)) artifact = 4;
  if (/^\s*(save|order|fix|gather|watch)\b/.test(t) && !/\b(build|post|video)\b/.test(t)) artifact = Math.max(1, artifact - 1);

  let effortShape = 3;
  if ((len < 60 || /\b(quick|simple|30 min)\b/.test(t)) && !/\b(integrate|dependency|coordinator)\b/.test(t)) effortShape = 4;
  if (len > 120 || /\b(integrate|dependency|coordinator|team)\b/.test(t)) effortShape = Math.max(1, effortShape - 1);

  let momentum = 2;
  if (/\b(portfolio|series|template|reusable)\b/.test(t) || /\b(linkedin|youtube|content)\b/.test(t)) momentum = 4;
  if (/^\s*(order|save|fix|gather)\b/.test(t)) momentum = 1;

  let safety = 3;
  if (len < 100 && !/\b(team|dependency|coordinator|meeting)\b/.test(t)) safety = 4;
  if (/\b(team|dependency|coordinator|meeting)\b/.test(t)) safety = Math.max(1, safety - 1);

  return {
    career: Math.min(5, Math.max(1, career)),
    artifact: Math.min(5, Math.max(1, artifact)),
    effortShape: Math.min(5, Math.max(1, effortShape)),
    momentum: Math.min(5, Math.max(1, momentum)),
    safety: Math.min(5, Math.max(1, safety)),
  };
}

function weightedTotal(s) {
  return s.career * 3 + s.artifact * 2 + s.effortShape * 2 + s.momentum * 2 + s.safety * 1;
}

function classifyType(item) {
  if (item.section === 'Tasks') return 'Task';
  const t = item.text.toLowerCase();
  if (/\b(linkedin|youtube|post|short|content)\b/.test(t)) return 'Content';
  return 'Idea';
}

function isTimeBound(text) {
  return /\b(march|april|may|june|july|august|september|october|november|december|by \d|before \d|deadline|due |by end of)\b/i.test(text);
}

function contentFormat(text) {
  const t = text.toLowerCase();
  if (t.includes('linkedin post')) return 'LinkedIn post';
  if (t.includes('youtube short')) return 'YouTube short';
  if (t.includes('youtube')) return 'YouTube';
  if (t.includes('linkedin')) return 'LinkedIn post';
  if (t.includes('post')) return 'Post';
  return 'Content';
}

function evalFileBody(item, type, s, total) {
  const lines = [
    '# One-liner',
    item.text,
    '',
    '# Type',
    type,
    '',
    '# 1) Career-Leverage Fit (×3)',
    '- What I understand: (heuristic)',
    '- Assumptions: (edit as needed)',
    '- Doable: Partial. (edit as needed)',
    '- Effort: (edit as needed)',
    `- Score: ${s.career}`,
    '',
    '# 2) Artifact Strength (×2)',
    '- What I understand: (heuristic)',
    '- Assumptions: (edit as needed)',
    '- Doable: Partial. (edit as needed)',
    '- Effort: (edit as needed)',
    `- Score: ${s.artifact}`,
    '',
    '# 3) Effort Shape (×2)',
    '- What I understand: (heuristic)',
    '- Assumptions: (edit as needed)',
    '- Doable: Partial. (edit as needed)',
    '- Effort: (edit as needed)',
    `- Score: ${s.effortShape}`,
    '',
    '# 4) Momentum & Compounding (×2)',
    '- What I understand: (heuristic)',
    '- Assumptions: (edit as needed)',
    '- Doable: Partial. (edit as needed)',
    '- Effort: (edit as needed)',
    `- Score: ${s.momentum}`,
    '',
    '# 5) Personal-Life Safety (×1)',
    '- What I understand: (heuristic)',
    '- Assumptions: (edit as needed)',
    '- Doable: Partial. (edit as needed)',
    '- Effort: (edit as needed)',
    `- Score: ${s.safety}`,
    '',
    '---',
    `Weighted total: ${total}`,
  ];
  if (type === 'Task' && isTimeBound(item.text)) {
    const idx = lines.indexOf('# Type') + 2;
    lines.splice(idx, 0, '', 'Time-bound?: Yes (detected from text)');
  }
  if (type === 'Content') {
    const idx = lines.indexOf('# Type') + 2;
    lines.splice(idx, 0, '', `Format: ${contentFormat(item.text)}`);
  }
  return lines.join('\n');
}

function main() {
  const items = parseIdeaBank();
  if (!fs.existsSync(EVALS_DIR)) fs.mkdirSync(EVALS_DIR, { recursive: true });

  const created = [];
  for (const item of items) {
    const p = path.join(EVALS_DIR, `${item.id}.md`);
    if (fs.existsSync(p)) continue;
    const type = classifyType(item);
    const s = heuristicScores(item);
    const total = weightedTotal(s);
    const body = evalFileBody(item, type, s, total);
    fs.writeFileSync(p, body, 'utf8');
    created.push(item.id);
  }

  if (created.length) {
    console.log(`Created ${created.length} evaluations: ${created.join(', ')}`);
  } else {
    console.log('No new evaluations (all items already have evaluation files).');
  }
}

main();
