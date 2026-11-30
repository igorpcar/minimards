let cachedVoice: SpeechSynthesisVoice | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let warmupUtterance: SpeechSynthesisUtterance | null = null;
let speechWarmedUp = false;
let warmupInteractionBound = false;
let activeAudio: HTMLAudioElement | null = null;
let activeWatchdog: number | null = null;
let activeDelayTimer: number | null = null;
let activeCleanup: (() => void) | null = null;
let toastTimer: number | null = null;

export interface SpeakOptions {
  rate?: number;
  silentError?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined';
}

function hasNativeSpeech(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!hasNativeSpeech()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

function normalizeLang(lang: string): string {
  return lang.replace(/_/g, '-').trim().toLowerCase();
}

function selectEnglishVoice(): SpeechSynthesisVoice | null {
  const voices = getAvailableVoices();
  if (voices.length === 0) return cachedVoice;

  const isEnUs = (v: SpeechSynthesisVoice) => {
    const lang = normalizeLang(v.lang);
    return lang === 'en-us' || lang.startsWith('en-us-');
  };

  const preferred =
    voices.find((v) => isEnUs(v) && /natural|google|samantha|aria|jenny|united states/i.test(v.name)) ??
    voices.find((v) => isEnUs(v) && !/network/i.test(v.name)) ??
    voices.find(isEnUs) ??
    voices.find((v) => normalizeLang(v.lang).startsWith('en-ca')) ??
    voices.find((v) => normalizeLang(v.lang).startsWith('en-gb')) ??
    voices.find((v) => normalizeLang(v.lang).startsWith('en')) ??
    null;

  cachedVoice = preferred;
  return preferred;
}

function removeWarmupInteractionListeners(): void {
  if (!warmupInteractionBound || typeof window === 'undefined') return;
  warmupInteractionBound = false;
  window.removeEventListener('pointerdown', handleFirstInteractionForWarmup, true);
  window.removeEventListener('keydown', handleFirstInteractionForWarmup, true);
}

function handleFirstInteractionForWarmup(): void {
  removeWarmupInteractionListeners();
  warmUpSpeechSynthesis();
}

function scheduleWarmupOnInteraction(): void {
  if (warmupInteractionBound || speechWarmedUp || typeof window === 'undefined') return;
  warmupInteractionBound = true;
  window.addEventListener('pointerdown', handleFirstInteractionForWarmup, {
    capture: true,
    passive: true,
  });
  window.addEventListener('keydown', handleFirstInteractionForWarmup, {
    capture: true,
    passive: true,
  });
}

export function warmUpSpeechSynthesis(): void {
  if (speechWarmedUp || !hasNativeSpeech()) return;
  if (activeCleanup || warmupUtterance) return;

  const englishVoice = selectEnglishVoice();
  if (!englishVoice) return;

  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;

    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.voice = englishVoice;
    utterance.lang = englishVoice.lang ? englishVoice.lang.replace(/_/g, '-') : 'en-US';
    utterance.volume = 0;
    utterance.rate = 2;

    warmupUtterance = utterance;

    utterance.onstart = () => {
      speechWarmedUp = true;
      removeWarmupInteractionListeners();
    };

    utterance.onend = () => {
      if (warmupUtterance === utterance) {
        warmupUtterance = null;
      }
      speechWarmedUp = true;
      removeWarmupInteractionListeners();
    };

    utterance.onerror = (event) => {
      if (warmupUtterance === utterance) {
        warmupUtterance = null;
      }
      if (event.error === 'not-allowed') {
        scheduleWarmupOnInteraction();
      }
    };

    window.speechSynthesis.speak(utterance);
  } catch {
    warmupUtterance = null;
  }
}

if (hasNativeSpeech()) {
  const initSpeechWarmup = () => {
    selectEnglishVoice();
    warmUpSpeechSynthesis();
  };

  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    initSpeechWarmup();
  });

  if (document.readyState === 'complete') {
    initSpeechWarmup();
  } else {
    initSpeechWarmup();
    window.addEventListener('load', initSpeechWarmup, { once: true });
  }
}

function clearTimers(): void {
  if (activeWatchdog !== null) {
    window.clearTimeout(activeWatchdog);
    activeWatchdog = null;
  }
  if (activeDelayTimer !== null) {
    window.clearTimeout(activeDelayTimer);
    activeDelayTimer = null;
  }
}

function showAudioToast(message: string): void {
  let toast = document.querySelector<HTMLDivElement>('.audio-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'audio-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add('is-visible');

  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toast?.classList.remove('is-visible');
    toastTimer = null;
  }, 3200);
}

export function stopSpeaking(): void {
  clearTimers();

  if (activeAudio) {
    activeAudio.pause();
    activeAudio.removeAttribute('src');
    activeAudio.load();
    activeAudio = null;
  }

  if (activeUtterance) {
    activeUtterance = null;
  }

  if (warmupUtterance) {
    warmupUtterance = null;
  }

  if (activeCleanup) {
    const cleanup = activeCleanup;
    activeCleanup = null;
    cleanup();
  }

  if (hasNativeSpeech() && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
    window.speechSynthesis.cancel();
  }
}

