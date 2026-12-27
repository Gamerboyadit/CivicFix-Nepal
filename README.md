# CivicFix Nepal — connected websites

This repository has two websites using one Firebase backend:
- `reporter/`: citizens register, submit reports, attach photos, pin locations, and track their own reports.
- `admin/`: admins see reports from every user and update their status.
- `shared/firebase.js`: common Firebase setup.
- `firestore.rules` and `storage.rules`: database and photo security.

## Services
- **Complaints:** category, ward, photo, map location, status and office reply.
- **Vital registration (demo only):** birth, death, marriage, divorce and migration applications.
- **Garbage truck:** admins enter ward, days and time; citizens see the next visit.
- **Tourist places:** edit the `places` list in `reporter/services.js`.
- **Assistant:** built-in answers by default. To use Gemini, follow `shared/ai-config.js`.

After updating, publish the new `firestore.rules`, or the new features will show permission errors.

## Firebase setup
1. Create a project at https://console.firebase.google.com/ and add a Web App.
2. Enable Authentication → Email/Password, Cloud Firestore, and Storage.
3. Copy your Web App config into `shared/firebase.js` (replace all `YOUR_...` values).
4. Publish `firestore.rules` in Firestore → Rules and `storage.rules` in Storage → Rules.
5. Register your own account on the Reporter site. In Firestore, create `users/{YOUR_AUTH_UID}` with `role` set to `admin`. Do this manually in Firebase Console; users cannot promote themselves.

## GitHub / Netlify
Push this whole folder to one GitHub repository. Easiest deployment: create one Netlify site from the repository root and publish the repository root. Then open `/reporter/` for citizens and `/admin/` for admins. Both use the same Firebase project, so reports are shared.

If deploying as two separate Netlify sites, configure the repository root as the base and publish each site directory while ensuring the `shared/` folder is included in each deployed output (or copy `shared/` into each site and adjust imports).

Never put Firebase service-account keys or Admin SDK secrets in frontend code. This is a student prototype, not an official municipal service.
