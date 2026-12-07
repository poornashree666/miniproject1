import React, { useEffect, useRef, useState } from 'react';
import { getAppStrings } from '../i18n/appStrings.js';
import {
  getLocaleForLanguage,
  getSpeechRecognition,
  LANGUAGE_OPTIONS,
  money,
  parsePaymentCommand,
  pickBestVoiceTranscript,
} from '../utils/speech.js';

export function WelcomeScreen({ language, onStart }) {
  const t = getAppStrings(language).welcome;
  return (
    <div className="panel welcome" style={{ minHeight: '570px' }}>
      <div>
        <span className="eyebrow">{t.eyebrow}</span>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
        <div className="wave-art">👴🏻&nbsp;👵🏽</div>
        <button type="button" className="btn" onClick={onStart}>
          {t.getStarted}
        </button>
      </div>
    </div>
  );
}

export function HomeScreen({
  userName,
  balance,
  transactions,
  language,
  onGo,
  onCheckBalance,
  onScan,
  onOpenReceipt,
}) {
  const t = getAppStrings(language).home;
  const firstName = (userName || '').split(' ')[0] || 'Mahantesh';
  const recent = transactions.slice(0, 3);

  const quicks = [
    ['↗', t.quickSend, 'voice'],
    ['▧', t.quickScan, 'scan'],
    ['📱', t.quickBills, 'bills'],
    ['◉', t.quickBalance, 'balance'],
    ['◷', t.quickHistory, 'history'],
    ['✦', t.quickMore, 'features'],
  ];

  const handleQuick = (screen) => {
    if (screen === 'scan') {
      onScan();
      return;
    }
    if (screen === 'balance') {
      onCheckBalance();
      return;
    }
    onGo(screen);
  };

  return (
    <>
      <div className="panel welcome">
        <div>
          <span className="eyebrow">{t.eyebrow}</span>
          <h1>{t.greeting(firstName)}</h1>
          <p>{t.subtitle}</p>
          <button type="button" className="btn" onClick={() => onGo('voice')}>
            {t.startVoice}
          </button>
        </div>
        <div className="wave-art">⌁</div>
      </div>

      <div className="panel balance">
        <div>
          <p>{t.availBalance}</p>
          <strong>{money(balance)}</strong>
          <small style={{ display: 'block', marginTop: '5px', opacity: 0.72 }}>
            {t.simBalanceHint}
          </small>
        </div>
        <button type="button" className="btn" onClick={onCheckBalance}>
          {t.checkBalance}
        </button>
      </div>

      <div className="section-title">
        <h2>{t.quickActionsTitle}</h2>
      </div>
      <div className="quick-grid">
        {quicks.map(([icon, label, screen]) => (
          <button
            key={screen}
            type="button"
            className="quick"
            onClick={() => handleQuick(screen)}
          >
            <span className="emoji">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="section-title">
        <h2>{t.recentActivity}</h2>
        <a onClick={() => onGo('history')}>{t.seeAll}</a>
      </div>
      <div className="panel" style={{ padding: '8px 20px' }}>
        {recent.length ? (
          recent.map((item) => (
            <div key={item.id} className="row" onClick={() => onOpenReceipt(item)}>
              <div className="row-left">
                <span className="avatar">
                  {item.kind === 'sent' ? '↗' : item.kind === 'bill' ? '▣' : '↙'}
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.date} •{' '}
                    {item.kind === 'sent'
                      ? t.kindSent
                      : item.kind === 'bill'
                      ? t.kindBill
                      : t.kindReceived}
                  </small>
                </div>
              </div>
              <div className="amount">
                {item.kind === 'received' ? '+' : '−'}
                {money(item.amount)}
              </div>
            </div>
          ))
        ) : (
          <div className="empty">{t.emptyActivity}</div>
        )}
      </div>
    </>
  );
}

export function VoiceScreen({
  language,
  contacts = [],
  onLanguageChange,
  onParse,
  onCheckBalance,
  onCancel,
  onToast,
}) {
  const t = getAppStrings(language).voice;
  const [command, setCommand] = useState('');
  const [listening, setListening] = useState(false);
  const [statusText, setStatusText] = useState(t.tapMic);
  const recRef = useRef(null);
  const commitTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const voiceSessionRef = useRef(0);
  const mountedRef = useRef(true);
  const startVoiceRef = useRef(() => {});
  const tRef = useRef(t);
  tRef.current = t;

  const clearTimers = () => {
    if (commitTimerRef.current) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const stopVoice = () => {
    voiceSessionRef.current += 1;
    clearTimers();
    if (recRef.current) {
      recRef.current.abort();
      recRef.current = null;
    }
    setListening(false);
  };

  const startVoice = (isAuto = false) => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      if (!isAuto) {
        onToast(tRef.current.micUnavailable);
      }
      return;
    }

    stopVoice();
    const sessionId = voiceSessionRef.current;
    let silentRestarts = 0;
    const MAX_SILENT_RESTARTS = 50;

    const launchRecognition = (locale, isFallback = false) => {
      if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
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
      let committedUpTo = -1;
      let permissionDenied = false;
      let pendingInterim = null;

      setListening(true);
      setStatusText(isFallback ? tRef.current.listeningFallback : tRef.current.listening);

      const commitCommand = (transcript, upToIdx) => {
        if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
        const clean = transcript.trim();
        if (!clean || upToIdx <= committedUpTo) return;
        committedUpTo = upToIdx;
        pendingInterim = null;
        clearTimers();
        setCommand(clean);
        setStatusText(tRef.current.heard(clean));
        const parsed = parsePaymentCommand(clean, contacts);
        if (!parsed.error) {
          stopVoice();
        }
        onParse(clean);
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
        if (!mountedRef.current || voiceSessionRef.current !== sessionId) return;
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
        const candidates = [];
        for (let a = 0; a < latest.length; a += 1) {
          const txt = latest[a]?.transcript?.trim();
          if (txt) {
            candidates.push(prefix ? `${prefix} ${txt}` : txt);
            if (prefix) candidates.push(txt);
          }
        }
        if (candidates.length === 0) return;

        const best = pickBestVoiceTranscript(candidates, contacts);
        const isFinal = Boolean(latest.isFinal);
        const parsed = parsePaymentCommand(best, contacts);

        const unchangedInterim =
          pendingInterim &&
          pendingInterim.text === best &&
          pendingInterim.hasError === Boolean(parsed.error);

        setCommand(best);
        setStatusText(tRef.current.heard(best));
        pendingInterim = { text: best, idx: lastIdx, hasError: Boolean(parsed.error) };

        if (!parsed.error) {
          if (isFinal) {
            if (commitTimerRef.current) {
              clearTimeout(commitTimerRef.current);
              commitTimerRef.current = null;
            }
            commitCommand(best, lastIdx);
          } else if (!unchangedInterim || !commitTimerRef.current) {
            if (commitTimerRef.current) {
              clearTimeout(commitTimerRef.current);
              commitTimerRef.current = null;
            }
            const commitDelayMs =
              parsed.intent === 'CHECK_BALANCE' || parsed.intent === 'VIEW_HISTORY' ? 160 : 300;
            commitTimerRef.current = setTimeout(() => {
              commitCommand(best, lastIdx);
            }, commitDelayMs);
          }
          return;
        }

        if (isFinal || !unchangedInterim || !commitTimerRef.current) {
          if (commitTimerRef.current) {
            clearTimeout(commitTimerRef.current);
            commitTimerRef.current = null;
          }
          commitTimerRef.current = setTimeout(() => {
            commitCommand(best, lastIdx);
          }, isFinal ? 750 : 1050);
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
          if (recRef.current === rec) {
            recRef.current = null;
          }
          launchRecognition('en-IN', true);
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          permissionDenied = true;
          setListening(false);
          if (!isAuto) {
            onToast(tRef.current.micPermissionNeeded);
          }
          setStatusText(tRef.current.tapOrType);
          return;
        }
        if (code !== 'no-speech' && code !== 'aborted' && !isAuto) {
          onToast(tRef.current.micUnclear);
        }
      };

      rec.onend = () => {
        if (retryingFallback || !mountedRef.current || voiceSessionRef.current !== sessionId) return;
        if (recRef.current === rec) {
          recRef.current = null;
        }
        if (pendingInterim && pendingInterim.idx > committedUpTo && !pendingInterim.hasError) {
          const flushed = pendingInterim;
          pendingInterim = null;
          commitCommand(flushed.text, flushed.idx);
          return;
        }
        pendingInterim = null;
        if (!permissionDenied && silentRestarts < MAX_SILENT_RESTARTS) {
          silentRestarts += 1;
          restartTimerRef.current = setTimeout(() => {
            if (mountedRef.current && voiceSessionRef.current === sessionId) {
              launchRecognition(locale, isFallback);
            }
          }, 15);
          return;
        }
        setListening(false);
        setStatusText(tRef.current.tapOrType);
      };

      try {
        rec.start();
      } catch {
        setListening(false);
        if (recRef.current === rec) {
          recRef.current = null;
        }
        if (!isAuto) {
          onToast(tRef.current.micStartFailed);
        }
      }
    };

    launchRecognition(getLocaleForLanguage(language), false);
  };

  startVoiceRef.current = startVoice;

  useEffect(() => {
    mountedRef.current = true;
    setStatusText(tRef.current.tapMic);
    const timer = setTimeout(() => {
      startVoiceRef.current(true);
    }, 100);
    return () => {
      mountedRef.current = false;
      clearTimeout(timer);
      voiceSessionRef.current += 1;
      clearTimers();
      if (recRef.current) {
        recRef.current.abort();
        recRef.current = null;
      }
    };
  }, [language]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>

      <div className="panel voice-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div className="pill">{t.safeMode}</div>
          {onLanguageChange && (
            <select
              aria-label="Language"
              className="input"
              style={{ width: 'auto', minHeight: '28px', padding: '4px 8px', fontSize: '10px' }}
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.label}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <br />
        <button
          id="mic"
          type="button"
          className={`mic ${listening ? 'listening' : ''}`}
          aria-label={t.tapMic}
          onClick={() => startVoice(false)}
        >
          🎙
        </button>
        <h2 id="voiceStatus">{statusText}</h2>
        <p>
          <b>{t.examplePrompt}</b>
          <br />
          {t.micNote}
        </p>

        <div className="input-row" style={{ maxWidth: '520px', margin: '24px auto 0' }}>
          <input
            id="commandInput"
            className="input"
            placeholder={t.inputPlaceholder}
            aria-label={t.inputPlaceholder}
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onParse(command);
            }}
          />
          <button type="button" className="btn" onClick={() => onParse(command)}>
            {t.reviewBtn}
          </button>
        </div>

        <div className="buttons" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn secondary" onClick={onCheckBalance}>
            {t.askBalanceBtn}
          </button>
          <button type="button" className="btn outline" onClick={onCancel}>
            {t.cancelBtn}
          </button>
        </div>
      </div>
    </>
  );
}

