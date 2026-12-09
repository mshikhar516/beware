# BeWare Multi-User Supabase Integration Setup Guide

This guide walks you through connecting your **BeWare** application to your Supabase project for genuine multi-user authentication, real-time community incident reporting, and the community help network.

---

## 1. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and sign in or create a free account.
2. Click **"New project"**.
3. Choose an organization, choose a project name (e.g. `beware-app`), set a secure database password, and select your preferred region.
4. Wait 1–2 minutes for the database to provision.

---

## 2. Execute the Database Schema & RLS Policies

1. In your Supabase Dashboard, click on **SQL Editor** from the left-hand navigation.
2. Click **"New query"**.
3. Open the file `supabase/schema.sql` located in this repository.
4. Copy its entire contents, paste them into the SQL Editor, and click **"Run"** (or press Ctrl+Enter).

### What this creates:
- `public.profiles`: Stores registered user profiles, synced with `auth.users` via database trigger.
- `public.incidents`: Stores community danger zones and incidents with GPS coordinates, author names, categories, and severity.
- `public.help_requests`: Stores community help requests, statuses (`open`, `accepted`, `cancelled`), and assigned responders.
- `public.volunteer_availability`: Stores active volunteers, skills, availability radiuses, and live status.
- `public.zone_discussions`: Stores comments, ratings, and discussion threads on incidents.
- **Row Level Security (RLS)**: Enforces access control on all tables (e.g. users cannot modify others' records; open requests can be accepted by volunteers; incidents are viewable by all).
- **Realtime Replication**: Enables live WebSocket push for `incidents`, `help_requests`, `volunteer_availability`, and `zone_discussions`.

---

## 3. Configure Authentication Settings

1. In the Supabase Dashboard, navigate to **Authentication → Providers → Email**.
2. For seamless local testing, you can disable **"Confirm email"** so newly registered users can log in immediately without waiting for an email confirmation link:
   - Go to **Authentication → Providers → Email**
   - Toggle **"Confirm email"** to **OFF** (or leave it on if you have configured SMTP).
   - Click **Save**.

---

## 4. Add Supabase Credentials to BeWare

1. In your Supabase Dashboard, go to **Project Settings** (gear icon) → **API**.
2. Copy the following two values:
   - **Project URL** (e.g., `https://xyzcompany.supabase.co`)
   - **Project API Keys** → `anon` `public` key (e.g., `eyJhbGciOi...`)
3. Open the `.env` file in the root of your BeWare project:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   VITE_MAPBOX_TOKEN=
   ```
4. Save the file and restart the development server:
   ```bash
   npm run dev
   ```

---

## 5. Testing Multi-User Live Functionality (2 Accounts)

To test real-time multi-user interaction between two users:

### Step 1: Open two separate sessions
- **Session 1 (User A):** Open [http://localhost:3001/](http://localhost:3001/) in Google Chrome.
- **Session 2 (User B):** Open [http://localhost:3001/](http://localhost:3001/) in an Incognito / Private window or Microsoft Edge / Firefox.

### Step 2: Register User A
1. In Session 1, click **Account** (or the user icon) in the bottom navigation.
2. Select **Register**, enter:
   - Full Name: `Alice Volunteer`
   - Email: `alice@example.com`
   - Password: `Password123`
3. Click **Create Account**. Notice the navbar now shows Alice's initial avatar (`A`).

### Step 3: Register User B
1. In Session 2, click **Account** in the bottom navigation.
2. Select **Register**, enter:
   - Full Name: `Bob Requester`
   - Email: `bob@example.com`
   - Password: `Password123`
3. Click **Create Account**. Notice the navbar now shows Bob's initial avatar (`B`).

### Step 4: Test Community Help Network (Multi-User)
1. **Alice (Session 1):**
   - Go to the **SOS** tab, scroll to **Community Help Network**.
   - Select skills (e.g., *First aid*, *Safe escort*), availability radius (e.g., *5 km*).
   - Click **"I can help nearby"**.
   - Alice's availability is now recorded in Supabase (`available = true`).
2. **Bob (Session 2):**
   - Go to the **SOS** tab, scroll to **Community Help Network**.
   - Click **"Request nearby help"** with type *First aid needed* and details *"Sprained ankle on Main St"*.
   - The request is saved to Supabase with status `open`.
3. **Realtime Verification:**
   - Notice that Alice's Session 1 **instantly receives Bob's request** without refreshing the page!
   - Alice can click **"Accept request"**.
   - Both Alice's and Bob's screens immediately show the request status updated to **`ACCEPTED`** with Alice listed as the responder!
4. **Alice turns availability OFF:**
   - Alice clicks **"Turn off availability"**.
   - Her status updates to `available = false` in Supabase and automatically disappears from the active helpers list for other users.

### Step 5: Test Real-Time Incident Reporting
1. **Bob (Session 2):**
   - Go to the **Reports** tab and click **"＋ Report an incident"** (or tap a location on the Map).
   - Select *Harassment concern*, enter details *"Poorly lit alleyway"*, and submit.
2. **Alice (Session 1):**
   - Look at Session 1's Reports feed and the Map.
   - The incident appears immediately in real-time with Bob listed as the reporter!
   - Alice can click **"✓ Confirm"** to increment the community confirmation count live!

---

## 6. Security & Row Level Security (RLS) Verification
- All tables in `supabase/schema.sql` have RLS enabled.
- Anonymous / unauthenticated writes are blocked at the database level.
- Users can only update their own profile and availability (`auth.uid() = user_id`).
- Requesters can cancel only their own requests.
- Volunteers can only accept open requests.
- Incidents can only be deleted by the user who created them.
