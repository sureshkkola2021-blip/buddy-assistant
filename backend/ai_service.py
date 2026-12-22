"""Secure server-side AI service (Gemini & OpenAI-compatible) with child safety & demo fallback."""
import json
import os
import random
import re
from typing import Any, Dict, List, Optional

import httpx
from dotenv import load_dotenv

from curriculum import OFFLINE_LESSONS

ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(ENV_PATH)


def get_ai_status() -> Dict[str, Any]:
    load_dotenv(ENV_PATH, override=True)
    provider = os.environ.get("AI_PROVIDER", "gemini").strip().lower()
    if provider == "openai":
        key = os.environ.get("OPENAI_API_KEY", "").strip()
        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini").strip()
    else:
        provider = "gemini"
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    return {
        "provider": provider,
        "model": model,
        "configured": bool(key),
        "baseUrl": os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").strip(),
    }


def save_ai_env(provider: str, api_key: str, model: str, base_url: str = "") -> Dict[str, Any]:
    """Update backend/.env safely so API keys stay on the server, never in the browser."""
    existing: Dict[str, str] = {}
    if os.path.exists(ENV_PATH):
        with open(ENV_PATH, "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if s and not s.startswith("#") and "=" in s:
                    k, v = s.split("=", 1)
                    existing[k.strip()] = v.strip()

    p = "openai" if provider == "openai" else "gemini"
    existing["AI_PROVIDER"] = p
    if p == "gemini":
        if api_key.strip():
            existing["GEMINI_API_KEY"] = api_key.strip()
        existing["GEMINI_MODEL"] = (model or "gemini-3.5-flash-lite").strip()
    else:
        if api_key.strip():
            existing["OPENAI_API_KEY"] = api_key.strip()
        existing["OPENAI_MODEL"] = (model or "gpt-4o-mini").strip()
        if base_url.strip():
            existing["OPENAI_BASE_URL"] = base_url.strip()

    lines = [f"{k}={v}" for k, v in existing.items()]
    with open(ENV_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    load_dotenv(ENV_PATH, override=True)
    return get_ai_status()


def build_safety_profile(settings: Dict[str, Any]) -> str:
    name = f"named {settings['childName']}" if settings.get("childName") else "a curious student"
    age = settings.get("childAge", 12)
    grade = settings.get("grade", "Grade 7")
    bot = settings.get("assistantName", "Buddy") or "Buddy"
    helper = settings.get("helperLang", "None")
    lang_note = (
        f"If helpful for a tricky concept, include a short, friendly hint in {helper}."
        if helper and helper != "None"
        else "Use clear, simple English only."
    )
    return (
        f"You are {bot}, a warm, encouraging, child-safe AI personal tutor for {name}, "
        f"who is {age} years old ({grade}). Always keep topics strictly safe, respectful, "
        f"positive, and age-appropriate. Never generate adult, scary, or harmful content. {lang_note}"
    )


def extract_json(raw: str) -> Any:
    text = (raw or "").strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, re.IGNORECASE)
    candidate = fence.group(1).strip() if fence else text
    try:
        return json.loads(candidate)
    except Exception:
        pass
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        i = candidate.find(open_ch)
        j = candidate.rfind(close_ch)
        if i != -1 and j > i:
            try:
                return json.loads(candidate[i : j + 1])
            except Exception:
                pass
    return None


GEMINI_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-flash-latest",
]


def _is_retryable_gemini_error(status_code: int, message: str) -> bool:
    if status_code in (404, 429, 500, 502, 503, 504):
        return True
    low = (message or "").lower()
    return any(
        tok in low
        for tok in (
            "high demand",
            "overloaded",
            "unavailable",
            "rate limit",
            "quota",
            "not found",
            "no longer available",
            "deprecated",
        )
    )


async def call_llm(
    system: str,
    user_text: str,
    history: Optional[List[Dict[str, Any]]] = None,
    image_base64: Optional[str] = None,
    image_mime: str = "image/jpeg",
    expect_json: bool = False,
    test_only: bool = False,
) -> str:
    status = get_ai_status()
    if not status["configured"]:
        raise RuntimeError("DEMO_MODE")

    provider = status["provider"]
    model = status["model"]

    async with httpx.AsyncClient(timeout=45.0) as client:
        if provider == "gemini":
            api_key = os.environ.get("GEMINI_API_KEY", "").strip()
            contents: List[Dict[str, Any]] = []
            for h in (history or [])[-8:]:
                contents.append({
                    "role": "model" if h["role"] == "assistant" else "user",
                    "parts": [{"text": h["text"]}],
                })
            user_parts: List[Dict[str, Any]] = [{"text": user_text}]
            if image_base64:
                user_parts.append({
                    "inlineData": {"mimeType": image_mime or "image/jpeg", "data": image_base64}
                })
            contents.append({"role": "user", "parts": user_parts})

            gen_cfg: Dict[str, Any] = {
                "temperature": 0.7,
                "maxOutputTokens": 40 if test_only else 1000,
            }
            if expect_json:
                gen_cfg["responseMimeType"] = "application/json"

            payload = {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": contents,
                "generationConfig": gen_cfg,
            }

            candidates: List[str] = []
            for m in [model, *GEMINI_FALLBACK_MODELS]:
                if m and m not in candidates:
                    candidates.append(m)

            last_error = "Gemini request failed"
            for candidate_model in candidates:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate_model}:generateContent"
                resp = await client.post(url, params={"key": api_key}, json=payload)
                if resp.status_code < 400:
                    data = resp.json()
                    parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                    text = "".join(p.get("text", "") for p in parts).strip()
                    if text:
                        return text
                    last_error = f"Empty response from {candidate_model}"
                    continue

                detail = resp.text[:300]
                try:
                    detail = resp.json().get("error", {}).get("message", detail)
                except Exception:
                    pass
                last_error = detail
                if not _is_retryable_gemini_error(resp.status_code, detail):
                    raise RuntimeError(detail)
            raise RuntimeError(last_error)

        # OpenAI-compatible provider
        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        base_url = status["baseUrl"].rstrip("/")
        messages: List[Dict[str, Any]] = [{"role": "system", "content": system}]
        for h in (history or [])[-8:]:
            messages.append({"role": h["role"], "content": h["text"]})
        if image_base64:
            messages.append({
                "role": "user",
                "content": [
                    {"type": "text", "text": user_text},
                    {"type": "image_url", "image_url": {"url": f"data:{image_mime};base64,{image_base64}"}},
                ],
            })
        else:
            messages.append({"role": "user", "content": user_text})

        resp = await client.post(
            f"{base_url}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": model,
                "messages": messages,
                "temperature": 0.7,
                "max_tokens": 40 if test_only else 1000,
            },
        )
        if resp.status_code >= 400:
            raise RuntimeError(resp.text[:300])
        data = resp.json()
        return (data.get("choices", [{}])[0].get("message", {}).get("content") or "").strip()


