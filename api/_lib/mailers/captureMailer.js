/**
 * CaptureMailer — development mail transport.
 *
 * Instead of sending anything, every outgoing email is appended as one JSON
 * line to an outbox file (GIFTLOOP_OUTBOX_FILE, default
 * .giftloop-data/outbox.jsonl). Tests read the outbox to prove invites were
 * "sent" with the right recipients and links. No real email ever leaves the
 * machine through this transport and no API key is involved.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

export class CaptureMailer {
  constructor(outboxPath) {
    this.outboxPath = outboxPath || process.env.GIFTLOOP_OUTBOX_FILE || '.giftloop-data/outbox.jsonl';
  }

  async send({ to, subject, text, html }) {
    const record = {
      id: `capture_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      capturedAt: new Date().toISOString(),
      to,
      subject,
      text,
      html: html || null,
    };
    await fs.mkdir(path.dirname(this.outboxPath), { recursive: true });
    await fs.appendFile(this.outboxPath, `${JSON.stringify(record)}\n`, 'utf8');
    return { id: record.id, captured: true };
  }
}
