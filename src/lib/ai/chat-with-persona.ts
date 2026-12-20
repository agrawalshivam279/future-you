/**
 * Streaming Persona Chat Orchestrator for Future You.
 * Connects persona conversational prompts, conversation history, and real-time streaming tokens.
 */

import { createAIClient } from '@/lib/ai/client';
import { buildCurrentPathSystemPrompt } from '@/lib/prompts/system-current-path';
import { buildImprovedPathSystemPrompt } from '@/lib/prompts/system-improved-path';
import { ChatMessage, Persona, PersonaId, OnboardingData, AISettings } from '@/types';
import { resolveAISettings, formatAIError } from '@/lib/ai/ai-utils';
import { AI_TIMEOUT_MS } from '@/lib/constants';

/**
 * Normalized message format passed to the LLM completion API.
 */
export interface ModelMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Configuration options for persona chat interactions.
 */
export interface ChatWithPersonaOptions {
  /** Optional cancellation signal */
  signal?: AbortSignal;
  /** Custom AI settings overriding the global settings store */
  customSettings?: AISettings;
  /** Streaming token callback invoked as each text chunk arrives */
  onToken?: (token: string) => void;
  /** Previous conversation history with this persona */
  chatHistory?: ChatMessage[];
  /** Maximum number of previous messages to include in the context window (default: 16) */
  maxContextMessages?: number;
}

/**
 * Assembles the full array of messages including the grounded persona system prompt,
 * recent conversation history, and the new user message.
 */
export function buildChatMessages(
  personaId: PersonaId,
  userMessage: string,
  persona: Persona,
  inputs: OnboardingData,
  chatHistory: ChatMessage[] = [],
  maxContextMessages: number = 16
): ModelMessage[] {
  const trimmedInput = userMessage.trim();
  if (!trimmedInput) {
    throw new Error('Message content cannot be empty.');
  }

  const systemContent =
    personaId === 'current'
      ? buildCurrentPathSystemPrompt(persona, inputs)
      : buildImprovedPathSystemPrompt(persona, inputs);

  const messages: ModelMessage[] = [{ role: 'system', content: systemContent }];

  const validHistory = chatHistory
    .filter((msg) => !msg.isStreaming && msg.content?.trim().length > 0)
    .slice(-maxContextMessages)
    .map((msg) => ({
      role: msg.role,
      content: msg.content.trim(),
    }));

  messages.push(...validHistory);
  messages.push({ role: 'user', content: trimmedInput });

  return messages;
}

/**
 * Initiates an interactive conversational exchange with a simulated future self persona.
 * Streams response tokens in real-time with timeout protection and returns the complete text.
 */
export async function chatWithPersona(
  personaId: PersonaId,
  userMessage: string,
  persona: Persona,
  inputs: OnboardingData,
  options: ChatWithPersonaOptions = {}
): Promise<string> {
  const {
    signal,
    customSettings,
    onToken,
    chatHistory = [],
    maxContextMessages = 16,
  } = options;

  if (signal?.aborted) {
    throw new Error('Generation cancelled by user.');
  }

  const settings = resolveAISettings(customSettings);
  const client = createAIClient(settings);

  const messages = buildChatMessages(
    personaId,
    userMessage,
    persona,
    inputs,
    chatHistory,
    maxContextMessages
  );

  const timeoutController = new AbortController();
  let timedOut = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      timeoutController.abort(new Error(`AI call timed out after ${AI_TIMEOUT_MS / 1000}s`));
    }, AI_TIMEOUT_MS);
  };

  const onParentAbort = () => {
    timeoutController.abort(signal?.reason);
  };

  signal?.addEventListener('abort', onParentAbort, { once: true });
  resetIdleTimer();

  let accumulatedContent = '';

  try {
    const stream = await client.chat.completions.create(
      {
        model: settings.modelName,
        messages,
        temperature: settings.temperature ?? 0.7,
        max_tokens: settings.maxTokens ?? 2048,
        stream: true,
      },
      { signal: timeoutController.signal }
    );

    for await (const chunk of stream) {
      if (timedOut) {
        throw new Error(`AI call timed out after ${AI_TIMEOUT_MS / 1000}s`);
      }
      if (signal?.aborted) {
        throw new Error('Generation cancelled by user.');
      }

      resetIdleTimer();
      const delta = chunk.choices?.[0]?.delta?.content || '';
      if (delta) {
        accumulatedContent += delta;
        onToken?.(delta);
      }
    }

    return accumulatedContent;
  } catch (error: unknown) {
    if (timedOut) {
      throw formatAIError(new Error(`AI call timed out after ${AI_TIMEOUT_MS / 1000}s`), settings.modelName);
    }
    throw formatAIError(error, settings.modelName);
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}
