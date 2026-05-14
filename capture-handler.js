#!/usr/bin/env node
/**
 * Capture handler: appends Telegram text to IdeaDump, organizes into IdeaBank (hierarchical format),
 * handles /done <index> via digest mapping. Run from repo root: node scripts/capture-handler.js
 * Reads text from env TELEGRAM_TEXT (set by GitHub Action).
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const IDEA_BANK = path.join(REPO_ROOT, 'IdeaBank.md');
const IDEA_DUMP = path.join(REPO_ROOT, 'IdeaDump.md');
const DIGEST_INDEX = path.join(REPO_ROOT, 'digest-index.json');

const {
  classify,
  alreadyInIdeaBank,
  formatForIdeaBank,
  insertIntoIdeaBank,
} = require('./ideabank-utils');

function appendToIdeaDump(text) {
  const dumpLine = `## ${new Date().toISOString()}\n${text}\n\n`;
  fs.appendFileSync(IDEA_DUMP, dumpLine, 'utf8');
}

function organizeIntoIdeaBank(text) {
  const formatted = formatForIdeaBank(text);
  if (!formatted.trim()) return { ok: true, skipped: true, reason: 'Empty after format' };

  let content = fs.readFileSync(IDEA_BANK, 'utf8');
  if (alreadyInIdeaBank(content, formatted)) return { ok: true, skipped: true, reason: 'Duplicate' };

  const classification = classify(formatted);
  content = insertIntoIdeaBank(content, formatted, classification);
  fs.writeFileSync(IDEA_BANK, content, 'utf8');
  return { ok: true, skipped: false, section: classification.sectionTitle, subsection: classification.subsectionTitle };
}

function handleDoneByIndex(indexStr) {
  const index = parseInt(indexStr, 10);
  if (isNaN(index) || index < 1) return { ok: false, message: 'Invalid index. Use /done 3 (number from today\'s digest).' };

  if (!fs.existsSync(DIGEST_INDEX)) {
    return { ok: false, message: 'No digest sent today. Run daily selection first or send /done with item text to match.' };
  }

  const data = JSON.parse(fs.readFileSync(DIGEST_INDEX, 'utf8'));
  const dateISO = new Date().toISOString().slice(0, 10);
  const todayMapping = data[dateISO];
  if (!todayMapping || !Array.isArray(todayMapping)) {
    return { ok: false, message: 'No digest sent today. Send /done with item text to match.' };
  }

  const entry = todayMapping.find(e => e.index === index);
  if (!entry) return { ok: false, message: `Index ${index} not in today's digest. Valid: 1–${todayMapping.length}.` };

  const date = new Date().toISOString().slice(0, 10);
  let content = fs.readFileSync(IDEA_BANK, 'utf8');
  const oldLine = entry.rawLine || `* ${entry.text}`;
  const newLine = oldLine.replace(/^\*\s+(.*)$/, `* [done ${date}] $1`);
  if (!content.includes(oldLine)) {
    return { ok: false, message: `Could not find item in IdeaBank. It may have changed.` };
  }
  content = content.replace(oldLine, newLine);
  fs.writeFileSync(IDEA_BANK, content, 'utf8');
  return { ok: true, message: `Marked "${entry.text.slice(0, 40)}${entry.text.length > 40 ? '...' : ''}" as done.` };
}

function handleCapture(text) {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: 'Empty text' };

  appendToIdeaDump(trimmed);
  const result = organizeIntoIdeaBank(trimmed);
  if (result.skipped) {
    return { ok: true, message: result.reason === 'Duplicate' ? 'Duplicate; skipped.' : 'Captured to IdeaDump.' };
  }
  const loc = result.subsection ? `${result.section} > ${result.subsection}` : result.section;
  return { ok: true, message: `Captured: ${loc}` };
}

function main() {
  const text = process.env.TELEGRAM_TEXT || '';
  const trimmed = text.trim();

  if (trimmed.startsWith('/done ')) {
    const indexStr = trimmed.slice(6).trim().split(/\s+/)[0];
    const result = handleDoneByIndex(indexStr);
    console.log(result.message);
    process.exit(result.ok ? 0 : 1);
    return;
  }

  const result = handleCapture(text);
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}

main();
