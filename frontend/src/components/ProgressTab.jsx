import React, { useState } from "react";
import { api } from "../api";
import { speakOutLoud } from "../speech";

export default function ProgressTab({ progress, settings, onUpdateProgress }) {
  const [search, setSearch] = useState("");
  const level = Math.floor(progress.xp / 100) + 1;
  const intoLevel = progress.xp % 100;
  const titles = ["Curious Beginner", "Rising Explorer", "Word Builder", "Confident Speaker", "Study Hero", "English Champion"];
  const title = titles[Math.min(level - 1, titles.length - 1)];

  const badges = [
    { emoji: "🎤", title: "First Voice", desc: "Complete 1 speaking turn", unlocked: progress.speakingTurns >= 1 },
    { emoji: "💬", title: "Chatter Star", desc: "10 speaking turns", unlocked: progress.speakingTurns >= 10 },
    { emoji: "📚", title: "Curious Mind", desc: "Learn 3 lessons", unlocked: progress.lessonsLearned >= 3 },
    { emoji: "🎯", title: "Quiz Champ", desc: "Finish 1 quiz", unlocked: progress.quizzesFinished >= 1 },
    { emoji: "🌟", title: "Word Collector", desc: "Save 5 words", unlocked: progress.savedWords.length >= 5 },
    { emoji: "🔥", title: "Streak Hero", desc: "Reach a 3-day streak", unlocked: progress.streak >= 3 },
  ];

  const q = search.trim().toLowerCase();
  const words = progress.savedWords.filter(
    (w) => !q || w.word.toLowerCase().includes(q) || w.meaning.toLowerCase().includes(q)
  );

  async function handleDeleteWord(word) {
    const data = await api.deleteWord(word);
    onUpdateProgress(data.progress);
  }

  return (
    <div className="progress-layout">
      <div className="card hero-progress-card">
        <div className="level-badge">Lv. {level}</div>
        <div className="hero-progress-info">
          <h2>{title}</h2>
          <p>Keep practicing to level up and earn cool badges!</p>
          <div className="xp-bar-track">
            <div className="xp-bar-fill" style={{ width: `${Math.max(4, intoLevel)}%` }} />
          </div>
          <span className="xp-bar-label">{intoLevel} / 100 stars to Level {level + 1}</span>
        </div>
      </div>

      <div className="stats-grid">
        <div className="card mini-stat-card">
          <span className="mini-stat-emoji">🔥</span>
          <strong>{progress.streak}</strong>
          <span>Day Streak</span>
        </div>
        <div className="card mini-stat-card">
          <span className="mini-stat-emoji">🗣️</span>
          <strong>{progress.speakingTurns}</strong>
          <span>Speaking Turns</span>
        </div>
        <div className="card mini-stat-card">
          <span className="mini-stat-emoji">📚</span>
          <strong>{progress.lessonsLearned}</strong>
          <span>Lessons Learned</span>
        </div>
        <div className="card mini-stat-card">
          <span className="mini-stat-emoji">🎯</span>
          <strong>{progress.quizzesFinished}</strong>
          <span>Quizzes Finished</span>
        </div>
      </div>

      <div className="card">
        <h3>🏅 My Badges</h3>
        <div className="badges-grid">
          {badges.map((b) => (
            <div key={b.title} className={`badge-item ${b.unlocked ? "unlocked" : ""}`}>
              <span className="badge-emoji">{b.emoji}</span>
              <strong>{b.title}</strong>
              <span>{b.desc}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head-row wrap-row">
          <h3>📒 My Saved Word Bank ({progress.savedWords.length})</h3>
          <input
            type="search"
            className="search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved words..."
          />
        </div>
        <div className="saved-words-list">
          {!words.length ? (
            <p className="muted-text">
              {q ? "No matching words found." : "No saved words yet! Tap ⭐ Save to Word Bank on the Practice tab."}
            </p>
          ) : (
            words.map((w) => (
              <div key={w.word} className="saved-word-item">
                <div className="saved-word-head">
                  <strong>{w.word}</strong>
                  <div>
                    <button
                      type="button"
                      className="tiny-action-btn"
                      onClick={() => speakOutLoud(w.word, settings.voiceSpeed, { voice: settings.voiceName })}
                    >
                      🔊
                    </button>
                    <button
                      type="button"
                      className="tiny-action-btn"
                      onClick={() => handleDeleteWord(w.word)}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
                <p>{w.meaning}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
