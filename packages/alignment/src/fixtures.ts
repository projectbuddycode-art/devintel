import type { AlignmentInput, AlignmentStatus } from "./types";

const COMMIT = "a".repeat(40);

function hash(value: string): string {
  return value.padEnd(64, "0").slice(0, 64);
}

const checkoutSubjects: AlignmentInput["subjects"] = [
  {
    id: "req-1",
    ref: "REQ-1",
    title: "Tokenize cards",
    statement: "The checkout service shall tokenize cards through the payment gateway.",
    kind: "requirement",
    acceptanceCriteria: [
      "Given a valid card, when the shopper submits payment, then a token is stored instead of PAN.",
    ],
  },
  {
    id: "req-2",
    ref: "REQ-2",
    title: "Do not persist PAN",
    statement: "The checkout service shall not persist raw card numbers.",
    kind: "requirement",
    acceptanceCriteria: ["Given a payment request, when persistence occurs, then no PAN fields are written."],
  },
  {
    id: "req-3",
    ref: "REQ-3",
    title: "Two-click payment",
    statement: "Returning customers shall complete payment in two clicks.",
    kind: "requirement",
    acceptanceCriteria: [],
  },
  {
    id: "req-4",
    ref: "REQ-4",
    title: "Invoice lookup",
    statement: 'The billing API shall expose GET /invoices/:id for paid invoices.',
    kind: "requirement",
    acceptanceCriteria: [],
  },
  {
    id: "req-5",
    ref: "REQ-5",
    title: "Forbidden PAN column",
    statement: "The ledger shall not persist raw card numbers.",
    kind: "requirement",
    acceptanceCriteria: [],
  },
  {
    id: "br-1",
    ref: "BR-1",
    title: "Refund approval",
    statement: "Refunds over 500 require a supervisor approval.",
    kind: "business_rule",
    acceptanceCriteria: [],
  },
];

export const INCOMPLETE_EXPECTED: { requirementRef: string; status: AlignmentStatus }[] = [
  { requirementRef: "REQ-1", status: "partial" },
  { requirementRef: "REQ-2", status: "partial" },
  { requirementRef: "REQ-3", status: "unverified" },
  { requirementRef: "REQ-4", status: "missing" },
  { requirementRef: "REQ-5", status: "conflicting" },
  { requirementRef: "BR-1", status: "unverified" },
];

export function incompleteCheckoutInput(): AlignmentInput {
  return {
    commitSha: COMMIT,
    subjects: checkoutSubjects,
    endpoints: [
      {
        method: "POST",
        path: "/payments/tokenize",
        framework: "Express",
        filePath: "src/server.ts",
        contentHash: hash("server"),
      },
      {
        method: "GET",
        path: "/orders",
        framework: "Express",
        filePath: "src/server.ts",
        contentHash: hash("server"),
      },
    ],
    schemaObjects: [
      {
        kind: "table",
        name: "payment_tokens",
        excerpt: "create table if not exists public.payment_tokens (id uuid, order_id uuid)",
        filePath: "db/schema.sql",
        contentHash: hash("schema"),
      },
      {
        kind: "table",
        name: "ledger_entries",
        excerpt: "create table ledger_entries (id uuid, pan text)",
        filePath: "db/ledger.sql",
        contentHash: hash("ledger"),
      },
    ],
    imports: [
      {
        specifier: "express",
        filePath: "src/server.ts",
        contentHash: hash("server"),
      },
    ],
    symbols: [
      {
        name: "tokenizeCard",
        kind: "function",
        signature: "export async function tokenizeCard(pan: string)",
        filePath: "src/payments.ts",
        contentHash: hash("payments"),
      },
      {
        name: "twoClicks",
        kind: "function",
        signature: "export function twoClicks()",
        filePath: "src/two_clicks.ts",
        contentHash: hash("clicks"),
      },
      {
        name: "enqueueRefund",
        kind: "function",
        signature: "def enqueue_refund(order_id: str) -> None",
        filePath: "workers/tasks.py",
        contentHash: hash("tasks"),
      },
    ],
    evidence: [
      {
        filePath: "src/server.ts",
        symbol: "POST /payments/tokenize",
        contentHash: hash("server"),
        commitSha: COMMIT,
        kind: "endpoint",
      },
      {
        filePath: "db/schema.sql",
        symbol: "payment_tokens",
        contentHash: hash("schema"),
        commitSha: COMMIT,
        kind: "schema",
      },
    ],
    architecture: [],
    testResults: [],
    indexedFileCount: 6,
  };
}

export function completeCheckoutInput(): AlignmentInput {
  const base = incompleteCheckoutInput();
  return {
    ...base,
    schemaObjects: base.schemaObjects.filter((object) => object.name !== "ledger_entries"),
    subjects: base.subjects.filter((subject) => subject.ref === "REQ-1"),
    testResults: [
      {
        name: "REQ-1 stores a token instead of PAN",
        status: "passed",
        requirementRef: "REQ-1",
      },
    ],
  };
}
