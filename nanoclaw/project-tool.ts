import { openInboundDb } from '../db/connection.js';
import { getSessionRouting } from '../db/session-routing.js';
import { openJournal, saveEntry, searchEntries, type SourceMessage } from './journal.js';
import { registerTools } from './server.js';

function findSource(seq: unknown): SourceMessage | null {
  const routing = getSessionRouting();
  if (routing.channel_type !== 'telegram' || !/^telegram:[1-9][0-9]*$/.test(routing.platform_id ?? '')
      || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) {
    return null;
  }
  const db = openInboundDb();
  try {
    return db.prepare(`
      SELECT id, seq, timestamp, platform_id FROM messages_in
      WHERE seq = ? AND kind = 'chat-sdk' AND channel_type = 'telegram' AND platform_id = ?
    `).get(seq, routing.platform_id) as SourceMessage | null;
  } finally {
    db.close();
  }
}

function failure(text: string) {
  return { isError: true, content: [{ type: 'text' as const, text }] };
}

function result(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

const date = (value: unknown) => value === undefined || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));

registerTools([
  {
    tool: {
      name: 'save_journal_entry',
      description: 'Save a faithful, cleaned entry for a message in the private journal.',
      inputSchema: {
        type: 'object',
        properties: {
          message: { type: 'integer', description: 'The original inbound message ID shown in the conversation.' },
          text: { type: 'string', description: 'The cleaned journal entry in the user’s first-person voice.' },
        },
        required: ['message', 'text'],
        additionalProperties: false,
      },
    },
    handler: async ({ message, text }) => {
      const source = findSource(message);
      if (!source || typeof text !== 'string' || !text.trim() || text.length > 6000) {
        return failure('Supply the private inbound message ID and a nonempty cleaned entry of up to 6,000 characters.');
      }
      const db = openJournal();
      try {
        return result(saveEntry(db, source, text.trim()));
      } finally {
        db.close();
      }
    },
  },
  {
    tool: {
      name: 'search_notes',
      description: 'Find earlier saved journal entries in the current private Telegram chat.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional keyword or phrase. Omit for recent entries.' },
          before_message: { type: 'integer', description: 'The current question’s message ID.' },
          since: { type: 'string', description: 'Earliest UTC date, inclusive, in YYYY-MM-DD format.' },
          through: { type: 'string', description: 'Latest UTC date, inclusive, in YYYY-MM-DD format.' },
        },
        required: ['before_message'],
        additionalProperties: false,
      },
    },
    handler: async ({ query, before_message, since, through }) => {
      const source = findSource(before_message);
      if (!source || !date(since) || !date(through)) {
        return failure('Supply the private inbound message ID and a valid date range.');
      }
      const keyword = typeof query === 'string' ? query.trim().slice(0, 200) : '';
      const start = typeof since === 'string' ? since : '';
      const end = typeof through === 'string' ? through : '9999-12-31';
      const journal = openJournal();
      const inbound = openInboundDb();
      try {
        const entries = searchEntries(journal, source, keyword, start, end) as Array<{ timestamp: string }>;
        // The previous journal version stored entries directly in this conversation.
        const previous = inbound.prepare(`
          SELECT timestamp, seq AS original_message, substr(json_extract(content, '$.text'), 1, 3000) AS text
          FROM messages_in
          WHERE kind = 'chat-sdk' AND channel_type = 'telegram' AND platform_id = ? AND seq < ?
            AND json_extract(content, '$.zoyaStatus') IN ('text', 'voice')
            AND instr(lower(json_extract(content, '$.text')), lower(?)) > 0
            AND substr(timestamp, 1, 10) BETWEEN ? AND ?
          ORDER BY seq DESC LIMIT 12
        `).all(source.platform_id, source.seq, keyword, start, end) as Array<{ timestamp: string }>;
        return result([...entries, ...previous].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 12));
      } finally {
        journal.close();
        inbound.close();
      }
    },
  },
]);
