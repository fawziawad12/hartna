// Supabase project (Connect → App Frameworks). The publishable key is public by design:
// visitors can only call the rpc functions in supabase/schema.sql.
// `vite build --mode preview` makes a copy that never talks to the real city.
export const PREVIEW = import.meta.env.MODE === 'preview';
export const SUPABASE_URL = PREVIEW ? '' : 'https://qrtpvzddqnpnkwdtsvgh.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_WZBRqZWKNsVdJH-Dop9W0Q_4SCcY8Gn';

// The city's Instagram account (people comment there to join and log in).
export const INSTAGRAM = 'madinatna.city';

// Must people give an email together with their password? false = the email box may stay empty.
export const EMAIL_REQUIRED = false;
