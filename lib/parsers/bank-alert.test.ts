import assert from "node:assert/strict";
import test from "node:test";
import type { AccountRecord, CategoryRecord } from "../types/finance.ts";
import { parseBankAlerts, payeeHintKey } from "./bank-alert.ts";

const ACCOUNTS: AccountRecord[] = [
  {
    id: "acc-hdfc",
    name: "HDFC Savings",
    type: "bank",
    opening_balance: 0,
    current_balance: 50000,
    archived: false,
    is_default: false,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "acc-indusind",
    name: "IndusInd Credit Card 7420",
    type: "card",
    opening_balance: 0,
    current_balance: 0,
    archived: false,
    is_default: false,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "acc-sbi",
    name: "SBI Card 7093",
    type: "card",
    opening_balance: 0,
    current_balance: 0,
    archived: false,
    is_default: false,
    created_at: "2026-01-01T00:00:00Z",
  },
];

const CATEGORIES: CategoryRecord[] = [
  {
    id: "cat-food",
    name: "Food & Dining",
    kind: "expense",
    icon: "tb-kitchen",
    color: "var(--chart-3)",
    is_default: true,
  },
  {
    id: "cat-groc",
    name: "Groceries",
    kind: "expense",
    icon: "tb-cart",
    color: "var(--chart-1)",
    is_default: true,
  },
  {
    id: "cat-edu",
    name: "Education",
    kind: "expense",
    icon: "tb-school",
    color: "var(--chart-6)",
    is_default: true,
  },
  {
    id: "cat-shop",
    name: "Shopping",
    kind: "expense",
    icon: "tb-bag",
    color: "var(--chart-7)",
    is_default: true,
  },
  {
    id: "cat-other",
    name: "Other",
    kind: "expense",
    icon: "tb-tag",
    color: "var(--cat-16)",
    is_default: true,
  },
  {
    id: "cat-inc-other",
    name: "Other",
    kind: "income",
    icon: "plus-circle",
    color: "var(--chart-8)",
    is_default: true,
  },
];

const REFERENCE_DATE = new Date(2026, 11, 10, 2, 0, 0);

const SAMPLE_THREAD = `
Transaction Alert - IndusInd Bank Credit Card
Inbox

transactionalert@indusind.com
Wed, Dec 9, 11:19 PM
to me

The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:19:26 pm at Upi Faraaz Rahman is Approved. Available Limit: INR 154,197.58.

In case you have not authorized this transaction, you can block your Credit Card instantly by sending SMS BLOCK 7420 to 5676757 from your registered mobile number. Please call 18602677777 for further queries.

transactionalert@indusind.com
Wed, Dec 9, 11:31 PM
The transaction on your IndusInd Bank Credit Card ending 7420 for INR 74.00 on 09-12-2026 11:31:02 pm at Upi Noori Store is Approved. Available Limit: INR 154,123.58.

transactionalert@indusind.com
Wed, Dec 9, 11:31 PM
The transaction on your IndusInd Bank Credit Card ending 7420 for INR 7.00 on 09-12-2026 11:31:35 pm at Upi M22zrep1xfnp6 is Approved. Available Limit: INR 154,116.58.

transactionalert@indusind.com
Wed, Dec 9, 11:42 PM
The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:42:53 pm at Upi Md Hussain is Approved. Available Limit: INR 153,966.58.

Dear Cardholder,
This is to inform you that,
Rs.950.00 spent on your SBI Credit Card ending 7093 at ZARA0841955 on 06/12/26. Trxn. not done by you? Report at https://sbicard.com/Dispute .
Exclusive offer! Now convert your purchases of Rs.200 and above into Flexipay EMIs with SBI Card. Minimum Booking Amount: Rs.2500. [Click here](https://trkt.aclemails.com/example)

SBI Card Transaction Alert
Sun, Dec 6, 8:54 PM
Dear Cardholder, This is to inform you that, Rs.252.95 spent on your SBI Credit Card ending 7093 at TheLoretoHouseEducat on 06/12/26. Trxn. not done by you? Rep

SBI Card Transaction Alert <onlinesbicard@sbicard.com>
Mon, Dec 7, 1:11 AM
Dear Cardholder,
This is to inform you that,
Rs.745.00 spent on your SBI Credit Card ending 7093 at FashnearTechnologies on 07/12/26. Trxn. not done by you? Report at https://sbicard.com/Dispute .
Exclusive offer! Now convert your purchases of Rs.200 and above into Flexipay EMIs with SBI Card. Minimum Booking Amount: Rs.2500.
`;

