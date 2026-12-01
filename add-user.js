// Lägg till en användare manuellt:  npm run add-user
require('dotenv').config();
const crypto = require('crypto');
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, USERNAME_PEPPER } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !USERNAME_PEPPER) { console.error('Fyll i .env först.'); process.exit(1); }

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const ask = (q, hidden) => new Promise((resolve) => {
  if (hidden) rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(s); };
  rl.question(q, (a) => { if (hidden) rl.output.write('\n'); resolve(a); });
});

(async () => {
  const username = (await ask('Användarnamn: ')).trim();
  const password = await ask('Lösenord (minst 10 tecken): ', true);
  rl.close();
  if (!username || password.length < 10) { console.error('Användarnamn saknas eller lösenordet är för kort.'); process.exit(1); }

  const username_hash = crypto.createHmac('sha256', USERNAME_PEPPER).update(username.toLowerCase()).digest('hex');
  const password_hash = await bcrypt.hash(password, 12);
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
  const { error } = await db.from('app_users').insert({ username_hash, password_hash });
  console.log(error ? `Misslyckades: ${error.message}` : 'Användaren är tillagd.');
})();
