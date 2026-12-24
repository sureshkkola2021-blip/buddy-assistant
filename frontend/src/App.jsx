import React, { useEffect, useState } from "react";
import { api } from "./api";
import SpeakTab from "./components/SpeakTab";
import ExplainTab from "./components/ExplainTab";
import PracticeTab from "./components/PracticeTab";
import ProgressTab from "./components/ProgressTab";
import ParentModal from "./components/ParentModal";

const TABS = [
  ["speak", "🎤", "Speak"],
  ["explain", "📚", "Explain"],
  ["practice", "🌟", "Practice"],
  ["progress", "🏆", "Progress"],
];

export default function App() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("speak");
  const [settings, setSettings] = useState(null);
  const [aiStatus, setAiStatus] = useState({ configured: false, provider: "gemini", model: "gemini-3.5-flash-lite" });
  const [progress, setProgress] = useState(null);
  const [curriculum, setCurriculum] = useState(null);
  const [roleplayId, setRoleplayId] = useState("daily-chat");
  const [messages, setMessages] = useState([]);
  const [toastMsg, setToastMsg] = useState("");
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [unlockedPin, setUnlockedPin] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);

  function toast(msg) {
    setToastMsg(msg);
    clearTimeout(toast._t);
    toast._t = setTimeout(() => setToastMsg(""), 2800);
  }

  useEffect(() => {
    api
      .bootstrap()
      .then((data) => {
        setSettings(data.settings);
        setAiStatus(data.aiStatus);
        setProgress(data.progress);
        setCurriculum(data.curriculum);
        setRoleplayId(data.chat.roleplayId);
        setMessages(data.chat.messages);
        document.documentElement.dataset.theme = data.settings.theme || "light";
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  async function handleUpdateSetting(partial) {
    const data = await api.updateSettings(partial);
    setSettings(data.settings);
    if (partial.theme) document.documentElement.dataset.theme = partial.theme;
  }

  async function handleSelectRoleplay(id) {
    setRoleplayId(id);
    const data = await api.getChat(id);
    setMessages(data.messages);
  }

  async function handleResetChat(id) {
    const data = await api.resetChat(id);
    setMessages(data.messages);
    toast("Started a fresh conversation!");
  }

  async function handlePinSubmit(e) {
    e.preventDefault();
    const res = await api.verifyPin(pinInput);
    if (res.valid) {
      setUnlockedPin(pinInput);
      setShowPinModal(false);
      setPinError(false);
      setShowSettings(true);
    } else {
      setPinError(true);
    }
  }

  async function handleInstallClick() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      toast("🎉 Installing Buddy on your tablet!");
    }
  }

  if (loading) {
    return (
      <div className="boot-screen">
        <div className="empty-emoji">🤖</div>
        <h2>Waking up Buddy...</h2>
      </div>
    );
  }

  if (error || !settings || !progress || !curriculum) {
    return (
      <div className="boot-screen">
        <div className="empty-emoji">⚠️</div>
        <h2>Couldn't connect to Buddy Backend</h2>
        <p className="muted-text">{error}</p>
        <button className="primary-btn" style={{ marginTop: 14 }} onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-avatar" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="40" height="40">
              <defs>
                <linearGradient id="hGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#3b82f6" />
                </linearGradient>
              </defs>
              <rect width="64" height="64" rx="18" fill="url(#hGrad)" />
              <circle cx="32" cy="12" r="3.5" fill="#fbbf24" />
              <rect x="30.5" y="14" width="3" height="6" rx="1.5" fill="#e0e7ff" />
              <rect x="13" y="19" width="38" height="30" rx="12" fill="#fff" />
              <rect x="18" y="25" width="28" height="15" rx="7" fill="#1e1b4b" />
              <circle cx="26" cy="32.5" r="3" fill="#38bdf8" />
              <circle cx="38" cy="32.5" r="3" fill="#38bdf8" />
              <path d="M27 43 Q32 47 37 43" fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h1 className="brand-title">{settings.assistantName || "Buddy"}</h1>
            <p className="brand-subtitle">
              {settings.childName ? `Hi ${settings.childName}! Ready to learn?` : "Hi! Ready to learn?"}
            </p>
          </div>
        </div>

        <nav className="nav-pills" aria-label="Study Modes">
          {TABS.map(([id, icon, label]) => (
            <button key={id} className={`nav-btn ${activeTab === id ? "active" : ""}`} onClick={() => setActiveTab(id)}>
              <span className="nav-icon">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <div className="stat-pill streak-pill" title="Daily Streak">
            <span>🔥</span><strong>{progress.streak}</strong>
          </div>
          <div className="stat-pill xp-pill" title="Total Stars">
            <span>⭐</span><strong>{progress.xp}</strong>
          </div>
          <button
            className="icon-btn"
            title="Toggle Dark Mode"
            onClick={() => handleUpdateSetting({ theme: settings.theme === "dark" ? "light" : "dark" })}
          >
            {settings.theme === "dark" ? "☀️" : "🌙"}
          </button>
          {installPrompt && (
            <button className="icon-btn" title="Install on Android Tablet" onClick={handleInstallClick}>
              📲
            </button>
          )}
          <button
            className="icon-btn"
            title="Parent Settings"
            onClick={() => {
              setPinInput("");
              setPinError(false);
              setShowPinModal(true);
            }}
          >
            🔒
          </button>
        </div>
      </header>

      {!aiStatus.configured && (
        <div className="mode-banner">
          <span>
            ✨ Running in <strong>Demo Mode</strong> (offline lessons &amp; audio work right now!). Ask a parent to tap <strong>🔒</strong> to securely save a free Gemini API key on the server.
          </span>
          <button
            className="banner-action"
            onClick={() => {
              setPinInput("");
              setPinError(false);
              setShowPinModal(true);
            }}
          >
            Setup AI
          </button>
        </div>
      )}

      <main className="main-content">
        {activeTab === "speak" && (
          <SpeakTab
            roleplays={curriculum.roleplays}
            roleplayId={roleplayId}
            messages={messages}
            settings={settings}
            onSelectRoleplay={handleSelectRoleplay}
            onResetChat={handleResetChat}
            onUpdateChat={setMessages}
            onUpdateProgress={setProgress}
            onUpdateSetting={handleUpdateSetting}
            onSettingsSync={setSettings}
            toast={toast}
          />
        )}
        {activeTab === "explain" && (
          <ExplainTab settings={settings} onUpdateProgress={setProgress} toast={toast} />
        )}
        {activeTab === "practice" && (
          <PracticeTab
            curriculum={curriculum}
            progress={progress}
            settings={settings}
            aiConfigured={aiStatus.configured}
            onUpdateProgress={setProgress}
            toast={toast}
          />
        )}
        {activeTab === "progress" && (
          <ProgressTab progress={progress} settings={settings} onUpdateProgress={setProgress} />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Study Modes">
        {TABS.map(([id, icon, label]) => (
          <button key={id} className={`nav-btn ${activeTab === id ? "active" : ""}`} onClick={() => setActiveTab(id)}>
            <span className="nav-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {showPinModal && (
        <div className="modal-overlay" onClick={() => setShowPinModal(false)}>
          <div className="modal-card modal-small" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>🔒 Parent Lock</h3>
              <button className="icon-btn" onClick={() => setShowPinModal(false)}>✕</button>
            </div>
            <p className="muted-text">Enter the 4-digit parent PIN to open settings. (Default: <strong>1234</strong>)</p>
            <form onSubmit={handlePinSubmit}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="pin-input"
                placeholder="••••"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
              />
              {pinError && <p className="error-text">Incorrect PIN. Default is 1234.</p>}
              <button type="submit" className="primary-btn full-width">Unlock Settings</button>
            </form>
          </div>
        </div>
      )}

      {showSettings && (
        <ParentModal
          pin={unlockedPin}
          settings={settings}
          aiStatus={aiStatus}
          progress={progress}
          onClose={() => setShowSettings(false)}
          onSaved={setSettings}
          onAiUpdated={setAiStatus}
          onProgressReset={(p) => {
            setProgress(p);
            handleResetChat(roleplayId);
          }}
          toast={toast}
        />
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}
