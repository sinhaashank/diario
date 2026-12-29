import { Database } from 'bun:sqlite';
import { closeSync, openSync } from 'node:fs';

export interface SourceMessage {
  id: string;
  seq: number;
  timestamp: string;
  platform_id: string;
}

export function openJournal(filename = '/workspace/agent/diario.sqlite'): Database {
  if (filename !== ':memory:') closeSync(openSync(filename, 'a', 0o600));
  const db = new Database(filename);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY,
      chat_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      day TEXT NOT NULL,
      text TEXT NOT NULL,
      normalized TEXT NOT NULL,
      UNIQUE (chat_id, source_id),
      UNIQUE (chat_id, day, normalized)
    );
    CREATE INDEX IF NOT EXISTS entries_by_chat_and_date ON entries (chat_id, timestamp);
  `);
  return db;
}

export function saveEntry(db: Database, source: SourceMessage, text: string) {
  const normalized = text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').replace(/[.!?…]+$/u, '').trim();
  if (!normalized) throw new Error('A journal entry must contain text.');
  const day = source.timestamp.slice(0, 10);

  return db.transaction(() => {
    const status = db.prepare(`
      INSERT INTO entries (chat_id, source_id, timestamp, day, text, normalized)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
    `).run(source.platform_id, source.id, source.timestamp, day, text, normalized);
    if (status.changes) return { id: Number(status.lastInsertRowid), saved: true };

    const existing = db.prepare(`
      SELECT id FROM entries WHERE chat_id = ? AND (source_id = ? OR (day = ? AND normalized = ?))
      ORDER BY source_id = ? DESC LIMIT 1
    `).get(source.platform_id, source.id, day, normalized, source.id) as { id: number };
    return { id: existing.id, saved: false };
  })();
}

export function searchEntries(db: Database, source: SourceMessage, keyword: string, since: string, through: string) {
  return db.prepare(`
    SELECT id, timestamp, text FROM entries
    WHERE chat_id = ? AND source_id != ? AND timestamp <= ?
      AND day >= ? AND day <= ? AND instr(lower(text), lower(?)) > 0
    ORDER BY timestamp DESC, id DESC LIMIT 12
  `).all(source.platform_id, source.id, source.timestamp, since, through, keyword);
}
