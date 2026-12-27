// Spam protection: one submission per minute and 10 per day for each account.
// firestore.rules enforces this on the server; this file only follows those rules.
import { db } from "./firebase.js";
import { addDoc, collection, doc, getDoc, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const GAP = 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const MAX_PER_DAY = 10;

async function readLimit(uid) {
  try { return (await getDoc(doc(db, "limits", uid))).data() || null; }
  catch { return null; }
}
const newDay = limit => !limit || Date.now() - limit.dayStart.toMillis() > DAY;

// Returns a message if the user has to wait, otherwise "".
export async function waitMessage(uid) {
  const limit = await readLimit(uid);
  if (!limit) return "";
  const left = GAP - (Date.now() - limit.lastAt.toMillis());
  if (left > 0) return `Please wait ${Math.ceil(Math.min(left, GAP) / 1000)} seconds before sending again.`;
  if (!newDay(limit) && limit.count >= MAX_PER_DAY) return "Daily limit reached. Please try again tomorrow.";
  return "";
}

export async function submitLimited(name, uid, data) {
  const limit = await readLimit(uid);
  const fresh = newDay(limit);
  const target = doc(collection(db, name));
  const batch = writeBatch(db);
  batch.set(target, data);
  batch.set(doc(db, "limits", uid), {
    lastId: target.id,
    lastAt: serverTimestamp(),
    dayStart: fresh ? serverTimestamp() : limit.dayStart,
    count: fresh ? 1 : limit.count + 1
  });
  try {
    await batch.commit();
  } catch (error) {
    if (error.code !== "permission-denied") throw error;
    // Works only while the old rules are still published; the new rules refuse it.
    try { await addDoc(collection(db, name), data); }
    catch { throw new Error("Not accepted. Please wait a minute and check the form (maximum 10 per day)."); }
  }
}