test("parseBankAlerts extracts multi-alert IndusInd and SBI email threads cleanly without promo/limit noise", () => {
  const results = parseBankAlerts(SAMPLE_THREAD, {
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    referenceDate: REFERENCE_DATE,
  });

  assert.equal(results.length, 7);

  // 1. IndusInd INR 150 Upi Faraaz Rahman
  assert.equal(results[0].amount, 150);
  assert.equal(results[0].occurredOn, "2026-12-09");
  assert.equal(results[0].title, "Faraaz Rahman");
  assert.equal(results[0].last4, "7420");
  assert.equal(results[0].matchedAccountId, "acc-indusind");

  // 2. IndusInd INR 74 Upi Noori Store -> Groceries
  assert.equal(results[1].amount, 74);
  assert.equal(results[1].title, "Noori Store");
  assert.equal(results[1].suggestedCategoryId, "cat-groc");

  // 3. IndusInd INR 7 Upi M22zrep1xfnp6 -> raw UPI handle becomes a readable title
  assert.equal(results[2].amount, 7);
  assert.equal(results[2].title, "UPI payment");
  assert.match(results[2].description, /M22zrep1xfnp6/);
  assert.equal(results[0].occurredAt, "23:19:26");

  // 4. IndusInd INR 150 Upi Md Hussain (same amount & date, distinct payee!)
  assert.equal(results[3].amount, 150);
  assert.equal(results[3].title, "Md Hussain");
  assert.equal(results[3].matchedAccountId, "acc-indusind");

  // 5. SBI Rs.950 ZARA0841955 -> Shopping + ZARA
  assert.equal(results[4].amount, 950);
  assert.equal(results[4].occurredOn, "2026-12-06");
  assert.equal(results[4].title, "ZARA");
  assert.equal(results[4].last4, "7093");
  assert.equal(results[4].matchedAccountId, "acc-sbi");
  assert.equal(results[4].suggestedCategoryId, "cat-shop");

  // 6. SBI Rs.252.95 TheLoretoHouseEducat -> Education + CamelCase split
  assert.equal(results[5].amount, 252.95);
  assert.equal(results[5].occurredOn, "2026-12-06");
  assert.equal(results[5].title, "The Loreto House Educat");
  assert.equal(results[5].suggestedCategoryId, "cat-edu");

  // 7. SBI Rs.745 FashnearTechnologies -> Shopping + CamelCase split
  assert.equal(results[6].amount, 745);
  assert.equal(results[6].occurredOn, "2026-12-07");
  assert.equal(results[6].title, "Fashnear Technologies");
  assert.equal(results[6].suggestedCategoryId, "cat-shop");
});

test("parseBankAlerts handles generic HDFC/ICICI UPI debit and credit SMS", () => {
  const sms = `
INR 450.00 debited from HDFC A/c XX9912 on 08-12-26 to Swiggy. Avl Bal INR 19,200.

Rs. 2,500.00 credited to HDFC Bank A/c *9912 on 05/12/2026 from ACME CORP REFUND.
  `;

  const results = parseBankAlerts(sms, {
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    referenceDate: REFERENCE_DATE,
  });

  assert.equal(results.length, 2);
  assert.equal(results[0].kind, "expense");
  assert.equal(results[0].amount, 450);
  assert.equal(results[0].occurredOn, "2026-12-08");
  assert.equal(results[0].suggestedCategoryId, "cat-food");
  assert.equal(results[0].matchedAccountId, "acc-hdfc");

  assert.equal(results[1].kind, "income");
  assert.equal(results[1].amount, 2500);
  assert.equal(results[1].occurredOn, "2026-12-05");
});

const parse = (text: string) =>
  parseBankAlerts(text, {
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    referenceDate: REFERENCE_DATE,
  });

test("two identical payments at different times stay separate", () => {
  const results = parse(`The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:19:26 pm at Upi Md Hussain is Approved.

The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:42:53 pm at Upi Md Hussain is Approved.`);
  assert.equal(results.length, 2);
  assert.notEqual(results[0].fingerprint, results[1].fingerprint);
  assert.deepEqual(
    results.map((r) => r.occurredAt),
    ["23:19:26", "23:42:53"],
  );
});

