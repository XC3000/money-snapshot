import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type * as NaturalDateModule from "./natural-date";

const require = createRequire(import.meta.url);
const { parseNaturalDate, describeDate } = require(
  "./natural-date.ts",
) as typeof NaturalDateModule;

// Reference: Wednesday 9 Dec 2026, local time.
const REF = new Date(2026, 11, 9, 12, 0, 0);

function iso(text: string) {
  return parseNaturalDate(text, REF)?.iso ?? null;
}

describe("parseNaturalDate — natural month names", () => {
  it("parses day + month in many spellings", () => {
    assert.equal(iso("25 August"), "2026-08-25");
    assert.equal(iso("25th Aug"), "2026-08-25");
    assert.equal(iso("25-aug"), "2026-08-25");
    assert.equal(iso("25aug"), "2026-08-25");
    assert.equal(iso("1st of March"), "2026-03-01");
    assert.equal(iso("on 3 sept"), "2026-09-03");
  });

  it("parses month + day", () => {
    assert.equal(iso("Aug 25"), "2026-08-25");
    assert.equal(iso("August 25th"), "2026-08-25");
    assert.equal(iso("aug 25, 2025"), "2025-08-25");
  });

  it("rolls a year-less future date back to last year", () => {
    const m = parseNaturalDate("12th December", REF)!;
    assert.equal(m.iso, "2025-12-12");
    assert.equal(m.inferredYear, true);
    assert.equal(m.rolledBack, true);
    assert.equal(m.isFuture, false);

    assert.equal(iso("25 dec"), "2025-12-25");
    // Past (or today) in the current year stays in the current year.
    const past = parseNaturalDate("5 dec", REF)!;
    assert.equal(past.iso, "2026-12-05");
    assert.equal(past.rolledBack, false);
    assert.equal(iso("9 dec"), "2026-12-09");
  });

  it("accepts explicit years and flags explicit future dates", () => {
    assert.equal(iso("25th of aug '24"), "2024-08-25");
    assert.equal(iso("25 Aug 2025"), "2025-08-25");
    const future = parseNaturalDate("25 dec 2026", REF)!;
    assert.equal(future.iso, "2026-12-25");
    assert.equal(future.isFuture, true);
    assert.equal(future.inferredYear, false);
  });

  it("walks Feb 29 back to the last leap year and rejects impossible dates", () => {
    assert.equal(iso("29 feb"), "2024-02-29");
    assert.equal(iso("31 feb"), null);
    assert.equal(iso("31/02/2026"), null);
  });

  it("can treat a trailing 4-digit number as something other than a year", () => {
    const m = parseNaturalDate("25 aug 2000 rent", REF, {
      allowBareYear: false,
    })!;
    assert.equal(m.iso, "2026-08-25");
    assert.equal(m.end, "25 aug".length);
  });
});

describe("parseNaturalDate — relative & numeric", () => {
  it("handles relative keywords", () => {
    assert.equal(iso("today"), "2026-12-09");
    assert.equal(iso("yesterday"), "2026-12-08");
    assert.equal(iso("yday"), "2026-12-08");
    assert.equal(iso("day before yesterday"), "2026-12-07");
    assert.equal(iso("3 days ago"), "2026-12-06");
    assert.equal(iso("2d ago"), "2026-12-07");
    assert.equal(iso("a week ago"), "2026-12-02");
    assert.equal(iso("last week"), "2026-12-02");
  });

  it("never recognises future keywords", () => {
    assert.equal(iso("tomorrow"), null);
    assert.equal(iso("tom"), null);
  });

  it("resolves weekdays to the most recent past occurrence", () => {
    assert.equal(iso("sunday"), "2026-12-06");
    assert.equal(iso("last friday"), "2026-12-04");
    assert.equal(iso("on wed"), "2026-12-09");
    assert.equal(iso("last wednesday"), "2026-12-02");
    // Short forms alone are ordinary words.
    assert.equal(iso("sun pharma"), null);
  });

  it("parses numeric formats with the same no-future rule", () => {
    assert.equal(iso("25/08"), "2026-08-25");
    assert.equal(iso("25/12"), "2025-12-25");
    assert.equal(iso("25-08-25"), "2025-08-25");
    assert.equal(iso("25/08/2025"), "2025-08-25");
    assert.equal(iso("2025-08-25"), "2025-08-25");
    assert.equal(iso("19052000"), "2000-05-19");
    assert.equal(iso("date 19052000"), "2000-05-19");
  });

  it("does not mistake decimals for dates", () => {
    assert.equal(iso("450.50"), null);
    assert.equal(iso("25.08"), null);
  });

  it("parses bare ordinals as this month, else last month", () => {
    assert.equal(iso("3rd"), "2026-12-03");
    assert.equal(iso("12th"), "2026-11-12");
    assert.equal(iso("31st"), "2026-10-31");
    // A bare number is not a date.
    assert.equal(iso("12"), null);
  });

  it("reports spans including on/date prefixes", () => {
    const text = "450 on 25 aug lunch";
    const m = parseNaturalDate(text, REF)!;
    assert.equal(text.slice(m.start, m.end), "on 25 aug");
  });
});

describe("describeDate", () => {
  it("uses friendly labels", () => {
    assert.equal(describeDate("2026-12-09", REF), "Today");
    assert.equal(describeDate("2026-12-08", REF), "Yesterday");
    assert.match(describeDate("2026-08-25", REF), /25 Aug/);
    assert.doesNotMatch(describeDate("2026-08-25", REF), /2026/);
    assert.match(describeDate("2025-12-25", REF), /2025/);
  });
});
