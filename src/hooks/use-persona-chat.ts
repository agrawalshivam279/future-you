import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useChatStore } from '@/stores/chat-store';
import { useLifeModelStore } from '@/stores/life-model-store';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { chatWithPersona } from '@/lib/ai/chat-with-persona';
import { PersonaId, ChatMessage, Persona } from '@/types';

export interface UsePersonaChatOptions {
  /** Initial persona to chat with */
  initialPersonaId?: PersonaId;
}

export interface UsePersonaChatReturn {
  activePersona: PersonaId;
  setActivePersona: (id: PersonaId) => void;
  currentPersonaData: Persona | null;
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  clearError: () => void;
  sendMessage: (content: string) => Promise<void>;
  clearChat: () => void;
  speakingMessageId: string | null;
  speakMessage: (text: string, messageId?: string) => void;
  stopSpeaking: () => void;
}

/**
 * Custom hook orchestrating the full streaming persona chat experience,
 * integrating useChatStore, useLifeModelStore, and browser TTS.
 */
export function usePersonaChat({
  initialPersonaId = 'improved',
}: UsePersonaChatOptions = {}): UsePersonaChatReturn {
  const [activePersona, setActivePersonaState] = useState<PersonaId>(initialPersonaId);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const isMountedRef = useRef(true);

  const conversations = useChatStore((state) => state.conversations);
  const isLoading = useChatStore((state) => state.isStreaming);
  const error = useChatStore((state) => state.error);
  const lifeModel = useLifeModelStore((state) => state.model);
  const getOnboardingData = useOnboardingStore((state) => state.getOnboardingData);
  const onboardingData = useMemo(
    () => lifeModel?.inputs || getOnboardingData(),
    [lifeModel, getOnboardingData]
  );

  const rawMessages = conversations[activePersona];
  const messages = useMemo(() => rawMessages || [], [rawMessages]);

  const currentPersonaData =
    activePersona === 'current'
      ? lifeModel?.currentPath ?? null
      : lifeModel?.improvedPath ?? null;

  const stopSpeaking = useCallback(() => {
    activeUtteranceRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (isMountedRef.current) {
      setSpeakingMessageId(null);
    }
  }, []);

  const setActivePersona = useCallback(
    (id: PersonaId) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      stopSpeaking();
      useChatStore.setState({ activePersona: id, isStreaming: false });
      setActivePersonaState(id);
    },
    [stopSpeaking]
  );

  const speakMessage = useCallback(
    (text: string, messageId?: string) => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        return;
      }

      if (speakingMessageId && (!messageId || speakingMessageId === messageId)) {
        stopSpeaking();
        return;
      }

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      activeUtteranceRef.current = utterance;
      setSpeakingMessageId(messageId || 'active');

      utterance.onend = () => {
        if (activeUtteranceRef.current === utterance && isMountedRef.current) {
          activeUtteranceRef.current = null;
          setSpeakingMessageId(null);
        }
      };
      utterance.onerror = () => {
        if (activeUtteranceRef.current === utterance && isMountedRef.current) {
          activeUtteranceRef.current = null;
          setSpeakingMessageId(null);
        }
      };

      window.speechSynthesis.speak(utterance);
    },
    [speakingMessageId, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      const store = useChatStore.getState();
      if (!trimmed || store.isStreaming || !currentPersonaData) return;

      store.setError(null);
      const historySnapshot = store.conversations[activePersona] || [];

      store.addMessage(activePersona, { role: 'user', content: trimmed });
      const assistantPlaceholder = store.addMessage(activePersona, {
        role: 'assistant',
        content: '',
        isStreaming: true,
      });

      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      // Mark streaming active immediately to block duplicate sends during TTFT latency
      useChatStore.setState({ isStreaming: true });

      try {
        await chatWithPersona(activePersona, trimmed, currentPersonaData, onboardingData, {
          signal: abortController.signal,
          chatHistory: historySnapshot,
          onToken: (token) => {
            if (abortController.signal.aborted || abortControllerRef.current !== abortController) {
              return;
            }
            useChatStore
              .getState()
              .appendStreamingToken(activePersona, assistantPlaceholder.id, token);
          },
        });

        const isActive = abortControllerRef.current === abortController;
        useChatStore.getState().finishStreaming(activePersona, assistantPlaceholder.id, isActive);
      } catch (err) {
        const isActive = abortControllerRef.current === abortController;
        const currentStore = useChatStore.getState();
        currentStore.finishStreaming(activePersona, assistantPlaceholder.id, isActive);

        const targetMsg = currentStore.conversations[activePersona]?.find(
          (m) => m.id === assistantPlaceholder.id
        );
        if (targetMsg && !targetMsg.content.trim()) {
          useChatStore.setState((state) => ({
            conversations: {
              ...state.conversations,
              [activePersona]: (state.conversations[activePersona] || []).filter(
                (m) => m.id !== assistantPlaceholder.id
              ),
            },
          }));
        }

        const isAborted =
          abortController.signal.aborted ||
          (err instanceof Error &&
            (err.name === 'AbortError' || err.message.toLowerCase().includes('cancelled')));
        if (isAborted || !isActive) {
          return;
        }

        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Unable to connect with persona. Please check your AI API key.';

        currentStore.setError(errorMessage);
      } finally {
        if (abortControllerRef.current === abortController) {
          abortControllerRef.current = null;
        }
      }
    },
    [activePersona, currentPersonaData, onboardingData]
  );

  const clearChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopSpeaking();
    useChatStore.getState().clearChat(activePersona);
  }, [activePersona, stopSpeaking]);

  const clearError = useCallback(() => {
    useChatStore.getState().setError(null);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeUtteranceRef.current = null;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    activePersona,
    setActivePersona,
    currentPersonaData,
    messages,
    isLoading,
    error,
    clearError,
    sendMessage,
    clearChat,
    speakingMessageId,
    speakMessage,
    stopSpeaking,
  };
}