test("the same alert pasted twice collapses to one row", () => {
  const alert =
    "Rs.950.00 spent on your SBI Credit Card ending 7093 at ZARA0841955 on 06/12/26.";
  assert.equal(parse(`${alert}\n\n${alert}`).length, 1);
});

test("fingerprints are stable across re-parses and surrounding text", () => {
  const a = parse(SAMPLE_THREAD).map((r) => r.fingerprint);
  const b = parse(`Some header\n\n${SAMPLE_THREAD}\n\nfooter`).map((r) => r.fingerprint);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, a.length);
  assert.deepEqual(
    parse(SAMPLE_THREAD).map((r) => r.id),
    a,
  );
});

test("declined, failed and OTP texts are not imported", () => {
  assert.equal(
    parse("Rs.500.00 debited on your HDFC Card ending 1111 at UBER on 05/12/26 has been declined.").length,
    0,
  );
  assert.equal(
    parse("The transaction on your IndusInd Bank Credit Card ending 7420 for INR 99.00 on 09-12-2026 at Upi Foo Bar is Declined.").length,
    0,
  );
  assert.equal(
    parse("Rs.40.00 spent on your SBI Credit Card ending 7093 at SWIGGY on 06/12/26 has failed.").length,
    0,
  );
  assert.equal(
    parse("Your OTP for transaction of Rs.1,999.00 debited at AMAZON is 482913. Do not share.").length,
    0,
  );
});

test("future dates are flagged instead of silently accepted", () => {
  const [future] = parse("Rs.99.00 spent on your SBI Credit Card ending 7093 at SWIGGY on 25/12/26.");
  assert.equal(future.occurredOn, "2026-12-25");
  assert.equal(future.dateIssue, "future");
  const [past] = parse("Rs.99.00 spent on your SBI Credit Card ending 7093 at SWIGGY on 05/12/26.");
  assert.equal(past.dateIssue, null);
});

test("category keywords match whole words only", () => {
  const cats: CategoryRecord[] = [
    ...CATEGORIES,
    { id: "cat-tr", name: "Transport", kind: "expense", icon: "tb-car", color: "var(--chart-4)", is_default: true },
  ];
  const run = (payee: string) =>
    parseBankAlerts(
      `Rs.120.00 spent on your SBI Credit Card ending 7093 at ${payee} on 05/12/26.`,
      { accounts: ACCOUNTS, categories: cats, referenceDate: REFERENCE_DATE },
    )[0].suggestedCategoryId;
  assert.equal(run("Automobile Parts Co"), "cat-other");
  assert.equal(run("Great Wall Imports"), "cat-other");
  assert.equal(run("Ravi Auto Works"), "cat-tr");
  assert.equal(run("Chai Point"), "cat-food");
});

test("'credited with' SMS and masked 3-digit accounts are parsed as income", () => {
  const [row] = parse(
    "Dear Customer, Acct XX123 is credited with Rs 45,000.00 on 01-Dec-26 from ACME PVT LTD. UPI:12345.",
  );
  assert.ok(row);
  assert.equal(row.kind, "income");
  assert.equal(row.amount, 45000);
  assert.equal(row.occurredOn, "2026-12-01");
  assert.equal(row.last4, "123");
  assert.equal(row.title, "ACME PVT LTD");
});

test("payeeHintKey falls back to the raw handle for generic titles", () => {
  assert.equal(payeeHintKey("Md Hussain", "Upi Md Hussain"), "mdhussain");
  assert.equal(payeeHintKey("UPI payment", "Upi M22zrep1xfnp6"), "m22zrep1xfnp6");
  assert.notEqual(
    payeeHintKey("UPI payment", "Upi abc12345xyz"),
    payeeHintKey("UPI payment", "Upi M22zrep1xfnp6"),
  );
});

