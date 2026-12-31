import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const online = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

const ERRORS = {
  'not enough money': 'ما معك مصاري كفاية 🪙',
  'not logged in': 'لازم تسجّل دخول أول',
  'already owned': 'هاد عندك أصلاً',
  'you need a house first': 'لازم يكون عندك بيت أول',
  'you need a home first': 'لازم يكون عندك بيت أو شقة أول',
  'price changed': 'السعر تغيّر، حدّث الصفحة وجرّب كمان مرة',
  'buy it first': 'لازم تشتريه أول',
  'bad username': 'اسم المستخدم مش مزبوط',
  'not admin': 'كلمة سر الأدمن غلط',
  'already sold': 'سبقك حدا وأخد هالمحل',
  'mall is full': 'المجمع مليان، ما ضل شقق فاضية',
  'unknown item': 'هاد الغرض مش موجود',
  'gift is over': 'الهدية خلصت أو أخذتها قبل',
  'gift is closed': 'صندوق الهدايا سكّر',
  'gift is taken': 'أخذت هديتك من قبل، هدية وحدة لكل ساكن 🎁',
  'name too long': 'الاسم طويل كتير',
  'mention already paid today': 'أخذ جائزة المنشن اليوم، مسموح مرة باليوم.',
  'no such resident': 'ما في ساكن بهالاسم.',
  'email taken': 'هالاسم مستعمل بحساب ثاني، اختار غيره',
  'password too short': 'كلمة السر لازم تكون 6 حروف أو أكثر',
};

export async function rpc(fn, args = {}, options = {}) {
  if (!online) throw new Error('offline');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    ...options,
    // new "sb_publishable_" keys go only in the apikey header; old JWT anon keys also as Bearer
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(SUPABASE_ANON_KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }) },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = body?.message || res.statusText;
    const err = new Error(ERRORS[msg] || msg);
    err.raw = msg;
    throw err;
  }
  return body;
}
