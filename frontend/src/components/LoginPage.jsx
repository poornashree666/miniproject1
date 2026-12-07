import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loginWithEmailPassword } from '../api/client.js';
import { getAppStrings } from '../i18n/appStrings.js';
import {
  getLocaleForLanguage,
  getSpeechRecognition,
  interpretLoginEmailAlternatives,
  interpretLoginVoiceAlternatives,
  LANGUAGE_OPTIONS,
  resolveLanguageOption,
  speakText,
  speakTextWithCallback,
  stopSpeaking,
} from '../utils/speech.js';

const EMAIL_COMPLETE_REGEX = /^[^\s@]+@(?:[a-z0-9.-]+\.[a-z]{2,}|upi)$/i;

export function LoginPage({ language, voiceEnabled = true, onLanguageChange, onAuthenticated }) {
  const s = getAppStrings(language);
  const t = s.login;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('idle');
  const [activeField, setActiveField] = useState('email');
  const [voiceFeedback, setVoiceFeedback] = useState('');

  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const emailRef = useRef('');
  const partialEmailVoiceRef = useRef('');
  const passwordRef = useRef('');
  const passwordCommittedBaseRef = useRef('');
  const activeFieldRef = useRef('email');
  const submittingRef = useRef(false);
  const recRef = useRef(null);
  const cancelTtsRef = useRef(null);
  const promptDelayTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const submitTimerRef = useRef(null);
  const interimSettleTimerRef = useRef(null);
  const emailAutoMicTimerRef = useRef(null);
  const passwordVerifyTimerRef = useRef(null);
  const promptedPasswordForEmailRef = useRef('');
  const promptedVerifyRef = useRef(false);
  const voiceSessionRef = useRef(0);
  const mountedRef = useRef(true);
  const tRef = useRef(t);
  tRef.current = t;
  const languageRef = useRef(language);
  languageRef.current = language;
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  const updateEmail = useCallback((val) => {
    emailRef.current = val;
    setEmail(val);
  }, []);

  const updatePassword = useCallback((val, syncBase = true) => {
    const clean = String(val || '').replace(/\D/g, '').slice(0, 4);
    passwordRef.current = clean;
    if (syncBase) {
      passwordCommittedBaseRef.current = clean;
    }
    if (clean.length < 4) {
      promptedVerifyRef.current = false;
    }
    setPassword(clean);
  }, []);

  const clearAllTimers = useCallback(() => {
    if (promptDelayTimerRef.current) {
      clearTimeout(promptDelayTimerRef.current);
      promptDelayTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (submitTimerRef.current) {
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
    if (interimSettleTimerRef.current) {
      clearTimeout(interimSettleTimerRef.current);
      interimSettleTimerRef.current = null;
    }
    if (emailAutoMicTimerRef.current) {
      clearTimeout(emailAutoMicTimerRef.current);
      emailAutoMicTimerRef.current = null;
    }
    if (passwordVerifyTimerRef.current) {
      clearTimeout(passwordVerifyTimerRef.current);
      passwordVerifyTimerRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(() => {
    voiceSessionRef.current += 1;
    if (promptDelayTimerRef.current) {
      clearTimeout(promptDelayTimerRef.current);
      promptDelayTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (submitTimerRef.current) {
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
    if (interimSettleTimerRef.current) {
      clearTimeout(interimSettleTimerRef.current);
      interimSettleTimerRef.current = null;
    }
    if (cancelTtsRef.current) {
      cancelTtsRef.current();
      cancelTtsRef.current = null;
    }
    stopSpeaking();
    if (recRef.current) {
      recRef.current.abort();
      recRef.current = null;
    }
    setVoiceStatus('idle');
  }, []);

  const promptAndListenRef = useRef(() => {});

  const submitCredentials = useCallback(
    async (rawEmail, rawPassword) => {
      if (submittingRef.current) return;
      stopVoice();
      clearAllTimers();
      setError('');

      const cleanEmail = String(rawEmail || '').trim().toLowerCase();
      const pass = String(rawPassword || '').replace(/\D/g, '');
      if (!/^[^\s@]+@[^\s@]+$/.test(cleanEmail) || cleanEmail.length < 3) {
        const msg = tRef.current.errInvalidEmail;
        setError(msg);
        if (voiceEnabledRef.current) {
          speakText(msg, { voice: true, language: languageRef.current });
        }
        return;
      }
      if (!/^\d{4}$/.test(pass)) {
        const msg = tRef.current.errShortPassword;
        setError(msg);
        if (voiceEnabledRef.current) {
          speakText(msg, { voice: true, language: languageRef.current });
        }
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);
      try {
        const langCode = resolveLanguageOption(languageRef.current).code;
        const user = await loginWithEmailPassword(cleanEmail, pass, langCode);
        if (mountedRef.current) {
          onAuthenticated(user);
        }
      } catch (err) {
        if (mountedRef.current) {
          const msg = err instanceof Error ? err.message : tRef.current.errSignInFailed;
          setError(msg);
          if (voiceEnabledRef.current) {
            speakText(msg, { voice: true, language: languageRef.current });
          }
        }
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) {
          setSubmitting(false);
        }
      }
    },
    [clearAllTimers, onAuthenticated, stopVoice]
  );

  const startVoice = useCallback(
    (targetField = 'password', isAuto = false) => {
      if (submittingRef.current) return;
      const Recognition = getSpeechRecognition();
      if (!Recognition) {
        setVoiceStatus('idle');
        if (!isAuto) {
          setError(tRef.current.voiceMicUnavailable);
        }
        return;
      }

      stopVoice();
      if (!isAuto) {
        setError('');
      }

      activeFieldRef.current = targetField;
      setActiveField(targetField);

      const sessionId = voiceSessionRef.current;
      let silentRestarts = 0;
      const MAX_SILENT_RESTARTS = 50;

      const launchRecognition = (locale, isFallback = false) => {
        if (!mountedRef.current || voiceSessionRef.current !== sessionId || submittingRef.current) {
          return;
        }
        if (recRef.current) {
          recRef.current.abort();
          recRef.current = null;
        }

        const rec = new Recognition();
        recRef.current = rec;
        rec.lang = locale;
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 10;

        let retryingFallback = false;
        let handledAdvance = false;
        let committedUpTo = -1;
        let permissionDenied = false;
        let pendingEmail = null;
        let pendingPass = null;

        setVoiceStatus('listening');

        const clearInterimSettle = () => {
          if (interimSettleTimerRef.current) {
            clearTimeout(interimSettleTimerRef.current);
            interimSettleTimerRef.current = null;
          }
        };

        const triggerVoiceSubmit = (overridePassword = null) => {
          if (
            !mountedRef.current ||
            voiceSessionRef.current !== sessionId ||
            handledAdvance ||
            submittingRef.current
          ) {
            return;
          }
          handledAdvance = true;
          clearInterimSettle();
          const finalPass = overridePassword !== null ? overridePassword : passwordRef.current;
          if (overridePassword !== null) {
            updatePassword(finalPass, true);
          }
          void submitCredentials(emailRef.current, finalPass);
        };

        const commitEmailAndAdvance = (resolvedEmail, idx) => {
          if (
            !mountedRef.current ||
            voiceSessionRef.current !== sessionId ||
            handledAdvance ||
            submittingRef.current
          ) {
            return;
          }
          committedUpTo = Math.max(committedUpTo, idx);
          pendingEmail = null;
          partialEmailVoiceRef.current = '';
          handledAdvance = true;
          promptedPasswordForEmailRef.current = resolvedEmail;
          setVoiceFeedback(tRef.current.voiceEmailSet(resolvedEmail));
          passwordInputRef.current?.focus();
          promptAndListenRef.current('password', true);
        };

        const commitPasswordDigits = (digits, idx) => {
          if (
            !mountedRef.current ||
            voiceSessionRef.current !== sessionId ||
            handledAdvance ||
            submittingRef.current
          ) {
            return;
          }
          committedUpTo = Math.max(committedUpTo, idx);
          pendingPass = null;
          updatePassword(digits, true);
          setVoiceFeedback(
            digits.length === 4
              ? tRef.current.voicePasswordSet()
              : tRef.current.voicePasswordPartial(digits.length)
          );
          if (digits.length === 4 && !promptedVerifyRef.current) {
            handledAdvance = true;
            promptedVerifyRef.current = true;
            promptAndListenRef.current('verify', true);
          }
        };

        rec.onsoundstart = () => {
          if (mountedRef.current && voiceSessionRef.current === sessionId) {
            silentRestarts = 0;
          }
        };

        rec.onspeechstart = () => {
          if (mountedRef.current && voiceSessionRef.current === sessionId) {
            silentRestarts = 0;
          }
        };

        rec.onresult = (ev) => {
          if (!mountedRef.current || voiceSessionRef.current !== sessionId || handledAdvance) return;
          const lastIdx = ev.results.length - 1;
          if (lastIdx <= committedUpTo) return;

          silentRestarts = 0;
          const prefixParts = [];
          for (let i = committedUpTo + 1; i < lastIdx; i += 1) {
            const seg = ev.results[i][0]?.transcript?.trim();
            if (seg) prefixParts.push(seg);
          }
          const prefix = prefixParts.join(' ');
          const latest = ev.results[lastIdx];
          const alternatives = [];
          for (let a = 0; a < latest.length; a += 1) {
            const txt = latest[a]?.transcript?.trim();
            if (txt) {
              alternatives.push(prefix ? `${prefix} ${txt}` : txt);
              if (prefix) alternatives.push(txt);
            }
          }
          if (alternatives.length === 0) return;

          const isFinal = Boolean(latest.isFinal);

          if (activeFieldRef.current === 'email') {
            let emailAction = interpretLoginEmailAlternatives(alternatives);
            if (!emailAction) return;

            if (emailAction.type === 'CLEAR_EMAIL') {
              clearInterimSettle();
              if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
              }
              pendingEmail = null;
              const applyClear = () => {
                if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
                committedUpTo = lastIdx;
                partialEmailVoiceRef.current = '';
                promptedPasswordForEmailRef.current = '';
                updateEmail('');
                setVoiceFeedback(tRef.current.voiceEmailCleared);
              };
              if (isFinal) {
                applyClear();
              } else {
                interimSettleTimerRef.current = setTimeout(applyClear, 400);
              }
              return;
            }

            if (emailAction.type === 'NEXT') {
              clearInterimSettle();
              if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
              }
              pendingEmail = null;
              const applyNext = () => {
                if (!mountedRef.current || voiceSessionRef.current !== sessionId || handledAdvance) {
                  return;
                }
                committedUpTo = lastIdx;
                partialEmailVoiceRef.current = '';
                handledAdvance = true;
                passwordInputRef.current?.focus();
                promptAndListenRef.current('password', true);
              };
              if (isFinal) {
                applyNext();
              } else {
                interimSettleTimerRef.current = setTimeout(applyNext, 150);
              }
              return;
            }

            if (emailAction.type === 'SUBMIT') {
              clearInterimSettle();
              pendingEmail = null;
              if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
              }
              if (isFinal) {
                committedUpTo = lastIdx;
                triggerVoiceSubmit();
              } else {
                submitTimerRef.current = setTimeout(() => triggerVoiceSubmit(), 100);
              }
              return;
            }

            if (emailAction.type === 'EMAIL') {
              if (submitTimerRef.current) {
                clearTimeout(submitTimerRef.current);
                submitTimerRef.current = null;
              }
              // Preserve uncommitted partial email across pauses/restarts (e.g. "poornashree 105" + "at gmail dot com")
              if (!emailAction.isValid && partialEmailVoiceRef.current) {
                const mergedAlts = alternatives.map(
                  (a) => `${partialEmailVoiceRef.current} ${a}`
                );
                const merged = interpretLoginEmailAlternatives(mergedAlts);
                if (merged && merged.type === 'EMAIL') {
                  emailAction = merged;
                }
              }

              const unchangedPending =
                pendingEmail &&
                pendingEmail.email === emailAction.email &&
                pendingEmail.isValid === emailAction.isValid;

              updateEmail(emailAction.email);
              pendingEmail = {
                email: emailAction.email,
                isValid: emailAction.isValid,
                idx: lastIdx,
              };

              if (isFinal) {
                clearInterimSettle();
                if (emailAction.isValid) {
                  commitEmailAndAdvance(emailAction.email, lastIdx);
                } else {
                  committedUpTo = lastIdx;
                  pendingEmail = null;
                  partialEmailVoiceRef.current = emailAction.email;
                }
              } else if (!unchangedPending || !interimSettleTimerRef.current) {
                clearInterimSettle();
                const targetEmail = emailAction.email;
                const targetValid = emailAction.isValid;
                const hasExplicitDomain =
                  /@|\bat\b|gmail|yahoo|outlook|hotmail|icloud|protonmail|upi/i.test(
                    alternatives[0] || ''
                  );
                const emailSettleMs = targetValid ? (hasExplicitDomain ? 200 : 360) : 360;
                interimSettleTimerRef.current = setTimeout(() => {
                  if (!mountedRef.current || voiceSessionRef.current !== sessionId || handledAdvance) {
                    return;
                  }
                  if (targetValid) {
                    commitEmailAndAdvance(targetEmail, lastIdx);
                  } else {
                    committedUpTo = lastIdx;
                    pendingEmail = null;
                    partialEmailVoiceRef.current = targetEmail;
                  }
                }, emailSettleMs);
              }
            }
            return;
          }

          // 'password' or 'verify' step
          const action = interpretLoginVoiceAlternatives(alternatives);
          if (!action) return;

          if (action.type === 'CLEAR') {
            clearInterimSettle();
            if (submitTimerRef.current) {
              clearTimeout(submitTimerRef.current);
              submitTimerRef.current = null;
            }
            pendingPass = null;
            const applyClearPass = () => {
              if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
              committedUpTo = lastIdx;
              updatePassword('', true);
              setVoiceFeedback(tRef.current.voiceCleared);
              if (activeFieldRef.current === 'verify') {
                activeFieldRef.current = 'password';
                setActiveField('password');
              }
            };
            if (isFinal) {
              applyClearPass();
            } else {
              interimSettleTimerRef.current = setTimeout(applyClearPass, 220);
            }
            return;
          }

          if (action.type === 'SHOW_PASSWORD') {
            clearInterimSettle();
            if (isFinal) {
              committedUpTo = lastIdx;
              setShowPassword(true);
            } else {
              interimSettleTimerRef.current = setTimeout(() => {
                if (mountedRef.current && voiceSessionRef.current === sessionId) {
                  committedUpTo = lastIdx;
                  setShowPassword(true);
                }
              }, 180);
            }
            return;
          }

          if (action.type === 'HIDE_PASSWORD') {
            clearInterimSettle();
            if (isFinal) {
              committedUpTo = lastIdx;
              setShowPassword(false);
            } else {
              interimSettleTimerRef.current = setTimeout(() => {
                if (mountedRef.current && voiceSessionRef.current === sessionId) {
                  committedUpTo = lastIdx;
                  setShowPassword(false);
                }
              }, 180);
            }
            return;
          }

          if (action.type === 'PASSWORD_AND_SUBMIT') {
            clearInterimSettle();
            if (submitTimerRef.current) {
              clearTimeout(submitTimerRef.current);
              submitTimerRef.current = null;
            }
            pendingPass = null;
            const base =
              passwordCommittedBaseRef.current.length >= 4
                ? ''
                : passwordCommittedBaseRef.current;
            const nextPass = (base + action.digits).slice(0, 4);
            updatePassword(nextPass, isFinal);
            setVoiceFeedback(
              nextPass.length === 4
                ? tRef.current.voicePasswordSet()
                : tRef.current.voicePasswordPartial(nextPass.length)
            );
            if (isFinal) {
              committedUpTo = lastIdx;
              triggerVoiceSubmit(nextPass);
            } else {
              submitTimerRef.current = setTimeout(() => {
                triggerVoiceSubmit(nextPass);
              }, 100);
            }
            return;
          }

          if (action.type === 'SUBMIT') {
            // Ignore casual "ok/yes/done/next/very" before 4 digits exist so we don't prematurely fail validation
            const primaryLower = (alternatives[0] || '').toLowerCase().trim();
            if (
              passwordRef.current.length < 4 &&
              /^(?:ok|okay|yes|done|next|very)[.!?]*$/i.test(primaryLower)
            ) {
              if (isFinal) committedUpTo = lastIdx;
              return;
            }
            clearInterimSettle();
            pendingPass = null;
            if (submitTimerRef.current) {
              clearTimeout(submitTimerRef.current);
              submitTimerRef.current = null;
            }
            if (isFinal) {
              committedUpTo = lastIdx;
              triggerVoiceSubmit();
            } else {
              submitTimerRef.current = setTimeout(() => {
                triggerVoiceSubmit();
              }, 100);
            }
            return;
          }

          if (action.type === 'PASSWORD') {
            if (submitTimerRef.current) {
              clearTimeout(submitTimerRef.current);
              submitTimerRef.current = null;
            }
            const base =
              action.digits.length >= 4 || passwordCommittedBaseRef.current.length >= 4
                ? ''
                : passwordCommittedBaseRef.current;
            const nextPass = (base + action.digits).slice(0, 4);
            const unchangedPass = pendingPass && pendingPass.digits === nextPass;
            updatePassword(nextPass, isFinal);
            setVoiceFeedback(
              nextPass.length === 4
                ? tRef.current.voicePasswordSet()
                : tRef.current.voicePasswordPartial(nextPass.length)
            );
            pendingPass = { digits: nextPass, idx: lastIdx };

            if (isFinal) {
              clearInterimSettle();
              commitPasswordDigits(nextPass, lastIdx);
            } else if (!unchangedPass || !interimSettleTimerRef.current) {
              clearInterimSettle();
              const settleDelay = nextPass.length === 4 ? 120 : 350;
              interimSettleTimerRef.current = setTimeout(() => {
                commitPasswordDigits(nextPass, lastIdx);
              }, settleDelay);
            }
          }
        };

        rec.onerror = (ev) => {
          if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
          const code = ev?.error || '';
          if (
            !isFallback &&
            locale !== 'en-IN' &&
            (code === 'language-not-supported' || code === 'service-not-allowed')
          ) {
            retryingFallback = true;
            clearInterimSettle();
            if (recRef.current === rec) {
              recRef.current = null;
            }
            launchRecognition('en-IN', true);
            return;
          }
          if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
            permissionDenied = true;
            clearInterimSettle();
            setVoiceStatus('idle');
            if (!isAuto) {
              setError(tRef.current.voiceMicPermission);
            }
            return;
          }
          if (code !== 'no-speech' && code !== 'aborted') {
            setVoiceStatus('idle');
          }
        };

        rec.onend = () => {
          clearInterimSettle();
          if (
            retryingFallback ||
            handledAdvance ||
            !mountedRef.current ||
            voiceSessionRef.current !== sessionId
          ) {
            return;
          }
          if (recRef.current === rec) {
            recRef.current = null;
          }

          // Flush pending low-voice interim results before restarting so soft speech is never dropped
          if (activeFieldRef.current === 'email' && pendingEmail && pendingEmail.idx > committedUpTo) {
            const flushed = pendingEmail;
            pendingEmail = null;
            if (flushed.isValid) {
              commitEmailAndAdvance(flushed.email, flushed.idx);
              return;
            }
            partialEmailVoiceRef.current = flushed.email;
          } else if (
            activeFieldRef.current !== 'email' &&
            pendingPass &&
            pendingPass.idx > committedUpTo &&
            pendingPass.digits
          ) {
            const flushedDigits = pendingPass.digits;
            const flushedIdx = pendingPass.idx;
            pendingPass = null;
            commitPasswordDigits(flushedDigits, flushedIdx);
            if (flushedDigits.length === 4) {
              return;
            }
          }

          if (!permissionDenied && !submittingRef.current && silentRestarts < MAX_SILENT_RESTARTS) {
            silentRestarts += 1;
            restartTimerRef.current = setTimeout(() => {
              if (mountedRef.current && voiceSessionRef.current === sessionId) {
                launchRecognition(locale, isFallback);
              }
            }, 15);
            return;
          }
          setVoiceStatus('idle');
        };

        try {
          rec.start();
        } catch {
          if (recRef.current === rec) {
            recRef.current = null;
          }
          setVoiceStatus('idle');
        }
      };

      launchRecognition(getLocaleForLanguage(languageRef.current), false);
    },
    [stopVoice, submitCredentials, updateEmail, updatePassword]
  );

  const promptAndListen = useCallback(
    (step, isAuto = true) => {
      if (submittingRef.current || !mountedRef.current) return;
      stopVoice();
      if (!isAuto) {
        setError('');
      }

      activeFieldRef.current = step;
      setActiveField(step);

      const sessionId = voiceSessionRef.current;
      const promptText =
        step === 'email'
          ? tRef.current.ttsAskEmail
          : step === 'password'
          ? tRef.current.ttsAskPassword
          : tRef.current.ttsAskVerify;

      setVoiceStatus(voiceEnabledRef.current ? 'speaking' : 'listening');

      cancelTtsRef.current = speakTextWithCallback(
        promptText,
        { voice: voiceEnabledRef.current, language: languageRef.current },
        () => {
          cancelTtsRef.current = null;
          if (!mountedRef.current || voiceSessionRef.current !== sessionId || submittingRef.current) {
            return;
          }
          startVoice(step, isAuto);
        }
      );
    },
    [startVoice, stopVoice]
  );

  promptAndListenRef.current = promptAndListen;

  // Ask for Email and auto-open mic when LoginPage mounts or language changes
  useEffect(() => {
    mountedRef.current = true;
    const initialStep =
      passwordRef.current.length === 4
        ? 'verify'
        : EMAIL_COMPLETE_REGEX.test(emailRef.current.trim())
        ? 'password'
        : 'email';

    const timer = setTimeout(() => {
      if (mountedRef.current && !submittingRef.current) {
        promptAndListen(initialStep, true);
      }
    }, 20);

    return () => {
      mountedRef.current = false;
      clearTimeout(timer);
      clearAllTimers();
      voiceSessionRef.current += 1;
      if (cancelTtsRef.current) {
        cancelTtsRef.current();
        cancelTtsRef.current = null;
      }
      stopSpeaking();
      if (recRef.current) {
        recRef.current.abort();
        recRef.current = null;
      }
    };
  }, [clearAllTimers, language, promptAndListen]);

  const handleManualEmailChange = (val) => {
    partialEmailVoiceRef.current = '';
    if (activeFieldRef.current === 'email' && (recRef.current || cancelTtsRef.current)) {
      stopVoice();
    }
    updateEmail(val);
    if (emailAutoMicTimerRef.current) {
      clearTimeout(emailAutoMicTimerRef.current);
      emailAutoMicTimerRef.current = null;
    }

    const clean = val.trim().toLowerCase();
    if (!EMAIL_COMPLETE_REGEX.test(clean)) {
      if (activeFieldRef.current !== 'email') {
        activeFieldRef.current = 'email';
        setActiveField('email');
      }
      promptedPasswordForEmailRef.current = '';
      return;
    }

    if (promptedPasswordForEmailRef.current !== clean && passwordRef.current.length < 4) {
      emailAutoMicTimerRef.current = setTimeout(() => {
        if (!mountedRef.current || submittingRef.current) return;
        const latestClean = emailRef.current.trim().toLowerCase();
        if (
          EMAIL_COMPLETE_REGEX.test(latestClean) &&
          promptedPasswordForEmailRef.current !== latestClean &&
          passwordRef.current.length < 4
        ) {
          promptedPasswordForEmailRef.current = latestClean;
          setVoiceFeedback(tRef.current.voiceEmailSet(latestClean));
          passwordInputRef.current?.focus();
          promptAndListen('password', true);
        }
      }, 380);
    }
  };

  const handleEmailBlur = () => {
    const clean = emailRef.current.trim().toLowerCase();
    if (
      EMAIL_COMPLETE_REGEX.test(clean) &&
      promptedPasswordForEmailRef.current !== clean &&
      passwordRef.current.length < 4
    ) {
      if (emailAutoMicTimerRef.current) {
        clearTimeout(emailAutoMicTimerRef.current);
        emailAutoMicTimerRef.current = null;
      }
      promptedPasswordForEmailRef.current = clean;
      setVoiceFeedback(tRef.current.voiceEmailSet(clean));
      promptAndListen('password', true);
    }
  };

  const handleManualPasswordChange = (val) => {
    const clean = String(val || '').replace(/\D/g, '').slice(0, 4);
    if (clean.length < 4 && (recRef.current || cancelTtsRef.current)) {
      stopVoice();
    }
    if (passwordVerifyTimerRef.current) {
      clearTimeout(passwordVerifyTimerRef.current);
      passwordVerifyTimerRef.current = null;
    }
    updatePassword(clean, true);

    if (clean.length === 4 && !promptedVerifyRef.current) {
      passwordVerifyTimerRef.current = setTimeout(() => {
        if (!mountedRef.current || submittingRef.current) return;
        if (passwordRef.current.length === 4 && !promptedVerifyRef.current) {
          promptedVerifyRef.current = true;
          setVoiceFeedback(tRef.current.voicePasswordSet());
          promptAndListen('verify', true);
        }
      }, 150);
    }
  };

  const handlePasswordFocus = () => {
    const clean = emailRef.current.trim().toLowerCase();
    if (EMAIL_COMPLETE_REGEX.test(clean) && passwordRef.current.length < 4) {
      if (voiceStatus === 'speaking') {
        startVoice('password', false);
        return;
      }
      if (voiceStatus === 'idle') {
        if (promptedPasswordForEmailRef.current !== clean) {
          promptedPasswordForEmailRef.current = clean;
          promptAndListen('password', false);
        } else {
          startVoice('password', false);
        }
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    void submitCredentials(emailRef.current, passwordRef.current);
  };

  const isListening = voiceStatus === 'listening';
  const isSpeaking = voiceStatus === 'speaking';

  const statusPrompt = isSpeaking
    ? activeField === 'email'
      ? t.speakingAskEmail
      : activeField === 'password'
      ? t.speakingAskPassword
      : t.speakingAskVerify
    : isListening
    ? activeField === 'email'
      ? t.voiceEmailListening
      : activeField === 'verify' || password.length === 4
      ? t.voiceVerifyListening
      : t.voiceListening
    : voiceFeedback || t.voiceHint;

  const nextVoiceStep =
    password.length === 4
      ? 'verify'
      : EMAIL_COMPLETE_REGEX.test(email.trim())
      ? 'password'
      : 'email';

  return (
    <>
      <div
        className="page-head"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <select
          aria-label={s.settings.langTitle}
          className="input"
          style={{ width: 'auto', minHeight: '34px', padding: '5px 8px', flexShrink: 0 }}
          value={language}
          onChange={(e) => onLanguageChange(e.target.value)}
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.label}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="panel">
        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="loginEmail">{t.emailLabel}</label>
          <div className="input-row">
            <input
              ref={emailInputRef}
              id="loginEmail"
              className="input"
              style={{ flex: 1, minWidth: 0 }}
              type="email"
              autoComplete="email"
              placeholder={t.emailPlaceholder}
              value={email}
              onChange={(e) => handleManualEmailChange(e.target.value)}
              onBlur={handleEmailBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && EMAIL_COMPLETE_REGEX.test(emailRef.current.trim())) {
                  e.preventDefault();
                  const clean = emailRef.current.trim().toLowerCase();
                  promptedPasswordForEmailRef.current = clean;
                  passwordInputRef.current?.focus();
                  promptAndListen('password', false);
                }
              }}
              disabled={submitting}
            />
            <button
              type="button"
              className={isListening && activeField === 'email' ? 'btn' : 'btn secondary'}
              style={{ flexShrink: 0, padding: '0 11px', fontSize: '15px' }}
              title={t.voiceEmailMicTitle}
              aria-label={t.voiceEmailMicTitle}
              aria-pressed={isListening && activeField === 'email'}
              onClick={() => {
                partialEmailVoiceRef.current = '';
                if (isListening && activeField === 'email') {
                  stopVoice();
                } else {
                  promptAndListen('email', false);
                }
              }}
              disabled={submitting}
            >
              {isListening && activeField === 'email' ? '⏹' : '🎙'}
            </button>
          </div>

          <label htmlFor="loginPassword">{t.passwordLabel}</label>
          <div className="input-row">
            <input
              ref={passwordInputRef}
              id="loginPassword"
              className="input"
              style={{ flex: 1, minWidth: 0 }}
              type={showPassword ? 'text' : 'password'}
              inputMode="numeric"
              maxLength={4}
              autoComplete="one-time-code"
              placeholder={t.passwordPlaceholder}
              value={password}
              onChange={(e) => handleManualPasswordChange(e.target.value)}
              onFocus={handlePasswordFocus}
              disabled={submitting}
            />
            <button
              type="button"
              className={
                isListening && (activeField === 'password' || activeField === 'verify')
                  ? 'btn'
                  : 'btn secondary'
              }
              style={{ flexShrink: 0, padding: '0 11px', fontSize: '15px' }}
              title={t.voiceMicTitle}
              aria-label={t.voiceMicTitle}
              aria-pressed={
                isListening && (activeField === 'password' || activeField === 'verify')
              }
              onClick={() =>
                isListening && (activeField === 'password' || activeField === 'verify')
                  ? stopVoice()
                  : promptAndListen(password.length === 4 ? 'verify' : 'password', false)
              }
              disabled={submitting}
            >
              {isListening && (activeField === 'password' || activeField === 'verify') ? '⏹' : '🎙'}
            </button>
            <button
              type="button"
              className="btn secondary"
              style={{ flexShrink: 0, padding: '0 11px', fontSize: '12px' }}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? t.hidePassword : t.showPassword}
            </button>
          </div>

          <div
            className="hint"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginTop: '11px',
              marginBottom: 0,
            }}
          >
            <span>{statusPrompt}</span>
            <button
              type="button"
              className={`filter ${isListening ? 'active' : ''}`}
              style={{ flexShrink: 0 }}
              onClick={() =>
                isSpeaking
                  ? startVoice(activeFieldRef.current, false)
                  : isListening
                  ? stopVoice()
                  : promptAndListen(nextVoiceStep, false)
              }
              disabled={submitting}
            >
              {isSpeaking
                ? s.review.listenNowBtn
                : isListening
                ? t.voiceStopBtn
                : t.voiceListenBtn}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                marginTop: '11px',
                padding: '9px 10px',
                borderRadius: '10px',
                background: '#fff2f4',
                border: '1px solid #ffd7de',
                color: '#b12237',
                fontSize: '11px',
                fontWeight: 800,
              }}
            >
              {error}
            </div>
          )}

          <div className="buttons">
            <button type="submit" className="btn full" disabled={submitting}>
              {submitting ? t.verifyingBtn : t.verifyBtn}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
