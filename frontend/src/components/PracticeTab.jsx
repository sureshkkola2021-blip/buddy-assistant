import React, { useState } from "react";
import { api } from "../api";
import { getRecognitionCtor, speakOutLoud } from "../speech";

export default function PracticeTab({ curriculum, progress, settings, aiConfigured, onUpdateProgress, toast }) {
  const { wordBank, fixSentences, quizzes } = curriculum;
  const [wordIdx, setWordIdx] = useState(() => new Date().getDate() % wordBank.length);
  const [pronounceMsg, setPronounceMsg] = useState("");
  const [fixIdx, setFixIdx] = useState(0);
  const [fixPicked, setFixPicked] = useState(null);

  const [quizCat, setQuizCat] = useState("speaking");
  const [quizList, setQuizList] = useState(quizzes.speaking);
  const [qIdx, setQIdx] = useState(0);
  const [qScore, setQScore] = useState(0);
  const [qPicked, setQPicked] = useState(null);
  const [generating, setGenerating] = useState(false);

  const currentWord = wordBank[wordIdx];
  const isSaved = progress.savedWords.some((w) => w.word.toLowerCase() === currentWord.word.toLowerCase());
  const fixItem = fixSentences[fixIdx % fixSentences.length];

  async function handleSaveWord() {
    if (isSaved) {
      toast(`"${currentWord.word}" is already saved!`);
      return;
    }
    const data = await api.saveWord(currentWord);
    onUpdateProgress(data.progress);
    toast("+5 ⭐ New word saved!");
  }

  function handlePronounce() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setPronounceMsg(`Tap "Hear It" and say "${currentWord.word}" out loud three times!`);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    setPronounceMsg(`🎤 Listening... say "${currentWord.word}" clearly!`);
    rec.onresult = async (e) => {
      const heard = (e.results[0][0].transcript || "").trim().toLowerCase();
      if (heard.includes(currentWord.word.toLowerCase())) {
        setPronounceMsg(`🎉 Awesome! I heard "${heard}" — nailed it!`);
        const data = await api.awardXp(5, "pronunciation");
        onUpdateProgress(data.progress);
        toast("+5 ⭐ Great pronunciation!");
      } else {
        setPronounceMsg(`I heard "${heard}". Tap "Hear It" and try "${currentWord.word}" once more!`);
      }
    };
    rec.onerror = () => setPronounceMsg(`Couldn't catch that—try saying "${currentWord.word}" closer to the mic!`);
    rec.start();
  }

  async function handleFixChoice(choice) {
    if (fixPicked !== null) return;
    setFixPicked(choice);
    speakOutLoud(fixItem.fixed, settings.voiceSpeed, { voice: settings.voiceName });
    if (choice === fixItem.fixed) {
      const data = await api.awardXp(8, "fix-sentence");
      onUpdateProgress(data.progress);
      toast("+8 ⭐ Natural English!");
    }
  }

  function switchQuiz(cat, list) {
    setQuizCat(cat);
    setQuizList(list || quizzes[cat] || quizzes.speaking);
    setQIdx(0);
    setQScore(0);
    setQPicked(null);
  }

  async function handleQuizAnswer(optIdx) {
    if (qPicked !== null) return;
    setQPicked(optIdx);
    const q = quizList[qIdx];
    const nextScore = optIdx === q.answer ? qScore + 1 : qScore;
    if (optIdx === q.answer) setQScore(nextScore);
    if (qIdx === quizList.length - 1) {
      const data = await api.completeQuiz(nextScore, quizList.length);
      onUpdateProgress(data.progress);
      toast(`+${20 + nextScore * 5} ⭐ Quiz completed!`);
    }
  }

  async function handleAiQuiz() {
    if (!aiConfigured) {
      toast("Ask a parent to add a Gemini API key in 🔒 Parent Settings for unlimited fresh quizzes!");
      return;
    }
    setGenerating(true);
    try {
      const data = await api.generateQuiz(quizCat);
      switchQuiz(quizCat, data.questions);
      toast("✨ Fresh AI Quiz ready!");
    } catch (err) {
      toast(`Could not generate quiz: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  }

  const currentQ = quizList[qIdx];

  return (
    <div className="practice-grid">
      {/* Word of the Day */}
      <article className="card word-card">
        <div className="card-head-row">
          <span className="tag-badge">Word of the Day</span>
          <div className="btn-row">
            <button
              className="icon-btn"
              onClick={() => {
                setWordIdx((wordIdx - 1 + wordBank.length) % wordBank.length);
                setPronounceMsg("");
              }}
            >
              ◀
            </button>
            <button
              className="icon-btn"
              onClick={() => {
                setWordIdx((wordIdx + 1) % wordBank.length);
                setPronounceMsg("");
              }}
            >
              ▶
            </button>
          </div>
        </div>
        <div className="wotd-top">
          <h2 className="wotd-word">{currentWord.word}</h2>
          <button
            className="secondary-btn small-btn"
            onClick={() => speakOutLoud(`${currentWord.word}. ${currentWord.example}`, settings.voiceSpeed, { voice: settings.voiceName })}
          >
            🔊 Hear It
          </button>
        </div>
        <p className="wotd-meta">{currentWord.pronunciation} • <em>{currentWord.part}</em></p>
        <p className="wotd-meaning">{currentWord.meaning}</p>
        <div className="wotd-example">
          <strong>Example:</strong> {currentWord.example}
        </div>
        <p className="wotd-tip">💡 {currentWord.tip}</p>
        <div className="btn-row wrap-row">
          <button className="primary-btn small-btn" onClick={handleSaveWord}>
            {isSaved ? "✅ Saved in Word Bank" : "⭐ Save to Word Bank"}
          </button>
          <button className="secondary-btn small-btn" onClick={handlePronounce}>
            🎤 Practice Saying It
          </button>
        </div>
        {pronounceMsg && <p className="pronounce-feedback">{pronounceMsg}</p>}
      </article>

      {/* Fix the Sentence */}
      <article className="card fix-card">
        <div className="card-head-row">
          <span className="tag-badge green-tag">Speaking Polish</span>
          <span className="mini-counter">{(fixIdx % fixSentences.length) + 1} / {fixSentences.length}</span>
        </div>
        <h3>Fix the Sentence</h3>
        <p className="muted-text">Tap the sentence that sounds most natural in English:</p>
        <div className="broken-sentence">❌ "{fixItem.broken}"</div>
        <div className="choices-list">
          {fixItem.choices.map((c) => {
            let cls = "choice-btn";
            if (fixPicked !== null) {
              if (c === fixItem.fixed) cls += " correct";
              else if (c === fixPicked) cls += " wrong";
            }
            return (
              <button key={c} className={cls} disabled={fixPicked !== null} onClick={() => handleFixChoice(c)}>
                {c}
              </button>
            );
          })}
        </div>
        {fixPicked !== null && (
          <div className="feedback-box">
            {fixPicked === fixItem.fixed
              ? `🎉 Spot on! ${fixItem.tip}`
              : `Almost! Better: "${fixItem.fixed}" — ${fixItem.tip}`}
          </div>
        )}
        <button
          className="secondary-btn small-btn"
          style={{ marginTop: 12 }}
          onClick={() => {
            setFixIdx((fixIdx + 1) % fixSentences.length);
            setFixPicked(null);
          }}
        >
          Next Challenge ➜
        </button>
      </article>

      {/* Mini Quiz */}
      <article className="card quiz-card full-span">
        <div className="card-head-row wrap-row">
          <div>
            <span className="tag-badge amber-tag">5-Question Challenge</span>
            <h3 style={{ marginTop: 6 }}>Quick English Mini-Quiz</h3>
          </div>
          <div className="quiz-category-row">
            {["speaking", "vocabulary", "grammar"].map((c) => (
              <button
                key={c}
                className={`pill ${quizCat === c ? "active" : ""}`}
                onClick={() => switchQuiz(c)}
              >
                {c[0].toUpperCase() + c.slice(1)}
              </button>
            ))}
            <button className="primary-btn small-btn" disabled={generating} onClick={handleAiQuiz}>
              {generating ? "⏳ Creating..." : "✨ Fresh AI Quiz"}
            </button>
          </div>
        </div>

        {!currentQ ? (
          <div className="empty-state" style={{ padding: 24 }}>
            <div className="empty-emoji">{qScore === quizList.length ? "🏆" : qScore >= 3 ? "🌟" : "💪"}</div>
            <h3>You scored {qScore} / {quizList.length}!</h3>
            <p>
              {qScore === quizList.length
                ? "PERFECT SCORE! You're an English superstar!"
                : "Great practice! Play again to beat your score!"}
            </p>
            <button className="primary-btn small-btn" style={{ marginTop: 12 }} onClick={() => switchQuiz(quizCat, quizList)}>
              🔄 Play Again
            </button>
          </div>
        ) : (
          <div>
            <div className="quiz-progress-text">
              Question {qIdx + 1} of {quizList.length} • Score: {qScore}
            </div>
            <div className="quiz-question-text">{currentQ.q}</div>
            <div className="choices-list">
              {currentQ.options.map((opt, idx) => {
                let cls = "choice-btn";
                if (qPicked !== null) {
                  if (idx === currentQ.answer) cls += " correct";
                  else if (idx === qPicked) cls += " wrong";
                }
                return (
                  <button key={idx} className={cls} disabled={qPicked !== null} onClick={() => handleQuizAnswer(idx)}>
                    {opt}
                  </button>
                );
              })}
            </div>
            {qPicked !== null && (
              <>
                <div className="feedback-box">
                  {qPicked === currentQ.answer ? "✅ Correct!" : "💡 Good try!"} {currentQ.explain}
                </div>
                <button
                  className="primary-btn small-btn"
                  style={{ marginTop: 12 }}
                  onClick={() => {
                    setQIdx(qIdx + 1);
                    setQPicked(null);
                  }}
                >
                  {qIdx === quizList.length - 1 ? "See Score 🏆" : "Next Question ➜"}
                </button>
              </>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
