import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDemoFunds,
  fetchSession,
  loginDemoElder,
  logoutUser,
  simulateTransaction,
  updatePreferences,
} from './api/client.js';
import { LoginPage } from './components/LoginPage.jsx';
import {
  HomeScreen,
  PayReviewScreen,
  PinScreen,
  SuccessScreen,
  VoiceScreen,
  WelcomeScreen,
} from './components/Screens.jsx';
import {
  BillsScreen,
  FeaturesScreen,
  HistoryScreen,
  SettingsScreen,
} from './components/SecondaryScreens.jsx';
import { getAppStrings } from './i18n/appStrings.js';
import {
  getLocaleForLanguage,
  getSpeechRecognition,
  interpretConfirmationAlternatives,
  interpretPinAlternatives,
  interpretSuccessAlternatives,
  LANGUAGE_OPTIONS,
  money,
  parsePaymentCommand,
  resolveLanguageOption,
  speakText,
  speakTextWithCallback,
  stopSpeaking,
} from './utils/speech.js';

const DEFAULT_SETTINGS = {
  voice: true,
  large: false,
  contrast: false,
  language: 'English',
};

const REMINDERS_KEY = 'voiceupi.reminders';

function mapServerTx(tx) {
  const kind = tx.type === 'added' ? 'received' : tx.type === 'bill' ? 'bill' : 'sent';
  const dateLabel = tx.createdAt
    ? new Date(tx.createdAt).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  return {
    id: tx.id,
    title: tx.recipientName,
    amount: tx.amount,
    date: dateLabel,
    kind,
    ref: tx.referenceId,
    note: tx.note,
  };
}

