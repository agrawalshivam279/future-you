import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ChatMessage, PersonaId } from '@/types';
import { STORAGE_PREFIX } from '@/lib/constants';
import { createIndexedDBStorage } from '@/lib/storage/indexed-db';

export interface ChatState {
  conversations: Record<PersonaId, ChatMessage[]>;
  isStreaming: boolean;
  activePersona: PersonaId;
  error: string | null;

  addMessage: (
    personaId: PersonaId,
    message: Omit<ChatMessage, 'id' | 'timestamp' | 'personaId'> & {
      id?: string;
      timestamp?: string;
    }
  ) => ChatMessage;

  appendStreamingToken: (
    personaId: PersonaId,
    messageId: string,
    token: string
  ) => void;

  finishStreaming: (personaId: PersonaId, messageId: string, clearGlobalStreaming?: boolean) => void;
  clearChat: (personaId: PersonaId) => void;
  clearAllChats: () => void;
  getMessages: (personaId: PersonaId) => ChatMessage[];
  setActivePersona: (personaId: PersonaId) => void;
  setError: (error: string | null) => void;
  resetChat: () => void;
}

const INITIAL_CONVERSATIONS: Record<PersonaId, ChatMessage[]> = {
  current: [],
  improved: [],
};

const INITIAL_STATE = {
  conversations: INITIAL_CONVERSATIONS,
  isStreaming: false,
  activePersona: 'improved' as PersonaId,
  error: null,
};

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function sanitizeConversations(
  conversations: Record<PersonaId, ChatMessage[]>
): Record<PersonaId, ChatMessage[]> {
  return {
    current: (conversations.current || []).map((msg) => ({ ...msg, isStreaming: false })),
    improved: (conversations.improved || []).map((msg) => ({ ...msg, isStreaming: false })),
  };
}

/**
 * Zustand store managing multi-persona chat exchanges.
 * Persists messages asynchronously to IndexedDB under future-you:chat.
 */
export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,

      addMessage: (personaId, messageInput) => {
        const id = messageInput.id || generateId();
        const timestamp = messageInput.timestamp || new Date().toISOString();
        const newMessage: ChatMessage = {
          ...messageInput,
          id,
          personaId,
          timestamp,
        };

        set((state) => {
          const list = state.conversations[personaId] || [];
          return {
            conversations: {
              ...state.conversations,
              [personaId]: [...list, newMessage],
            },
          };
        });

        return newMessage;
      },

      appendStreamingToken: (personaId, messageId, token) => {
        set((state) => {
          const list = state.conversations[personaId] || [];
          const updated = list.map((msg) =>
            msg.id === messageId
              ? { ...msg, content: msg.content + token, isStreaming: true }
              : msg
          );

          return {
            isStreaming: true,
            conversations: {
              ...state.conversations,
              [personaId]: updated,
            },
          };
        });
      },

      finishStreaming: (personaId, messageId, clearGlobalStreaming = true) => {
        set((state) => {
          const list = state.conversations[personaId] || [];
          const updated = list.map((msg) =>
            msg.id === messageId ? { ...msg, isStreaming: false } : msg
          );

          return {
            isStreaming: clearGlobalStreaming ? false : state.isStreaming,
            conversations: {
              ...state.conversations,
              [personaId]: updated,
            },
          };
        });
      },

      clearChat: (personaId) => {
        set((state) => ({
          isStreaming: state.activePersona === personaId ? false : state.isStreaming,
          error: state.activePersona === personaId ? null : state.error,
          conversations: {
            ...state.conversations,
            [personaId]: [],
          },
        }));
      },

      clearAllChats: () => {
        set({
          isStreaming: false,
          error: null,
          conversations: {
            current: [],
            improved: [],
          },
        });
      },

      getMessages: (personaId) => {
        return get().conversations[personaId] || [];
      },

      setActivePersona: (activePersona) => set({ activePersona }),

      setError: (error) => set({ error }),

      resetChat: () => set(INITIAL_STATE),
    }),
    {
      name: `${STORAGE_PREFIX}chat`,
      storage: createJSONStorage(() =>
        createIndexedDBStorage('future-you-db', 'chat')
      ),
      partialize: (state) => ({
        conversations: sanitizeConversations(state.conversations),
      }),
    }
  )
);