export function PayReviewScreen({
  draft,
  language,
  onChangeNote,
  onConfirm,
  onBack,
  voiceStatus = 'idle',
  heardText = '',
  onStartVoice,
}) {
  const t = getAppStrings(language).review;
  const initial = (draft.name || 'R').trim().slice(0, 1).toUpperCase() || 'R';
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>

      <div className="panel">
        <div className="hint">{t.simHint}</div>
        <div className="row">
          <div className="row-left">
            <span className="avatar">{initial}</span>
            <div>
              <strong>{draft.name || 'Recipient'}</strong>
              <small>
                {t.upiIdLabel}: {draft.upi || 'demo@upi'}
              </small>
            </div>
          </div>
          <div className="amount" />
        </div>

        <div style={{ textAlign: 'center', padding: '20px' }}>
          <small className="muted">{t.paymentAmount}</small>
          <div style={{ fontSize: '38px', fontWeight: 800, color: 'var(--purple)', margin: '8px' }}>
            {money(draft.amount)}
          </div>
          <div className="muted">{t.toLabel(draft.name || '')}</div>
        </div>

        <label htmlFor="noteInput">{t.noteLabel}</label>
        <input
          id="noteInput"
          className="input"
          placeholder={t.notePlaceholder}
          value={draft.note || ''}
          onChange={(e) => onChangeNote(e.target.value)}
        />

        <div
          className="hint"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '14px',
          }}
        >
          <span>
            {voiceStatus === 'speaking'
              ? t.speakingPrompt
              : voiceStatus === 'listening'
              ? t.listeningPrompt
              : heardText
              ? t.heardPrompt(heardText)
              : t.defaultPrompt}
          </span>
          {voiceStatus !== 'listening' && onStartVoice && (
            <button type="button" className="filter active" onClick={onStartVoice}>
              {voiceStatus === 'speaking' ? t.listenNowBtn : t.listenBtn}
            </button>
          )}
        </div>

        <div className="buttons">
          <button type="button" className="btn full" onClick={onConfirm}>
            {t.confirmBtn}
          </button>
          <button type="button" className="btn outline full" onClick={onBack}>
            {t.backBtn}
          </button>
        </div>
      </div>
    </>
  );
}

