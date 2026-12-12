import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type * as ErrorModule from "./error";

const require = createRequire(import.meta.url);
const { extractErrorReason, extractErrorDetails } = require("./error.ts") as typeof ErrorModule;

describe("extractErrorReason", () => {
  it("extracts Error.message and optional cause/digest", () => {
    const err = new Error("Failed to fetch", {
      cause: new Error("ECONNREFUSED"),
    }) as Error & { digest?: string };
    err.digest = "12345";

    assert.equal(
      extractErrorReason(err, "Fallback"),
      "Failed to fetch (ECONNREFUSED · ref 12345)",
    );
  });

  it("extracts PostgREST-style error objects", () => {
    const err = {
      message: "duplicate key value violates unique constraint",
      code: "23505",
      hint: "Use a unique name",
    };
    assert.equal(
      extractErrorReason(err, "Fallback"),
      "duplicate key value violates unique constraint (Use a unique name · code 23505)",
    );
  });

  it("reports offline status clearly", () => {
    assert.equal(
      extractErrorReason(new Error("Load failed"), "Fallback", {
        isOnline: false,
      }),
      "You appear to be offline — could not reach the server.",
    );
  });

  it("simplifies stripped Next.js production server action error with digest", () => {
    const err = new Error(
      "An error occurred in the Server Components render. The specific message is omitted in production builds...",
    ) as Error & { digest?: string };
    err.digest = "NEXT_HTTP_ERROR_FALLBACK";

    assert.equal(
      extractErrorReason(err, "Fallback"),
      "Server error while saving (ref NEXT_HTTP_ERROR_FALLBACK).",
    );
  });

  it("falls back cleanly when error has no message", () => {
    assert.equal(extractErrorReason(null, "Could not save."), "Could not save.");
    assert.equal(extractErrorReason(new Error(""), "Could not save."), "Could not save.");
  });
});

describe("extractErrorDetails", () => {
  it("extracts structured metadata without undefined keys", () => {
    const err = new TypeError("NetworkError") as TypeError & {
      digest?: string;
      code?: string;
    };
    err.digest = "abc";
    err.code = "57014";

    assert.deepEqual(extractErrorDetails(err, { isOnline: true }), {
      error_name: "TypeError",
      digest: "abc",
      code: "57014",
    });
  });

  it("records offline flag when offline", () => {
    assert.deepEqual(extractErrorDetails(new Error("fail"), { isOnline: false }), {
      online: false,
    });
  });
});
