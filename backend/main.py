"""FastAPI backend server for Buddy — AI Study & English Fluency Assistant."""
import os
import sys
from typing import Any, Dict, List, Optional

# Ensure sibling modules resolve whether launched as `main:app` or `backend.main:app`
_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from collections import OrderedDict
import edge_tts
import re

_TTS_CACHE: "OrderedDict[tuple, bytes]" = OrderedDict()
_TTS_CACHE_MAX = 64

import ai_service
import db
from curriculum import FIX_SENTENCES, QUIZZES, ROLEPLAYS, WORD_BANK

db.init_db()

app = FastAPI(title="Buddy AI Study Assistant API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Pydantic Models ----------
class PinRequest(BaseModel):
    pin: str


class SettingsUpdate(BaseModel):
    childName: Optional[str] = None
    childAge: Optional[int] = None
    grade: Optional[str] = None
    assistantName: Optional[str] = None
    helperLang: Optional[str] = None
    voiceSpeed: Optional[float] = None
    voiceName: Optional[str] = None
    studentInterests: Optional[str] = None
    autoSpeak: Optional[bool] = None
    theme: Optional[str] = None
    activeRoleplayId: Optional[str] = None
    newPin: Optional[str] = None


class AISettingsUpdate(BaseModel):
    pin: str
    provider: str = "gemini"
    apiKey: str = ""
    model: str = "gemini-3.5-flash-lite"
    baseUrl: str = "https://api.openai.com/v1"


class SpeakRequest(BaseModel):
    roleplayId: str = "daily-chat"
    message: str


class ExplainRequest(BaseModel):
    subject: str = "Science"
    style: str = "super-simple"
    topic: str = ""
    imageBase64: Optional[str] = None
    imageMime: str = "image/jpeg"


class ExplainFollowupRequest(BaseModel):
    subject: str = "Science"
    lessonTitle: str = ""
    lessonContext: str = ""
    question: str
    imageBase64: Optional[str] = None
    imageMime: str = "image/jpeg"


class QuizGenerateRequest(BaseModel):
    category: str = "speaking"


class QuizCompleteRequest(BaseModel):
    score: int
    total: int


class WordSaveRequest(BaseModel):
    word: str
    pronunciation: str = ""
    part: str = ""
    meaning: str
    example: str = ""
    tip: str = ""


class XpEventRequest(BaseModel):
    points: int
    reason: str = ""


class TtsRequest(BaseModel):
    text: str
    voice: Optional[str] = None
    speed: float = 0.95


ALLOWED_VOICES = {
    "en-US-AriaNeural",
    "en-IN-NeerjaNeural",
    "en-IN-PrabhatNeural",
    "en-US-AndrewMultilingualNeural",
    "en-GB-SoniaNeural",
}


# ---------- Helper ----------
def get_roleplay(rp_id: str) -> Dict[str, Any]:
    for r in ROLEPLAYS:
        if r["id"] == rp_id:
            return r
    return ROLEPLAYS[0]


# ---------- API Routes ----------
@app.get("/api/health")
def health():
    ai = ai_service.get_ai_status()
    return {"ok": True, "aiConfigured": ai["configured"], "provider": ai["provider"], "model": ai["model"]}


@app.get("/api/bootstrap")
def bootstrap():
    settings = db.get_settings()
    rp_id = settings["activeRoleplayId"]
    messages = db.get_chat_messages(rp_id)
    if not messages:
        rp = get_roleplay(rp_id)
        db.add_chat_message(rp_id, "assistant", rp["starter"])
        messages = db.get_chat_messages(rp_id)
    return {
        "settings": settings,
        "aiStatus": ai_service.get_ai_status(),
        "progress": db.get_progress(),
        "curriculum": {
            "roleplays": ROLEPLAYS,
            "wordBank": WORD_BANK,
            "quizzes": QUIZZES,
            "fixSentences": FIX_SENTENCES,
        },
        "chat": {"roleplayId": rp_id, "messages": messages},
    }


@app.post("/api/parent/verify-pin")
def verify_pin(req: PinRequest):
    return {"valid": db.verify_pin(req.pin)}


@app.put("/api/settings")
def update_settings(req: SettingsUpdate):
    updated = db.update_settings(req.model_dump(exclude_none=True))
    return {"settings": updated}


@app.put("/api/parent/ai-config")
def update_ai_config(req: AISettingsUpdate):
    if not db.verify_pin(req.pin):
        raise HTTPException(status_code=403, detail="Invalid Parent PIN")
    status = ai_service.save_ai_env(req.provider, req.apiKey, req.model, req.baseUrl)
    return {"aiStatus": status}


@app.post("/api/parent/test-ai")
async def test_ai(req: AISettingsUpdate):
    if not db.verify_pin(req.pin):
        raise HTTPException(status_code=403, detail="Invalid Parent PIN")
    if req.apiKey.strip():
        ai_service.save_ai_env(req.provider, req.apiKey, req.model, req.baseUrl)
    try:
        out = await ai_service.call_llm("Reply with just the word READY.", "Ping", test_only=True)
        return {"ok": True, "reply": out[:30], "aiStatus": ai_service.get_ai_status()}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/chat/{roleplay_id}")
def get_chat(roleplay_id: str):
    db.update_settings({"activeRoleplayId": roleplay_id})
    messages = db.get_chat_messages(roleplay_id)
    if not messages:
        rp = get_roleplay(roleplay_id)
        db.add_chat_message(roleplay_id, "assistant", rp["starter"])
        messages = db.get_chat_messages(roleplay_id)
    return {"roleplayId": roleplay_id, "messages": messages}


@app.post("/api/chat/{roleplay_id}/reset")
def reset_chat(roleplay_id: str):
    db.clear_chat(roleplay_id)
    rp = get_roleplay(roleplay_id)
    db.add_chat_message(roleplay_id, "assistant", rp["starter"])
    db.update_settings({"activeRoleplayId": roleplay_id})
    return {"roleplayId": roleplay_id, "messages": db.get_chat_messages(roleplay_id)}


@app.post("/api/speak")
async def speak_turn(req: SpeakRequest):
    clean = req.message.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    rp = get_roleplay(req.roleplayId)
    settings = db.get_settings()

    # Automatically learn & remember the student's name if he introduces himself!
    detected_name = ai_service.extract_student_name(clean)
    if detected_name and detected_name.lower() != (settings.get("childName") or "").strip().lower():
        settings = db.update_settings({"childName": detected_name})

    history = db.get_chat_messages(req.roleplayId)
    db.add_chat_message(req.roleplayId, "user", clean)

    status = ai_service.get_ai_status()
    mode = "live"
    if status["configured"]:
        system = f"""{ai_service.build_safety_profile(settings)}
You are practicing spoken English with him in the scenario: "{rp['title']}" ({rp['promptHint']}).
Your goals:
1. Reply warmly and naturally in 2-3 short spoken-friendly sentences, ending with ONE engaging follow-up question so he keeps talking.
2. Directly answer the student's LATEST message specifically! Do NOT repeat your previous answer unless he asks you to repeat it.
3. Gently check his last message for English grammar, word choice, or naturalness. Always be kind and encouraging.
Respond ONLY with valid JSON:
{{
  "reply": "Your friendly spoken reply + 1 follow-up question",
  "better_way": "A more natural or grammatically correct version of his sentence (or empty string if already great)",
  "tip": "One short encouraging tip (1 sentence, optional)",
  "useful_phrase": "One useful English phrase or word he can try next (optional)"
}}"""
        try:
            raw = await ai_service.call_llm(system, clean, history=history, expect_json=True, max_tokens=360)
            parsed = ai_service.extract_json(raw)
            result = parsed if isinstance(parsed, dict) and parsed.get("reply") else {
                "reply": raw, "better_way": "", "tip": "", "useful_phrase": ""
            }
        except Exception as e:
            mode = "error"
            result = {
                "reply": f"Oops, I had trouble reaching the AI right now ({e}). Let's keep practicing—can you tell me a little more?",
                "better_way": "",
                "tip": "Ask a parent to check the AI key/model inside Parent Settings.",
                "useful_phrase": "",
            }
    else:
        mode = "demo"
        result = ai_service.offline_speak_reply(clean, rp, settings)

    coach = {
        "better_way": result.get("better_way", ""),
        "tip": result.get("tip", ""),
        "useful_phrase": result.get("useful_phrase", ""),
    }
    db.add_chat_message(req.roleplayId, "assistant", result["reply"], coach=coach)
    progress = db.add_xp(10, speaking=1)
    return {
        "mode": mode,
        "reply": result["reply"],
        "coach": coach,
        "settings": settings,
        "messages": db.get_chat_messages(req.roleplayId),
        "progress": progress,
    }


@app.post("/api/explain")
async def explain_lesson(req: ExplainRequest):
    topic = req.topic.strip()
    if not topic and not req.imageBase64:
        raise HTTPException(status_code=400, detail="Please enter a topic or upload a textbook photo.")

    settings = db.get_settings()
    style_desc = {
        "super-simple": "Talk warmly like a best friend chatting in person! Use easy everyday words, short lively paragraphs, and invite him to think along (e.g., 'Guess what happens next?').",
        "simpler": "Explain this EVEN MORE simply than before, like two friends talking over snacks—very short sentences, everyday words, zero tricky jargon.",
        "step-by-step": "Walk through it step-by-step like a friendly coach sitting beside him (Step 1, Step 2, Step 3...), cheering him on as you go.",
        "story": "Explain the whole concept as a fun short story or analogy (sports, cricket, pizza, games, or superheroes) told excitedly by a friend.",
        "dialogue": "Write the 'simple' field as a warm, super-friendly, lively back-and-forth chat between **Buddy:** and the **Student:** (use his real name if known!). Add gentle humor, curiosity, high-fives, and natural everyday talk so it truly feels like two close friends figuring it out together!",
        "grill": "Act as a super-friendly, encouraging quiz partner! Write a super short 2-line fun intro, then start a playful back-and-forth grill session in 'simple' showing 1 warm hint-packed challenge question, and put the first real quiz question in 'check_question'. Sound upbeat and supportive—never scary or strict!",
        "exam-notes": "Give crisp, memorable bullet-point revision notes with a friendly pep talk at the end.",
    }.get(req.style, "Talk warmly and interactively like a close friend explaining clearly.")

    status = ai_service.get_ai_status()
    if status["configured"]:
        helper = settings.get("helperLang", "None")
        helper_rule = (
            f'Include a short, helpful 1-2 sentence summary in {helper} inside "helper_note".'
            if helper and helper != "None"
            else 'Leave "helper_note" as an empty string "".'
        )
        system = f"""{ai_service.build_safety_profile(settings)}
You are explaining a {req.subject} school lesson clearly for a {settings.get('childAge', 12)}-year-old ({settings.get('grade', 'Grade 7')}).
If a textbook photo is attached: read every heading, bold term, diagram label, and exact question carefully before answering, and explain exactly what the page teaches!
Style rule: {style_desc}
{helper_rule}
Respond ONLY with valid JSON:
{{
  "title": "Short friendly lesson title",
  "simple": "Clear, understandable explanation (use **bold** for key ideas and \\n for neat paragraphs/steps)",
  "example": "One memorable real-life example or analogy",
  "keywords": ["Term — short easy meaning", "Term — short easy meaning"],
  "helper_note": "",
  "check_question": "One fun question to check if he understood",
  "video_queries": ["2-3 specific YouTube search queries for kid-friendly visual video lessons on this exact topic and grade"],
  "web_queries": ["2 short web search queries to read more simple explanations for this exact lesson"]
}}"""
        prompt = (
            f"Carefully read this textbook/homework photo (all text, diagrams, headings, and questions) and explain it clearly and accurately. "
            f"{('Student specifically asks: ' + topic) if topic else ''}"
            if req.imageBase64
            else f"Please explain this {req.subject} topic/lesson clearly:\n\n{topic}"
        )
        try:
            raw = await ai_service.call_llm(
                system,
                prompt,
                image_base64=req.imageBase64,
                image_mime=req.imageMime,
                expect_json=True,
                max_tokens=850,
            )
            parsed = ai_service.extract_json(raw)
            lesson = parsed if isinstance(parsed, dict) and parsed.get("simple") else {
                "title": f"{req.subject} Explanation",
                "simple": raw,
                "example": "",
                "keywords": [],
                "helper_note": "",
                "check_question": "",
                "video_queries": [],
                "web_queries": [],
            }
        except Exception as e:
            lesson = {
                "title": "Couldn't reach AI",
                "simple": f"Sorry, something went wrong ({e}). Please check the internet or ask a parent to verify the API key.",
                "example": "",
                "keywords": [],
                "helper_note": "",
                "check_question": "",
                "video_queries": [],
                "web_queries": [],
            }
    else:
        lesson = dict(ai_service.offline_explain_lesson(topic or "photo"))

    # Guarantee helpful YouTube & web learning links even if AI omits them
    grade_str = settings.get("grade", "Grade 7")
    base_title = (lesson.get("title") or topic or req.subject).replace("Demo Preview:", "").strip()
    raw_videos = lesson.get("video_queries") if isinstance(lesson.get("video_queries"), list) else []
    if not raw_videos:
        raw_videos = [
            f"{base_title} explained simply for kids {grade_str}",
            f"{base_title} animation {req.subject}",
        ]
    raw_webs = lesson.get("web_queries") if isinstance(lesson.get("web_queries"), list) else []
    if not raw_webs:
        raw_webs = [f"{base_title} simple explanation {grade_str}"]

    from urllib.parse import quote_plus
    lesson["video_links"] = [
        {"label": q, "url": f"https://www.youtube.com/results?search_query={quote_plus(q)}"}
        for q in raw_videos[:3]
        if isinstance(q, str) and q.strip()
    ]
    lesson["web_links"] = [
        {"label": f"Search Web: {q}", "url": f"https://www.google.com/search?q={quote_plus(q + ' for kids')}&safe=active"}
        for q in raw_webs[:2]
        if isinstance(q, str) and q.strip()
    ]
    lesson["web_links"].append({
        "label": f"Khan Academy: {base_title[:36]}",
        "url": f"https://www.khanacademy.org/search?page_search_query={quote_plus(base_title)}",
    })

    db.log_lesson(req.subject, lesson.get("title") or topic or "Textbook Photo", req.style)
    progress = db.add_xp(15, lessons=1)
    return {"lesson": lesson, "progress": progress}


@app.post("/api/explain/followup")
async def explain_followup(req: ExplainFollowupRequest):
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Please enter a follow-up question.")
    settings = db.get_settings()
    status = ai_service.get_ai_status()
    if status["configured"]:
        system = (
            f"{ai_service.build_safety_profile(settings)} "
            f"You are having a lively, interactive two-person study discussion with him about a {req.subject} lesson/textbook page. "
            f"Do NOT give a dry textbook lecture or robotic answer! Speak warmly like two close friends hanging out and studying together (use his real name naturally if known, cheer him on with phrases like 'Ooh, great catch!' or 'You're so close!'). "
            f"If he is answering a quiz/grill question, celebrate if he's right (or give a gentle, playful hint if he needs another try) and ask the NEXT fun question! "
            f"Otherwise, directly answer his LATEST question in 2-4 warm, conversational sentences (or neat steps if solving a problem), and end with ONE playful curiosity or check-in question. "
            f"Never repeat the whole previous lesson summary."
        )
        prompt = (
            f"Lesson title: {req.lessonTitle}\n"
            f"Previous explanation summary: {req.lessonContext[:600]}\n\n"
            f"Student's NEW question: {question}"
        )
        try:
            answer = await ai_service.call_llm(
                system,
                prompt,
                image_base64=req.imageBase64,
                image_mime=req.imageMime,
                expect_json=False,
                max_tokens=450,
            )
        except Exception as e:
            answer = f"Sorry, I had trouble reaching the AI right now ({e}). Please try asking again!"
    else:
        name = (settings.get("childName") or "").strip()
        hi = f" {name}" if name else ""
        answer = (
            f"Great question{hi}! Right now the server is in **Demo Mode** because `GEMINI_API_KEY` isn't set permanently on Render. "
            f"Add `GEMINI_API_KEY` inside **Render Dashboard → Environment** and I'll answer every single question about your textbook page instantly!"
        )
    progress = db.add_xp(5)
    return {"answer": answer, "progress": progress}


@app.post("/api/quiz/generate")
async def generate_quiz(req: QuizGenerateRequest):
    status = ai_service.get_ai_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail="AI key not configured yet. Ask a parent to set it up in Parent Settings!")
    settings = db.get_settings()
    system = (
        f"{ai_service.build_safety_profile(settings)} Create 5 fun educational multiple-choice English questions "
        'for a 12-year-old. Respond ONLY with a valid JSON array of objects with keys: "q", "options" (4 strings), '
        '"answer" (0-3 integer), "explain" (short friendly tip).'
    )
    try:
        raw = await ai_service.call_llm(
            system,
            f"Generate 5 brand-new {req.category} questions to help a 12-year-old speak English fluently.",
            expect_json=True,
        )
        parsed = ai_service.extract_json(raw)
        if not isinstance(parsed, list) or len(parsed) < 3:
            raise RuntimeError("Unexpected quiz format")
        return {"questions": parsed}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/quiz/complete")
