import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { getRecognitionCtor, speakOutLoud, stopOutLoud } from "../speech";
import { Mascot, RichText } from "./Mascot";

export default function SpeakTab({
  roleplays,
  roleplayId,
  messages,
  settings,
  onSelectRoleplay,
  onResetChat,
  onUpdateChat,
  onUpdateProgress,
  onUpdateSetting,
  onSettingsSync,
  toast,
}) {
  const [input, setInput] = useState("");
  const [mascotState, setMascotState] = useState("idle");
  const [statusText, setStatusText] = useState("Tap the microphone or start a Hands-Free Call!");
  const [listening, setListening] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [sending, setSending] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const recRef = useRef(null);
  const endRef = useRef(null);
  const callActiveRef = useRef(false);
  const settingsRef = useRef(settings);
  const roleplayIdRef = useRef(roleplayId);
  const messagesRef = useRef(messages);
  const sendingRef = useRef(false);
  const handleSendRef = useRef(null);

  settingsRef.current = settings;
  roleplayIdRef.current = roleplayId;
  messagesRef.current = messages;
  const activeRp = roleplays.find((r) => r.id === roleplayId) || roleplays[0];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Clean up mic & audio if user switches away from Speak tab
  useEffect(() => {
    return () => {
      callActiveRef.current = false;
      stopOutLoud();
      try { recRef.current?.abort(); } catch {}
    };
  }, []);

  function startListeningOnce() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      toast("Hands-free voice works best in Chrome on Android—or type below!");
      endCall();
      return;
    }
    try { recRef.current?.abort(); } catch {}
    stopOutLoud();

    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = "";
    recRef.current = rec;
    setListening(true);
    setTranscript("Listening...");
    setMascotState("listening");
    setStatusText(callActiveRef.current ? "Call live — speak naturally!" : "I'm listening carefully...");

    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t + " ";
        else interim += t;
      }
      setTranscript(`"${(finalText + interim).trim()}"`);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") {
        toast("Please allow microphone permission in Chrome on your tablet!");
        endCall();
      }
    };
    rec.onend = () => {
      setListening(false);
      setTranscript("");
      const spoken = finalText.trim();
      if (spoken) {
        handleSendRef.current?.(spoken);
      } else if (callActiveRef.current) {
        // Silence timeout during call: gently re-open mic after brief pause
        setTimeout(() => {
          if (callActiveRef.current) startListeningOnce();
        }, 450);
      } else {
        setMascotState("idle");
        setStatusText("Tap the microphone or start a Hands-Free Call!");
      }
    };
    try {
      rec.start();
    } catch {
      setListening(false);
      setMascotState("idle");
    }
  }

  function readReply(text, afterSpeak) {
    const s = settingsRef.current;
    speakOutLoud(text, s.voiceSpeed, {
      voice: s.voiceName || "en-US-AriaNeural",
      onStart: () => {
        setAudioPlaying(true);
        setMascotState("speaking");
        setStatusText(`${s.assistantName || "Buddy"} is speaking...`);
      },
      onEnd: () => {
        setAudioPlaying(false);
        if (typeof afterSpeak === "function") {
          afterSpeak();
        } else {
          setMascotState("idle");
          setStatusText("Tap the microphone or start a Hands-Free Call!");
        }
      },
    });
  }

  function handleStopAudio() {
    stopOutLoud();
    setAudioPlaying(false);
    setMascotState("idle");
    setStatusText("Tap the microphone or start a Hands-Free Call!");
  }

  function startCall() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      toast("Hands-Free Call works best in Chrome on Android!");
      return;
    }
    callActiveRef.current = true;
    setCallActive(true);
    toast("📞 Live Call started! Talk naturally with Buddy.");
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    const intro = lastAssistant
      ? `Hey! Let's chat! ${lastAssistant.text}`
      : `Hey! I'm ready to talk with you. How is your day going?`;
    readReply(intro, () => {
      if (callActiveRef.current) startListeningOnce();
    });
  }

  function endCall() {
    callActiveRef.current = false;
    setCallActive(false);
    try { recRef.current?.abort(); } catch {}
    setListening(false);
    setTranscript("");
    handleStopAudio();
    toast("Call ended. Great practice!");
  }

  async function handleSend(text) {
    const clean = text.trim();
    if (!clean || sendingRef.current) return;
    const currentRpId = roleplayIdRef.current;
    const latestMessages = messagesRef.current;
    sendingRef.current = true;
    setInput("");
    setSending(true);
    setMascotState("thinking");
    setStatusText("Thinking of a great reply...");
    onUpdateChat([...latestMessages, { role: "user", text: clean }]);
    try {
      const data = await api.speak(currentRpId, clean);
      onUpdateChat(data.messages);
      onUpdateProgress(data.progress);
      if (data.settings && onSettingsSync) onSettingsSync(data.settings);
      toast("+10 ⭐ Speaking practice!");
      if (settingsRef.current.autoSpeak || callActiveRef.current) {
        readReply(data.reply, () => {
          if (callActiveRef.current) {
            setTimeout(() => {
              if (callActiveRef.current) startListeningOnce();
            }, 380);
          } else {
            setMascotState("idle");
            setStatusText("Tap the microphone or start a Hands-Free Call!");
          }
        });
      } else {
        setMascotState("idle");
        setStatusText("Tap the microphone or start a Hands-Free Call!");
      }
    } catch (err) {
      toast(`Error: ${err.message}`);
      setMascotState("idle");
      setStatusText("Tap the microphone or start a Hands-Free Call!");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  handleSendRef.current = handleSend;

  function toggleSingleMic() {
    if (callActiveRef.current) {
      endCall();
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      return;
    }
    startListeningOnce();
  }

  return (
    <div className="speak-layout">
      <aside className="buddy-stage card">
        <Mascot state={mascotState} />
        <p className="stage-status">{statusText}</p>

        {callActive && (
          <div className="call-live-pill">
            <span className="live-dot" /> Live Two-Way Call Active
          </div>
        )}

        <div className="mic-controls">
          {!callActive ? (
            <>
              <button type="button" className="call-btn" onClick={startCall}>
                <span>📞</span>
                <span>Start Hands-Free Call</span>
              </button>
              <button type="button" className={`mic-btn ${listening ? "listening" : ""}`} onClick={toggleSingleMic}>
                <span>🎙️</span>
                <span>{listening ? "Listening... Tap to Stop" : "Tap to Speak Once"}</span>
              </button>
            </>
          ) : (
            <button type="button" className="call-btn end-call" onClick={endCall}>
              <span>📴</span>
              <span>End Call</span>
            </button>
          )}
          {audioPlaying && !callActive && (
            <button type="button" className="secondary-btn small-btn" onClick={handleStopAudio}>
              ⏹ Stop Voice
            </button>
          )}
        </div>

        <div className="voice-options">
          <label className="toggle-chip">
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) => onUpdateSetting({ autoSpeak: e.target.checked })}
            />
            <span>🔊 Auto-speak</span>
          </label>
          <label className="speed-chip">
            <span>Speed:</span>
            <select
              value={String(settings.voiceSpeed)}
              onChange={(e) => onUpdateSetting({ voiceSpeed: parseFloat(e.target.value) })}
            >
              <option value="0.78">Slow</option>
              <option value="0.95">Clear</option>
              <option value="1.1">Normal</option>
            </select>
          </label>
        </div>

        {transcript && <div className="live-transcript">{transcript}</div>}

        <div className="topic-picker">
          <h3 className="section-mini-title">Pick a Speaking Challenge</h3>
          <div className="roleplay-grid">
            {roleplays.map((rp) => (
              <button
                key={rp.id}
                type="button"
                className={`roleplay-btn ${rp.id === roleplayId ? "active" : ""}`}
                onClick={() => onSelectRoleplay(rp.id)}
              >
                <span className="rp-emoji">{rp.emoji}</span>
                <span className="rp-title">{rp.title}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <div className="chat-panel card">
        <div className="chat-header">
          <div>
            <h2>{activeRp?.emoji} {activeRp?.title}</h2>
            <p>{activeRp?.subtitle}</p>
          </div>
          <button type="button" className="secondary-btn small-btn" onClick={() => onResetChat(roleplayId)}>
            ✨ New Chat
          </button>
        </div>

        <div className="chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`msg-row ${m.role}`}>
              <div className="msg-bubble">
                {m.role === "assistant" ? <RichText text={m.text} /> : m.text}
              </div>
              {m.role === "assistant" && (
                <>
                  <div className="msg-actions">
                    <button type="button" className="tiny-action-btn" onClick={() => readReply(m.text)}>
                      🔊 Listen
                    </button>
                  </div>
                  {m.coach && (m.coach.better_way || m.coach.tip || m.coach.useful_phrase) && (
                    <div className="coach-card">
                      <strong>✨ Speak Even Better!</strong>
                      {m.coach.better_way && <div className="better-line">👉 "{m.coach.better_way}"</div>}
                      {m.coach.tip && <div className="coach-tip">💡 {m.coach.tip}</div>}
                      {m.coach.useful_phrase && <div className="coach-tip">🌟 {m.coach.useful_phrase}</div>}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          {sending && (
            <div className="msg-row assistant">
              <div className="msg-bubble">
                <span className="thinking-dots"><span /><span /><span /></span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Speak with the mic or type your sentence here..."
          />
          <button type="submit" className="primary-btn send-btn" disabled={sending}>
            Send ➤
          </button>
        </form>
      </div>
    </div>
  );
}
