// Tabs, vital registration, garbage truck schedule and tourist places.
import { auth, db } from "../shared/firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, query, where, getDocs, serverTimestamp, doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { submitLimited, waitMessage } from "../shared/guard.js";
import { $, esc, newest, DAYS, time12, nextPickup } from "../shared/ui.js";

// ---------- Tabs ----------
const pages = ["complaint", "vital", "waste", "tourism"];
function showTab() {
  const wanted = location.hash.slice(1);
  const current = pages.includes(wanted) ? wanted : "complaint";
  document.querySelectorAll(".page").forEach(p => p.hidden = p.dataset.page !== current);
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("active", a.hash === "#" + current));
  $("account").hidden = current === "waste" || current === "tourism";
  // The map needs a resize after being hidden.
  if (current === "complaint") window.dispatchEvent(new Event("resize"));
}
window.addEventListener("hashchange", showTab);
showTab();

// ---------- Vital registration ----------
let user = null;
onAuthStateChanged(auth, u => { user = u; loadVital(); });

async function loadVital() {
  if (!user) { $("myVital").textContent = "Log in to see your applications."; return; }
  try {
    const snap = await getDocs(query(collection(db, "vitalApplications"), where("userId", "==", user.uid)));
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(newest);
    $("myVital").innerHTML = list.length ? list.map(v => `<article class="report">
      <b>${esc(v.type)} registration</b> · <span class="status">${esc(v.status)}</span>
      <p>${esc(v.person)} · ${esc(v.eventDate)} · Ward ${esc(v.ward)}</p>
      <p class="meta">Application no. ${esc(v.id.slice(0, 6).toUpperCase())}</p>
      ${v.adminNote ? `<p class="reply">Office reply: ${esc(v.adminNote)}</p>` : ""}
      ${v.status === "Pending" ? `<button type="button" class="danger" data-id="${esc(v.id)}">Delete</button>` : ""}
    </article>`).join("") : "No applications yet.";
  } catch (e) { $("myVital").textContent = e.message; }
}

// Delete a pending application (second click confirms).
$("myVital").onclick = async e => {
  const button = e.target.closest("button.danger");
  if (!button) return;
  if (button.textContent !== "Confirm delete") { button.textContent = "Confirm delete"; return; }
  try {
    await deleteDoc(doc(db, "vitalApplications", button.dataset.id));
    $("vitalMessage").textContent = "Application deleted.";
    loadVital();
  } catch (err) { $("vitalMessage").textContent = "Could not delete: " + err.message; }
};

$("vitalForm").onsubmit = async e => {
  e.preventDefault();
  if (!user) return $("vitalMessage").textContent = "Log in first.";
  const button = e.submitter;
  button.disabled = true;
  try {
    const wait = await waitMessage(user.uid);
    if (wait) return $("vitalMessage").textContent = wait;
    await submitLimited("vitalApplications", user.uid, {
      userId: user.uid,
      type: $("vType").value,
      person: $("vPerson").value.trim(),
      eventDate: $("vDate").value,
      ward: Number($("vWard").value),
      phone: $("vPhone").value.trim(),
      details: $("vDetails").value.trim(),
      status: "Pending",
      createdAt: serverTimestamp()
    });
    $("vitalMessage").textContent = "Application sent. Track its status below.";
    e.target.reset();
    loadVital();
  } catch (err) { $("vitalMessage").textContent = err.message; }
  finally { button.disabled = false; }
};

// ---------- Garbage truck schedule ----------
let schedule = null;
function renderWaste() {
  if (!schedule) return;
  const term = $("wasteSearch").value.trim().toLowerCase();
  const list = schedule.filter(s => !term || (/^\d+$/.test(term) ? String(s.ward) === term : String(s.area).toLowerCase().includes(term)));
  $("wasteList").innerHTML = list.length ? list.map(s => `<article class="report">
    <b>Ward ${esc(s.ward)} · ${esc(s.area)}</b>
    <p>Next truck: <span class="status">${esc(nextPickup(s.days, s.time))}</span></p>
    <p class="meta">${esc((s.days || []).map(d => DAYS[d]).join(", "))} at ${esc(time12(s.time))}${s.vehicle ? ` · Vehicle ${esc(s.vehicle)}` : ""}</p>
  </article>`).join("") : "No schedule added for this search yet.";
}
async function loadWaste() {
  try {
    const snap = await getDocs(collection(db, "wasteSchedule"));
    schedule = snap.docs.map(d => d.data()).sort((a, b) => a.ward - b.ward);
    renderWaste();
  } catch (e) { $("wasteList").textContent = "Could not load the schedule: " + e.message; }
}
$("wasteSearch").oninput = renderWaste;
loadWaste();

// ---------- Tourist places ----------
const places = [
  { name: "Lumbini", np: "लुम्बिनी", area: "Rupandehi", text: "Birthplace of the Buddha and a UNESCO World Heritage Site, with the Maya Devi Temple and monasteries." },
  { name: "Manimukunda Sen Park", np: "मणिमुकुन्द सेन पार्क", area: "Butwal", text: "Hilltop park with greenery, history of the Sen kings and views over the city." },
  { name: "Jitgadhi Fort", np: "जितगढी किल्ला", area: "Butwal", text: "Historic fort remembered for the Anglo-Nepal war." },
  { name: "Siddha Baba Temple", np: "सिद्धबाबा मन्दिर", area: "Siddhartha Highway", text: "Popular temple just north of Butwal, beside the Tinau river." },
  { name: "Tansen", np: "तानसेन", area: "Palpa", text: "Old hill town known for Newari architecture and Shreenagar hill views." },
  { name: "Rani Mahal", np: "रानी महल", area: "Palpa", text: "Palace on the bank of the Kali Gandaki river." }
];
$("places").innerHTML = places.map(p => `<article class="report">
  <b>${esc(p.name)}</b> <span class="meta">${esc(p.np)}</span>
  <p class="meta">${esc(p.area)}</p>
  <p>${esc(p.text)}</p>
  <a class="map-link" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + " " + p.area + " Nepal")}">Open in map</a>
</article>`).join("");
