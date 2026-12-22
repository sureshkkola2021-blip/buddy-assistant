// Web Speech API helper (Android Chrome & modern browsers)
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

export function speakOutLoud(text, rate = 0.95, { onStart, onEnd } = {}) {
  if (!("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  stopOutLoud();
  const clean = String(text || "").replace(/\*\*/g, "").replace(/\*/g, "").replace(/[#_>`]/g, "").trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = "en-US";
  utter.rate = Number(rate) || 0.95;
  utter.pitch = 1.03;
  const voice = pickEnglishVoice();
  if (voice) utter.voice = voice;
  utter.onstart = () => onStart?.();
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  try {
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export function stopOutLoud() {
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}

export function getRecognitionCtor() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}