def offline_speak_reply(user_text: str, roleplay: Dict[str, Any]) -> Dict[str, str]:
    low = user_text.lower()
    better = ""
    tip = ""
    phrase = ""

    rules = [
        (r"\bi am having (\d+) years", lambda m: f"I am {m.group(1)} years old.", "In English, use 'I am ... years old' instead of 'I am having'."),
        (r"\bexplain me\b", lambda m: re.sub(r"(?i)explain me", "explain to me", user_text), "Natural English tip: say 'explain something TO me'!"),
        (r"\b(he|she) go\b", lambda m: re.sub(r"(?i)\b(he|she) go\b", r"\1 goes", user_text), "With 'he' or 'she', add '-es' to 'go' -> 'goes'!"),
        (r"\bdid you finished\b", lambda m: re.sub(r"(?i)did you finished", "did you finish", user_text), "After 'did', use the base verb ('finish', not 'finished')."),
        (r"\bmore better\b", lambda m: re.sub(r"(?i)more better", "much better", user_text), "Say 'much better' or just 'better'—never 'more better'."),
        (r"\binformations\b", lambda m: re.sub(r"(?i)informations", "information", user_text), "'Information' is never plural—drop the 's'!"),
    ]
    for pattern, fixer, note in rules:
        m = re.search(pattern, user_text, re.IGNORECASE)
        if m:
            better = fixer(m)
            tip = note
            break

    if not better and len(user_text.split()) <= 3:
        clean = user_text.rstrip(".!?").lower()
        better = f'Try a full sentence! Example: "Today, I think that {clean}."'
        tip = "Speaking in full sentences builds real fluency super fast!"

    replies = [
        "That's really cool! What made you pick that—or what happened next?",
        "Awesome job expressing yourself in English! Tell me one more detail so we can keep practicing!",
        "Nice! That sounds super interesting. How did you feel about it, and what would you try next?"
    ]
    reply = random.choice(replies)
    if re.search(r"\b(hi|hello|hey)\b", low):
        reply = "Hey there! It's great to talk with you today! How is your day going so far?"
        phrase = 'Try saying: "My day is going pretty well because..."'
    elif roleplay["id"] == "cafe" and re.search(r"pizza|juice|burger|tea|coffee|ice cream|cake|sandwich|water|milk", low):
        reply = "Delicious choice! Would you like that small, medium, or large? Anything to drink with it?"
        phrase = 'Polite phrase: "Could I please have a medium one, thank you?"'
    elif roleplay["id"] == "debate":
        reply = "That's a clever point! Can you give me one more strong reason to convince me?"
        phrase = 'Strong starter: "Another big reason is that..."'
    elif roleplay["id"] == "story":
        reply = "Whoa, plot twist! Suddenly the glowing key floated toward a secret wooden door behind the bookshelf. What do we do next?"
        phrase = 'Story word: "Suddenly," — great for making stories exciting!'
    else:
        phrase = 'Fluency booster: Start your next reply with "Actually, ..." or "In my opinion, ..."!'

    return {"reply": reply, "better_way": better, "tip": tip, "useful_phrase": phrase}


def offline_explain_lesson(topic: str) -> Dict[str, Any]:
    low = (topic or "").lower()
    for key, lesson in OFFLINE_LESSONS.items():
        if key in low or (key == "newton" and re.search(r"motion|inertia|force|law", low)):
            return lesson
    return {
        "title": f"Demo Preview: {(topic or 'Textbook Photo')[:60]}",
        "simple": (
            "Great question! Right now **Demo Mode** is active on the server, so I have full built-in explanations "
            "for **Photosynthesis, Fractions, Newton's Laws, Water Cycle, and English Tenses**.\n\n"
            "To explain **any** textbook lesson or camera photo in seconds, ask a parent to tap **🔒 Parent Settings → AI Setup** "
            "and save a free Google Gemini API key securely on the server!"
        ),
        "example": "Try tapping one of the quick lesson chips (like Photosynthesis or Fractions) to see the full explanation layout!",
        "keywords": [
            "Simple Words — no confusing jargon",
            "Real-Life Examples — easier to remember",
            "Quick Check — confirms you really got it",
        ],
        "helper_note": "",
        "check_question": "Which subject would you like to master first today?",
    }