test("parseBankAlerts extracts Amazon Pay UPI transaction details receipts accurately", () => {
  const accountsWithSbiBank: AccountRecord[] = [
    ...ACCOUNTS,
    {
      id: "acc-sbi-bank",
      name: "SBI Savings 8752",
      type: "bank",
      opening_balance: 0,
      current_balance: 25000,
      archived: false,
      is_default: false,
      created_at: "2026-01-01T00:00:00Z",
    },
  ];
  const categoriesWithHealth: CategoryRecord[] = [
    ...CATEGORIES,
    {
      id: "cat-health",
      name: "Health",
      kind: "expense",
      icon: "tb-heart",
      color: "var(--chart-2)",
      is_default: true,
    },
  ];

  const amazonPayReceipt = `
[Amazon Pay](https://www.amazon.in/amazonpay/home?ref_=apay_logo_transaction_history)[Your transactions](https://www.amazon.in/pay/history)Transaction details
Transaction Details
Paid successfully
₹2,000
Gym fees
Paid to
HS
HANZALA SALIM
6289242800@nyes
Paid from
Amazon Pay UPI
State Bank of India
****8752
8017348894@apl
UPI transaction ID
634303027349
Amazon reference ID
APLAPca08fec52a0dea581ba335515cb8f9
Date and time
9 Dec 2026, 8:47 PM
Help & FAQs
`;

  const [row] = parseBankAlerts(amazonPayReceipt, {
    accounts: accountsWithSbiBank,
    categories: categoriesWithHealth,
    referenceDate: REFERENCE_DATE,
  });

  assert.ok(row);
  assert.equal(row.kind, "expense");
  assert.equal(row.amount, 2000);
  assert.equal(row.occurredOn, "2026-12-09");
  assert.equal(row.occurredAt, "20:47:00");
  assert.equal(row.title, "Gym fees");
  assert.equal(row.rawPayee, "HANZALA SALIM");
  assert.equal(row.last4, "8752");
  assert.equal(row.bankLabel, "SBI");
  assert.equal(row.preferredAccountType, "bank");
  assert.equal(row.matchedAccountId, "acc-sbi-bank");
  assert.equal(row.suggestedCategoryId, "cat-health");
  assert.equal(
    row.description,
    "SBI ••••8752 · Hanzala Salim · 6289242800@nyes · UPI Ref 634303027349",
  );
});

test("parseBankAlerts handles Amazon Pay without note, income receipts, failures, and mixed SMS pastes", () => {
  const mixed = `
Paid successfully
₹450
Paid to
Swiggy
swiggy@icici
Paid from
Amazon Pay UPI
HDFC Bank
****9912
Date and time
8 Dec 2026, 1:15 PM

Received successfully
₹1,200
Cashback refund
Received from
Amazon Pay
Credited to
SBI
****7093
Date and time
7 Dec 2026, 9:05 AM

Payment failed
₹999
Paid to
Test Merchant
Date and time
7 Dec 2026, 8:00 AM

The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:19:26 pm at Upi Faraaz Rahman is Approved.
`;

  const rows = parse(mixed);
  assert.equal(rows.length, 3);

  assert.equal(rows[0].title, "Swiggy");
  assert.equal(rows[0].amount, 450);
  assert.equal(rows[0].occurredOn, "2026-12-08");
  assert.equal(rows[0].occurredAt, "13:15:00");
  assert.equal(rows[0].matchedAccountId, "acc-hdfc");
  assert.equal(rows[0].suggestedCategoryId, "cat-food");

  assert.equal(rows[1].kind, "income");
  assert.equal(rows[1].title, "Cashback refund");
  assert.equal(rows[1].amount, 1200);
  assert.equal(rows[1].occurredOn, "2026-12-07");

  assert.equal(rows[2].title, "Faraaz Rahman");
  assert.equal(rows[2].amount, 150);
});

test("parseBankAlerts falls back to the configured default account when no account matches", () => {
  const withDefault = ACCOUNTS.map((a) =>
    a.id === "acc-sbi" ? { ...a, is_default: true } : a,
  );
  const [row] = parseBankAlerts("Rs.120.00 spent at Tea Shop on 08/12/26.", {
    accounts: withDefault,
    categories: CATEGORIES,
    referenceDate: REFERENCE_DATE,
  });
  assert.ok(row);
  assert.equal(row.accountMatchConfidence, "fallback");
  assert.equal(row.matchedAccountId, "acc-sbi");
});

