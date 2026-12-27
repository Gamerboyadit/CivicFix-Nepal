// Floating help chat. Uses Gemini if configured, otherwise a built-in question list.
import { db, firebaseConfig } from "./firebase.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { RECAPTCHA_SITE_KEY, AI_MODEL, AI_SDK } from "./ai-config.js";
import { DAYS, time12, nextPickup } from "./ui.js";
import { TEAM, OFFICE, EMERGENCY } from "./contact.js";

const box = document.createElement("div");
box.id = "assistant";
box.innerHTML = `
  <div id="chatWindow" hidden>
    <div class="chat-head"><b>Sahayak / सहायक</b><button type="button" id="chatClose" aria-label="Close chat">×</button></div>
    <div id="chatLog" aria-live="polite"></div>
    <div id="chatOptions"></div>
    <form id="chatForm"><input id="chatInput" maxlength="300" placeholder="Sodhnus... (ward 8 ma gadi kahile?)" aria-label="Your question"><button>Send</button></form>
  </div>
  <button type="button" id="chatOpen">Help / सहायता</button>`;
document.body.appendChild(box);
const el = id => box.querySelector("#" + id);

function say(text, who = "bot") {
  const p = document.createElement("p");
  p.className = who;
  p.textContent = text;
  el("chatLog").appendChild(p);
  el("chatLog").scrollTop = el("chatLog").scrollHeight;
  return p;
}

el("chatOpen").onclick = () => {
  el("chatWindow").hidden = false;
  if (!el("chatLog").children.length) say("Namaste! Gunaso, janma darta, fohor gadi wa ghumne thau bare sodhnus.");
  el("chatInput").focus();
};
// ---------- Quick options ----------
// Builds a reply with clickable phone, email and page links.
function card(rows) {
  const p = say("");
  for (const [text, href] of rows) {
    const line = document.createElement(href ? "a" : "span");
    line.textContent = text;
    if (href) line.href = href;
    if (href?.startsWith("https://")) { line.target = "_blank"; line.rel = "noopener"; }
    p.appendChild(line);
    p.appendChild(document.createTextNode("\n"));
  }
  el("chatLog").scrollTop = el("chatLog").scrollHeight;
}
const tel = n => "tel:" + n.replace(/[^0-9+]/g, "");
const goTo = (tab, text) => { location.hash = tab; say(text); };

function contact() {
  const rows = [];
  if (Object.values(TEAM).some(Boolean)) {
    rows.push(["CivicFix team"]);
    if (TEAM.name) rows.push([TEAM.name]);
    if (TEAM.address) rows.push([TEAM.address]);
    if (TEAM.phone) rows.push([TEAM.phone, tel(TEAM.phone)]);
    if (TEAM.email) rows.push([TEAM.email, "mailto:" + TEAM.email]);
    rows.push([""]);
  }
  rows.push([OFFICE.name], [OFFICE.address], ...OFFICE.phones.map(n => [n, tel(n)]), [OFFICE.email, "mailto:" + OFFICE.email]);
  rows.push(["Open in map", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(OFFICE.name)]);
  rows.push(["CivicFix is a student prototype, not part of this office."]);
  card(rows);
}

const options = {
  "Contact & address": contact,
  "Emergency numbers": () => card(EMERGENCY.map(([name, n]) => [`${name}: ${n}`, tel(n)])),
  "Send a complaint": () => goTo("complaint", "Log in garnus, category ra ward chhannus, map ma thau rakhera submit garnus."),
  "Complaint status": () => goTo("complaint", "'My complaints' ma status ra office ko reply dekhinchha."),
  "Delete a complaint": () => goTo("complaint", "'My complaints' ma Delete thichnus. Pending complaint matra delete huncha."),
  "Vital registration": () => goTo("vital", "Form bharera Send application thichnus. Yo demo ho; official: public.donidcr.gov.np ra ward office."),
  "Garbage truck": () => goTo("waste", "Ward number wa tole lekhera khojnus."),
  "Tourist places": () => goTo("tourism", "Butwal wari pari ka thauharu yaha chhan."),
  "Login problem": () => say("Email ra kamtima 6 akshar ko password rakhnus. Naya bhaye 'Create account', purano bhaye 'Log in' thichnus.")
};
for (const [label, run] of Object.entries(options)) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.onclick = () => { say(label, "me"); run(); };
  el("chatOptions").appendChild(b);
}