export function SuccessScreen({
  transaction,
  language,
  onReceipt,
  onHome,
  voiceStatus = 'idle',
  heardText = '',
  onStartVoice,
}) {
  const s = getAppStrings(language);
  const t = s.success;
  const txItem = transaction || {
    id: 'tx-demo',
    title: 'Recipient',
    amount: 0,
    date: '',
    kind: 'sent',
    ref: '',
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
        </div>
      </div>

      <div className="panel success">
        <div className="success-mark">✓</div>
        <h1>{t.heading}</h1>
        <p className="muted">{t.subtitle}</p>
        <div className="paid">{money(txItem.amount)}</div>
        <p>
          {t.toLabel} <b>{txItem.title || 'Recipient'}</b>
        </p>
        <p className="muted">
          {txItem.date || ''} · {t.refLabel} {txItem.ref || ''}
        </p>

        <div
          className="hint"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '14px',
            textAlign: 'left',
          }}
        >
          <span>
            {voiceStatus === 'speaking'
              ? t.speakingPrompt
              : voiceStatus === 'listening'
              ? t.listeningPrompt
              : heardText
              ? t.heardPrompt(heardText)
              : t.defaultPrompt}
          </span>
          {voiceStatus !== 'listening' && onStartVoice && (
            <button type="button" className="filter active" onClick={onStartVoice}>
              {voiceStatus === 'speaking' ? s.review.listenNowBtn : s.review.listenBtn}
            </button>
          )}
        </div>

        <div className="buttons" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn" onClick={() => onReceipt(txItem)}>
            {t.viewReceiptBtn}
          </button>
          <button type="button" className="btn secondary" onClick={onHome}>
            {t.backHomeBtn}
          </button>
        </div>
      </div>
    </>
  );
}

