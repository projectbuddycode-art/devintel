export const COPILOT_QUEUE_NAME = "copilot-turn";

export type CopilotQueueJob = {
  jobId: string;
  organizationId: string;
  projectId: string;
  conversationId: string;
  userMessageId: string;
};
