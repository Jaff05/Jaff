# Jaff – inloggning med Supabase

## 1. Supabase
1. Skapa ett projekt på supabase.com.
2. **SQL Editor**: klistra in `supabase.sql` och kör.
3. **Project Settings → API**: kopiera `Project URL` och `service_role`-nyckeln.

## 1b. Projekt
Kör även `supabase-projekt.sql` i **SQL Editor** (skapar tabellen `projects`).
Den rör inte `app_users`. Projektsidan finns på `/projekt`.

## 1c. Kalender
Kör även `supabase-kalender.sql` i **SQL Editor** (skapar tabellen `events`).
Den rör inga andra tabeller. Kalendern finns på `/kalender`.

## 2. Användare
Öppna **Table Editor → app_users**. Där lägger du till, ändrar eller tar bort
användare direkt – kolumnerna `username` och `password` är vanlig text.
Ändringar gäller direkt, ingen omstart behövs.

## 3. Starta lokalt
```
npm install
cp .env.example .env      # fyll i värdena
npm start
```

## 4. Render
Under **Environment** lägg in `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET`
och `NODE_ENV=production`.
