import { openInboundDb } from '../db/connection.js';
import { getSessionRouting } from '../db/session-routing.js';
import { registerTools } from './server.js';

registerTools([{
  tool: {
    name: 'search_notes',
    description: 'Find earlier saved text and voice transcripts in the current private Telegram chat.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword or phrase. With no query, returns recent notes.' },
        before_message: { type: 'integer', description: 'The current question’s message ID. Only earlier notes are searched.' },
        since: { type: 'string', description: 'Earliest UTC date, inclusive, in YYYY-MM-DD format.' },
        through: { type: 'string', description: 'Latest UTC date, inclusive, in YYYY-MM-DD format.' },
      },
      required: ['before_message'],
      additionalProperties: false,
    },
  },
  handler: async ({ query, before_message, since, through }) => {
    const routing = getSessionRouting();
    const date = (value: unknown) => value === undefined || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
    if (routing.channel_type !== 'telegram' || !/^telegram:[1-9][0-9]*$/.test(routing.platform_id ?? '')
        || typeof before_message !== 'number' || !Number.isSafeInteger(before_message) || before_message < 1
        || !date(since) || !date(through)) {
      return { isError: true, content: [{ type: 'text', text: 'Use this tool from the private Telegram chat with a valid message ID and date range.' }] };
    }
    const keyword = typeof query === 'string' ? query.trim().slice(0, 200) : '';
    const db = openInboundDb();
    try {
      const notes = db.prepare(`
        SELECT seq AS message, timestamp, substr(json_extract(content, '$.text'), 1, 3000) AS text
        FROM messages_in
        WHERE kind = 'chat-sdk' AND channel_type = 'telegram' AND platform_id = ? AND seq < ?
          AND coalesce(json_extract(content, '$.zoyaStatus'), 'text') IN ('text', 'voice')
          AND length(trim(json_extract(content, '$.text'))) > 0
          AND instr(lower(json_extract(content, '$.text')), lower(?)) > 0
          AND substr(timestamp, 1, 10) >= ? AND substr(timestamp, 1, 10) <= ?
        ORDER BY seq DESC LIMIT 12
      `).all(routing.platform_id, before_message, keyword, typeof since === 'string' ? since : '',
        typeof through === 'string' ? through : '9999-12-31');
      return { content: [{ type: 'text', text: JSON.stringify(notes) }] };
    } finally {
      db.close();
    }
  },
}]);
