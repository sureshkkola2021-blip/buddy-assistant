// Warm neural voice (Edge TTS via /api/tts) with seamless browser TTS fallback
let currentAudio = null;
let currentObjectUrl = null;
let activePlayToken = 0;

export function pickEnglishVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const rules = [
    (v) => /Google US English|Google UK English Female|Samantha|Aria|Jenny|Natural/i.test(v.name) && /^en/i.test(v.lang),
    (v) => /^en-US/i.test(v.lang),
    (v) => /^en-GB/i.test(v.lang),
    (v) => /^en/i.test(v.lang),
  ];
  for (const r of rules) {
    const found = voices.find(r);
    if (found) return found;
  }
  return null;
}

function speakWithBrowserFallback(clean, rate, token, onStart, onEnd) {
  if (token !== activePlayToken) return;
  if (!("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = "en-US";
  utter.rate = Number(rate) || 0.95;
  utter.pitch = 1.03;
  const voice = pickEnglishVoice();
  if (voice) utter.voice = voice;
  utter.onstart = () => {
    if (token === activePlayToken) onStart?.();
  };
  utter.onend = () => {
    if (token === activePlayToken) onEnd?.();
  };
  utter.onerror = () => {
    if (token === activePlayToken) onEnd?.();
  };
  try {
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export async function speakOutLoud(text, rate = 0.95, { onStart, onEnd, voice } = {}) {
  stopOutLoud();
  const token = ++activePlayToken;
  const clean = String(text || "").replace(/\*\*/g, "").replace(/\*/g, "").replace(/[#_>`]/g, "").trim();
  if (!clean) {
    onEnd?.();
    return;
  }

  // If user explicitly chose browser default voice, skip network call
  if (voice === "browser") {
    speakWithBrowserFallback(clean, rate, token, onStart, onEnd);
    return;
  }

  try {
    const resp = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: clean,
        voice: voice || "en-US-AriaNeural",
        speed: Number(rate) || 0.95,
      }),
    });
    if (!resp.ok || token !== activePlayToken) {
      throw new Error("TTS fallback");
    }
    const blob = await resp.blob();
    if (token !== activePlayToken) return;

    const url = URL.createObjectURL(blob);
    currentObjectUrl = url;
    const audio = new Audio(url);
    currentAudio = audio;

    audio.onplay = () => {
      if (token === activePlayToken) onStart?.();
    };
    const finish = () => {
      if (currentAudio === audio) currentAudio = null;
      if (currentObjectUrl === url) {
        URL.revokeObjectURL(url);
        currentObjectUrl = null;
      }
      if (token === activePlayToken) onEnd?.();
    };
    audio.onended = finish;
    audio.onerror = () => {
      finish();
    };

    await audio.play();
  } catch {
    if (token === activePlayToken) {
      speakWithBrowserFallback(clean, rate, token, onStart, onEnd);
    }
  }
}

export function stopOutLoud() {
  activePlayToken += 1;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {}
    currentAudio = null;
  }
  if (currentObjectUrl) {
    try { URL.revokeObjectURL(currentObjectUrl); } catch {}
    currentObjectUrl = null;
  }
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}

export function getRecognitionCtor() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}
