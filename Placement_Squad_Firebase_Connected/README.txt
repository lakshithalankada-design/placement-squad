PLACEMENT SQUAD — FIREBASE CONNECTED WEBSITE
================================================

This package uses your existing Firebase project: placement-squad.
It keeps the uploaded redesigned website's blue/white design and adds Firebase Authentication + Cloud Firestore.

WHAT WORKS AFTER SETUP
- Email/password login, account creation, password reset, logout.
- Shared task list and daily Python foundation tasks.
- Each member marks only their own completion records.
- Shared live team progress and today's leaderboard.
- Members can create tasks and edit/delete tasks they created.
- Coding tracker entries are private to their owner.
- Roadmap and learning resources.
- Responsive layout for desktop/mobile.

IMPORTANT SECURITY
- The Firestore rules intentionally contain three UID placeholders.
- Until all three are replaced with the exact Firebase Authentication UIDs and the rules are published, no account can access squad data.
- Never change the rules to "allow read, write: if true".
- Do not put a Firebase service-account JSON or private key in this website.
- Firebase web config is designed to be present in browser code; Firestore Security Rules protect the data.
- Signup is visible to create the three accounts. Any other Auth account remains unable to access squad data because its UID is not in the Firestore allowlist.

SETUP — DO THESE IN ORDER
1. Extract this ZIP. Open the folder in VS Code.
2. The Firebase web config is already placed in firebase-config.js for project placement-squad.
3. In Firebase Console > Authentication > Sign-in method, make sure Email/Password is enabled.
4. Open the website using VS Code Live Server (not by double-clicking index.html). The app uses JavaScript modules.
5. Lakshitha logs in with the existing Firebase account. Friend 1 and Friend 2 each choose Create account, enter their name/email/password, and create their own account.
6. In Firebase Console > Authentication > Users, copy the UID for each of the three accounts.
7. Open firestore.rules. Replace:
   REPLACE_WITH_LAKSHITHA_UID
   REPLACE_WITH_FRIEND_1_UID
   REPLACE_WITH_FRIEND_2_UID
   with the exact three UIDs (keep the quotation marks). Save the file.
8. Publish the rules. Easiest: Firebase Console > Firestore Database > Rules; paste the full contents of firestore.rules and click Publish.
9. Each of the three users logs in again. The website creates their own member profile and syncs data.
10. Publish the website online using Firebase Hosting (instructions below).

LOCAL TESTING
- VS Code > Extensions > install "Live Server" if needed.
- Right-click index.html > Open with Live Server.
- All three can test from their own computers only after the site is deployed online. Live Server is only your local preview.

DEPLOY TO FIREBASE HOSTING
A. Install Node.js LTS on your Windows computer if it is not installed.
B. Open VS Code Terminal in this folder and run:
   npm install -g firebase-tools
   firebase login
   firebase use --add
   Choose the existing project "placement-squad" if prompted.
C. Deploy:
   firebase deploy
D. Firebase prints a Hosting URL. Share that URL with your two friends.
E. If Firebase asks to create/enable Hosting, approve it. Hosting is included in Firebase's no-cost Spark plan within its current quotas.

DATA MODEL
- squads/placement-squad-2027/members/{uid}: shared member names/tracks.
- squads/placement-squad-2027/tasks/{taskId}: shared task definitions.
- squads/placement-squad-2027/completions/{taskId_uid}: each member's own completion.
- users/{uid}/codingLogs/{logId}: private coding tracker.

NOTES
- Daily default tasks are generated once per calendar day when a squad member first opens the app.
- Shared task completion is live via Firestore listeners.
- Team leaderboard currently compares today's completed tasks, not a historical weekly streak.
- AI Assistant/chat is not included in this build. It would require a separate trusted backend or a secured AI provider integration; never expose an AI API key in frontend JavaScript.
