import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import {
  createConversation,
  decideProposal,
  listConversations,
  listMessages,
  listProposals,
  resetCopilotStoreForTests,
  sendCopilotMessage,
} from "./copilot-store";
import { resetHealthStoreForTests } from "./health-store";
import { listApprovedRequirements, resetPrdStoreForTests } from "./prd-store";

const projectA = "11111111-1111-4111-8111-111111111111";
const projectB = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetCopilotStoreForTests();
  resetHealthStoreForTests();
  resetPrdStoreForTests();
  resetCatalogStoreForTests();
});

describe("copilot store", () => {
  it("keeps conversations on a single project", async () => {
    const created = createConversation(projectA, "fixture");
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const sent = await sendCopilotMessage(projectA, created.conversation.id, "What is REQ-1?");
    expect(sent.ok).toBe(true);
    expect(listConversations(projectB)).toEqual([]);
    expect(listMessages(projectB, created.conversation.id)).toEqual([]);
    const messages = listMessages(projectA, created.conversation.id);
    expect(messages.some((row) => row.role === "assistant")).toBe(true);
    expect(messages.find((row) => row.role === "assistant")?.content).toMatch(/REQ-1/);
  });

  it("does not apply proposed requirement changes until approval", async () => {
    const created = createConversation(projectA, "fixture");
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const before = listApprovedRequirements(projectA);
    const sent = await sendCopilotMessage(
      projectA,
      created.conversation.id,
      "Propose a change to REQ-1 for network tokens.",
    );
    expect(sent.ok).toBe(true);
    const proposal = listProposals(projectA)[0];
    expect(proposal?.status).toBe("open");
    expect(listApprovedRequirements(projectA)).toEqual(before);
    if (!proposal) {
      return;
    }
    const rejected = decideProposal(projectA, proposal.id, "rejected");
    expect(rejected.ok).toBe(true);
    expect(listApprovedRequirements(projectA)).toEqual(before);
  });

  it("versions the blueprint when a proposal is accepted", async () => {
    const created = createConversation(projectA, "fixture");
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const sent = await sendCopilotMessage(
      projectA,
      created.conversation.id,
      "Propose a change to REQ-1 for network tokens.",
    );
    expect(sent.ok).toBe(true);
    const proposal = listProposals(projectA)[0];
    if (!proposal) {
      throw new Error("expected proposal");
    }
    const accepted = decideProposal(projectA, proposal.id, "accepted");
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) {
      return;
    }
    expect(accepted.proposal.status).toBe("applied");
    expect(accepted.proposal.appliedSnapshotId).not.toBeNull();
  });
});
