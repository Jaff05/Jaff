# Jaff

Personligt workspace med översikt, projekt och kalender.
Sidan körs på **GitHub Pages** (mappen `docs/`) och sparar allt i **Supabase**.
Ingen egen server behövs.

## Så hänger det ihop
- `docs/` är hela webbplatsen: `index.html` (inloggning), `hem.html`, `projekt.html`, `kalender.html`.
- `docs/app.js` sköter inloggning (Supabase Auth) och läser och sparar i databasen.
- `docs/config.js` innehåller Supabase-adressen och den publika anon-nyckeln. De får ligga på GitHub.
- Säkerheten sitter i databasen (Row Level Security): varje användare når bara sina egna rader.

## Första gången

### 1. Skapa användarna i Supabase Auth
1. **Authentication → Sign In / Providers**: stäng av **Allow new users to sign up**.
   Då kan ingen skapa egna konton.
2. **Authentication → Users → Add user → Create new user** för varje person:
   - E-post: `användarnamn@jaff.local` (t.ex. `liam@jaff.local`)
   - Lösenord: valfritt
   - Kryssa i **Auto Confirm User**
   
   På sidan loggar man in med bara `liam`. Delen före @ ska vara samma som
   användarnamnet i den gamla tabellen `app_users`, så följer gamla projekt och händelser med.

### 2. Kör SQL
**SQL Editor**: klistra in `supabase-pages.sql` och kör. Sista raden ska visa 0 och 0.

### 3. Fyll i `docs/config.js`
Från **Project Settings → API**: `Project URL` och nyckeln `anon` `public`.
Använd aldrig `service_role`-nyckeln här.

### 4. Slå på GitHub Pages
Pusha till GitHub. Gå sedan till repot → **Settings → Pages**:
- Source: **Deploy from a branch**
- Branch: **main**, mapp **/docs** → **Save**

Efter någon minut finns sidan på `https://jaff05.github.io/Jaff/`.

## Testa lokalt
Öppna `docs/` med en enkel webbserver, t.ex. `npx serve docs`, eller Live Server i VS Code.

## Gamla serverversionen
`server.js`, `public/`, `private/` och `.env` hör till den gamla Render-versionen och används inte av GitHub Pages.
De kan tas bort när Pages-versionen fungerar. Ta i så fall bort tabellen `app_users` också
(se slutet av `supabase-pages.sql`), eftersom den har lösenorden i klartext.