export default function App() {
  const [screen, setScreen] = useState('login');
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(24500);
  const [tx, setTx] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [reminders, setReminders] = useState(() => {
    try {
      const saved = localStorage.getItem(REMINDERS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [filter, setFilter] = useState('All');
  const [draft, setDraft] = useState({});
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('voiceupi.settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const s = getAppStrings(settings.language);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [confirmVoiceStatus, setConfirmVoiceStatus] = useState('idle');
  const [confirmHeardText, setConfirmHeardText] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [modalState, setModalState] = useState(null);

  const [remName, setRemName] = useState('');
  const [remDate, setRemDate] = useState('');

  const modalRef = useRef(null);
  const appScrollRef = useRef(null);
  const toastTimerRef = useRef(null);
  const confirmRecRef = useRef(null);
  const cancelConfirmTtsRef = useRef(null);
  const retryTimerRef = useRef(null);
  const decisionTimerRef = useRef(null);
  const voiceSessionRef = useRef(0);
  const closingProgrammaticallyRef = useRef(false);
  const paymentSubmittingRef = useRef(false);
  const pinValueRef = useRef('');
  const pinCommittedBaseRef = useRef('');

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const stopConfirmationListening = useCallback(() => {
    voiceSessionRef.current += 1;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (decisionTimerRef.current) {
      clearTimeout(decisionTimerRef.current);
      decisionTimerRef.current = null;
    }
    if (cancelConfirmTtsRef.current) {
      cancelConfirmTtsRef.current();
      cancelConfirmTtsRef.current = null;
    }
    if (confirmRecRef.current) {
      confirmRecRef.current.abort();
      confirmRecRef.current = null;
    }
    setConfirmVoiceStatus('idle');
  }, []);

  const closeModal = useCallback(() => {
    stopConfirmationListening();
    stopSpeaking();
    setConfirmHeardText('');
    setModalState(null);
    if (modalRef.current?.open) {
      closingProgrammaticallyRef.current = true;
      modalRef.current.close();
    }
  }, [stopConfirmationListening]);

  const openModal = useCallback((nextModal) => {
    setModalState(nextModal);
    setTimeout(() => {
      if (modalRef.current && !modalRef.current.open) {
        modalRef.current.showModal();
      }
    }, 0);
  }, []);

  const applyServerProfile = useCallback((profile) => {
    setUser(profile);
    setBalance(profile.balance);
    setContacts(profile.contacts || []);
    setTx((profile.transactions || []).map(mapServerTx));
    if (profile.preferences) {
      let hasLocalSavedLanguage = false;
      try {
        const raw = localStorage.getItem('voiceupi.settings');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.language) hasLocalSavedLanguage = true;
        }
      } catch {
        hasLocalSavedLanguage = false;
      }

      const matchedOpt =
        LANGUAGE_OPTIONS.find((opt) => opt.code === profile.preferences.language) ||
        LANGUAGE_OPTIONS[0];
      setSettings((prev) => {
        const next = {
          ...prev,
          voice: profile.preferences.autoSpeak,
          large: profile.preferences.textSize !== 'standard',
          language: hasLocalSavedLanguage ? prev.language : matchedOpt.label,
        };
        localStorage.setItem('voiceupi.settings', JSON.stringify(next));
        return next;
      });
    }
  }, []);

  useEffect(() => {
    document.body.classList.toggle('large-text', Boolean(settings.large));
    document.body.classList.toggle('high-contrast', Boolean(settings.contrast));
  }, [settings.large, settings.contrast]);

  // Restore authenticated session if present; otherwise display the Login page
  useEffect(() => {
    let active = true;
    async function initSession() {
      try {
        const existing = await fetchSession();
        if (active && existing) {
          applyServerProfile(existing);
          setScreen('home');
          try {
            const raw = localStorage.getItem('voiceupi.settings');
            if (raw) {
              const saved = JSON.parse(raw);
              if (saved.language) {
                const localCode = resolveLanguageOption(saved.language).code;
                if (existing.preferences && existing.preferences.language !== localCode) {
                  void updatePreferences({ language: localCode }).catch(() => {});
                }
              }
            }
          } catch {
            // ignore localStorage parse errors
          }
        }
      } catch {
        // Keep user on Login screen if no active session or backend is offline
      } finally {
        if (active) {
          setAuthChecked(true);
        }
      }
    }
    void initSession();
    return () => {
      active = false;
    };
  }, [applyServerProfile]);

  const readTransactionsAloud = useCallback(
    (list, activeFilter, force = false) => {
      if (list.length === 0) {
        const filterLabel = s.history.filters[activeFilter] || activeFilter.toLowerCase();
        const emptyMsg =
          activeFilter === 'All' ? s.history.noTxSpeech : s.history.noFilteredSpeech(filterLabel);
        speakText(emptyMsg, settings, force);
        return;
      }

      const recentItems = list.slice(0, 5);
      const summary = recentItems
        .map((item) =>
          item.kind === 'sent'
            ? s.history.sentSpeech(item.amount, item.title, item.date)
            : item.kind === 'bill'
            ? s.history.billSpeech(item.amount, item.title, item.date)
            : s.history.receivedSpeech(item.amount, item.title, item.date)
        )
        .join('. ');

      const prefix =
        list.length === 1
          ? s.history.oneTxSpeechPrefix
          : s.history.manyTxSpeechPrefix(recentItems.length, list.length);
      speakText(`${prefix}${summary}.`, settings, force);
    },
    [s, settings]
  );

  const readSingleTransactionAloud = useCallback(
    (item, force = false) => {
      const action =
        item.kind === 'sent'
          ? s.history.sentSpeech(item.amount, item.title, item.date)
          : item.kind === 'bill'
          ? s.history.billSpeech(item.amount, item.title, item.date)
          : s.history.receivedSpeech(item.amount, item.title, item.date);
      const refPart = item.ref ? s.history.refSpeech(item.ref) : '';
      speakText(`${action}${refPart}.`, settings, force);
    },
    [s, settings]
  );

  const updatePinValue = useCallback((next, syncCommitted = true) => {
    const clean = next.replace(/\D/g, '').slice(0, 4);
    pinValueRef.current = clean;
    if (syncCommitted) {
      pinCommittedBaseRef.current = clean;
    }
    setPinValue(clean);
  }, []);

  const go = useCallback(
    (nextScreen) => {
      stopConfirmationListening();
      if (nextScreen !== 'enterPin') {
        updatePinValue('');
      }
      setScreen(nextScreen);
      appScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (nextScreen === 'history') {
        const filtered = tx.filter(
          (item) =>
            filter === 'All' ||
            (filter === 'Sent' && item.kind === 'sent') ||
            (filter === 'Received' && item.kind === 'received') ||
            (filter === 'Bills' && item.kind === 'bill')
        );
        readTransactionsAloud(filtered, filter);
      } else {
        stopSpeaking();
      }
    },
    [filter, readTransactionsAloud, stopConfirmationListening, tx, updatePinValue]
  );

  const handleCheckBalance = useCallback(() => {
    toast(s.toasts.balanceToast(money(balance)));
    speakText(s.toasts.balanceTts(balance), settings);
  }, [balance, s, settings, toast]);

  const executePaymentRef = useRef(async () => {});
  const askForPaymentConfirmationRef = useRef(() => {});
  const startReviewVoicePromptRef = useRef(() => {});

  const handleParseCommand = (rawText) => {
    const parsed = parsePaymentCommand(rawText, contacts);
    if (parsed.error) {
      const errMsg =
        parsed.errorCode === 'EMPTY'
          ? s.voice.subtitle
          : parsed.errorCode === 'AMOUNT'
          ? s.bills.invalidAmountToast
          : parsed.errorCode === 'RECIPIENT'
          ? s.voice.examplePrompt
          : parsed.error;
      toast(errMsg);
      return;
    }
    if (parsed.intent === 'CHECK_BALANCE') {
      handleCheckBalance();
      return;
    }
    if (parsed.intent === 'VIEW_HISTORY') {
      go('history');
      return;
    }
    stopConfirmationListening();
    paymentSubmittingRef.current = false;
    setPaymentSubmitting(false);
    const nextDraft = {
      name: parsed.name,
      upi: parsed.upi || 'demo@upi',
      amount: parsed.amount,
      note: '',
    };
    setDraft(nextDraft);
    go('payReview');
    startReviewVoicePromptRef.current(nextDraft);
  };

  const executePayment = useCallback(
    async (paymentDraft) => {
      if (!paymentDraft?.name || !paymentDraft?.amount || paymentSubmittingRef.current) {
        return;
      }

      paymentSubmittingRef.current = true;
      setPaymentSubmitting(true);
      stopConfirmationListening();

      try {
        if (!user) {
          const demo = await loginDemoElder();
          applyServerProfile(demo);
        }
        const upiTarget =
          paymentDraft.upi ||
          paymentDraft.account ||
          `${paymentDraft.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'payee'}@okaxis`;

        const result = await simulateTransaction({
          recipientName: paymentDraft.name,
          recipientUpiId: upiTarget,
          amount: paymentDraft.amount,
          note:
            paymentDraft.note ||
            (paymentDraft.kind === 'bill' && paymentDraft.account
              ? `Account ${paymentDraft.account}`
              : 'Voice-guided prototype transfer'),
          type: paymentDraft.kind === 'bill' ? 'bill' : 'sent',
        });

        applyServerProfile(result.user);
        paymentSubmittingRef.current = false;
        setPaymentSubmitting(false);
        closeModal();
        go('success');
        const createdTx = result.user.transactions?.[0]
          ? mapServerTx(result.user.transactions[0])
          : {
              id: result.transaction.id,
              title: result.transaction.recipientName,
              amount: result.transaction.amount,
              date: '',
              kind: result.transaction.type === 'bill' ? 'bill' : 'sent',
              ref: result.transaction.referenceId,
              note: result.transaction.note,
            };
        startSuccessVoicePromptRef.current(createdTx, paymentDraft);
      } catch (err) {
        const msg = err instanceof Error ? err.message : s.toasts.paymentFailed;
        toast(msg);
        speakText(s.toasts.paymentErrorTts, settings);
      } finally {
        paymentSubmittingRef.current = false;
        setPaymentSubmitting(false);
      }
    },
    [applyServerProfile, closeModal, go, s, settings, stopConfirmationListening, toast, user]
  );

  executePaymentRef.current = executePayment;

  const cancelPaymentConfirmation = useCallback(() => {
    closeModal();
    toast(s.toasts.paymentCancelled);
    speakText(s.toasts.paymentCancelledTts, settings);
  }, [closeModal, s, settings, toast]);

  const startDecisionMic = useCallback(
    (handlers) => {
      const Recognition = getSpeechRecognition();
      if (!Recognition || paymentSubmittingRef.current) {
        setConfirmVoiceStatus('idle');
        return;
      }

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (decisionTimerRef.current) {
        clearTimeout(decisionTimerRef.current);
        decisionTimerRef.current = null;
      }
      if (cancelConfirmTtsRef.current) {
        cancelConfirmTtsRef.current();
        cancelConfirmTtsRef.current = null;
      }
      stopSpeaking();

      const sessionId = ++voiceSessionRef.current;
      let silentRetries = 0;
      const MAX_SILENT_RETRIES = 40;

      const launchConfirm = (locale, isFallback = false) => {
        if (voiceSessionRef.current !== sessionId || paymentSubmittingRef.current) {
          return;
        }
        if (confirmRecRef.current) {
          confirmRecRef.current.abort();
          confirmRecRef.current = null;
        }

        const rec = new Recognition();
        confirmRecRef.current = rec;
        rec.lang = locale;
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 10;
        let retryingFallback = false;
        let handledResult = false;
        let committedUpTo = -1;
        let pendingDecision = null;
        setConfirmVoiceStatus('listening');

        const commitDecision = (decision) => {
          if (voiceSessionRef.current !== sessionId || handledResult) return;
          handledResult = true;
          pendingDecision = null;
          stopConfirmationListening();
          if (decision === 'CONFIRM') {
            handlers.onConfirm();
          } else {
            handlers.onCancel();
          }
        };

        rec.onsoundstart = () => {
          if (voiceSessionRef.current === sessionId) silentRetries = 0;
        };
        rec.onspeechstart = () => {
          if (voiceSessionRef.current === sessionId) silentRetries = 0;
        };

        rec.onresult = (ev) => {
          if (voiceSessionRef.current !== sessionId || handledResult) return;
          const lastIdx = ev.results.length - 1;
          if (lastIdx <= committedUpTo) return;

          silentRetries = 0;
          const prefixParts = [];
          for (let i = committedUpTo + 1; i < lastIdx; i += 1) {
            const seg = ev.results[i][0]?.transcript?.trim();
            if (seg) prefixParts.push(seg);
          }
          const prefix = prefixParts.join(' ');
          const latest = ev.results[lastIdx];
          const alternatives = [];
          for (let i = 0; i < latest.length; i += 1) {
            const text = latest[i]?.transcript?.trim();
            if (text) {
              alternatives.push(prefix ? `${prefix} ${text}` : text);
              if (prefix) alternatives.push(text);
            }
          }
          if (alternatives.length === 0) return;

          const primaryHeard = alternatives[0] || '';
          setConfirmHeardText(primaryHeard);

          const decision = handlers.interpret
            ? handlers.interpret(alternatives)
            : interpretConfirmationAlternatives(alternatives, contacts);
          const isFinal = Boolean(latest.isFinal);

          if (decision === 'CONFIRM' || decision === 'CANCEL') {
            const samePending = pendingDecision && pendingDecision.decision === decision;
            pendingDecision = { decision, idx: lastIdx };
            if (isFinal) {
              if (decisionTimerRef.current) {
                clearTimeout(decisionTimerRef.current);
                decisionTimerRef.current = null;
              }
              commitDecision(decision);
            } else if (!samePending || !decisionTimerRef.current) {
              if (decisionTimerRef.current) {
                clearTimeout(decisionTimerRef.current);
                decisionTimerRef.current = null;
              }
              decisionTimerRef.current = setTimeout(() => {
                commitDecision(decision);
              }, 120);
            }
            return;
          }

          if (decisionTimerRef.current) {
            clearTimeout(decisionTimerRef.current);
            decisionTimerRef.current = null;
          }
          pendingDecision = null;
          if (isFinal) {
            committedUpTo = lastIdx;
            toast(handlers.retryPrompt);
          }
        };
        rec.onerror = (ev) => {
          if (voiceSessionRef.current !== sessionId) return;
          const code = ev?.error || '';
          if (
            !isFallback &&
            locale !== 'en-IN' &&
            (code === 'language-not-supported' || code === 'service-not-allowed')
          ) {
            retryingFallback = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            launchConfirm('en-IN', true);
            return;
          }
          if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
            handledResult = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            setConfirmVoiceStatus('idle');
            toast(s.toasts.micUnavailableButtons);
            return;
          }
          if (code !== 'no-speech' && code !== 'aborted') {
            handledResult = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            setConfirmVoiceStatus('idle');
          }
        };
        rec.onend = () => {
          if (retryingFallback || voiceSessionRef.current !== sessionId) return;
          if (confirmRecRef.current === rec) {
            confirmRecRef.current = null;
          }
          if (pendingDecision && pendingDecision.idx > committedUpTo && !handledResult) {
            const flushed = pendingDecision.decision;
            pendingDecision = null;
            commitDecision(flushed);
            return;
          }
          pendingDecision = null;
          if (!handledResult && !paymentSubmittingRef.current && silentRetries < MAX_SILENT_RETRIES) {
            silentRetries += 1;
            retryTimerRef.current = setTimeout(() => {
              if (voiceSessionRef.current === sessionId) {
                launchConfirm(locale, isFallback);
              }
            }, 15);
            return;
          }
          setConfirmVoiceStatus('idle');
        };

        try {
          rec.start();
        } catch {
          if (confirmRecRef.current === rec) {
            confirmRecRef.current = null;
          }
          setConfirmVoiceStatus('idle');
        }
      };

      launchConfirm(getLocaleForLanguage(settings.language), false);
    },
    [contacts, s, settings.language, stopConfirmationListening, toast]
  );

  const startReviewMic = useCallback(
    (targetDraft) => {
      startDecisionMic({
        onConfirm: () => askForPaymentConfirmationRef.current(targetDraft),
        onCancel: () => {
          go('voice');
          toast(s.review.goingBackToast);
        },
        retryPrompt: s.review.retryToast,
      });
    },
    [go, s, startDecisionMic, toast]
  );

  const startReviewVoicePrompt = useCallback(
    (targetDraft) => {
      if (!targetDraft.name || !targetDraft.amount || paymentSubmittingRef.current) return;
      stopConfirmationListening();
      setConfirmHeardText('');
      const sessionId = ++voiceSessionRef.current;
      setConfirmVoiceStatus(settings.voice ? 'speaking' : 'listening');

      const promptText = s.review.ttsPrompt(targetDraft.amount, targetDraft.name);
      cancelConfirmTtsRef.current = speakTextWithCallback(promptText, settings, () => {
        cancelConfirmTtsRef.current = null;
        if (voiceSessionRef.current !== sessionId) return;
        startReviewMic(targetDraft);
      });
    },
    [s, settings, startReviewMic, stopConfirmationListening]
  );

  startReviewVoicePromptRef.current = startReviewVoicePrompt;

  const openPinScreenRef = useRef(() => {});

  const submitPinForPayment = useCallback(
    (targetDraft) => {
      if (pinValueRef.current.length !== 4 || paymentSubmittingRef.current) {
        toast(s.pin.retryNeedDigits);
        return;
      }
      updatePinValue('');
      stopConfirmationListening();
      void executePaymentRef.current({ ...targetDraft, kind: targetDraft.kind || 'sent' });
    },
    [s, stopConfirmationListening, toast, updatePinValue]
  );

  const cancelPinScreen = useCallback(
    (targetDraft) => {
      updatePinValue('');
      stopConfirmationListening();
      const backScreen = targetDraft.kind === 'bill' ? 'bills' : 'payReview';
      go(backScreen);
      toast(s.pin.cancelledToast);
      if (backScreen === 'payReview') {
        startReviewVoicePromptRef.current(targetDraft);
      }
    },
    [go, s, stopConfirmationListening, toast, updatePinValue]
  );

  const startPinMic = useCallback(
    (targetDraft) => {
      const Recognition = getSpeechRecognition();
      if (!Recognition || paymentSubmittingRef.current) {
        setConfirmVoiceStatus('idle');
        return;
      }

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (decisionTimerRef.current) {
        clearTimeout(decisionTimerRef.current);
        decisionTimerRef.current = null;
      }
      if (cancelConfirmTtsRef.current) {
        cancelConfirmTtsRef.current();
        cancelConfirmTtsRef.current = null;
      }
      stopSpeaking();

      const sessionId = ++voiceSessionRef.current;
      let silentRetries = 0;
      const MAX_SILENT_RETRIES = 40;

      const launchPinRec = (locale, isFallback = false) => {
        if (voiceSessionRef.current !== sessionId || paymentSubmittingRef.current) {
          return;
        }
        if (confirmRecRef.current) {
          confirmRecRef.current.abort();
          confirmRecRef.current = null;
        }

        const rec = new Recognition();
        confirmRecRef.current = rec;
        rec.lang = locale;
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 10;
        let retryingFallback = false;
        let handledResult = false;
        let committedUpTo = -1;
        let pendingPinDigits = null;
        setConfirmVoiceStatus('listening');

        const commitSubmit = () => {
          if (voiceSessionRef.current !== sessionId || handledResult) return;
          if (pinValueRef.current.length !== 4) return;
          handledResult = true;
          pendingPinDigits = null;
          submitPinForPayment(targetDraft);
        };

        const commitCancel = () => {
          if (voiceSessionRef.current !== sessionId || handledResult) return;
          handledResult = true;
          pendingPinDigits = null;
          cancelPinScreen(targetDraft);
        };

        rec.onsoundstart = () => {
          if (voiceSessionRef.current === sessionId) silentRetries = 0;
        };
        rec.onspeechstart = () => {
          if (voiceSessionRef.current === sessionId) silentRetries = 0;
        };

        rec.onresult = (ev) => {
          if (voiceSessionRef.current !== sessionId || handledResult) return;
          const lastIdx = ev.results.length - 1;
          if (lastIdx <= committedUpTo) return;

          silentRetries = 0;
          const prefixParts = [];
          for (let i = committedUpTo + 1; i < lastIdx; i += 1) {
            const seg = ev.results[i][0]?.transcript?.trim();
            if (seg) prefixParts.push(seg);
          }
          const prefix = prefixParts.join(' ');
          const latest = ev.results[lastIdx];
          const alternatives = [];
          for (let i = 0; i < latest.length; i += 1) {
            const text = latest[i]?.transcript?.trim();
            if (text) {
              alternatives.push(prefix ? `${prefix} ${text}` : text);
              if (prefix) alternatives.push(text);
            }
          }
          if (alternatives.length === 0) return;

          const primaryHeard = alternatives[0] || '';
          setConfirmHeardText(primaryHeard);
          const isFinal = Boolean(latest.isFinal);

          const clearDecisionTimer = () => {
            if (decisionTimerRef.current) {
              clearTimeout(decisionTimerRef.current);
              decisionTimerRef.current = null;
            }
          };

          const action = interpretPinAlternatives(alternatives);
          if (!action) {
            clearDecisionTimer();
            if (isFinal) {
              committedUpTo = lastIdx;
              toast(s.pin.retrySayDigits);
            }
            return;
          }

          if (action.type === 'CANCEL') {
            clearDecisionTimer();
            if (isFinal) {
              commitCancel();
            } else {
              decisionTimerRef.current = setTimeout(commitCancel, 120);
            }
            return;
          }

          if (action.type === 'CLEAR') {
            clearDecisionTimer();
            if (isFinal) {
              committedUpTo = lastIdx;
              updatePinValue('');
              toast(s.pin.clearedToast);
            } else {
              decisionTimerRef.current = setTimeout(() => {
                if (voiceSessionRef.current !== sessionId) return;
                committedUpTo = lastIdx;
                updatePinValue('');
                toast(s.pin.clearedToast);
              }, 120);
            }
            return;
          }

          if (action.type === 'DIGITS') {
            const base =
              action.digits.length >= 4 || pinCommittedBaseRef.current.length >= 4
                ? ''
                : pinCommittedBaseRef.current;
            const candidate = (base + action.digits).slice(0, 4);
            const sameDigits = pendingPinDigits && pendingPinDigits.digits === candidate;
            updatePinValue(candidate, isFinal);
            pendingPinDigits = { digits: candidate, idx: lastIdx };
            if (candidate.length === 4) {
              if (isFinal) {
                clearDecisionTimer();
                commitSubmit();
              } else if (!sameDigits || !decisionTimerRef.current) {
                clearDecisionTimer();
                decisionTimerRef.current = setTimeout(commitSubmit, 120);
              }
            } else if (isFinal) {
              clearDecisionTimer();
              committedUpTo = lastIdx;
              pendingPinDigits = null;
            } else if (!sameDigits || !decisionTimerRef.current) {
              clearDecisionTimer();
              decisionTimerRef.current = setTimeout(() => {
                if (voiceSessionRef.current !== sessionId || handledResult) return;
                committedUpTo = lastIdx;
                pendingPinDigits = null;
                updatePinValue(candidate, true);
              }, 380);
            }
            return;
          }

          if (action.type === 'SUBMIT') {
            clearDecisionTimer();
            if (pinValueRef.current.length === 4) {
              if (isFinal) {
                commitSubmit();
              } else {
                decisionTimerRef.current = setTimeout(commitSubmit, 120);
              }
            } else if (isFinal) {
              committedUpTo = lastIdx;
              toast(s.pin.enter4Toast);
            }
          }
        };

        rec.onerror = (ev) => {
          if (voiceSessionRef.current !== sessionId) return;
          const code = ev?.error || '';
          if (
            !isFallback &&
            locale !== 'en-IN' &&
            (code === 'language-not-supported' || code === 'service-not-allowed')
          ) {
            retryingFallback = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            launchPinRec('en-IN', true);
            return;
          }
          if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
            handledResult = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            setConfirmVoiceStatus('idle');
            toast(s.pin.micUnavailable);
            return;
          }
          if (code !== 'no-speech' && code !== 'aborted') {
            handledResult = true;
            if (confirmRecRef.current === rec) {
              confirmRecRef.current = null;
            }
            setConfirmVoiceStatus('idle');
          }
        };

        rec.onend = () => {
          if (retryingFallback || voiceSessionRef.current !== sessionId) return;
          if (confirmRecRef.current === rec) {
            confirmRecRef.current = null;
          }
          if (pendingPinDigits && pendingPinDigits.idx > committedUpTo && !handledResult) {
            const flushed = pendingPinDigits.digits;
            pendingPinDigits = null;
            updatePinValue(flushed, true);
            if (flushed.length === 4) {
              commitSubmit();
              return;
            }
          }
          pendingPinDigits = null;
          if (!handledResult && !paymentSubmittingRef.current && silentRetries < MAX_SILENT_RETRIES) {
            silentRetries += 1;
            retryTimerRef.current = setTimeout(() => {
              if (voiceSessionRef.current === sessionId) {
                launchPinRec(locale, isFallback);
              }
            }, 15);
            return;
          }
          setConfirmVoiceStatus('idle');
        };

        try {
          rec.start();
        } catch {
          if (confirmRecRef.current === rec) {
            confirmRecRef.current = null;
          }
          setConfirmVoiceStatus('idle');
        }
      };

      launchPinRec(getLocaleForLanguage(settings.language), false);
    },
    [cancelPinScreen, s, settings.language, submitPinForPayment, toast, updatePinValue]
  );

  const openPinScreen = useCallback(
    (targetDraft) => {
      if (!targetDraft?.name || !targetDraft?.amount || paymentSubmittingRef.current) return;
      setDraft(targetDraft);
      closeModal();
      updatePinValue('');
      setConfirmHeardText('');
      go('enterPin');

      const sessionId = ++voiceSessionRef.current;
      setConfirmVoiceStatus(settings.voice ? 'speaking' : 'listening');
      cancelConfirmTtsRef.current = speakTextWithCallback(s.pin.ttsPrompt, settings, () => {
        cancelConfirmTtsRef.current = null;
        if (voiceSessionRef.current !== sessionId) return;
        startPinMic(targetDraft);
      });
    },
    [closeModal, go, s, settings, startPinMic, updatePinValue]
  );

  openPinScreenRef.current = openPinScreen;

  const startConfirmationMic = useCallback(
    (targetDraft) => {
      startDecisionMic({
        onConfirm: () => openPinScreenRef.current(targetDraft),
        onCancel: () => cancelPaymentConfirmation(),
        retryPrompt: s.modals.confirmRetryToast,
      });
    },
    [cancelPaymentConfirmation, s, startDecisionMic]
  );

  const askForPaymentConfirmation = useCallback(
    (overrideDraft) => {
      const targetDraft = overrideDraft ?? draft;
      if (!targetDraft.name || !targetDraft.amount || paymentSubmittingRef.current) return;

      stopConfirmationListening();
      setConfirmHeardText('');
      openModal({ type: 'confirmPayment', draft: targetDraft });
      const sessionId = ++voiceSessionRef.current;
      setConfirmVoiceStatus(settings.voice ? 'speaking' : 'listening');

      const promptText = s.modals.confirmTts(targetDraft.amount, targetDraft.name);
      cancelConfirmTtsRef.current = speakTextWithCallback(promptText, settings, () => {
        cancelConfirmTtsRef.current = null;
        if (voiceSessionRef.current !== sessionId) return;
        startConfirmationMic(targetDraft);
      });
    },
    [draft, openModal, s, settings, startConfirmationMic, stopConfirmationListening]
  );

  askForPaymentConfirmationRef.current = askForPaymentConfirmation;

  const startBillReviewMic = useCallback(
    (billDraft) => {
      startDecisionMic({
        onConfirm: () => askForPaymentConfirmationRef.current(billDraft),
        onCancel: () => {
          closeModal();
          toast(s.modals.billReviewCancelled);
        },
        retryPrompt: s.review.retryToast,
      });
    },
    [closeModal, s, startDecisionMic, toast]
  );

  const startSuccessVoicePromptRef = useRef(() => {});

  const startSuccessMic = useCallback(
    (targetTx) => {
      const txToOpen = targetTx ?? tx[0];
      startDecisionMic({
        interpret: (alts) => {
          const res = interpretSuccessAlternatives(alts);
          if (res === 'RECEIPT') return 'CONFIRM';
          if (res === 'HOME') return 'CANCEL';
          return null;
        },
        onConfirm: () => {
          if (txToOpen) {
            openModal({ type: 'receipt', tx: txToOpen });
            readSingleTransactionAloud(txToOpen);
          }
        },
        onCancel: () => go('home'),
        retryPrompt: s.success.retryToast,
      });
    },
    [go, openModal, readSingleTransactionAloud, s, startDecisionMic, tx]
  );

  const startSuccessVoicePrompt = useCallback(
    (targetTx, paymentDraft) => {
      stopConfirmationListening();
      setConfirmHeardText('');
      const sessionId = ++voiceSessionRef.current;
      setConfirmVoiceStatus(settings.voice ? 'speaking' : 'listening');

      const promptText =
        paymentDraft.kind === 'bill'
          ? s.success.ttsBillConfirmed(paymentDraft.name || '')
          : s.success.ttsPayConfirmed(paymentDraft.amount || 0, paymentDraft.name || '');

      cancelConfirmTtsRef.current = speakTextWithCallback(promptText, settings, () => {
        cancelConfirmTtsRef.current = null;
        if (voiceSessionRef.current !== sessionId) return;
        startSuccessMic(targetTx);
      });
    },
    [s, settings, startSuccessMic, stopConfirmationListening]
  );

  startSuccessVoicePromptRef.current = startSuccessVoicePrompt;

  const handleReviewBill = ({ type, slug, account, amount, focusAccount, focusAmount }) => {
    if (account.length < 5) {
      toast(s.bills.invalidAccountToast);
      focusAccount?.();
      return;
    }
    if (!amount || amount < 1 || amount > 100000) {
      toast(s.bills.invalidAmountToast);
      focusAmount?.();
      return;
    }
    const billDraft = {
      name: type,
      upi: `${slug || 'bill'}@biller`,
      amount,
      account,
      kind: 'bill',
    };
    setDraft(billDraft);
    stopConfirmationListening();
    setConfirmHeardText('');
    openModal({ type: 'confirmBill', draft: billDraft });
    const sessionId = ++voiceSessionRef.current;
    setConfirmVoiceStatus(settings.voice ? 'speaking' : 'listening');

    const promptText = s.modals.billReviewTts(type, amount);
    cancelConfirmTtsRef.current = speakTextWithCallback(promptText, settings, () => {
      cancelConfirmTtsRef.current = null;
      if (voiceSessionRef.current !== sessionId) return;
      startBillReviewMic(billDraft);
    });
  };

  const handleSaveReminder = () => {
    const cleanName = remName.trim();
    if (!cleanName || !remDate) {
      toast(s.modals.reminderInvalidToast);
      return;
    }
    const nextReminders = [{ id: `rem-${Date.now()}`, name: cleanName, date: remDate }, ...reminders];
    setReminders(nextReminders);
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(nextReminders));
    setRemName('');
    setRemDate('');
    closeModal();
    toast(s.modals.reminderSavedToast);
  };

  const handleRemoveReminder = (id) => {
    const nextReminders = reminders.filter((r) => r.id !== id);
    setReminders(nextReminders);
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(nextReminders));
    toast(s.modals.reminderRemovedToast);
  };

  const handleUpdateSettings = async (nextSettings, announceLang = false) => {
    setSettings(nextSettings);
    localStorage.setItem('voiceupi.settings', JSON.stringify(nextSettings));
    if (announceLang) {
      const nextStrings = getAppStrings(nextSettings.language);
      toast(nextStrings.toasts.langChanged(nextSettings.language));
    }
    if (!user) return;
    try {
      const langOpt = resolveLanguageOption(nextSettings.language);
      const updated = await updatePreferences({
        autoSpeak: nextSettings.voice,
        textSize: nextSettings.large ? 'large' : 'standard',
        language: langOpt.code,
      });
      setUser(updated);
    } catch {
      // Keep local preference if backend is temporarily unreachable
    }
  };

  const handleAddFunds = async () => {
    try {
      if (!user) {
        await loginDemoElder();
      }
      const updated = await addDemoFunds();
      applyServerProfile(updated);
      toast(s.toasts.fundsAdded);
    } catch (err) {
      toast(err instanceof Error ? err.message : s.toasts.fundsError);
    }
  };

  const handleFindAtm = () => {
    if (!navigator.geolocation) {
      openModal({
        type: 'atm',
        title: s.modals.atmNoGeoTitle,
        body: s.modals.atmNoGeoBody,
        btnLabel: s.modals.atmNoGeoBtn,
        url: 'https://www.google.com/maps/search/ATM+near+me',
      });
      return;
    }
    toast(s.modals.atmRequestingToast);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const url = `https://www.google.com/maps/search/ATM/@${pos.coords.latitude},${pos.coords.longitude},14z`;
        openModal({
          type: 'atm',
          title: s.modals.atmFoundTitle,
          body: s.modals.atmFoundBody,
          btnLabel: s.modals.atmFoundBtn,
          url,
        });
      },
      () => {
        openModal({
          type: 'atm',
          title: s.modals.atmDeniedTitle,
          body: s.modals.atmDeniedBody,
          btnLabel: s.modals.atmDeniedBtn,
          url: 'https://www.google.com/maps/search/ATM+near+me',
        });
      },
      { timeout: 8000 }
    );
  };

  const handleAuthenticated = useCallback(
    (loggedInUser) => {
      applyServerProfile(loggedInUser);
      try {
        const raw = localStorage.getItem('voiceupi.settings');
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.language) {
            const localCode = resolveLanguageOption(saved.language).code;
            if (loggedInUser.preferences && loggedInUser.preferences.language !== localCode) {
              void updatePreferences({ language: localCode }).catch(() => {});
            }
          }
        }
      } catch {
        // ignore localStorage errors
      }
      go('home');
    },
    [applyServerProfile, go]
  );

  const handleLogout = useCallback(async () => {
    stopConfirmationListening();
    stopSpeaking();
    try {
      await logoutUser();
    } catch {
      // ignore logout network issues
    }
    setUser(null);
    setDraft({});
    updatePinValue('');
    setScreen('login');
    toast(s.login.signedOutToast);
  }, [s.login.signedOutToast, stopConfirmationListening, toast, updatePinValue]);

  const renderScreen = () => {
    if (!authChecked) {
      return (
        <div className="panel" style={{ textAlign: 'center', marginTop: '24px' }}>
          <h2 style={{ margin: '0 0 6px' }}>{s.login.title}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {s.login.verifyingBtn}
          </p>
        </div>
      );
    }
    if (!user || screen === 'login') {
      return (
        <LoginPage
          language={settings.language}
          voiceEnabled={settings.voice}
          onLanguageChange={(langLabel) =>
            void handleUpdateSettings({ ...settings, language: langLabel }, true)
          }
          onAuthenticated={handleAuthenticated}
        />
      );
    }
    switch (screen) {
      case 'welcome':
        return <WelcomeScreen language={settings.language} onStart={() => go('home')} />;
      case 'home':
        return (
          <HomeScreen
            userName={user?.fullName}
            balance={balance}
            transactions={tx}
            language={settings.language}
            onGo={go}
            onCheckBalance={handleCheckBalance}
            onScan={() => toast(s.toasts.scanDisabled)}
            onOpenReceipt={(t) => openModal({ type: 'receipt', tx: t })}
          />
        );
      case 'voice':
        return (
          <VoiceScreen
            language={settings.language}
            contacts={contacts}
            onLanguageChange={(langLabel) =>
              void handleUpdateSettings({ ...settings, language: langLabel }, true)
            }
            onParse={handleParseCommand}
            onCheckBalance={handleCheckBalance}
            onCancel={() => go('home')}
            onToast={toast}
          />
        );
      case 'payReview':
        return (
          <PayReviewScreen
            draft={draft}
            language={settings.language}
            onChangeNote={(note) => setDraft((prev) => ({ ...prev, note }))}
            onConfirm={() => askForPaymentConfirmation()}
            onBack={() => go('voice')}
            voiceStatus={confirmVoiceStatus}
            heardText={confirmHeardText}
            onStartVoice={() => startReviewMic(draft)}
          />
        );
      case 'enterPin':
        return (
          <PinScreen
            draft={draft}
            bankName={user?.bankName}
            maskedAccount={user?.maskedAccount}
            language={settings.language}
            pin={pinValue}
            submitting={paymentSubmitting}
            voiceStatus={confirmVoiceStatus}
            heardText={confirmHeardText}
            onChangePin={(next) => updatePinValue(next, true)}
            onSubmit={() => submitPinForPayment(draft)}
            onCancel={() => cancelPinScreen(draft)}
            onStartVoice={() => startPinMic(draft)}
          />
        );
      case 'success':
        return (
          <SuccessScreen
            transaction={tx[0]}
            language={settings.language}
            onReceipt={(t) => {
              stopConfirmationListening();
              openModal({ type: 'receipt', tx: t });
              readSingleTransactionAloud(t);
            }}
            onHome={() => go('home')}
            voiceStatus={confirmVoiceStatus}
            heardText={confirmHeardText}
            onStartVoice={() => startSuccessMic(tx[0])}
          />
        );
      case 'history':
        return (
          <HistoryScreen
            transactions={tx}
            filter={filter}
            language={settings.language}
            onFilterChange={(nextFilter) => {
              setFilter(nextFilter);
              const filtered = tx.filter(
                (item) =>
                  nextFilter === 'All' ||
                  (nextFilter === 'Sent' && item.kind === 'sent') ||
                  (nextFilter === 'Received' && item.kind === 'received') ||
                  (nextFilter === 'Bills' && item.kind === 'bill')
              );
              readTransactionsAloud(filtered, nextFilter);
            }}
            onOpenReceipt={(t) => {
              openModal({ type: 'receipt', tx: t });
              readSingleTransactionAloud(t);
            }}
            onReadAloud={(list) => readTransactionsAloud(list, filter, true)}
          />
        );
      case 'bills':
        return <BillsScreen language={settings.language} onReviewBill={handleReviewBill} />;
      case 'features':
        return (
          <>
            <FeaturesScreen
              reminders={reminders}
              language={settings.language}
              onCheckBalance={handleCheckBalance}
              onFindAtm={handleFindAtm}
              onOpenReminderDialog={() => {
                setRemName('');
                setRemDate('');
                openModal({ type: 'reminder' });
              }}
              onHelp={() => openModal({ type: 'help' })}
              onRemoveReminder={handleRemoveReminder}
            />
            <div className="panel" style={{ marginTop: '12px' }}>
              <div className="setting" style={{ padding: '4px 0' }} onClick={() => go('settings')}>
                <div className="setting-left">
                  <span className="setting-icon">⚙</span>
                  <div>
                    <div className="setting-title">{s.features.settingsTitle}</div>
                    <div className="setting-desc">{s.features.settingsDesc}</div>
                  </div>
                </div>
                <button type="button" className="btn secondary" onClick={() => go('settings')}>
                  {s.features.openBtn}
                </button>
              </div>
            </div>
          </>
        );
      case 'settings':
        return (
          <SettingsScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onAddFunds={() => void handleAddFunds()}
            onBackWelcome={() => go('welcome')}
            onSignOut={() => void handleLogout()}
          />
        );
      default:
        return (
          <HomeScreen
            userName={user?.fullName}
            balance={balance}
            transactions={tx}
            language={settings.language}
            onGo={go}
            onCheckBalance={handleCheckBalance}
            onScan={() => toast(s.toasts.scanDisabled)}
            onOpenReceipt={(t) => openModal({ type: 'receipt', tx: t })}
          />
        );
    }
  };

  const renderModalContent = () => {
    if (!modalState) return null;
    const m = s.modals;

    if (modalState.type === 'confirmPayment') {
      const d = modalState.draft;
      return (
        <>
          <h2 id="modalTitle">{m.confirmTitle}</h2>
          <p className="muted">{m.confirmSubtitle}</p>
          <div className="receipt">
            <div className="row">
              <span>{d.kind === 'bill' ? m.billerLabel : m.sendToLabel}</span>
              <b>{d.name}</b>
            </div>
            {d.account ? (
              <div className="row">
                <span>{m.accountLabel}</span>
                <b>{d.account}</b>
              </div>
            ) : null}
            <div className="row">
              <span>{m.amountLabel}</span>
              <b>{money(d.amount)}</b>
            </div>
          </div>
          <div
            className="hint"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span>
              {confirmVoiceStatus === 'speaking'
                ? m.confirmSpeaking
                : confirmVoiceStatus === 'listening'
                ? m.confirmListening
                : confirmHeardText
                ? m.confirmHeard(confirmHeardText)
                : m.confirmDefault}
            </span>
            {confirmVoiceStatus !== 'listening' && (
              <button
                type="button"
                className="filter active"
                onClick={() => startConfirmationMic(d)}
              >
                {confirmVoiceStatus === 'speaking' ? m.listenNowBtn : m.listenBtn}
              </button>
            )}
          </div>
          <div className="buttons">
            <button
              type="button"
              className="btn"
              disabled={paymentSubmitting}
              onClick={() => openPinScreen(d)}
            >
              {m.yesConfirmBtn}
            </button>
            <button type="button" className="btn outline" onClick={cancelPaymentConfirmation}>
              {m.noBackBtn}
            </button>
          </div>
        </>
      );
    }

    if (modalState.type === 'confirmBill') {
      const d = modalState.draft;
      return (
        <>
          <h2 id="modalTitle">{m.billReviewTitle(d.name || '')}</h2>
          <div className="hint">{m.billSimHint}</div>
          <div className="receipt">
            <div className="row">
              <span>{m.accountLabel}</span>
              <b>{d.account}</b>
            </div>
            <div className="row">
              <span>{m.amountLabel}</span>
              <b>{money(d.amount)}</b>
            </div>
          </div>
          <div
            className="hint"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span>
              {confirmVoiceStatus === 'speaking'
                ? m.billReviewSpeaking
                : confirmVoiceStatus === 'listening'
                ? m.billReviewListening
                : confirmHeardText
                ? m.billReviewHeard(confirmHeardText)
                : m.billReviewDefault}
            </span>
            {confirmVoiceStatus !== 'listening' && (
              <button
                type="button"
                className="filter active"
                onClick={() => startBillReviewMic(d)}
              >
                {confirmVoiceStatus === 'speaking' ? m.listenNowBtn : m.listenBtn}
              </button>
            )}
          </div>
          <div className="buttons">
            <button
              type="button"
              className="btn full"
              disabled={paymentSubmitting}
              onClick={() => askForPaymentConfirmation(d)}
            >
              {s.review.confirmBtn}
            </button>
            <button type="button" className="btn outline full" onClick={closeModal}>
              {s.review.backBtn}
            </button>
          </div>
        </>
      );
    }

    if (modalState.type === 'receipt' && modalState.tx) {
      const t = modalState.tx;
      return (
        <>
          <h2 id="modalTitle">{m.receiptTitle}</h2>
          <div className="hint">{m.receiptSimHint}</div>
          <div className="receipt">
            <div className="row">
              <span>{m.receiptStatusLabel}</span>
              <b style={{ color: 'var(--green)' }}>{m.receiptStatusValue}</b>
            </div>
            <div className="row">
              <span>{t.kind === 'bill' ? m.receiptBillerLabel : m.receiptRecipientLabel}</span>
              <b>{t.title}</b>
            </div>
            <div className="row">
              <span>{m.amountLabel}</span>
              <b>{money(t.amount)}</b>
            </div>
            <div className="row">
              <span>{m.receiptDateLabel}</span>
              <b>{t.date}</b>
            </div>
            <div className="row">
              <span>{m.receiptRefLabel}</span>
              <b>{t.ref}</b>
            </div>
            {t.note ? (
              <div className="row">
                <span>{m.receiptNoteLabel}</span>
                <b>{t.note}</b>
              </div>
            ) : null}
          </div>
          <div className="buttons">
            <button
              type="button"
              className="btn secondary"
              onClick={() => readSingleTransactionAloud(t, true)}
            >
              {m.readAloudBtn}
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              {m.printBtn}
            </button>
          </div>
        </>
      );
    }

    if (modalState.type === 'reminder') {
      return (
        <>
          <h2 id="modalTitle">{m.reminderTitle}</h2>
          <label htmlFor="remName">{m.reminderNameLabel}</label>
          <input
            id="remName"
            className="input"
            placeholder={m.reminderNamePlaceholder}
            value={remName}
            onChange={(e) => setRemName(e.target.value)}
          />
          <label htmlFor="remDate">{m.reminderDateLabel}</label>
          <input
            id="remDate"
            className="input"
            type="date"
            value={remDate}
            onChange={(e) => setRemDate(e.target.value)}
          />
          <p className="muted">{m.reminderNote}</p>
          <button type="button" className="btn full" onClick={handleSaveReminder}>
            {m.saveReminderBtn}
          </button>
        </>
      );
    }

    if (modalState.type === 'help') {
      return (
        <>
          <h2 id="modalTitle">{m.helpTitle}</h2>
          <p>{m.helpSubtitle}</p>
          <div className="hint">{m.helpHint}</div>
          <div className="receipt">
            <b>{m.safetyTipsTitle}</b>
            <ul>
              {m.safetyTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className="btn full"
            onClick={() => speakText(m.helpTts, settings, true)}
          >
            {m.helpReadAloudBtn}
          </button>
        </>
      );
    }

    if (modalState.type === 'atm') {
      return (
        <>
          <h2 id="modalTitle">{modalState.title}</h2>
          <p>{modalState.body}</p>
          <a
            href={modalState.url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn full"
          >
            {modalState.btnLabel}
          </a>
        </>
      );
    }

    return null;
  };

  return (
    <>
      <header className="reference-banner">
        <span className="banner-mic">🎙</span>
        <div>
          <strong>{s.banner.title}</strong>
          <small>{s.banner.subtitle}</small>
        </div>
      </header>

      <main className="journey">
        <section className="phone-wrap" aria-label={s.banner.caption}>
          <div className="screen-caption">{s.banner.caption}</div>

          <div className="phone">
            <div className="phone-status">
              <b>9:41</b>
              <span>▮▮▮ &nbsp;◔ &nbsp;▰</span>
            </div>

            <section id="app" ref={appScrollRef} aria-live="polite">
              {renderScreen()}
            </section>

            {user && screen !== 'login' && (
              <nav className="bottom-nav" aria-label="App navigation">
                <button
                  type="button"
                  className={`nav ${screen === 'home' ? 'active' : ''}`}
                  onClick={() => go('home')}
                >
                  <span>⌂</span>
                  {s.nav.home}
                </button>

                <button
                  type="button"
                  className={`nav ${screen === 'history' ? 'active' : ''}`}
                  onClick={() => go('history')}
                >
                  <span>◷</span>
                  {s.nav.history}
                </button>

                <button
                  type="button"
                  className={`nav ${screen === 'bills' ? 'active' : ''}`}
                  onClick={() => go('bills')}
                >
                  <span>▣</span>
                  {s.nav.bills}
                </button>

                <button
                  type="button"
                  className={`nav ${screen === 'features' || screen === 'settings' ? 'active' : ''}`}
                  onClick={() => go('features')}
                >
                  <span>••</span>
                  {s.nav.more}
                </button>
              </nav>
            )}
          </div>
        </section>
      </main>

      <footer className="trust-footer">
        {s.footer.map((badge) => (
          <span key={badge}>{badge}</span>
        ))}
      </footer>

      <dialog
        id="modal"
        ref={modalRef}
        onClose={() => {
          if (closingProgrammaticallyRef.current) {
            closingProgrammaticallyRef.current = false;
            return;
          }
          closeModal();
        }}
      >
        <div className="modal-card">
          <button type="button" className="close" aria-label="Close" onClick={closeModal}>
            ×
          </button>
          <div id="modalBody">{renderModalContent()}</div>
        </div>
      </dialog>

      <div id="toast" role="status" className={toastMsg ? 'show' : ''}>
        {toastMsg}
      </div>
    </>
  );
}
