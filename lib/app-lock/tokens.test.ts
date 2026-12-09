import assert from "node:assert/strict";
import test from "node:test";
import { isRelockSeconds, unlockTtlSeconds } from "./constants.ts";
import {
  isUnlockedFor,
  lastInteractiveSignIn,
  signToken,
  verifyToken,
  type UnlockToken,
} from "./tokens.ts";

const SECRET = "test-secret-test-secret-test-secret-0123456789";
const NOW = 1_800_000_000;

const unlock = (over: Partial<UnlockToken> = {}): UnlockToken => ({
  t: "unlock",
  uid: "user-1",
  sid: "session-1",
  state: "unlocked",
  exp: NOW + 600,
  ...over,
});

test("signed tokens round-trip", async () => {
  const token = await signToken(unlock(), SECRET);
  const back = await verifyToken(token, "unlock", SECRET, NOW);
  assert.deepEqual(back, unlock());
});

test("tampered payloads and signatures are rejected", async () => {
  const token = await signToken(unlock(), SECRET);
  const [body, sig] = token.split(".");
  const forgedBody = Buffer.from(JSON.stringify(unlock({ uid: "attacker" })))
    .toString("base64url");
  assert.equal(await verifyToken(`${forgedBody}.${sig}`, "unlock", SECRET, NOW), null);
  assert.equal(await verifyToken(`${body}.${sig.slice(0, -2)}AA`, "unlock", SECRET, NOW), null);
  assert.equal(await verifyToken(`${body}.${sig}.x`, "unlock", SECRET, NOW), null);
  assert.equal(await verifyToken("garbage", "unlock", SECRET, NOW), null);
  assert.equal(await verifyToken(token, "unlock", `${SECRET}-other`, NOW), null);
});

test("expired tokens and wrong token types are rejected", async () => {
  const token = await signToken(unlock({ exp: NOW - 1 }), SECRET);
  assert.equal(await verifyToken(token, "unlock", SECRET, NOW), null);
  const state = await signToken(
    { t: "state", uid: "user-1", enabled: true, relock: 60, exp: NOW + 60 },
    SECRET,
  );
  assert.equal(await verifyToken(state, "unlock", SECRET, NOW), null);
  assert.ok(await verifyToken(state, "state", SECRET, NOW));
});

test("an unlock only counts for the same user, session and unlocked state", () => {
  assert.equal(isUnlockedFor(unlock(), "user-1", "session-1"), true);
  assert.equal(isUnlockedFor(unlock(), "user-1", "session-2"), false);
  assert.equal(isUnlockedFor(unlock(), "user-2", "session-1"), false);
  assert.equal(isUnlockedFor(unlock({ state: "locked" }), "user-1", "session-1"), false);
  assert.equal(isUnlockedFor(null, "user-1", "session-1"), false);
});

test("relock options and the server idle floor", () => {
  assert.equal(isRelockSeconds(60), true);
  assert.equal(isRelockSeconds(61), false);
  assert.equal(unlockTtlSeconds(0), 900);
  assert.equal(unlockTtlSeconds(14400), 14400);
});

test("lastInteractiveSignIn ignores token refreshes", () => {
  assert.equal(
    lastInteractiveSignIn([
      { method: "password", timestamp: 100 },
      { method: "token_refresh", timestamp: 900 },
    ]),
    100,
  );
  assert.equal(lastInteractiveSignIn(undefined), null);
  assert.equal(lastInteractiveSignIn([{ method: "otp", timestamp: 5 }]), 5);
});

test("sanitizeNextPath only allows in-app relative paths", async () => {
  const { sanitizeNextPath } = await import("./next-path.ts");
  assert.equal(sanitizeNextPath("/month?m=2026-12"), "/month?m=2026-12");
  assert.equal(sanitizeNextPath("//evil.com"), "/dashboard");
  assert.equal(sanitizeNextPath("/\\evil.com"), "/dashboard");
  assert.equal(sanitizeNextPath("https://evil.com"), "/dashboard");
  assert.equal(sanitizeNextPath("/lock"), "/dashboard");
  assert.equal(sanitizeNextPath(undefined), "/dashboard");
});
