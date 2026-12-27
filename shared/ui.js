// Small helpers shared by both websites.
export const $ = id => document.getElementById(id);

export function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Newest first, using Firestore timestamps.
export const newest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function time12(t = "") {
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// Next garbage truck visit, worked out in Nepal time.
export function nextPickup(days = [], time = "", now = new Date()) {
  const nepal = new Date(now.getTime() + (5 * 60 + 45) * 60000);
  const today = nepal.getUTCDay();
  const minutes = nepal.getUTCHours() * 60 + nepal.getUTCMinutes();
  const [h, m] = time.split(":").map(Number);
  for (let i = 0; i <= 7; i++) {
    const day = (today + i) % 7;
    if (!days.includes(day) || (i === 0 && h * 60 + m < minutes)) continue;
    const when = i === 0 ? "Today" : i === 1 ? "Tomorrow" : DAYS[day];
    return `${when}, ${time12(time)}`;
  }
  return "Not scheduled";
}
