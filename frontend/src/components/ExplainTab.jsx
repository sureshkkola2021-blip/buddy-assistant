import React, { useState } from "react";
import { api } from "../api";
import { speakOutLoud } from "../speech";
import { RichText } from "./Mascot";

const SUBJECTS = [
  ["Science", "🔬"],
  ["Math", "➗"],
  ["English", "📖"],
  ["History", "🏛️"],
  ["Geography", "🌍"],
  ["Computer", "💻"],
];

const STYLES = [
  ["super-simple", "Super Simple"],
  ["step-by-step", "Step-by-Step"],
  ["story", "Story / Analogy"],
  ["exam-notes", "Short Exam Notes"],
];

const QUICK_TOPICS = [
  ["Photosynthesis", "🌱"],
  ["Fractions", "🍕"],
  ["Newton's 3 Laws of Motion", "🚀"],
  ["The Water Cycle", "🌧️"],
  ["English Tenses", "⏰"],
];

export default function ExplainTab({ settings, onUpdateProgress, toast }) {
  const [subject, setSubject] = useState("Science");
  const [style, setStyle] = useState("super-simple");
  const [topic, setTopic] = useState("");
  const [photo, setPhoto] = useState(null); // { dataUrl, base64, mimeType }
  const [loading, setLoading] = useState(false);
  const [lesson, setLesson] = useState(null);
  const [lastTopic, setLastTopic] = useState("");

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1280;
        let { width: w, height: h } = img;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        setPhoto({ dataUrl, base64: dataUrl.split(",")[1], mimeType: "image/jpeg" });
        toast("📸 Textbook page photo ready!");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  async function runExplain(customTopic, styleOverride) {
    const t = (customTopic !== undefined ? customTopic : topic).trim();
    if (!t && !photo) {
      toast("Type a topic, paste a paragraph, or snap a textbook photo!");
      return;
    }
    if (customTopic !== undefined) setTopic(t);
    setLastTopic(t || "this textbook page photo");
    setLoading(true);
    try {
      const data = await api.explain({
        subject,
        style: styleOverride || style,
        topic: t,
        imageBase64: photo?.base64 || null,
        imageMime: photo?.mimeType || "image/jpeg",
      });
      setLesson(data.lesson);
      onUpdateProgress(data.progress);
      toast("+15 ⭐ Lesson learned!");
    } catch (err) {
      toast(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="explain-layout">
      <div className="card explain-input-card">
        <h2>📚 Lesson Explainer</h2>
        <p>Type a topic, paste a paragraph, or snap a photo of your textbook page!</p>

        <div className="subject-chips">
          {SUBJECTS.map(([s, icon]) => (
            <button
              key={s}
              type="button"
              className={`chip ${subject === s ? "active" : ""}`}
              onClick={() => setSubject(s)}
            >
              {icon} {s}
            </button>
          ))}
        </div>

        <div className="style-row">
          <span className="style-label">Explain it as:</span>
          <div className="style-pills">
            {STYLES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill ${style === key ? "active" : ""}`}
                onClick={() => setStyle(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={4}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Example: Explain photosynthesis like I'm 12, or paste a hard paragraph from your textbook..."
        />

        {photo && (
          <div className="photo-preview">
            <img src={photo.dataUrl} alt="Textbook preview" />
            <div className="photo-preview-info">
              <strong>📸 Photo ready!</strong>
              <span>Tap "Explain Clearly" to read and explain this page.</span>
              <button type="button" className="text-danger-btn" onClick={() => setPhoto(null)}>
                Remove photo
              </button>
            </div>
          </div>
        )}

        <div className="explain-actions">
          <label className="secondary-btn upload-btn">
            📷 Snap / Upload Page
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>
          <button type="button" className="primary-btn" disabled={loading} onClick={() => runExplain()}>
            {loading ? "⏳ Thinking..." : "✨ Explain Clearly"}
          </button>
        </div>

        <div className="quick-topics">
          <span className="quick-label">Try a quick lesson:</span>
          <div className="quick-topic-list">
            {QUICK_TOPICS.map(([t, emoji]) => (
              <button key={t} type="button" className="mini-chip" onClick={() => runExplain(t)}>
                {emoji} {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card explain-result-card">
        {loading ? (
          <div className="empty-state">
            <div className="thinking-dots"><span /><span /><span /></div>
            <p style={{ marginTop: 12 }}>Breaking this lesson down clearly for you...</p>
          </div>
        ) : !lesson ? (
          <div className="empty-state">
            <div className="empty-emoji">💡</div>
            <h3>Your clear explanation will appear here</h3>
            <p>I'll break tough lessons down with simple words, fun real-life examples, key terms to remember, and a quick check question!</p>
          </div>
        ) : (
          <div>
            <div className="card-head-row wrap-row" style={{ marginBottom: 12 }}>
              <h3 style={{ fontSize: "1.25rem" }}>{lesson.title}</h3>
              <button
                type="button"
                className="secondary-btn small-btn"
                onClick={() =>
                  speakOutLoud(
                    `${lesson.title}. ${lesson.simple}. ${lesson.example || ""} ${lesson.check_question || ""}`,
                    settings.voiceSpeed,
                    { voice: settings.voiceName }
                  )
                }
              >
                🔊 Read Aloud
              </button>
            </div>

            <div className="lesson-block">
              <h4>💡 Easy Explanation</h4>
              <div><RichText text={lesson.simple} /></div>
            </div>

            {lesson.example && (
              <div className="lesson-block">
                <h4>🌎 Real-Life Example</h4>
                <div><RichText text={lesson.example} /></div>
              </div>
            )}

            {Array.isArray(lesson.keywords) && lesson.keywords.length > 0 && (
              <div className="lesson-block">
                <h4>🔑 Key Words to Remember</h4>
                <ul>
                  {lesson.keywords.map((k, idx) => (
                    <li key={idx}><RichText text={k} /></li>
                  ))}
                </ul>
              </div>
            )}

            {lesson.helper_note && (
              <div className="lesson-block helper-block">
                <h4>🗣️ Language Hint ({settings.helperLang})</h4>
                <div><RichText text={lesson.helper_note} /></div>
              </div>
            )}

            {lesson.check_question && (
              <div className="lesson-block check-block">
                <h4>✅ Quick Check Yourself!</h4>
                <div><RichText text={lesson.check_question} /></div>
              </div>
            )}

            <div className="lesson-followup-row">
              <button type="button" className="secondary-btn small-btn" onClick={() => runExplain(lastTopic, "simpler")}>
                🪄 Explain Even Simpler
              </button>
              <button type="button" className="secondary-btn small-btn" onClick={() => runExplain(lastTopic, "story")}>
                🎭 Turn Into a Fun Story
              </button>
              <button type="button" className="secondary-btn small-btn" onClick={() => runExplain(lastTopic, "exam-notes")}>
                📝 Short Exam Notes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