def quiz_complete(req: QuizCompleteRequest):
    perfect = 1 if req.total > 0 and req.score == req.total else 0
    progress = db.add_xp(20 + max(0, req.score) * 5, quizzes=1, perfect=perfect)
    return {"progress": progress}


@app.post("/api/xp")
def award_xp(req: XpEventRequest):
    points = max(1, min(50, req.points))
    progress = db.add_xp(points)
    return {"progress": progress}


@app.post("/api/words")
def save_word(req: WordSaveRequest):
    db.save_word(req.model_dump())
    progress = db.add_xp(5)
    return {"progress": progress}


@app.delete("/api/words/{word}")
def remove_word(word: str):
    return {"progress": db.delete_word(word)}


@app.post("/api/tts")
async def synthesize_speech(req: TtsRequest):
    clean = re.sub(r"[*_`#>]+", "", req.text or "").strip()
    clean = re.sub(r"\s+", " ", clean)
    if not clean:
        raise HTTPException(status_code=400, detail="Text is empty")
    clean = clean[:1200]
    voice = req.voice or db.get_settings().get("voiceName", "en-US-AriaNeural")
    if voice not in ALLOWED_VOICES:
        voice = "en-US-AriaNeural"
    pct = int(round((float(req.speed or 0.95) - 1.0) * 100))
    pct = max(-35, min(25, pct))
    rate_str = f"{pct:+d}%"
    cache_key = (clean, voice, rate_str)
    if cache_key in _TTS_CACHE:
        _TTS_CACHE.move_to_end(cache_key)
        return Response(
            content=_TTS_CACHE[cache_key],
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=3600"},
        )
    try:
        comm = edge_tts.Communicate(clean, voice=voice, rate=rate_str)
        audio = bytearray()
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
        if not audio:
            raise RuntimeError("No audio bytes generated")
        data = bytes(audio)
        _TTS_CACHE[cache_key] = data
        if len(_TTS_CACHE) > _TTS_CACHE_MAX:
            _TTS_CACHE.popitem(last=False)
        return Response(
            content=data,
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=3600"},
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Neural voice unavailable: {e}")


@app.post("/api/parent/reset-progress")
def parent_reset(req: PinRequest):
    if not db.verify_pin(req.pin):
        raise HTTPException(status_code=403, detail="Invalid Parent PIN")
    return {"progress": db.reset_progress()}


# ---------- Serve Built Frontend SPA ----------
DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist"))
if os.path.isdir(DIST_DIR):
    assets_dir = os.path.join(DIST_DIR, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = os.path.join(DIST_DIR, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(DIST_DIR, "index.html"))
