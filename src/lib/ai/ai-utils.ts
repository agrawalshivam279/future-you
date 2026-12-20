/**
 * Universal AI Orchestration Utilities for Future You.
 * Shared credential resolution, error categorization, and cancellation helpers.
 */

import { useSettingsStore } from '@/stores/settings-store';
import { AISettings } from '@/types';

/**
 * Token usage report returned by the AI provider.
 */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * Resolves active AI settings, ensuring credentials, baseURL, and modelName are configured.
 *
 * @param customSettings - Optional overrides provided by caller
 * @returns Configured AISettings object
 */
export function resolveAISettings(customSettings?: AISettings): AISettings {
  if (customSettings) {
    if (customSettings.provider !== 'freellmapi' && !customSettings.apiKey?.trim()) {
      throw new Error('API key is required for the selected AI provider.');
    }
    if (!customSettings.baseURL?.trim()) {
      throw new Error('Base URL is required for the selected AI provider.');
    }
    if (!customSettings.modelName?.trim()) {
      throw new Error('Model name is required for the selected AI provider.');
    }
    return customSettings;
  }

  const store = useSettingsStore.getState();
  if (!store.isConfigured()) {
    throw new Error('AI provider is not configured. Please add an API key in Settings.');
  }

  return {
    provider: store.provider,
    apiKey: store.apiKey,
    baseURL: store.baseURL,
    modelName: store.modelName,
    temperature: store.temperature,
    maxTokens: store.maxTokens,
  };
}

/**
 * Translates provider and HTTP errors into human-readable error messages.
 *
 * @param error - Caught error or exception
 * @param modelName - Active AI model identifier
 * @returns Standardized Error instance
 */
export function formatAIError(error: unknown, modelName: string): Error {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();

    if (msg.includes('timeout') || msg.includes('timed out')) {
      return new Error('AI generation timed out. Please try again.');
    }
    if (error.name === 'AbortError' || msg.includes('abort') || msg.includes('cancelled')) {
      return new Error('Generation cancelled by user.');
    }
    if (/\b401\b/.test(msg) || msg.includes('unauthorized') || msg.includes('invalid api key')) {
      return new Error('Invalid API key. Please check your credentials in Settings.');
    }
    if (/\b404\b/.test(msg) || msg.includes('not found')) {
      return new Error(`Model '${modelName}' not found or endpoint URL is incorrect.`);
    }
    if (/\b429\b/.test(msg) || msg.includes('quota') || msg.includes('rate limit')) {
      return new Error('Rate limit or billing quota exceeded for this API key.');
    }
    return error;
  }

  return new Error(String(error || 'Unknown AI error occurred during generation.'));
}

/**
 * Determines whether a given error qualifies for an automated retry attempt.
 *
 * @param error - Caught error
 * @returns Boolean indicating retryability
 */
export function isRetryableAIError(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('timeout') || msg.includes('timed out')) {
      return true;
    }
    if (error.name === 'AbortError' || msg.includes('abort') || msg.includes('cancelled')) {
      return false;
    }
    if (
      /\b400\b/.test(msg) ||
      /\b401\b/.test(msg) ||
      /\b403\b/.test(msg) ||
      /\b404\b/.test(msg) ||
      msg.includes('invalid api key') ||
      msg.includes('unauthorized') ||
      msg.includes('not found') ||
      msg.includes('not configured') ||
      msg.includes('billing quota') ||
      msg.includes('insufficient_quota')
    ) {
      return false;
    }
    return true;
  }
  return true;
}

/**
 * Pause execution for specified milliseconds, respecting AbortSignal and cleaning up listeners.
 *
 * @param ms - Sleep duration in milliseconds
 * @param signal - Optional AbortSignal
 * @returns Promise resolving upon timeout or rejecting upon cancellation
 */
export function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Generation cancelled by user.'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timeout);
      reject(new Error('Generation cancelled by user.'));
    };

    const timeout = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
