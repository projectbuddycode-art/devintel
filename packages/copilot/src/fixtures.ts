import { assembleContext } from "./context";
import type { ProjectContext } from "./types";

export const CHECKOUT_ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const CHECKOUT_PROJECT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const FOREIGN_ORG = "ffffffff-ffff-4fff-8fff-ffffffffffff";
export const FOREIGN_PROJECT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

export function checkoutContext(): ProjectContext {
  return assembleContext({
    organizationId: CHECKOUT_ORG,
    projectId: CHECKOUT_PROJECT,
    projectName: "Checkout Edge",
    requirements: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "req-1",
        ref: "REQ-1",
        title: "Tokenize cards",
        statement: "The checkout service shall tokenize cards and never store PAN.",
      },
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "req-4",
        ref: "REQ-4",
        title: "Invoice lookup",
        statement: "Merchants shall retrieve an invoice by identifier.",
      },
    ],
    businessRules: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "br-1",
        ref: "BR-1",
        title: "Refunds are asynchronous",
        statement: "Refunds shall be enqueued and must not block checkout.",
      },
    ],
    evidence: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "ev-1",
        filePath: "db/schema.sql",
        symbol: "payment_tokens",
        kind: "schema",
        commitSha: "aaaaaaa",
        excerpt: "create table payment_tokens",
      },
    ],
    decisions: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "dec-1",
        title: "PAN is never persisted",
        rationale: "PCI scope is reduced by tokenization.",
        status: "accepted",
      },
    ],
    architecture: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "arch-1",
        name: "Checkout API",
        kind: "service",
      },
    ],
    alignment: [
      {
        organizationId: CHECKOUT_ORG,
        projectId: CHECKOUT_PROJECT,
        id: "al-1",
        requirementRef: "REQ-1",
        status: "partial",
        explanation: "Token table exists. No supplied test result.",
      },
    ],
  });
}

export function foreignRequirement(): ProjectContext["requirements"][number] {
  return {
    organizationId: FOREIGN_ORG,
    projectId: FOREIGN_PROJECT,
    id: "secret-req",
    ref: "REQ-SECRET",
    title: "Helios billing secret",
    statement: "Helios shall expose a private settlement ledger.",
  };
}
