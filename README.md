# Idea Pipeline

A personal idea management system. Send ideas to a Telegram bot → they land in a structured IdeaBank, organised by source and category, with daily surfacing and evaluation workflows.

## Why

Good ideas were getting lost in Telegram messages and random notes. This system captures fast and organises later — no friction at capture time, structure added automatically.

## How it works

1. Send an idea to the Telegram bot
2. `capture-handler.js` appends it to IdeaDump
3. `reorg-ideabank-by-source.js` organises IdeaDump into a hierarchical IdeaBank
4. `daily-selection.js` surfaces the best ideas each morning
5. `evaluate-new-ideas.js` runs evaluation on new additions

## Stack

Node.js · Telegram Bot API · GitHub Actions

## Files

```
scripts/
├── capture-handler.js          # Telegram capture → IdeaDump
├── daily-selection.js          # Daily idea surfacing
├── evaluate-new-ideas.js       # Evaluation workflow
├── ideabank-utils.js           # Formatting and classification
└── reorg-ideabank-by-source.js # Organisation utility
```
