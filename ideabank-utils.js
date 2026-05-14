/**
 * IdeaBank parser and classifier for hierarchical format.
 * Format: ### sections, ** subsections, * items (with optional [done YYYY-MM-DD]).
 */

const ITEM_LINE_RE = /^\*\s+(?:\[done\s+\d{4}-\d{2}-\d{2}\]\s+)?(.+)$/;
const DONE_RE = /^\*\s+\[done\s+(\d{4}-\d{2}-\d{2})\]\s+(.+)$/;

/**
 * Parse IdeaBank hierarchical format. Returns structure:
 * { sections: [{ title, subsections: [{ title, items: [{ rawLine, text, done }] }] }] }
 * Sections without ** get one subsection with title ''.
 */
function parseIdeaBank(content) {
  const sections = [];
  let currentSection = null;
  let currentSubsection = null;

  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sectionMatch = line.match(/^###\s+(.+)$/);
    const subsectionMatch = line.match(/^\*\*(.+)\*\*$/);
    const itemMatch = line.match(ITEM_LINE_RE);

    if (sectionMatch) {
      currentSection = { title: sectionMatch[1].trim(), subsections: [] };
      currentSubsection = null;
      sections.push(currentSection);
    } else if (subsectionMatch && currentSection) {
      currentSubsection = { title: subsectionMatch[1].trim(), items: [] };
      currentSection.subsections.push(currentSubsection);
    } else if (itemMatch) {
      const item = parseItemLine(line);
      if (currentSubsection) {
        currentSubsection.items.push(item);
      } else if (currentSection) {
        if (currentSection.subsections.length === 0 || currentSection.subsections[currentSection.subsections.length - 1].title !== '') {
          currentSubsection = { title: '', items: [] };
          currentSection.subsections.push(currentSubsection);
        } else {
          currentSubsection = currentSection.subsections[currentSection.subsections.length - 1];
        }
        currentSubsection.items.push(item);
      }
    }
  }
  return { sections };
}

function parseItemLine(line) {
  const doneMatch = line.match(DONE_RE);
  const itemMatch = line.match(ITEM_LINE_RE);
  const text = itemMatch ? itemMatch[1].trim() : line.replace(/^\*\s+/, '').trim();
  return {
    rawLine: line,
    text,
    done: !!doneMatch,
    doneDate: doneMatch ? doneMatch[1] : null,
  };
}

/**
 * Get all non-done items with their section/subsection context and raw line for replacement.
 */
function getNonDoneItems(content) {
  const { sections } = parseIdeaBank(content);
  const items = [];
  for (const sec of sections) {
    for (const sub of sec.subsections) {
      for (const item of sub.items) {
        if (!item.done) {
          items.push({
            ...item,
            sectionTitle: sec.title,
            subsectionTitle: sub.title,
          });
        }
      }
    }
  }
  return items;
}

/**
 * Classify raw text into { sectionNum, sectionTitle, subsectionTitle }.
 */
function classify(text) {
  const t = (text || '').trim().toLowerCase();
  if (!t) return { sectionNum: 6, sectionTitle: '6. Testing / Logs (Non-Ideation Entries)', subsectionTitle: '' };

  if ((/^(test|debug|testing|debug test|debug from curl|test idea for automation)$/.test(t) || (/\b(test|debug)\b/.test(t) && t.length < 18))) {
    return { sectionNum: 6, sectionTitle: '6. Testing / Logs (Non-Ideation Entries)', subsectionTitle: '' };
  }
  if (/\b(job|apply|naukri|iim jobs|resume|application)\b/.test(t) ||
      /apply\s*[:\-]?\s*(nile|accurate|microsoft)/i.test(t) ||
      /send(ing)?\s+\d+\s+email/i.test(t) || /fix\s+(naukri|iim)/i.test(t)) {
    return { sectionNum: 2, sectionTitle: '2. Career / Job Search', subsectionTitle: '' };
  }
  if (/\b(credit card|form 80g|rent|tax saving|marriott|bonvoy)\b/.test(t) ||
      /adjust\s+rent|gather\s+form|identify.*fuel/i.test(t)) {
    return { sectionNum: 3, sectionTitle: '3. Finance & Credit', subsectionTitle: '' };
  }
  if (/\b(learn|options trading|sell options)\b/.test(t) && !/\b(job|apply|build)\b/.test(t)) {
    return { sectionNum: 4, sectionTitle: '4. Learning / Skill Development', subsectionTitle: '' };
  }
  if (/^task\s*[-–]?\s*/i.test(t) || /\b(save|order|fix|gather|watch|policy|medicine|pin)\b/.test(t)) {
    const opsKeywords = /(save|order|fix|gather|watch|policy|medicine|pin|drive|zaggle)/i;
    if (opsKeywords.test(t) || /task\s*[-–]/i.test(t)) {
      return { sectionNum: 5, sectionTitle: '5. Operations / Personal Tasks', subsectionTitle: '' };
    }
  }

  if (/\b(basketball|workout|exercise)\b/.test(t)) {
    return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'AI + Sports' };
  }
  if (/\b(linkedin|youtube|post|short)\b/.test(t) || /email to companies/i.test(t)) {
    return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'AI + Content / Thought Leadership' };
  }
  if (/\b(car|traffic|wearable|android auto|fuel|cover car)\b/.test(t)) {
    return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'Mobility / Car Tech' };
  }
  if (/\b(warranty|digitaliz|playstore|play store|host a game)\b/.test(t)) {
    return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'Digital Infrastructure' };
  }
  if (/\b(clawdbot|automation|chatgpt|extract|apk|cursor|codex|gemini|adobe|cold mail)\b/.test(t) ||
      /\b(implement|explore|build)\b/.test(t)) {
    return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'AI & Automation' };
  }

  return { sectionNum: 1, sectionTitle: '1. Product / App Ideas', subsectionTitle: 'AI & Automation' };
}

