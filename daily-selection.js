#!/usr/bin/env node
/**
 * Daily digest: parse IdeaBank (hierarchical), send all non-done items to Telegram,
 * numbered 1–N, persist index mapping for /done. Run from repo root.
 * Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (optional).
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const REPO_ROOT = path.resolve(__dirname, '..');
const IDEA_BANK = path.join(REPO_ROOT, 'IdeaBank.md');
const DIGEST_INDEX = path.join(REPO_ROOT, 'digest-index.json');

const { getNonDoneItems } = require('./ideabank-utils');

const TELEGRAM_MAX = 4096;

function escapeTelegram(s) {
  return String(s).replace(/([_*\[\]`])/g, '\\$1');
}

function sendTelegram(message) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.log('Telegram not configured (missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID). Message:');
    console.log(message);
    return;
  }
  const send = (text) => {
    const body = JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    });
    const opts = {
      hostname: 'api.telegram.org',
      path: `/bot${token}/sendMessage`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = https.request(opts, (res) => {
      if (res.statusCode !== 200) {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => console.error('Telegram error:', res.statusCode, d));
      }
    });
    req.on('error', e => console.error('Telegram request error:', e.message));
    req.write(body);
    req.end();
  };
  if (message.length <= TELEGRAM_MAX) {
    send(message);
  } else {
    const parts = [];
    let remaining = message;
    while (remaining.length > TELEGRAM_MAX) {
      const chunk = remaining.slice(0, TELEGRAM_MAX);
      const lastNewline = chunk.lastIndexOf('\n');
      const splitAt = lastNewline > TELEGRAM_MAX / 2 ? lastNewline : TELEGRAM_MAX;
      parts.push(remaining.slice(0, splitAt));
      remaining = remaining.slice(splitAt).trim();
    }
    if (remaining) parts.push(remaining);
    parts.forEach(p => send(p));
  }
}

function buildDigest(items, dateStr) {
  const mapping = [];
  let globalIndex = 0;
  let out = `*Your backlog - ${dateStr}*\n\n`;
  let lastSection = '';
  let lastSubsection = '';

  for (const item of items) {
    if (item.sectionTitle !== lastSection) {
      out += `### ${escapeTelegram(item.sectionTitle)}\n`;
      lastSection = item.sectionTitle;
      lastSubsection = '';
    }
    if (item.subsectionTitle && item.subsectionTitle !== lastSubsection) {
      out += `**${escapeTelegram(item.subsectionTitle)}**\n`;
      lastSubsection = item.subsectionTitle;
    }
    globalIndex++;
    out += `${globalIndex}\\. ${escapeTelegram(item.text)}\n`;
    mapping.push({ index: globalIndex, rawLine: item.rawLine, text: item.text });
  }
  out += `\n_Reply /done 3 to mark item 3 as done._`;
  return { digest: out, mapping };
}

function main() {
  if (!fs.existsSync(IDEA_BANK)) {
    const msg = '*Your backlog*\nNo IdeaBank found.';
    sendTelegram(msg);
    return;
  }

  const content = fs.readFileSync(IDEA_BANK, 'utf8');
  const items = getNonDoneItems(content);
  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const dateISO = new Date().toISOString().slice(0, 10);

  if (items.length === 0) {
    const msg = `*Your backlog - ${dateStr}*\n\nNo pending items. All done!`;
    sendTelegram(msg);
    let data = {};
    if (fs.existsSync(DIGEST_INDEX)) data = JSON.parse(fs.readFileSync(DIGEST_INDEX, 'utf8'));
    data[dateISO] = [];
    fs.writeFileSync(DIGEST_INDEX, JSON.stringify(data, null, 2), 'utf8');
    return;
  }

  const { digest, mapping } = buildDigest(items, dateStr);
  sendTelegram(digest);

  let data = {};
  if (fs.existsSync(DIGEST_INDEX)) data = JSON.parse(fs.readFileSync(DIGEST_INDEX, 'utf8'));
  data[dateISO] = mapping;
  fs.writeFileSync(DIGEST_INDEX, JSON.stringify(data, null, 2), 'utf8');
}

main();
