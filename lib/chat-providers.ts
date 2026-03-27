import type { ChatProviderKey, MessageRole } from "@/lib/types";
import type { SessionContext } from "@/lib/chat-context";
import { normalizeProviderKey } from "@/lib/session-records";

type ConversationMessage = {
  role: MessageRole;
  content: string;
};

type ProviderReply = {
  content: string;
  providerKey: ChatProviderKey;
  providerName: string;
  model: string | null;
  fallbackReason?: string | null;
};

function buildSystemPrompt(context: SessionContext) {
  return [
    "You are ThinkTree's node-attached research copilot.",
    "Answer using the supplied project context first.",
    "If context is missing, say what is missing and propose the smallest next retrieval step.",
    "Keep responses structured and easy to turn into notes, blocks, or future artifacts.",
    "When useful, cite node paths from the context summary."
  ].join(" ");
}

function buildMessageWindow(messages: ConversationMessage[]) {
  return messages
    .filter((message) => message.role !== "system")
    .slice(-12)
    .map((message) => ({ role: message.role, content: message.content }));
}

function buildMockResponse(
  context: SessionContext,
  messages: ConversationMessage[],
  fallbackReason?: string | null
): ProviderReply {
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user")?.content.trim() ?? "";
  const anchorLabel = context.anchorNode
    ? `**${context.anchorNode.path} ${context.anchorNode.title}**`
    : `the project **${context.projectTitle}**`;

  const sections = [
    `Working from ${anchorLabel}.`,
    context.anchorNode
      ? `**Current node summary**\n${context.anchorNode.excerpt}`
      : `**Project summary**\nThis chat is currently scoped at the project level with ${context.stats.nodeCount} nodes available.`,
    context.relatedNodes.length
      ? `**Connected graph context**\n${context.relatedNodes
          .slice(0, 4)
          .map((item) => `- ${item.relationType} -> ${item.path} ${item.title}`)
          .join("\n")}`
      : "**Connected graph context**\n- No semantic graph edges are currently in the active retrieval window.",
    context.descendants.length
      ? `**Nearby descendants**\n${context.descendants
          .slice(0, 4)
          .map((item) => `- ${item.path} ${item.title}`)
          .join("\n")}`
      : "**Nearby descendants**\n- No immediate descendants were pulled into this response window.",
    `**Suggested response**\nBased on your prompt, I would treat this as a grounded working answer to: "${latestUserMessage || "the current node"}". The next best step is to either refine the active node's blocks, create an artifact from a specific passage, or widen retrieval to additional evidence in a later phase.`
  ];

  if (fallbackReason) {
    sections.push(`_Provider fallback_: ${fallbackReason}`);
  }

  return {
    content: sections.join("\n\n"),
    providerKey: "mock",
    providerName: "Built-in Mock",
    model: null,
    fallbackReason: fallbackReason ?? null
  };
}

async function callOllama(context: SessionContext, messages: ConversationMessage[]): Promise<ProviderReply> {
  const baseUrl = process.env.THINKTREE_OLLAMA_BASE_URL?.trim() || process.env.OLLAMA_BASE_URL?.trim();
  const model = process.env.THINKTREE_OLLAMA_MODEL?.trim() || process.env.OLLAMA_MODEL?.trim();

  if (!baseUrl || !model) {
    throw new Error("Ollama is not configured. Set THINKTREE_OLLAMA_BASE_URL and THINKTREE_OLLAMA_MODEL.");
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: buildSystemPrompt(context) },
        { role: "system", content: context.promptContext },
        ...buildMessageWindow(messages)
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`Ollama request failed with ${response.status}.`);
  }

  const data = (await response.json()) as { message?: { content?: string } };
  const content = data.message?.content?.trim();
  if (!content) {
    throw new Error("Ollama returned an empty response.");
  }

  return {
    content,
    providerKey: "ollama",
    providerName: `Ollama (${model})`,
    model
  };
}

async function callOpenAICompatible(context: SessionContext, messages: ConversationMessage[]): Promise<ProviderReply> {
  const baseUrl = process.env.THINKTREE_OPENAI_BASE_URL?.trim() || process.env.OPENAI_BASE_URL?.trim();
  const apiKey = process.env.THINKTREE_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const model = process.env.THINKTREE_OPENAI_MODEL?.trim() || process.env.OPENAI_MODEL?.trim();

  if (!baseUrl || !apiKey || !model) {
    throw new Error(
      "OpenAI-compatible provider is not configured. Set THINKTREE_OPENAI_BASE_URL, THINKTREE_OPENAI_API_KEY, and THINKTREE_OPENAI_MODEL."
    );
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: buildSystemPrompt(context) },
        { role: "system", content: context.promptContext },
        ...buildMessageWindow(messages)
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI-compatible request failed with ${response.status}.`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("OpenAI-compatible provider returned an empty response.");
  }

  return {
    content,
    providerKey: "openai-compatible",
    providerName: `OpenAI-compatible (${model})`,
    model
  };
}

export async function generateAssistantReply({
  requestedProviderKey,
  context,
  messages
}: {
  requestedProviderKey: string | null | undefined;
  context: SessionContext;
  messages: ConversationMessage[];
}): Promise<ProviderReply> {
  const providerKey = normalizeProviderKey(requestedProviderKey);

  try {
    if (providerKey === "ollama") {
      return await callOllama(context, messages);
    }

    if (providerKey === "openai-compatible") {
      return await callOpenAICompatible(context, messages);
    }

    return buildMockResponse(context, messages);
  } catch (error) {
    return buildMockResponse(
      context,
      messages,
      error instanceof Error ? error.message : "The selected provider failed, so ThinkTree used the built-in mock reply instead."
    );
  }
}