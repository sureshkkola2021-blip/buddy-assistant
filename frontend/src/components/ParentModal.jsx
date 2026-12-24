import React, { useState } from "react";
import { api } from "../api";

export default function ParentModal({
  pin,
  settings,
  aiStatus,
  progress,
  onClose,
  onSaved,
  onAiUpdated,
  onProgressReset,
  toast,
}) {
  const [tab, setTab] = useState(aiStatus.configured ? "profile" : "ai");
  const [form, setForm] = useState({ ...settings, newPin: "" });
  const [provider, setProvider] = useState(aiStatus.provider || "gemini");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(aiStatus.model || "gemini-3.5-flash-lite");
  const [baseUrl, setBaseUrl] = useState(aiStatus.baseUrl || "https://api.openai.com/v1");
  const [testMsg, setTestMsg] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const sData = await api.updateSettings(form);
      onSaved(sData.settings);
      if (apiKey.trim() || provider !== aiStatus.provider || model !== aiStatus.model || baseUrl !== aiStatus.baseUrl) {
        const aData = await api.saveAiConfig({ pin, provider, apiKey, model, baseUrl });
        onAiUpdated(aData.aiStatus);
      }
      toast("✅ Settings saved securely on server!");
      onClose();
    } catch (err) {
      toast(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTestMsg("Testing connection...");
    try {
      const data = await api.testAi({ pin, provider, apiKey, model, baseUrl });
      onAiUpdated(data.aiStatus);
      setTestMsg("✅ Connected! API key stored safely on server.");
    } catch (err) {
      setTestMsg(`❌ Failed: ${err.message}`);
    }
  }

  async function handleReset() {
    if (!window.confirm("Reset all XP, badges, streaks, saved words, and chat history?")) return;
    const data = await api.resetProgress(pin);
    onProgressReset(data.progress);
    toast("Progress reset.");
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card modal-large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>👨‍👩‍👦 Parent Settings &amp; Setup</h3>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>

        <div className="settings-tabs">
          {[
            ["profile", "Student"],
            ["ai", "AI Setup"],
            ["install", "Install on Android Tab"],
            ["summary", "Study Report"],
          ].map(([k, label]) => (
            <button key={k} className={`pill ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>

        {tab === "profile" && (
          <div className="form-grid">
            <label className="field">
              <span>Child's First Name</span>
              <input value={form.childName} onChange={(e) => setForm({ ...form, childName: e.target.value })} placeholder="e.g., Arjun" />
            </label>
            <label className="field">
              <span>Age</span>
              <input type="number" min={7} max={18} value={form.childAge} onChange={(e) => setForm({ ...form, childAge: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Class / Grade</span>
              <input value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} placeholder="e.g., Grade 7" />
            </label>
            <label className="field">
              <span>Assistant Name</span>
              <input value={form.assistantName} onChange={(e) => setForm({ ...form, assistantName: e.target.value })} />
            </label>
            <label className="field full-field">
              <span>His Favorite Things / Hobbies (Buddy uses these for fun examples!)</span>
              <input
                value={form.studentInterests || ""}
                onChange={(e) => setForm({ ...form, studentInterests: e.target.value })}
                placeholder="e.g., cricket, Minecraft, space, drawing"
              />
            </label>
            <label className="field full-field">
              <span>Optional Helper Language (for tricky lesson hints)</span>
              <select value={form.helperLang} onChange={(e) => setForm({ ...form, helperLang: e.target.value })}>
                <option value="None">English Only (Best for fluency!)</option>
                <option value="Tamil">Tamil (தமிழ்)</option>
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="Telugu">Telugu (తెలుగు)</option>
                <option value="Malayalam">Malayalam (മലയാളം)</option>
                <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                <option value="Bengali">Bengali (বাংলা)</option>
                <option value="Marathi">Marathi (मराठी)</option>
                <option value="Spanish">Spanish</option>
              </select>
            </label>
            <label className="field">
              <span>Buddy's Voice (Free Neural)</span>
              <select value={form.voiceName || "en-US-AriaNeural"} onChange={(e) => setForm({ ...form, voiceName: e.target.value })}>
                <option value="en-US-AriaNeural">Aria — Warm US Tutor</option>
                <option value="en-IN-NeerjaNeural">Neerja — Clear Indian English</option>
                <option value="en-IN-PrabhatNeural">Prabhat — Friendly Indian Male</option>
                <option value="en-US-AndrewMultilingualNeural">Andrew — Warm US Male</option>
                <option value="en-GB-SoniaNeural">Sonia — Clear British English</option>
                <option value="browser">Tablet Default Voice (Offline)</option>
              </select>
            </label>
            <label className="field">
              <span>Default Voice Speed</span>
              <select value={String(form.voiceSpeed)} onChange={(e) => setForm({ ...form, voiceSpeed: parseFloat(e.target.value) })}>
                <option value="0.78">Slow &amp; Gentle (0.78x)</option>
                <option value="0.95">Clear &amp; Easy (0.95x)</option>
                <option value="1.1">Natural Fast (1.1x)</option>
              </select>
            </label>
            <label className="field">
              <span>Change Parent PIN</span>
              <input
                inputMode="numeric"
                maxLength={6}
                placeholder="Leave blank to keep current"
                value={form.newPin}
                onChange={(e) => setForm({ ...form, newPin: e.target.value })}
              />
            </label>
          </div>
        )}

        {tab === "ai" && (
          <div>
            <div className="info-callout">
              <strong>Status:</strong> {aiStatus.configured ? "✅ Live AI Connected" : "⚠️ Demo Mode (API key missing — add GEMINI_API_KEY in Render Environment!)"}<br />
              🛡️ <strong>Important for Render Free Tier:</strong> Keys pasted below work temporarily until Render restarts/redeploys. To keep it <strong>permanently saved</strong>, add <code>GEMINI_API_KEY</code> and <code>GEMINI_MODEL=gemini-3.5-flash-lite</code> inside <strong>Render Dashboard → buddy-assistant → Environment</strong>!
            </div>
            <div className="form-grid">
              <label className="field full-field">
                <span>AI Provider</span>
                <select
                  value={provider}
                  onChange={(e) => {
                    const p = e.target.value;
                    setProvider(p);
                    setModel(p === "gemini" ? "gemini-3.5-flash-lite" : "gpt-4o-mini");
                  }}
                >
                  <option value="gemini">Google Gemini (Recommended — supports textbook photos!)</option>
                  <option value="openai">OpenAI-Compatible (OpenAI, Groq, OpenRouter)</option>
                </select>
              </label>
              <label className="field full-field">
                <span>API Key {aiStatus.configured ? "(Already saved — leave blank to keep)" : ""}</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={aiStatus.configured ? "••••••••••••••••" : "Paste your Gemini or OpenAI key"}
                />
              </label>
              {provider === "openai" && (
                <label className="field full-field">
                  <span>API Base URL</span>
                  <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
                </label>
              )}
              <label className="field full-field">
                <span>Model Name</span>
                <input list="buddyModels" value={model} onChange={(e) => setModel(e.target.value)} />
                <datalist id="buddyModels">
                  <option value="gemini-3.5-flash-lite" />
                  <option value="gemini-3.8-flash" />
                  <option value="gemini-3.6-flash" />
                  <option value="gemini-flash-latest" />
                  <option value="gpt-4o-mini" />
                  <option value="llama-3.3-70b-versatile" />
                </datalist>
              </label>
            </div>
            <div className="btn-row wrap-row" style={{ marginTop: 12 }}>
              <button type="button" className="secondary-btn small-btn" onClick={handleTest}>
                🔌 Test &amp; Verify Connection
              </button>
              {testMsg && <span className="status-inline">{testMsg}</span>}
            </div>
          </div>
        )}

        {tab === "install" && (
          <div>
            <div className="install-box">
              <h4>📱 Install on Your Son's Android Tablet (Chrome)</h4>
              <ol>
                <li>Deploy this project free on <strong>Render</strong> (using the included <code>render.yaml</code>) to get a permanent <strong>https://</strong> URL.</li>
                <li>Open that <code>https://</code> link in <strong>Chrome</strong> on the Android tablet.</li>
                <li>Tap the <strong>📲 Install</strong> button in the header (or <strong>⋮ menu → Install app</strong>).</li>
                <li><strong>Buddy</strong> appears on the tablet home screen like a real native app—full-screen, with microphone &amp; camera support!</li>
              </ol>
            </div>
            <div className="info-callout" style={{ marginTop: 12 }}>
              <strong>Testing on Home Wi-Fi:</strong> Running <code>start.bat</code> starts the app locally on port <code>8000</code>. Android Chrome allows microphone &amp; PWA install smoothly on <code>https://</code> URLs (like Render or Cloudflare Tunnel).
            </div>
          </div>
        )}

        {tab === "summary" && (
          <div>
            <div className="info-callout">
              <strong>Progress Report for {settings.childName || "Student"}:</strong><br />
              🔥 Streak: <strong>{progress.streak} day(s)</strong> • 🗣️ Speaking Turns: <strong>{progress.speakingTurns}</strong> • 📚 Lessons: <strong>{progress.lessonsLearned}</strong> • 🎯 Quizzes: <strong>{progress.quizzesFinished}</strong> • 📒 Words: <strong>{progress.savedWords.length}</strong>
            </div>
            <h4 style={{ marginBottom: 8 }}>Recent Lessons Studied</h4>
            {!progress.recentTopics.length ? (
              <p className="muted-text">No lessons logged yet.</p>
            ) : (
              <ul style={{ paddingLeft: 20 }}>
                {progress.recentTopics.map((t, i) => (
                  <li key={i}>
                    <strong>{t.subject}:</strong> {t.topic} <span className="muted-text">({t.date})</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="danger-zone">
              <button type="button" className="text-danger-btn" onClick={handleReset}>
                Reset All Study Progress &amp; History
              </button>
            </div>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="secondary-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="primary-btn" disabled={saving} onClick={handleSave}>
            {saving ? "Saving..." : "💾 Save Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
