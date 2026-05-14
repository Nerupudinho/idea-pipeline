#!/usr/bin/env node
/**
 * One-off: Reorder IdeaBank so Telegram-sourced items are first, ListOfIdeas-sourced last in each section.
 * Reads IdeaDump to identify Telegram messages, rewrites IdeaBank in place.
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const IDEA_BANK = path.join(REPO_ROOT, 'IdeaBank.md');
const IDEA_DUMP = path.join(REPO_ROOT, 'IdeaDump.md');

function norm(s) {
  return (s || '').trim().replace(/\s+/g, ' ');
}

function buildTelegramSet(dumpContent) {
  const set = new Set();
  const blocks = dumpContent.split(/\n(?=## )/).filter(Boolean);
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const firstLine = lines[0] || '';
    const isDate = /^##\s/.test(firstLine) || /^\d{4}-\d{2}-\d{2}/.test(firstLine);
    const bodyLines = isDate ? lines.slice(1) : lines;
    const fullBody = bodyLines.join(' ');
    if (fullBody) set.add(norm(fullBody));
    for (const line of bodyLines) {
      if (!line) continue;
      set.add(norm(line));
      const taskStripped = line.replace(/^task\s*-\s*/i, '').trim();
      if (taskStripped !== line) set.add(norm(taskStripped));
    }
  }
  return set;
}

function isFromTelegram(itemText, telegramSet) {
  const n = norm(itemText);
  if (telegramSet.has(n)) return true;
  for (const t of telegramSet) {
    if (t.length < 5) continue;
    if (n.startsWith(t) || t.startsWith(n)) return true;
  }
  return false;
}

function parseIdeaBank(content) {
  const sections = {};
  const sectionOrder = ['Ideas', 'Tasks', 'Content', 'Links'];
  let current = null;
  const itemRe = /^-\s+(?:\[[^\]]+\]\s+)?`([^`]+)`\s+(.+)$/;
  for (const line of content.split('\n')) {
    const secMatch = line.match(/^## (Ideas|Tasks|Content|Links)$/);
    if (secMatch) {
      current = secMatch[1];
      if (!sections[current]) sections[current] = [];
      continue;
    }
    if (current && itemRe.test(line)) {
      const m = line.match(itemRe);
      sections[current].push({ rawLine: line, id: m[1], text: m[2].trim() });
    }
  }
  return { sections, sectionOrder };
}

function main() {
  const dumpContent = fs.readFileSync(IDEA_DUMP, 'utf8');
  const telegramSet = buildTelegramSet(dumpContent);

  const bankContent = fs.readFileSync(IDEA_BANK, 'utf8');
  const { sections, sectionOrder } = parseIdeaBank(bankContent);

  const header = `# Idea Bank

Single storage for all captured items. Status tags: \`[new]\` \`[picked YYYY-MM-DD]\` \`[done YYYY-MM-DD]\` \`[parked YYYY-MM-DD]\` \`[processed]\`.

---

`;

  const out = [header];

  for (const sec of sectionOrder) {
    const items = sections[sec] || [];
    const fromTelegram = items.filter(it => isFromTelegram(it.text, telegramSet));
    const fromList = items.filter(it => !isFromTelegram(it.text, telegramSet));

    out.push('## ' + sec + '\n\n');
    if (fromTelegram.length) {
      out.push('### From Telegram\n\n');
      fromTelegram.forEach(it => out.push(it.rawLine + '\n'));
      out.push('\n');
    }
    if (fromList.length) {
      out.push('### From ListOfIdeas\n\n');
      fromList.forEach(it => out.push(it.rawLine + '\n'));
      out.push('\n');
    }
    out.push('---\n\n');
  }

  fs.writeFileSync(IDEA_BANK, out.join('').trimEnd() + '\n', 'utf8');
  console.log('IdeaBank reorganized: Telegram first, ListOfIdeas second in each section.');
}

main();