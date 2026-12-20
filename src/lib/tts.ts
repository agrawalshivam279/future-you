/**
 * Client-side Text-to-Speech (TTS) engine for Future You.
 * Provides Web Speech API encapsulation, deterministic sentence segmentation,
 * voice discovery, and sequential audio playback management.
 */

export type TTSPlaybackState = 'idle' | 'playing' | 'paused' | 'stopped';

export interface TTSVoiceOption {
  voice: SpeechSynthesisVoice;
  label: string;
  lang: string;
  isDefault: boolean;
}

export interface TTSControllerOptions {
  voice?: SpeechSynthesisVoice | null;
  rate?: number;
  pitch?: number;
  volume?: number;
  onSentenceChange?: (sentenceIndex: number, sentence: string) => void;
  onStateChange?: (state: TTSPlaybackState) => void;
  onEnd?: () => void;
  onError?: (error: Error) => void;
}

export interface TTSController {
  play: (textOrSentences: string | string[], startIndex?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setRate: (rate: number) => void;
  setVoice: (voice: SpeechSynthesisVoice | null) => void;
  getState: () => TTSPlaybackState;
  getCurrentSentenceIndex: () => number;
  getTotalSentences: () => number;
  destroy: () => void;
}

/**
 * Checks if the browser environment supports the native Web Speech API.
 */
export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    window.speechSynthesis !== null &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Splits raw letter markdown or plain text into discrete sentences while preserving
 * decimal numbers (e.g., 3.5) and common abbreviations (e.g., Dr., i.e., e.g.).
 */
export function splitIntoSentences(text: string): string[] {
  if (!text || typeof text !== 'string') return [];

  const cleaned = text
    .replace(/^#+\s+/gm, '')
    .replace(/^[-*_]{3,}\s*$/gm, '')
    .replace(/^>\s+/gm, '')
    .trim();

  if (!cleaned) return [];

  const DOT_TOKEN = '\u0000';
  const protectedText = cleaned
    .replace(/(\d)\.(\d)/g, `$1${DOT_TOKEN}$2`)
    .replace(/\b(e\.g|i\.e|Dr|Mr|Mrs|Ms|Prof|vs|etc)\./gi, (m) => m.replace(/\./g, DOT_TOKEN));

  const matches = protectedText.match(/[^.!?\n]+(?:[.!?]+["']?|$)/g);
  if (!matches) {
    return [cleaned];
  }

  return matches
    .map((s) => s.replaceAll(DOT_TOKEN, '.').trim())
    .filter((s) => s.length > 0 && !/^[-*_]+$/.test(s));
}

/**
 * Retrieves available speech synthesis voices with fallback asynchronous loading.
 */
export function getAvailableVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSynthesisSupported()) {
    return Promise.resolve([]);
  }

  const existingVoices = window.speechSynthesis.getVoices();
  if (existingVoices.length > 0) {
    return Promise.resolve(existingVoices);
  }

  return new Promise((resolve) => {
    let resolved = false;

    const finish = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutId);
        window.speechSynthesis.removeEventListener('voiceschanged', finish);
        resolve(window.speechSynthesis.getVoices());
      }
    };

    window.speechSynthesis.addEventListener('voiceschanged', finish);
    const timeoutId = setTimeout(finish, 800);
  });
}

/**
 * Creates an instance of TTSController with active-utterance identity guards
 * so cancelled/stale utterances cannot corrupt state or skip sentences.
 */
export function createTTSController(options: TTSControllerOptions = {}): TTSController {
  let state: TTSPlaybackState = 'idle';
  let sentences: string[] = [];
  let currentIndex = 0;
  let currentRate = options.rate ?? 1.0;
  const currentPitch = options.pitch ?? 1.0;
  const currentVolume = options.volume ?? 1.0;
  let currentVoice = options.voice ?? null;
  let isDestroyed = false;
  let activeUtterance: SpeechSynthesisUtterance | null = null;

  const setState = (newState: TTSPlaybackState) => {
    state = newState;
    if (!isDestroyed) {
      options.onStateChange?.(newState);
    }
  };

  const cancelSpeech = () => {
    activeUtterance = null;
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  };

  const speakSentence = (index: number) => {
    if (isDestroyed || !isSpeechSynthesisSupported()) return;
    if (index >= sentences.length) {
      activeUtterance = null;
      setState('idle');
      options.onEnd?.();
      return;
    }

    currentIndex = index;
    const sentenceText = sentences[index];
    const utterance = new SpeechSynthesisUtterance(sentenceText);
    activeUtterance = utterance;

    if (currentVoice) utterance.voice = currentVoice;
    utterance.rate = currentRate;
    utterance.pitch = currentPitch;
    utterance.volume = currentVolume;

    utterance.onstart = () => {
      if (isDestroyed || activeUtterance !== utterance || state !== 'playing') return;
      options.onSentenceChange?.(currentIndex, sentenceText);
    };

    utterance.onend = () => {
      if (isDestroyed || activeUtterance !== utterance) return;
      if (state === 'playing') {
        speakSentence(index + 1);
      }
    };

    utterance.onerror = (event) => {
      if (isDestroyed || activeUtterance !== utterance) return;
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      activeUtterance = null;
      setState('idle');
      options.onError?.(new Error(`Speech synthesis error: ${event.error}`));
    };

    window.speechSynthesis.speak(utterance);
  };

  return {
    play: (textOrSentences, startIndex = 0) => {
      if (isDestroyed) return;
      cancelSpeech();
      sentences = Array.isArray(textOrSentences)
        ? textOrSentences
        : splitIntoSentences(textOrSentences);

      if (sentences.length === 0) {
        setState('idle');
        options.onEnd?.();
        return;
      }

      setState('playing');
      speakSentence(Math.max(0, Math.min(startIndex, sentences.length - 1)));
    },

    pause: () => {
      if (isDestroyed || state !== 'playing' || !isSpeechSynthesisSupported()) return;
      setState('paused');
      cancelSpeech();
    },

    resume: () => {
      if (isDestroyed || state !== 'paused' || !isSpeechSynthesisSupported()) return;
      setState('playing');
      speakSentence(currentIndex);
    },

    stop: () => {
      cancelSpeech();
      currentIndex = 0;
      setState('stopped');
    },

    setRate: (rate: number) => {
      currentRate = Math.max(0.5, Math.min(rate, 2.0));
      if (!isDestroyed && state === 'playing') {
        cancelSpeech();
        speakSentence(currentIndex);
      }
    },

    setVoice: (voice: SpeechSynthesisVoice | null) => {
      currentVoice = voice;
      if (!isDestroyed && state === 'playing') {
        cancelSpeech();
        speakSentence(currentIndex);
      }
    },

    getState: () => state,
    getCurrentSentenceIndex: () => currentIndex,
    getTotalSentences: () => sentences.length,

    destroy: () => {
      isDestroyed = true;
      cancelSpeech();
      sentences = [];
      currentIndex = 0;
      state = 'idle';
    },
  };
}
