
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAHEl-fimy7NdiBrk5g_cRQBPnPuxFJyQ4",
  authDomain: "civicfix-nepal.firebaseapp.com",
  projectId: "civicfix-nepal",
  storageBucket: "civicfix-nepal.firebasestorage.app",
  messagingSenderId: "1016500330706",
  appId: "1:1016500330706:web:7ee85577bd6589e653cd0b"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
