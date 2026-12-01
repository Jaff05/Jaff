# Minsida – inloggning med Supabase

## 1. Supabase
1. Skapa ett projekt på supabase.com.
2. Öppna **SQL Editor**, klistra in `supabase.sql` och kör.
3. Under **Project Settings → API**: kopiera `Project URL` och `service_role`-nyckeln.

## 2. Starta lokalt
```
npm install
cp .env.example .env      # fyll i värdena (Windows: copy .env.example .env)
npm start
```
Öppna http://localhost:3000

## 3. Lägg till användare (görs bara av dig)
```
npm run add-user
```
Det finns ingen registreringssida. Användarnamnet sparas som HMAC-SHA256-hash och lösenordet som bcrypt-hash.

## 4. Testa från mobilen (samma wifi)
Hitta datorns IP (`ipconfig` / `ip a`) och öppna `http://DATORNS-IP:3000` på mobilen.