test("parseBankAlerts handles mixed WhatsApp bank SMS + casual expense note with default account", () => {
  const accountsWithDefault: AccountRecord[] = [
    ...ACCOUNTS.map((a) =>
      a.id === "acc-hdfc" ? { ...a, is_default: true } : a,
    ),
    {
      id: "acc-icici",
      name: "ICICI Amazon Pay 1004",
      type: "card",
      opening_balance: 0,
      current_balance: 0,
      archived: false,
      is_default: false,
      created_at: "2026-01-01T00:00:00Z",
    },
  ];

  const whatsappPaste = `[11/12, 00:41] Richard: INR 1,208.78 spent using ICICI Bank Card XX1004 on 11-Dec-26 on AMAZON PAY IN G. Avl Limit: INR 2,53,455.49. If not you, call 1800 2662/SMS BLOCK 1004 to 9215676766
[11/12, 00:41] Richard: 330 Myntra`;

  const rows = parseBankAlerts(whatsappPaste, {
    accounts: accountsWithDefault,
    categories: CATEGORIES,
    referenceDate: new Date(2026, 11, 13, 21, 30, 0),
  });

  assert.equal(rows.length, 2);

  // 1. ICICI Bank Card alert via WhatsApp
  assert.equal(rows[0].sourceKind, "bank_alert");
  assert.equal(rows[0].kind, "expense");
  assert.equal(rows[0].amount, 1208.78);
  assert.equal(rows[0].occurredOn, "2026-12-11");
  assert.equal(rows[0].occurredAt, "00:41:00");
  assert.equal(rows[0].last4, "1004");
  assert.equal(rows[0].title, "AMAZON PAY IN G");
  assert.equal(rows[0].matchedAccountId, "acc-icici");
  assert.equal(rows[0].suggestedCategoryId, "cat-shop");
  assert.equal(rows[0].senderLabel, "Richard");

  // 2. Casual WhatsApp expense note -> uses default account & Myntra category
  assert.equal(rows[1].sourceKind, "whatsapp_note");
  assert.equal(rows[1].kind, "expense");
  assert.equal(rows[1].amount, 330);
  assert.equal(rows[1].occurredOn, "2026-12-11");
  assert.equal(rows[1].occurredAt, "00:41:00");
  assert.equal(rows[1].title, "Myntra");
  assert.equal(rows[1].matchedAccountId, "acc-hdfc");
  assert.equal(rows[1].suggestedCategoryId, "cat-shop");
  assert.equal(rows[1].senderLabel, "Richard");
  assert.equal(rows[1].description, "");
});

test("parseBankAlerts handles standalone plain notes, income notes, @account overrides, and date overrides", () => {
  const accountsWithDefault = ACCOUNTS.map((a) =>
    a.id === "acc-hdfc" ? { ...a, is_default: true } : a,
  );

  // Standalone single WhatsApp share without header
  const [standalone] = parseBankAlerts("330 Myntra", {
    accounts: accountsWithDefault,
    categories: CATEGORIES,
    referenceDate: new Date(2026, 11, 13, 21, 30, 0),
  });
  assert.ok(standalone);
  assert.equal(standalone.sourceKind, "whatsapp_note");
  assert.equal(standalone.amount, 330);
  assert.equal(standalone.title, "Myntra");
  assert.equal(standalone.occurredOn, "2026-12-13");
  assert.equal(standalone.matchedAccountId, "acc-hdfc");

  // WhatsApp notes with income, @account, // description, and explicit yesterday
  const notes = parseBankAlerts(
    `[11/12, 09:00] Richard: 450 Swiggy yesterday @sbi // dinner
[11/12, 09:05] Richard: +5000 bonus`,
    {
      accounts: accountsWithDefault,
      categories: CATEGORIES,
      referenceDate: new Date(2026, 11, 13, 21, 30, 0),
    },
  );
  assert.equal(notes.length, 2);
  assert.equal(notes[0].occurredOn, "2026-12-10");
  assert.equal(notes[0].matchedAccountId, "acc-sbi");
  assert.equal(notes[0].accountMatchConfidence, "exact");
  assert.equal(notes[0].title, "Swiggy");
  assert.equal(notes[0].description, "dinner");
  assert.equal(notes[0].suggestedCategoryId, "cat-food");

  assert.equal(notes[1].kind, "income");
  assert.equal(notes[1].amount, 5000);
  assert.equal(notes[1].title, "bonus");
  assert.equal(notes[1].matchedAccountId, "acc-hdfc");
});
