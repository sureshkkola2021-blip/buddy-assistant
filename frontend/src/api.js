// Clean API helper communicating with our FastAPI backend
async function req(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  bootstrap: () => req("/api/bootstrap"),
  updateSettings: (payload) => req("/api/settings", { method: "PUT", body: JSON.stringify(payload) }),
  verifyPin: (pin) => req("/api/parent/verify-pin", { method: "POST", body: JSON.stringify({ pin }) }),
  saveAiConfig: (payload) => req("/api/parent/ai-config", { method: "PUT", body: JSON.stringify(payload) }),
  testAi: (payload) => req("/api/parent/test-ai", { method: "POST", body: JSON.stringify(payload) }),
  resetProgress: (pin) => req("/api/parent/reset-progress", { method: "POST", body: JSON.stringify({ pin }) }),
  getChat: (roleplayId) => req(`/api/chat/${encodeURIComponent(roleplayId)}`),
  resetChat: (roleplayId) => req(`/api/chat/${encodeURIComponent(roleplayId)}/reset`, { method: "POST" }),
  speak: (roleplayId, message) => req("/api/speak", { method: "POST", body: JSON.stringify({ roleplayId, message }) }),
  explain: (payload) => req("/api/explain", { method: "POST", body: JSON.stringify(payload) }),
  explainFollowup: (payload) => req("/api/explain/followup", { method: "POST", body: JSON.stringify(payload) }),
  generateQuiz: (category) => req("/api/quiz/generate", { method: "POST", body: JSON.stringify({ category }) }),
  completeQuiz: (score, total) => req("/api/quiz/complete", { method: "POST", body: JSON.stringify({ score, total }) }),
  awardXp: (points, reason = "") => req("/api/xp", { method: "POST", body: JSON.stringify({ points, reason }) }),
  saveWord: (wordObj) => req("/api/words", { method: "POST", body: JSON.stringify(wordObj) }),
  deleteWord: (word) => req(`/api/words/${encodeURIComponent(word)}`, { method: "DELETE" }),
};
