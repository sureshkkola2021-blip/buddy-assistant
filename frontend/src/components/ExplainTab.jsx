import React, { useState } from "react";
import { api } from "../api";
import { getRecognitionCtor, speakOutLoud } from "../speech";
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
  ["dialogue", "Two-Friend Chat"],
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
  const [followups, setFollowups] = useState([]); // [{ q, a }]
  const [followupInput, setFollowupInput] = useState("");
  const [followupLoading, setFollowupLoading] = useState(false);

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Resize cleanly so tablet uploads are fast and crisp for Gemini vision
        const maxSide = 1024;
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
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        setPhoto({ dataUrl, base64: dataUrl.split(",")[1], mimeType: "image/jpeg" });
        setFollowups([]);
        toast("📸 Textbook page photo ready!");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function clearAll() {
    setTopic("");
    setPhoto(null);
    setLesson(null);
    setLastTopic("");
    setFollowups([]);
    setFollowupInput("");
  }

  async function runExplain(customTopic, styleOverride, { dropPhoto = false } = {}) {
    const activePhoto = dropPhoto ? null : photo;
    if (dropPhoto && photo) setPhoto(null);

    const t = (customTopic !== undefined ? customTopic : topic).trim();
    if (!t && !activePhoto) {
      toast("Type a topic, paste a paragraph, or snap a textbook photo!");
      return;
    }
    if (customTopic !== undefined) setTopic(t);
    setLastTopic(t || "this textbook page photo");
    setFollowups([]);
    setLoading(true);
    try {
      const data = await api.explain({
        subject,
        style: styleOverride || style,
        topic: t,
        imageBase64: activePhoto?.base64 || null,
        imageMime: activePhoto?.mimeType || "image/jpeg",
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

  async function askFollowup(questionText) {
    const q = questionText.trim();
    if (!q || followupLoading || !lesson) return;
    setFollowupInput("");
    setFollowupLoading(true);
    try {
      const data = await api.explainFollowup({
        subject,
        lessonTitle: lesson.title || "",
        lessonContext: `${lesson.simple || ""} ${lesson.example || ""}`,
        question: q,
        imageBase64: photo?.base64 || null,
        imageMime: photo?.mimeType || "image/jpeg",
      });
      setFollowups((prev) => [...prev, { q, a: data.answer }]);
      onUpdateProgress(data.progress);
      toast("+5 ⭐ Great question!");
      if (settings.autoSpeak) {
        speakOutLoud(data.answer, settings.voiceSpeed, { voice: settings.voiceName });
      }
    } catch (err) {
      toast(`Error: ${err.message}`);
    } finally {
      setFollowupLoading(false);
    }
  }

  function speakFollowupQuestion() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      toast("Voice input works best in Chrome on Android—or type below!");
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    toast("🎤 Ask your question about this lesson...");
    rec.onresult = (e) => {
      const heard = (e.results[0][0].transcript || "").trim();
      if (heard) askFollowup(heard);
    };
    rec.onerror = () => toast("Couldn't catch that—try asking again!");
    try { rec.start(); } catch {}
  }

  return (
    <div className="explain-layout">
      <div className="card explain-input-card">
        <div className="card-head-row wrap-row">
          <div>
            <h2>📚 Lesson Explainer</h2>
            <p>Type a topic, paste a paragraph, or snap a photo of your textbook page!</p>
          </div>
          {(topic || photo || lesson) && (
            <button type="button" className="secondary-btn small-btn" onClick={clearAll}>
              🔄 New Question
            </button>
          )}
        </div>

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
          placeholder="Example: Explain photosynthesis like I'm 12, or snap a photo and ask 'Solve Question 3'..."
        />

        {photo && (
          <div className="photo-preview">
            <img src={photo.dataUrl} alt="Textbook preview" />
            <div className="photo-preview-info">
              <strong>📸 Textbook page ready!</strong>
              <span>Ask questions about this page below — or tap Remove to switch topic.</span>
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
              <button
                key={t}
                type="button"
                className="mini-chip"
                onClick={() => runExplain(t, undefined, { dropPhoto: true })}
              >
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
            <p>Snap a textbook page or type a topic, then keep asking as many follow-up questions as you want!</p>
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

            {/* Safe YouTube Videos & Web Study Links */}
            {((lesson.video_links && lesson.video_links.length > 0) || (lesson.web_links && lesson.web_links.length > 0)) && (
              <div className="lesson-block resources-block">
                <h4>🎬 Watch Videos &amp; Explore More</h4>
                {lesson.video_links?.length > 0 && (
                  <div className="resource-links">
                    {lesson.video_links.map((v, i) => (
                      <a key={i} className="resource-chip yt-chip" href={v.url} target="_blank" rel="noreferrer">
                        ▶️ {v.label}
                      </a>
                    ))}
                  </div>
                )}
                {lesson.web_links?.length > 0 && (
                  <div className="resource-links" style={{ marginTop: 8 }}>
                    {lesson.web_links.map((w, i) => (
                      <a key={i} className="resource-chip web-chip" href={w.url} target="_blank" rel="noreferrer">
                        🌐 {w.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="lesson-followup-row">
              <button type="button" className="secondary-btn small-btn" onClick={() => runExplain(lastTopic, "dialogue")}>
                🗣️ Two-Friend Discussion
              </button>
              <button
                type="button"
                className="primary-btn small-btn"
                onClick={() => askFollowup(`Grill me with one fun, friendly quiz question about ${lesson.title || lastTopic}—let's do a back-and-forth practice game!`)}
              >
                🔥 Grill / Quiz Me!
              </button>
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

            {/* Follow-Up Q&A thread (supports multiple questions on same textbook photo!) */}
            <div className="followup-thread">
              <h4>❓ Ask More Questions About This {photo ? "Textbook Page" : "Lesson"}</h4>
              {followups.map((item, idx) => (
                <div key={idx} className="followup-item">
                  <div className="followup-q"><strong>You:</strong> {item.q}</div>
                  <div className="followup-a">
                    <RichText text={item.a} />
                    <button
                      type="button"
                      className="tiny-action-btn"
                      onClick={() => speakOutLoud(item.a, settings.voiceSpeed, { voice: settings.voiceName })}
                    >
                      🔊 Listen
                    </button>
                  </div>
                </div>
              ))}
              {followupLoading && (
                <div className="followup-a"><span className="thinking-dots"><span /><span /><span /></span></div>
              )}
              <form
                className="chat-input-bar"
                style={{ borderTop: "none", paddingTop: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  askFollowup(followupInput);
                }}
              >
                <button
                  type="button"
                  className="icon-btn"
                  title="Ask with voice"
                  onClick={speakFollowupQuestion}
                >
                  🎙️
                </button>
                <input
                  type="text"
                  value={followupInput}
                  onChange={(e) => setFollowupInput(e.target.value)}
                  placeholder="Ask Q1, Q2, or 'Explain step 2'..."
                />
                <button type="submit" className="primary-btn small-btn" disabled={followupLoading}>
                  Ask ➤
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