export function PinScreen({
  draft,
  bankName,
  maskedAccount,
  language,
  pin,
  submitting = false,
  voiceStatus = 'idle',
  heardText = '',
  onChangePin,
  onSubmit,
  onCancel,
  onStartVoice,
}) {
  const s = getAppStrings(language);
  const t = s.pin;
  const [showPin, setShowPin] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (submitting) return;
      const target = e.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (/^[0-9]$/.test(e.key)) {
        if (pin.length < 4) {
          onChangePin(`${pin}${e.key}`);
        }
        return;
      }
      if (e.key === 'Backspace') {
        if (pin.length > 0) {
          onChangePin(pin.slice(0, -1));
        }
        return;
      }
      if (e.key === 'Enter' && pin.length === 4) {
        e.preventDefault();
        onSubmit();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel, onChangePin, onSubmit, pin, submitting]);

  const handleDigit = (digit) => {
    if (submitting || pin.length >= 4) return;
    onChangePin(`${pin}${digit}`);
  };

  const handleBackspace = () => {
    if (submitting || pin.length === 0) return;
    onChangePin(pin.slice(0, -1));
  };

  return (
    <div className="pin-screen">
      <div className="pin-header">
        <div>
          <div className="pin-header-bank">{bankName || t.defaultBank}</div>
          <div className="pin-header-acct">{t.savingsAcct(maskedAccount || '•••• 4821')}</div>
        </div>
        <span className="pin-upi-badge">UPI</span>
      </div>

      <div className="pin-subbar">
        <span>{t.toLabel(draft.name || 'Recipient')}</span>
        <span className="pin-subbar-amount">{money(draft.amount)}</span>
      </div>

      <div className="pin-body">
        <div className="pin-title-row">
          <span className="pin-title-label">{t.title}</span>
          <button
            type="button"
            className="pin-toggle-btn"
            onClick={() => setShowPin((prev) => !prev)}
          >
            {showPin ? t.hide : t.show}
          </button>
        </div>

        <div className="pin-dots" aria-label={`${pin.length} / 4`}>
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            const active = idx === pin.length && !submitting;
            return (
              <div
                key={idx}
                className={`pin-dot ${filled ? 'filled' : ''} ${active ? 'active' : ''}`}
              >
                {filled ? (showPin ? pin[idx] : '●') : ''}
              </div>
            );
          })}
        </div>

        <div
          className="hint"
          style={{ width: '100%', padding: '6px 9px', fontSize: '11px', marginBottom: '6px' }}
        >
          {t.demoHint}
        </div>

        <div
          className="hint"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            width: '100%',
            padding: '6px 9px',
            fontSize: '11px',
            marginBottom: '6px',
          }}
        >
          <span>
            {submitting
              ? t.completing
              : voiceStatus === 'speaking'
              ? t.speakingPrompt
              : voiceStatus === 'listening'
              ? t.listeningPrompt
              : heardText
              ? t.heardPrompt(heardText)
              : t.defaultPrompt}
          </span>
          {!submitting && voiceStatus !== 'listening' && onStartVoice && (
            <button type="button" className="filter active" onClick={onStartVoice}>
              {voiceStatus === 'speaking' ? s.review.listenNowBtn : s.review.listenBtn}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          style={{
            border: 'none',
            background: 'transparent',
            color: 'var(--purple)',
            font: '800 12px Nunito, sans-serif',
            cursor: 'pointer',
            padding: '2px 8px',
          }}
        >
          {t.goBackBtn}
        </button>
      </div>

      <div className="pin-keypad" role="group" aria-label={t.title}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            className="pin-key"
            disabled={submitting}
            onClick={() => handleDigit(digit)}
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          className="pin-key action"
          aria-label="Backspace"
          disabled={submitting || pin.length === 0}
          onClick={handleBackspace}
        >
          ⌫
        </button>

        <button
          type="button"
          className="pin-key"
          disabled={submitting}
          onClick={() => handleDigit('0')}
        >
          0
        </button>

        <button
          type="button"
          className={`pin-key submit ${pin.length === 4 ? 'ready' : ''}`}
          aria-label="Confirm PIN"
          disabled={submitting || pin.length !== 4}
          onClick={onSubmit}
        >
          ✓
        </button>
      </div>
    </div>
  );
}
