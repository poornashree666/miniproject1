const LOCALE_MAP = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
};

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

// Pre-warm speech synthesis voice list on load
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
}

let activeTtsSpeaking = false;
let lastTtsEndedAt = 0;
let speechToken = 0;
let pendingSpeakTimer = null;

export function isTtsBusy() {
  return activeTtsSpeaking || Date.now() - lastTtsEndedAt < 250;
}

export function isSpeechRecognitionSupported() {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  speechToken += 1;
  if (pendingSpeakTimer !== null) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
  activeTtsSpeaking = false;
  lastTtsEndedAt = 0;
}

export function speakGuidance(text, language, speed = 'slow', onEnd) {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    activeTtsSpeaking = false;
    onEnd?.();
    return;
  }

  const token = ++speechToken;
  if (pendingSpeakTimer !== null) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }

  const wasActive = window.speechSynthesis.speaking || window.speechSynthesis.pending;
  window.speechSynthesis.cancel();
  activeTtsSpeaking = true;

  const startSpeak = () => {
    pendingSpeakTimer = null;
    if (token !== speechToken) return;

    const utterance = new SpeechSynthesisUtterance(text);
    const targetLocale = LOCALE_MAP[language];
    utterance.lang = targetLocale;
    utterance.rate = speed === 'slow' ? 0.92 : 1.1;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const exact = voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase());
      const langPrefix = voices.find((v) =>
        v.lang.toLowerCase().startsWith(language.toLowerCase())
      );
      const chosen = exact || langPrefix;
      if (chosen) {
        utterance.voice = chosen;
      }
    }

    utterance.onend = () => {
      if (token !== speechToken) return;
      activeTtsSpeaking = false;
      lastTtsEndedAt = Date.now();
      onEnd?.();
    };
    utterance.onerror = () => {
      if (token !== speechToken) return;
      activeTtsSpeaking = false;
      lastTtsEndedAt = Date.now();
      onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  };

  if (wasActive) {
    pendingSpeakTimer = setTimeout(startSpeak, 60);
  } else {
    startSpeak();
  }
}

