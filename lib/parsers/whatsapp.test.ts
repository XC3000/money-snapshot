import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractLeadingWhatsAppHeader,
  parseWhatsAppMessages,
} from "./whatsapp.ts";

// Reference: Sunday 13 Dec 2026
const REF = new Date(2026, 11, 13, 21, 30, 0);

describe("parseWhatsAppMessages", () => {
  it("parses copied WhatsApp Web/Desktop multi-message transcripts", () => {
    const raw = `[11/12, 00:41] Richard: INR 1,208.78 spent using ICICI Bank Card XX1004 on 11-Dec-26 on AMAZON PAY IN G. Avl Limit: INR 2,53,455.49. If not you, call 1800 2662/SMS BLOCK 1004 to 9215676766
[11/12, 00:41] Richard: 330 Myntra`;

    const msgs = parseWhatsAppMessages(raw, REF);
    assert.equal(msgs.length, 2);

    assert.equal(msgs[0].sender, "Richard");
    assert.equal(msgs[0].occurredOn, "2026-12-11");
    assert.equal(msgs[0].occurredAt, "00:41:00");
    assert.match(msgs[0].body, /^INR 1,208\.78 spent/);

    assert.equal(msgs[1].sender, "Richard");
    assert.equal(msgs[1].occurredOn, "2026-12-11");
    assert.equal(msgs[1].occurredAt, "00:41:00");
    assert.equal(msgs[1].body, "330 Myntra");
  });

  it("supports Android export format, iOS seconds + narrow-space AM/PM, and multi-line bodies", () => {
    const raw = `\u200e[11/12/2026, 8:47:12\u202fPM] Richard: Paid successfully ₹450
Paid to
Swiggy
10/12/26, 9:15 am - Ana: 180 coffee <This message was edited>
[11/12, 10:00] Richard: <Media omitted>
[11/12, 10:01] Richard: Messages and calls are end-to-end encrypted.`;

    const msgs = parseWhatsAppMessages(raw, REF);
    assert.equal(msgs.length, 2);

    assert.equal(msgs[0].occurredOn, "2026-12-11");
    assert.equal(msgs[0].occurredAt, "20:47:12");
    assert.equal(msgs[0].body, "Paid successfully ₹450\nPaid to\nSwiggy");

    assert.equal(msgs[1].sender, "Ana");
    assert.equal(msgs[1].occurredOn, "2026-12-10");
    assert.equal(msgs[1].occurredAt, "09:15:00");
    assert.equal(msgs[1].body, "180 coffee");
  });

  it("rolls yearless dates back when needed and falls back to MM/DD when month > 12", () => {
    const raw = `[25/12, 14:00] Richard: 900 gift
[12/28, 18:30] Richard: 400 snacks`;

    const msgs = parseWhatsAppMessages(raw, REF);
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].occurredOn, "2025-12-25");
    assert.equal(msgs[1].occurredOn, "2025-12-28");
  });

  it("returns empty array when no WhatsApp headers exist", () => {
    assert.deepEqual(parseWhatsAppMessages("330 Myntra\n450 Swiggy", REF), []);
  });
});

describe("extractLeadingWhatsAppHeader", () => {
  it("reports exact raw-input offsets for single pasted WhatsApp messages", () => {
    const input = "[11/12, 00:41] Richard: 330 Myntra";
    const header = extractLeadingWhatsAppHeader(input, REF);
    assert.ok(header);
    assert.equal(header.occurredOn, "2026-12-11");
    assert.equal(header.occurredAt, "00:41:00");
    assert.equal(header.sender, "Richard");
    assert.equal(input.slice(header.dateTokenStart, header.dateTokenEnd), "[11/12, 00:41]");
    assert.equal(input.slice(header.headerEnd), "330 Myntra");
  });
});
