# Techlifa CRM — Firebase & Cloud Firestore Edition

Production-ready internal Sales & Lead Management CRM built for **Techlifa Technologies** (Website Development, Web Applications, E-commerce, and Mobile App Development), powered by **Firebase Authentication**, **Cloud Firestore**, **Express / Cloud Functions**, and **React + TypeScript**.

## Firebase Architecture

- **Frontend (`client/`):** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts, React Hook Form + Zod, and **Firebase Web Auth SDK (`firebase/auth`)**.
- **Backend (`server/`):** Node.js 20, Express, TypeScript, **Firebase Admin SDK (`firebase-admin`)** for verifying Firebase ID tokens, managing Firebase Auth accounts, and running atomic Firestore transactions (`counters/leads` -> `TL-00001`), plus **Firebase Cloud Functions v2 (`server/src/function.ts`)** and **ExcelJS** `.xlsx` exports.
- **Database & Security Rules:** Cloud Firestore with locked-down [firestore.rules](file:///d:/crm%20techlifa/firestore.rules) (`allow read, write: if false;` on direct browser access so all RBAC, duplicate prevention, and audit logs are strictly enforced server-side) and composite indexes in [firestore.indexes.json](file:///d:/crm%20techlifa/firestore.indexes.json).

---

## Step-by-Step: Connect Your New Firebase Project

1. **Create a Firebase Project** in the [Firebase Console](https://console.firebase.google.com/):
   - Click **Add project** (e.g. `techlifa-crm`).
2. **Enable Firebase Authentication**:
   - Go to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable **Email/Password**.
3. **Create Cloud Firestore Database**:
   - Go to **Build → Firestore Database → Create database**.
   - Choose location **asia-south1 (Mumbai)** for lowest latency in India, and start in **Production mode**.
4. **Add Web App & Configure Frontend (`client/.env.local`)**:
   - In **Project Settings → General → Your apps**, click **Web (`</>`)** to register the web app.
   - Copy [client/.env.example](file:///d:/crm%20techlifa/client/.env.example) to `client/.env.local` and paste your `apiKey`, `authDomain`, `projectId`, and `appId`.
5. **Download Service Account Key & Configure Backend (`.env`)**:
   - Go to **Project Settings → Service accounts → Generate new private key**.
   - Save the JSON file as `server/serviceAccountKey.json` (git-ignored).
   - Copy [.env.example](file:///d:/crm%20techlifa/.env.example) to `.env` and set `FIREBASE_PROJECT_ID=your-project-id` and `FIREBASE_SERVICE_ACCOUNT_PATH=./server/serviceAccountKey.json`.
6. **Seed Team Accounts & Start**:
   ```bash
   # Seed the 4 Techlifa users in Firebase Auth + Firestore (+ demo leads if SEED_DEMO_DATA=true)
   npm run seed:core
   npm run seed:demo   # Optional: skip for clean production database

   # Run dev servers (Frontend :5173, Backend :4000)
   npm run dev
   ```

## Seeded Team Accounts (Default Password: `Techlifa@2026`)

| Name | Email | Role | Designation |
| :--- | :--- | :--- | :--- |
| **Rohan Shukla** | `rohan@techlifa.com` | `SUPER_ADMIN` | Founder / Super Admin |
| **Atharv** | `atharv@techlifa.com` | `EMPLOYEE` | Lead Generation & Cold Calling |
| **Ayaan** | `ayaan@techlifa.com` | `EMPLOYEE` | Lead Generation & Outreach |
| **Ashwini Soni** | `ashwini@techlifa.com` | `EMPLOYEE` | Content Creation & Client Communication |

## Deploy to Firebase Hosting + Cloud Functions + Firestore

```bash
npm install -g firebase-tools
firebase login
firebase use --add   # select your new project
npm run build
firebase deploy
```