function tryPlayAudioUrl(url: string): Promise<HTMLAudioElement> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;

    const cleanupListeners = () => {
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('error', handleError);
    };

    const handlePlaying = () => {
      cleanupListeners();
      resolve(audio);
    };

    const handleError = () => {
      cleanupListeners();
      reject(new Error('Falha ao carregar áudio.'));
    };

    audio.addEventListener('playing', handlePlaying, { once: true });
    audio.addEventListener('error', handleError, { once: true });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        cleanupListeners();
        reject(err);
      });
    }
  });
}

async function fetchDictionaryAudioUrl(word: string): Promise<string | null> {
  if (/\s/.test(word)) return null;
  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
    );
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;

    for (const entry of data) {
      if (typeof entry !== 'object' || entry === null) continue;
      const phonetics = (entry as { phonetics?: unknown }).phonetics;
      if (!Array.isArray(phonetics)) continue;

      const audioUrls = phonetics
        .map((item) => (typeof item === 'object' && item !== null ? (item as { audio?: unknown }).audio : null))
        .filter((url): url is string => typeof url === 'string' && url.trim().length > 0);

      const usAudio = audioUrls.find((url) => /-us\.mp3/i.test(url));
      if (usAudio) return usAudio;
      if (audioUrls[0]) return audioUrls[0];
    }
    return null;
  } catch {
    return null;
  }
}

async function speakViaAudioFallback(text: string, finish: () => void, options: SpeakOptions): Promise<void> {
  const encoded = encodeURIComponent(text);
  const candidateUrls = [
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-US&q=${encoded}`,
    `https://dict.youdao.com/dictvoice?audio=${encoded}&type=2`,
  ];

  const isStillCurrent = () => activeCleanup === finish;

  for (const url of candidateUrls) {
    if (!isStillCurrent()) return;
    try {
      const audio = await tryPlayAudioUrl(url);
      if (!isStillCurrent()) {
        audio.pause();
        return;
      }
      activeAudio = audio;
      options.onStart?.();
      audio.addEventListener('ended', finish, { once: true });
      audio.addEventListener('error', finish, { once: true });
      return;
    } catch {
      // Tenta próximo provedor de áudio
    }
  }

  const dictUrl = await fetchDictionaryAudioUrl(text);
  if (dictUrl && isStillCurrent()) {
    try {
      const audio = await tryPlayAudioUrl(dictUrl);
      if (!isStillCurrent()) {
        audio.pause();
        return;
      }
      activeAudio = audio;
      options.onStart?.();
      audio.addEventListener('ended', finish, { once: true });
      audio.addEventListener('error', finish, { once: true });
      return;
    } catch {
      // Continua para mensagem de indisponibilidade
    }
  }

  if (isStillCurrent()) {
    finish();
    options.onError?.();
    if (!options.silentError) {
      showAudioToast('Não foi possível reproduzir o áudio neste navegador.');
    }
  }
}

export function speakEnglish(text: string, options: SpeakOptions = {}): void {
  const cleaned = text.trim();
  if (!cleaned || !isSpeechSupported()) return;

  const wasSpeakingNative =
    hasNativeSpeech() && (window.speechSynthesis.speaking || window.speechSynthesis.pending);

  stopSpeaking();

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimers();
    activeUtterance = null;
    if (activeAudio) {
      activeAudio = null;
    }
    if (activeCleanup === finish) {
      activeCleanup = null;
    }
    options.onEnd?.();
  };

  activeCleanup = finish;
  options.onStart?.();

  const voices = getAvailableVoices();
  const englishVoice = selectEnglishVoice();

  // No Linux (Chrome/Firefox sem speech-dispatcher/espeak), getVoices() vem vazio
  // ou não possui voz em inglês. Usa o fallback de áudio imediatamente no gesto do clique.
  if (!hasNativeSpeech() || voices.length === 0 || !englishVoice) {
    void speakViaAudioFallback(cleaned, finish, options);
    return;
  }

  const startNativeSpeech = () => {
    if (activeCleanup !== finish) return;
    speechWarmedUp = true;
    removeWarmupInteractionListeners();

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.voice = englishVoice;
    utterance.lang = englishVoice.lang ? englishVoice.lang.replace(/_/g, '-') : 'en-US';
    utterance.rate = options.rate ?? 0.94;

    let started = false;
    activeUtterance = utterance;

    const fallbackToAudio = () => {
      if (finished || activeCleanup !== finish) return;
      clearTimers();
      activeUtterance = null;
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
      void speakViaAudioFallback(cleaned, finish, options);
    };

    utterance.onstart = () => {
      started = true;
      clearTimers();
      options.onStart?.();
    };

    utterance.onend = () => {
      finish();
    };

    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') {
        finish();
        return;
      }
      fallbackToAudio();
    };

    // Se o speechSynthesis do SO travar silenciosamente, aciona o fallback automaticamente
    activeWatchdog = window.setTimeout(() => {
      if (!started) {
        fallbackToAudio();
      }
    }, 600);

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.speak(utterance);
  };

  // No Chromium, chamar cancel() e speak() no mesmo tick pode descartar a nova fala
  if (wasSpeakingNative) {
    activeDelayTimer = window.setTimeout(startNativeSpeech, 60);
  } else {
    startNativeSpeech();
  }
}