el("chatClose").onclick = () => el("chatWindow").hidden = true;

async function loadSchedule() {
  try { return (await getDocs(collection(db, "wasteSchedule"))).docs.map(d => d.data()); }
  catch { return null; }
}
const line = s => `Ward ${s.ward}, ${s.area}: ${(s.days || []).map(d => DAYS[d]).join(", ")} at ${time12(s.time)} (next: ${nextPickup(s.days, s.time)})`;

// ---------- Built-in answers ----------
async function basicAnswer(question) {
  const q = question.toLowerCase();
  const has = (...words) => words.some(w => q.includes(w));
  if (has("fohor", "garbage truck", "gadi", "waste", "फोहोर", "गाडी")) {
    const schedule = await loadSchedule();
    if (!schedule) return "Schedule load bhayena. Ek chhin pachi feri try garnus.";
    const ward = q.match(/\d+/)?.[0];
    const found = schedule.filter(s => !ward || String(s.ward) === ward).slice(0, 5);
    return found.length ? found.map(line).join("\n") : "Yo ward ko schedule ajhai thapiyeko chhaina.";
  }
  if (has("janma", "birth", "mrityu", "death", "bibaha", "vivah", "marriage", "divorce", "basai", "migration", "darta", "registration", "दर्ता"))
    return "Vital registration tab ma application pathauna saknuhunchha. Yo prototype ho, official hoina. Official: public.donidcr.gov.np ra afno ward office. Ghatana bhayeko 35 din bhitra darta garnus.";
  if (has("gunaso", "complain", "report", "road", "sadak", "batti", "pani", "water", "dhal", "गुनासो"))
    return "Complaints tab ma login garnus, category ra ward chhannus, map ma thau rakhera submit garnus. Status 'My complaints' ma dekhinchha.";
  if (has("ghumna", "ghumne", "tour", "visit", "lumbini", "park", "घुम्न"))
    return "Tourist places tab ma Lumbini, Manimukunda Sen Park, Jitgadhi, Siddha Baba, Tansen ra Rani Mahal chhan.";
  if (has("login", "account", "password"))
    return "Mathi 'Your account' ma email ra password halera 'Create account' wa 'Log in' thichnus.";
  return "Malai tyo thaha bhayena. Gunaso, vital darta, fohor gadi wa ghumne thau bare sodhnus.";
}

// ---------- Gemini (optional) ----------
let modelPromise = null;
async function getModel() {
  const base = `https://www.gstatic.com/firebasejs/${AI_SDK}`;
  const [{ initializeApp }, { initializeAppCheck, ReCaptchaEnterpriseProvider }, { getAI, getGenerativeModel, GoogleAIBackend }] =
    await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-app-check.js`), import(`${base}/firebase-ai.js`)]);
  // Separate app instance, so the rest of the site is not affected.
  const app = initializeApp(firebaseConfig, "assistant");
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  return getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
    model: AI_MODEL,
    systemInstruction: "You are the help assistant of CivicFix Nepal, a student prototype. Reply briefly in the user's language (Nepali, romanized Nepali or English). The site has tabs for Complaints, Vital registration, Garbage truck and Tourist places. It is not an official government service; official vital registration is public.donidcr.gov.np and the ward office, within 35 days. Use only the schedule given to you for truck times, and say so if it is missing. Never ask for citizenship numbers or passwords."
  });
}
async function aiAnswer(question) {
  modelPromise ||= getModel();
  const schedule = await loadSchedule();
  const data = schedule?.length ? schedule.map(line).join("\n") : "No schedule available.";
  const result = await (await modelPromise).generateContent(`Garbage truck schedule:\n${data}\n\nQuestion: ${question}`);
  return result.response.text();
}

el("chatForm").onsubmit = async e => {
  e.preventDefault();
  const question = el("chatInput").value.trim();
  if (!question) return;
  say(question, "me");
  el("chatInput").value = "";
  const reply = say("...");
  try {
    if (!RECAPTCHA_SITE_KEY) throw new Error("AI not configured");
    reply.textContent = await aiAnswer(question);
  } catch {
    reply.textContent = await basicAnswer(question);
  }
  el("chatLog").scrollTop = el("chatLog").scrollHeight;
};