function normalizeForDedup(text) {
  return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function alreadyInIdeaBank(ideaBankContent, text) {
  const norm = normalizeForDedup(text);
  const normStripped = normalizeForDedup(text.replace(/^task\s*[-–]?\s*/i, ''));
  const { sections } = parseIdeaBank(ideaBankContent);
  for (const sec of sections) {
    for (const sub of sec.subsections) {
      for (const item of sub.items) {
        const itemNorm = normalizeForDedup(item.text);
        const itemStripped = normalizeForDedup(item.text.replace(/^task\s*[-–]?\s*/i, ''));
        if (itemNorm === norm || itemNorm === normStripped || itemStripped === norm || itemStripped === normStripped) return true;
      }
    }
  }
  return false;
}

function formatForIdeaBank(text) {
  let t = (text || '').trim().replace(/\s+/g, ' ');
  t = t.replace(/^task\s*[-–]?\s*/i, '').trim();
  t = t.replace(/^idea\s+of\s+the\s+day\s*:?\s*/i, '').trim();
  t = t.replace(/^not an idea but[^:]*:\s*/i, '').trim();
  return t;
}

/**
 * Insert a new bullet into IdeaBank at the correct section/subsection.
 * Finds last * line in target block and appends after it.
 */
function insertIntoIdeaBank(content, text, classification) {
  const bullet = `* ${text}`;
  const { sectionTitle, subsectionTitle } = classification;

  const sectionRe = new RegExp(`(###\\s+${escapeRe(sectionTitle)}\\s*\\n)([\\s\\S]*?)(?=\\n###\\s|\\n---\\s*\\n|\\Z)`, 'm');
  const m = content.match(sectionRe);
  if (!m) {
    return content.trimEnd() + `\n\n### ${sectionTitle}\n\n${subsectionTitle ? '**' + subsectionTitle + '**\n\n' : ''}${bullet}\n\n`;
  }

  let block = m[2];
  if (subsectionTitle) {
    const subRe = new RegExp(`(\\*\\*${escapeRe(subsectionTitle)}\\*\\*\\s*\\n)([\\s\\S]*?)(?=\\n\\*\\*|\\n###|\\n---|\\Z)`, 'm');
    const subM = block.match(subRe);
    if (subM) {
      const subBlock = subM[2];
      const lastItem = subBlock.match(/^(\*\s+.+)$/m);
      const insertAfter = lastItem ? lastItem[1] : subBlock.trim();
      const newSubBlock = subBlock.replace(
        new RegExp(escapeRe(insertAfter) + '(?=\\s*\\n|$)'),
        insertAfter + '\n' + bullet
      );
      if (newSubBlock === subBlock) {
        block = block.replace(subRe, (_, prefix, _sub) => prefix + _sub + '\n' + bullet + '\n');
      } else {
        block = block.replace(subRe, (_, prefix) => prefix + newSubBlock);
      }
    } else {
      block = block + '\n**' + subsectionTitle + '**\n\n' + bullet + '\n';
    }
  } else {
    const lastItem = block.match(/^(\*\s+.+)$/m);
    if (lastItem) {
      const insertAfter = lastItem[1];
      block = block.replace(
        new RegExp(escapeRe(insertAfter) + '(?=\\s*\\n|$)'),
        insertAfter + '\n' + bullet
      );
    } else {
      block = block + '\n' + bullet + '\n';
    }
  }

  return content.replace(sectionRe, (_, prefix) => prefix + block);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  parseIdeaBank,
  parseItemLine,
  getNonDoneItems,
  classify,
  normalizeForDedup,
  alreadyInIdeaBank,
  formatForIdeaBank,
  insertIntoIdeaBank,
};