export function startPersistentVoiceListener(params) {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    params.onError('Speech recognition is not supported in this browser.');
    params.onStopped();
    return () => {};
  }

  let disposed = false;
  let activeRecognition = null;
  let committedResultIndex = -1;
  let commitTimer = null;
  let retriedWithFallback = false;
  let currentLocale = LOCALE_MAP[params.language];

  const clearCommitTimer = () => {
    if (commitTimer !== null) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
  };

  const commitAtIndex = (text, upToIndex) => {
    const clean = text.trim();
    if (disposed || !clean || upToIndex <= committedResultIndex) return;
    committedResultIndex = upToIndex;
    clearCommitTimer();
    params.onInterim('');
    params.onCommandCommitted(clean);

    // If single-tap mode, close mic after command; otherwise keep WebSocket hot & open!
    if (!params.continuousMode()) {
      disposed = true;
      try {
        activeRecognition?.abort();
      } catch {
        // Ignore abort
      }
      params.onStopped();
    }
  };

  const launch = (locale) => {
    if (disposed) return;
    currentLocale = locale;
    committedResultIndex = -1;
    clearCommitTimer();

    const recognition = new Ctor();
    activeRecognition = recognition;
    recognition.lang = locale;
    recognition.interimResults = true;
    recognition.maxAlternatives = 10;
    // Keep WebSocket open continuously so there is 0ms cold-start when user speaks
    recognition.continuous = true;

    recognition.onaudiostart = () => {
      if (!disposed) params.onAudioReady();
    };

    recognition.onsoundstart = () => {
      if (!disposed && !isTtsBusy()) {
        params.onSpeechDetected();
      }
    };

    recognition.onspeechstart = () => {
      if (!disposed && !isTtsBusy()) {
        params.onSpeechDetected();
      }
    };

    recognition.onspeechend = () => {
      if (!disposed) params.onSpeechEnded?.();
    };

    recognition.onresult = (event) => {
      if (disposed) return;

      const lastIdx = event.results.length - 1;
      if (lastIdx <= committedResultIndex) return;

      const lastIsFinal = Boolean(event.results[lastIdx]?.isFinal);

      // Ignore speaker echo while TTS guidance is talking without blocking future user speech on an interim slot
      if (isTtsBusy()) {
        if (lastIsFinal) {
          committedResultIndex = lastIdx;
        }
        clearCommitTimer();
        params.onInterim('');
        return;
      }

      let combinedPrimary = '';
      const latestAlternatives = [];

      for (let i = committedResultIndex + 1; i < event.results.length; i += 1) {
        const result = event.results[i];
        const primary = result[0]?.transcript ?? '';
        combinedPrimary += (combinedPrimary ? ' ' : '') + primary.trim();
        if (i === lastIdx) {
          for (let alt = 0; alt < result.length; alt += 1) {
            const altText = result[alt]?.transcript?.trim();
            if (altText) latestAlternatives.push(altText);
          }
        }
      }

      const display = combinedPrimary.trim();
      if (!display) return;

      params.onSpeechDetected();
      params.onInterim(display);

      // Build candidate transcripts combining earlier uncommitted segments + each alternative
      const prefixSegments = [];
      for (let i = committedResultIndex + 1; i < lastIdx; i += 1) {
        const seg = event.results[i][0]?.transcript?.trim();
        if (seg) prefixSegments.push(seg);
      }
      const prefix = prefixSegments.join(' ');
      const candidates = Array.from(
        new Set(
          [
            display,
            ...latestAlternatives.map((alt) => (prefix ? `${prefix} ${alt}` : alt)),
          ].filter(Boolean)
        )
      );

      const decision = params.evaluateCommand(candidates);

      // Wait until the browser finalizes the current speech segment so names (e.g. Mahesh)
      // and multi-word Kannada sentences are never cut off mid-word
      if (lastIsFinal) {
        commitAtIndex(decision.bestText, lastIdx);
        return;
      }

      clearCommitTimer();
      const targetText = decision.bestText;
      const targetIdx = lastIdx;
      const fallbackWaitMs = Math.max(decision.delayMs, 1300);
      commitTimer = setTimeout(() => {
        commitAtIndex(targetText, targetIdx);
      }, fallbackWaitMs);
    };

    recognition.onerror = (event) => {
      clearCommitTimer();
      if (disposed) return;

      if (
        (event.error === 'language-not-supported' || event.error === 'service-not-allowed') &&
        locale !== 'en-IN' &&
        !retriedWithFallback
      ) {
        retriedWithFallback = true;
        params.onLocaleFallback(
          `Your browser does not have the ${locale} voice pack — listening with Indian English (en-IN) fallback.`
        );
        launch('en-IN');
        return;
      }

      if (event.error === 'not-allowed') {
        disposed = true;
        params.onError(
          'Microphone permission was denied. Please allow microphone access in your browser bar.'
        );
        params.onStopped();
        return;
      }

      // On transient 'no-speech' or 'network' or 'aborted', let onend restart silently if continuous
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        if (!params.continuousMode()) {
          disposed = true;
          params.onError(`Voice capture paused (${event.error}). Please tap Start Speaking again.`);
          params.onStopped();
        }
      }
    };

    recognition.onend = () => {
      clearCommitTimer();
      if (disposed) return;
      if (retriedWithFallback && activeRecognition !== recognition) return;

      if (params.continuousMode()) {
        // Keep microphone hot continuously with minimal 20ms gap
        setTimeout(() => {
          if (!disposed) {
            launch(currentLocale);
          }
        }, 20);
      } else {
        disposed = true;
        params.onStopped();
      }
    };

    try {
      recognition.start();
    } catch {
      clearCommitTimer();
      disposed = true;
      params.onError('Microphone could not start. Please try again.');
      params.onStopped();
    }
  };

  launch(currentLocale);

  return () => {
    disposed = true;
    clearCommitTimer();
    try {
      activeRecognition?.abort();
    } catch {
      // Ignore abort
    }
    params.onStopped();
  };
}
