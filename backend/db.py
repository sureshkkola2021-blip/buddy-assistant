"""SQLite database layer for Buddy AI Study & English Assistant."""
import hashlib
import json
import os
import sqlite3
from datetime import date, datetime
from typing import Any, Dict, List, Optional

DB_PATH = os.environ.get("DB_PATH", os.path.join(os.path.dirname(__file__), "buddy.db"))


def hash_pin(pin: str) -> str:
    return hashlib.sha256(f"buddy_salt::{pin.strip()}".encode("utf-8")).hexdigest()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS progress (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            xp INTEGER NOT NULL DEFAULT 0,
            streak INTEGER NOT NULL DEFAULT 1,
            last_study_date TEXT NOT NULL,
            speaking_turns INTEGER NOT NULL DEFAULT 0,
            lessons_learned INTEGER NOT NULL DEFAULT 0,
            quizzes_finished INTEGER NOT NULL DEFAULT 0,
            perfect_quizzes INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            roleplay_id TEXT NOT NULL,
            role TEXT NOT NULL,
            text TEXT NOT NULL,
            coach_json TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS saved_words (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            word TEXT UNIQUE NOT NULL,
            pronunciation TEXT,
            part TEXT,
            meaning TEXT NOT NULL,
            example TEXT,
            tip TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS lesson_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject TEXT NOT NULL,
            topic TEXT NOT NULL,
            style TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )

    defaults = {
        "childName": "",
        "childAge": "12",
        "grade": "Grade 7",
        "assistantName": "Buddy",
        "helperLang": "None",
        "voiceSpeed": "0.95",
        "voiceName": "en-US-AriaNeural",
        "studentInterests": "",
        "autoSpeak": "true",
        "theme": "light",
        "activeRoleplayId": "daily-chat",
        "pinHash": hash_pin("1234"),
    }
    for k, v in defaults.items():
        cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

    cur.execute(
        "INSERT OR IGNORE INTO progress (id, xp, streak, last_study_date) VALUES (1, 0, 1, ?)",
        (date.today().isoformat(),),
    )
    conn.commit()
    conn.close()


def get_settings() -> Dict[str, Any]:
    conn = get_conn()
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    conn.close()
    raw = {r["key"]: r["value"] for r in rows}
    return {
        "childName": raw.get("childName", ""),
        "childAge": int(raw.get("childAge", "12") or 12),
        "grade": raw.get("grade", "Grade 7"),
        "assistantName": raw.get("assistantName", "Buddy"),
        "helperLang": raw.get("helperLang", "None"),
        "voiceSpeed": float(raw.get("voiceSpeed", "0.95") or 0.95),
        "voiceName": raw.get("voiceName", "en-US-AriaNeural"),
        "studentInterests": raw.get("studentInterests", ""),
        "autoSpeak": raw.get("autoSpeak", "true") == "true",
        "theme": raw.get("theme", "light"),
        "activeRoleplayId": raw.get("activeRoleplayId", "daily-chat"),
    }


def update_settings(updates: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    allowed = {
        "childName", "childAge", "grade", "assistantName",
        "helperLang", "voiceSpeed", "voiceName", "studentInterests",
        "autoSpeak", "theme", "activeRoleplayId"
    }
    for k, v in updates.items():
        if k in allowed and v is not None:
            str_val = "true" if isinstance(v, bool) and v else ("false" if isinstance(v, bool) else str(v))
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (k, str_val),
            )
    if updates.get("newPin") and len(str(updates["newPin"]).strip()) >= 4:
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('pinHash', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (hash_pin(str(updates["newPin"])),),
        )
    conn.commit()
    conn.close()
    return get_settings()


def verify_pin(pin: str) -> bool:
    conn = get_conn()
    row = conn.execute("SELECT value FROM settings WHERE key='pinHash'").fetchone()
    conn.close()
    if not row:
        return pin.strip() == "1234"
    return row["value"] == hash_pin(pin)


def _touch_streak(conn: sqlite3.Connection) -> None:
    row = conn.execute("SELECT streak, last_study_date FROM progress WHERE id=1").fetchone()
    today = date.today()
    last = date.fromisoformat(row["last_study_date"])
    diff = (today - last).days
    streak = row["streak"]
    if diff == 1:
        streak += 1
    elif diff > 1:
        streak = 1
    conn.execute(
        "UPDATE progress SET streak=?, last_study_date=? WHERE id=1",
        (streak, today.isoformat()),
    )


def get_progress() -> Dict[str, Any]:
    conn = get_conn()
    row = conn.execute("SELECT * FROM progress WHERE id=1").fetchone()
    words_rows = conn.execute("SELECT word, pronunciation, part, meaning, example, tip FROM saved_words ORDER BY id DESC").fetchall()
    lessons_rows = conn.execute("SELECT subject, topic, style, created_at FROM lesson_logs ORDER BY id DESC LIMIT 15").fetchall()
    conn.close()
    return {
        "xp": row["xp"],
        "streak": row["streak"],
        "lastStudyDate": row["last_study_date"],
        "speakingTurns": row["speaking_turns"],
        "lessonsLearned": row["lessons_learned"],
        "quizzesFinished": row["quizzes_finished"],
        "perfectQuizzes": row["perfect_quizzes"],
        "savedWords": [dict(r) for r in words_rows],
        "recentTopics": [
            {
                "subject": r["subject"],
                "topic": r["topic"],
                "style": r["style"],
                "date": r["created_at"][:10],
            }
            for r in lessons_rows
        ],
    }


def add_xp(points: int, *, speaking: int = 0, lessons: int = 0, quizzes: int = 0, perfect: int = 0) -> Dict[str, Any]:
    conn = get_conn()
    _touch_streak(conn)
    conn.execute(
        """
        UPDATE progress SET
            xp = xp + ?,
            speaking_turns = speaking_turns + ?,
            lessons_learned = lessons_learned + ?,
            quizzes_finished = quizzes_finished + ?,
            perfect_quizzes = perfect_quizzes + ?
        WHERE id=1
        """,
        (points, speaking, lessons, quizzes, perfect),
    )
    conn.commit()
    conn.close()
    return get_progress()


def get_chat_messages(roleplay_id: str) -> List[Dict[str, Any]]:
    conn = get_conn()
    rows = conn.execute(
        "SELECT role, text, coach_json, created_at FROM chat_messages WHERE roleplay_id=? ORDER BY id ASC",
        (roleplay_id,),
    ).fetchall()
    conn.close()
    out = []
    for r in rows:
        out.append({
            "role": r["role"],
            "text": r["text"],
            "coach": json.loads(r["coach_json"]) if r["coach_json"] else None,
            "createdAt": r["created_at"],
        })
    return out


def add_chat_message(roleplay_id: str, role: str, text: str, coach: Optional[Dict[str, Any]] = None) -> None:
    conn = get_conn()
    conn.execute(
        "INSERT INTO chat_messages (roleplay_id, role, text, coach_json, created_at) VALUES (?, ?, ?, ?, ?)",
        (roleplay_id, role, text, json.dumps(coach) if coach else None, datetime.now().isoformat()),
    )
    conn.commit()
    conn.close()


def clear_chat(roleplay_id: str) -> None:
    conn = get_conn()
    conn.execute("DELETE FROM chat_messages WHERE roleplay_id=?", (roleplay_id,))
    conn.commit()
    conn.close()


def save_word(item: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    conn.execute(
        """
        INSERT OR IGNORE INTO saved_words (word, pronunciation, part, meaning, example, tip, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            item["word"],
            item.get("pronunciation", ""),
            item.get("part", ""),
            item.get("meaning", ""),
            item.get("example", ""),
            item.get("tip", ""),
            datetime.now().isoformat(),
        ),
    )
    conn.commit()
    conn.close()
    return get_progress()


def delete_word(word: str) -> Dict[str, Any]:
    conn = get_conn()
    conn.execute("DELETE FROM saved_words WHERE LOWER(word) = LOWER(?)", (word,))
    conn.commit()
    conn.close()
    return get_progress()


def log_lesson(subject: str, topic: str, style: str) -> None:
    conn = get_conn()
    conn.execute(
        "INSERT INTO lesson_logs (subject, topic, style, created_at) VALUES (?, ?, ?, ?)",
        (subject, topic[:80], style, datetime.now().isoformat()),
    )
    conn.commit()
    conn.close()


def reset_progress() -> Dict[str, Any]:
    conn = get_conn()
    conn.execute(
        """
        UPDATE progress SET
            xp=0, streak=1, last_study_date=?, speaking_turns=0,
            lessons_learned=0, quizzes_finished=0, perfect_quizzes=0
        WHERE id=1
        """,
        (date.today().isoformat(),),
    )
    conn.execute("DELETE FROM chat_messages")
    conn.execute("DELETE FROM saved_words")
    conn.execute("DELETE FROM lesson_logs")
    conn.commit()
    conn.close()
    return get_progress()
