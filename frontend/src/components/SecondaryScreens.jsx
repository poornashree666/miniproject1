import React, { useRef, useState } from 'react';
import { getAppStrings } from '../i18n/appStrings.js';
import { LANGUAGE_OPTIONS, money } from '../utils/speech.js';

const BILL_ICONS = [
  ['mobile', '📱'],
  ['dth', '📡'],
  ['electricity', '💡'],
  ['water', '💧'],
  ['gas', '🔥'],
  ['broadband', '🌐'],
];

export function HistoryScreen({
  transactions,
  filter,
  language,
  onFilterChange,
  onOpenReceipt,
  onReadAloud,
}) {
  const s = getAppStrings(language);
  const t = s.history;
  const h = s.home;
  const list = transactions.filter(
    (item) =>
      filter === 'All' ||
      (filter === 'Sent' && item.kind === 'sent') ||
      (filter === 'Received' && item.kind === 'received') ||
      (filter === 'Bills' && item.kind === 'bill')
  );

  const filterKeys = ['All', 'Sent', 'Received', 'Bills'];

  return (
    <>
      <div
        className="page-head"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
      >
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        {onReadAloud && (
          <button
            type="button"
            className="btn secondary"
            style={{ minHeight: '34px', padding: '6px 10px', fontSize: '11px', flexShrink: 0 }}
            onClick={() => onReadAloud(list)}
          >
            {t.readAloudBtn}
          </button>
        )}
      </div>

      <div className="filters">
        {filterKeys.map((f) => (
          <button
            key={f}
            type="button"
            className={`filter ${filter === f ? 'active' : ''}`}
            onClick={() => onFilterChange(f)}
          >
            {t.filters[f]}
          </button>
        ))}
      </div>

      <div className="panel" style={{ padding: '8px 20px' }}>
        {list.length ? (
          list.map((item) => (
            <div key={item.id} className="row" onClick={() => onOpenReceipt(item)}>
              <div className="row-left">
                <span className="avatar">
                  {item.kind === 'sent' ? '↗' : item.kind === 'bill' ? '▣' : '↙'}
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.date} ·{' '}
                    {item.kind === 'sent'
                      ? h.kindSent
                      : item.kind === 'bill'
                      ? h.kindBill
                      : h.kindReceived}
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
          <div className="empty">{t.empty}</div>
        )}
      </div>
    </>
  );
}

export function BillsScreen({ language, onReviewBill }) {
  const t = getAppStrings(language).bills;
  const [billKey, setBillKey] = useState('mobile');
  const [billAccount, setBillAccount] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const typeRef = useRef(null);
  const accountRef = useRef(null);
  const amountRef = useRef(null);

  const selectQuickBill = (key) => {
    setBillKey(key);
    typeRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmit = () => {
    onReviewBill({
      type: t.billTypes[billKey],
      slug: billKey,
      account: billAccount.trim(),
      amount: Number(billAmount),
      focusAccount: () => accountRef.current?.focus(),
      focusAmount: () => amountRef.current?.focus(),
    });
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>

      <div className="quick-grid">
        {BILL_ICONS.map(([key, icon]) => (
          <button
            key={key}
            type="button"
            className="quick"
            onClick={() => selectQuickBill(key)}
          >
            <span className="emoji">{icon}</span>
            {t.billTypes[key]}
          </button>
        ))}
      </div>

      <div className="panel" style={{ marginTop: '20px' }}>
        <h2>{t.payBillHeading}</h2>
        <label htmlFor="billType">{t.billTypeLabel}</label>
        <select
          ref={typeRef}
          id="billType"
          className="input"
          value={billKey}
          onChange={(e) => setBillKey(e.target.value)}
        >
          {BILL_ICONS.map(([key]) => (
            <option key={key} value={key}>
              {t.billTypes[key]}
            </option>
          ))}
        </select>

        <div className="form-grid">
          <div>
            <label htmlFor="billAccount">{t.accountLabel}</label>
            <input
              ref={accountRef}
              id="billAccount"
              className="input"
              inputMode="numeric"
              placeholder={t.accountPlaceholder}
              value={billAccount}
              onChange={(e) => setBillAccount(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="billAmount">{t.amountLabel}</label>
            <input
              ref={amountRef}
              id="billAmount"
              className="input"
              type="number"
              min="1"
              max="100000"
              placeholder={t.amountPlaceholder}
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
            />
          </div>
        </div>

        <div className="hint" style={{ marginTop: '16px' }}>
          {t.demoHint}
        </div>
        <div className="buttons">
          <button type="button" className="btn" onClick={handleSubmit}>
            {t.continueBtn}
          </button>
        </div>
      </div>
    </>
  );
}

export function FeaturesScreen({
  reminders,
  language,
  onCheckBalance,
  onFindAtm,
  onOpenReminderDialog,
  onHelp,
  onRemoveReminder,
}) {
  const t = getAppStrings(language).features;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>

      <div className="feature-grid">
        <button type="button" className="feature" onClick={onCheckBalance}>
          <span>◉</span>
          {t.askBalance}
        </button>
        <button type="button" className="feature" onClick={onFindAtm}>
          <span>📍</span>
          {t.findAtm}
        </button>
        <button type="button" className="feature" onClick={onOpenReminderDialog}>
          <span>🔔</span>
          {t.setReminder}
        </button>
        <button type="button" className="feature" onClick={onHelp}>
          <span>🎧</span>
          {t.helpSupport}
        </button>
      </div>

      <div className="panel" style={{ marginTop: '20px' }}>
        <h2>{t.billRemindersHeading}</h2>
        {reminders.length ? (
          reminders.map((r) => (
            <div key={r.id} className="row">
              <div className="row-left">
                <span className="avatar">🔔</span>
                <div>
                  <strong>{r.name}</strong>
                  <small>{t.duePrefix(r.date)}</small>
                </div>
              </div>
              <button
                type="button"
                className="btn danger"
                onClick={() => onRemoveReminder(r.id)}
              >
                {t.removeBtn}
              </button>
            </div>
          ))
        ) : (
          <div className="empty">{t.noReminders}</div>
        )}
      </div>
    </>
  );
}

export function SettingsScreen({
  settings,
  onUpdateSettings,
  onAddFunds,
  onBackWelcome,
  onSignOut,
}) {
  const t = getAppStrings(settings.language).settings;
  const toggles = [
    ['voice', '🎙', t.voiceTitle, t.voiceDesc],
    ['large', 'Ａ', t.largeTitle, t.largeDesc],
    ['contrast', '◐', t.contrastTitle, t.contrastDesc],
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>

      <div className="panel">
        {toggles.map(([key, icon, title, desc]) => (
          <div key={key} className="setting">
            <div className="setting-left">
              <span className="setting-icon">{icon}</span>
              <div>
                <div className="setting-title">{title}</div>
                <div className="setting-desc">{desc}</div>
              </div>
            </div>
            <input
              className="switch"
              type="checkbox"
              checked={Boolean(settings[key])}
              aria-label={title}
              onChange={(e) => onUpdateSettings({ ...settings, [key]: e.target.checked })}
            />
          </div>
        ))}

        <div className="setting">
          <div className="setting-left">
            <span className="setting-icon">🌐</span>
            <div>
              <div className="setting-title">{t.langTitle}</div>
              <div className="setting-desc">{t.langDesc}</div>
            </div>
          </div>
          <select
            id="language"
            className="input"
            style={{ width: 'auto' }}
            value={settings.language}
            onChange={(e) => onUpdateSettings({ ...settings, language: e.target.value }, true)}
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.label}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="setting">
          <div className="setting-left">
            <span className="setting-icon">🛡</span>
            <div>
              <div className="setting-title">{t.privacyTitle}</div>
              <div className="setting-desc">{t.privacyDesc}</div>
            </div>
          </div>
          <span>›</span>
        </div>
      </div>

      <div className="panel">
        <h2>{t.aboutTitle}</h2>
        <p className="muted">{t.aboutDesc}</p>
        <div className="buttons">
          <button type="button" className="btn secondary" onClick={onAddFunds}>
            {t.addFundsBtn}
          </button>
          <button type="button" className="btn outline" onClick={onBackWelcome}>
            {t.welcomeBtn}
          </button>
          {onSignOut && (
            <button type="button" className="btn danger" onClick={onSignOut}>
              {t.signOutBtn}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
