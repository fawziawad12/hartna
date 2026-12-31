import { INSTAGRAM } from './config.js';

// The progression ladder (phase 3). Phase 1 only shows it; nothing earns money yet.
// Money is virtual only and never converts to real money.
// Every resident starts with ONLY a phone (no house),
// except the first FREE_BUILDINGS residents, who get a free building.
export const CURRENCY = { ar: 'قرش', emoji: '🪙' };

export const FREE_BUILDINGS = 100;

// The data file is kept simple so names can be added by hand, in join order:
//   { "username": "mo_awad0", "name": "مُحَمَّد عَواد" }
// This turns it into full resident records.
export function normalizeResidents(list) {
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const username = String(raw.username || '').trim().replace(/^@/, '');
    if (!username || seen.has(username.toLowerCase())) continue;
    seen.add(username.toLowerCase());
    const number = out.length + 1;
    const fromServer = raw.balanceAt != null;
    const number2 = raw.number || number;
    const assets = (raw.assets ? raw.assets.map((a) => ({ ...a })) : []).filter((a) => a.type !== 'phone');
    if (!fromServer && number2 <= FREE_BUILDINGS && !assets.some((a) => a.type === 'home')) assets.push({ type: 'home', plotIndex: number2 });
    for (const a of assets) if (a.type === 'home') a.free = true;
    out.push({
      id: raw.id || username,
      number: number2,
      username,
      displayName: raw.name || raw.displayName || username,
      joinedAt: raw.joinedAt || null,
      verified: raw.verified, // false: they never chose a password; not in the sample list
      money: raw.money || 0,
      spent: raw.spent || 0,
      balance: raw.balance,
      balanceAt: raw.balanceAt || null,
      income: raw.income ?? null,
      workUntil: raw.workUntil || null,
      outfit: raw.outfit || 'hartna',
      character: raw.character || 'boy',
      skin: raw.skin || null,
      face: raw.face || null,
      hairColor: raw.hairColor || null,
      assets,
    });
  }
  return out;
}

export const LADDER = [
  { key: 'phone', ar: 'موبايل', emoji: '📱', price: 0, incomePerHour: 1 },
  { key: 'stall', ar: 'بسطة', emoji: '🛒', price: 500, incomePerHour: 3 },
  { key: 'shop', ar: 'دكان', emoji: '🏪', price: 3000, incomePerHour: 8 },
  { key: 'house', ar: 'بيت', emoji: '🏠', price: 12000, incomePerHour: 0 },
  { key: 'car', ar: 'سيارة', emoji: '🚗', price: 30000, incomePerHour: 0 },
  { key: 'building', ar: 'عمارة', emoji: '🏢', price: 150000, incomePerHour: 120 },
  { key: 'tower', ar: 'برج', emoji: '🏙️', price: 1000000, incomePerHour: 600 },
];

const rank = (key) => LADDER.findIndex((t) => t.key === key);

export function currentTier(resident) {
  let best = 0;
  for (const a of resident.assets || []) best = Math.max(best, rank(a.type));
  return LADDER[Math.max(0, best)];
}

export function nextTier(resident) {
  const i = rank(currentTier(resident).key);
  return LADDER[i + 1] || null;
}

// Owned places (stall, shop, house, building, tower) point at a plot id from the city,
// e.g. { type: 'stall', plotId: 'stall-12' }. The city shows the owner's name on them.
export function ownedPlots(residents) {
  const map = new Map();
  for (const r of residents) for (const a of r.assets || []) if (a.plotId) map.set(a.plotId, { resident: r, asset: a });
  return map;
}

// ---- Earning ---------------------------------------------------------------
// A character earns only while it is out working (same rules as supabase/migrations/026_work_hours.sql and 032_shifts_around_the_clock.sql):
// a daily shift for everybody, and overtime that starts whenever its owner opens the city.
// Money is computed from the times, so it grows even when nobody has the page open.
export const BASE_INCOME_PER_HOUR = 4; // the phone
// The home you live in does NOT earn rent. Only extra houses you buy rent themselves out.
export const EXTRA_HOUSE_RENT_PER_HOUR = 6;
export const SHIFT_HOURS = 8;
// The hour of the UTC day when somebody's shift starts. Spread evenly by resident number, so that a third
// of the city is on its shift at any hour. Same as hartna_shift_start().
const shiftStart = (resident) => (resident.number * 7) % 24;
export const OVERTIME_HOURS = 4;
// Daily living costs: everyone eats. Food is paid out of the shift, so nobody's money goes down while they are away.
export const FOOD_PER_DAY = 16;
export const EXPENSE_RULES = [
  { emoji: '🍞', ar: 'أكل وشرب كل يوم', amount: FOOD_PER_DAY, note: 'بينخصم من شغله اليومي بس' },
];

const HOUR = 3600000;
const sinceShift = (r, t) => t / HOUR - shiftStart(r);
const hourOfDay = (r, t) => sinceShift(r, t) - Math.floor(sinceShift(r, t) / 24) * 24; // 0 = the shift starts
const shiftHours = (r, t) => Math.floor(sinceShift(r, t) / 24) * SHIFT_HOURS + Math.min(hourOfDay(r, t), SHIFT_HOURS);
export const nextShift = (resident, now = Date.now()) => now + (24 - hourOfDay(resident, now)) * HOUR;

// Is this character out working right now, and until when? { until, shift } or null while it stands still.
export function workNow(resident, now = Date.now()) {
  const overtime = resident.workUntil ? Date.parse(resident.workUntil) : 0;
  const h = hourOfDay(resident, now);
  if (h < SHIFT_HOURS) return { shift: true, until: Math.max(overtime, now + (SHIFT_HOURS - h) * HOUR) };
  return overtime > now ? { shift: false, until: overtime } : null;
}

// what somebody earned between two moments, food already taken out
function earned(resident, from, to) {
  const shift = shiftHours(resident, to) - shiftHours(resident, from);
  const end = Math.max(from, Math.min(to, resident.workUntil ? Date.parse(resident.workUntil) : from));
  const overtime = (end - from) / HOUR - (shiftHours(resident, end) - shiftHours(resident, from));
  return incomePerHour(resident) * (shift + overtime) - (FOOD_PER_DAY / SHIFT_HOURS) * shift;
}

export const COMMENT_REWARD = 5;
export const MENTION_REWARD = 20; // once a day; the amount is also in admin_mention (038)

export const EARN_RULES = [
  { emoji: '📱', ar: 'كل ساعة لاعبك بيشتغل فيها', amount: BASE_INCOME_PER_HOUR, live: true, perHour: true },
  { emoji: '🚶', ar: `كل ما تفوت المدينة بيشتغل ${OVERTIME_HOURS} ساعات زيادة`, amount: BASE_INCOME_PER_HOUR * OVERTIME_HOURS, live: true, note: `وبدون ما تفوت، بيشتغل ${SHIFT_HOURS} ساعات باليوم بس` },
  { emoji: '🏘️', ar: 'أجار كل بيت زيادة بتشتريه', amount: EXTRA_HOUSE_RENT_PER_HOUR, live: true, perHour: true },
  { emoji: '💬', ar: 'كل تعليق على بوست أو ريل', amount: COMMENT_REWARD, live: true, note: 'لحد 5 تعليقات باليوم' },
  { emoji: '📣', ar: 'تعمل منشن للحساب بالستوري (مرة باليوم)', amount: MENTION_REWARD, live: true },
];

// for one hour of work
export function incomePerHour(resident) {
  if (resident.income != null) return Number(resident.income);
  let total = BASE_INCOME_PER_HOUR;
  const houses = (resident.assets || []).filter((a) => a.type === 'home' || a.type === 'house').length;
  total += Math.max(houses - 1, 0) * EXTRA_HOUSE_RENT_PER_HOUR; // the one you live in pays no rent
  for (const a of resident.assets || []) {
    if (a.type === 'house') continue;
    const item = SHOP.find((i) => i.key === a.type);
    if (item && item.incomePerHour) total += item.incomePerHour;
    if (a.type === 'mallshop') total += MALL.shopIncomePerHour;
  }
  return total;
}

export function moneyNow(resident, now = Date.now()) {
  if (resident.balanceAt) return Math.floor(Number(resident.balance) + earned(resident, Date.parse(resident.balanceAt), now));
  const start = resident.joinedAt ? Date.parse(resident.joinedAt + (resident.joinedAt.length <= 10 ? 'T00:00:00+03:00' : '')) : now;
  return Math.floor((resident.money || 0) + earned(resident, Math.min(start, now), now) - (resident.spent || 0));
}

// ---- The shop --------------------------------------------------------------
export const SHOP = [
  { key: 'stall', emoji: '🛒', ar: 'بسطة', desc: 'بسطة باسمك بسوق البسطات اللي ورا المجمّعات، سواء ساكن ببيت أو بشقة', price: 500, incomePerHour: 3, once: true },
  { key: 'shop', emoji: '🏪', ar: 'دكان', desc: 'دكان جنب بيتك واسمك فوقه، أو بالسوق جنب المجمع إذا إنت ساكن بشقة. دخله أكبر من البسطة', price: 3000, incomePerHour: 8, once: true },
  { key: 'floor', emoji: '🧱', ar: 'كبّر بيتك (طابق زيادة)', desc: 'بيتك بيعلى طابق (للي عنده بيت)', price: 8000, incomePerHour: 0, once: true },
  { key: 'house', emoji: '🏠', ar: 'بيت تاني', desc: 'بيت زيادة باسمك، بيتأجّر لحاله وبيجيبلك أجار', price: 12000, incomePerHour: 6 },
  { key: 'car', emoji: '🚗', ar: 'سيارة', desc: 'سيارة بتمشي بشوارع المدينة', price: 30000, incomePerHour: 0, soon: true },
  { key: 'building', emoji: '🏢', ar: 'عمارة', desc: 'عمارة كاملة بشقق للأجار', price: 150000, incomePerHour: 120, soon: true },
  { key: 'tower', emoji: '🏙️', ar: 'برج', desc: 'أعلى شي بالمدينة', price: 1000000, incomePerHour: 600, soon: true },
];


// ---- The mall --------------------------------------------------------------
// Keep in sync with supabase/migrations/011_mall.sql (the income: 026_work_hours.sql).
export const MALL = {
  apartments: 100, // given to newcomers once the free houses are gone, or sold once the server sets a price
  shops: 15, // on the three sides without the entrance; bought with game money, one per person
  shopPrice: 10000,
  shopIncomePerHour: 15,
};

// The apartment complexes, in the order they fill up. Apartments are numbered on from the mall's, so a number names one
// door in the whole city. Keep the total in sync with hartna_free_apartment() (044_gate_tower.sql).
export const COMPLEXES = [
  { key: 'jasmine', ar: 'مجمّع الياسمين', emoji: '🌼', first: 101, apartments: 100 },
  { key: 'olive', ar: 'مجمّع الزيتون', emoji: '🫒', first: 201, apartments: 100 },
  { key: 'palms', ar: 'مجمّع النخيل', emoji: '🌴', first: 301, apartments: 200 },
  { key: 'lavender', ar: 'مجمّع الخزامى', emoji: '💜', first: 501, apartments: 200 },
  { key: 'lemon', ar: 'مجمّع الليمون', emoji: '🍋', first: 701, apartments: 300 },
  { key: 'gate', ar: 'برج البوابة', emoji: '🏙️', first: 1001, apartments: 400 },
];
export const complexOf = (n) => COMPLEXES.find((c) => n >= c.first && n < c.first + c.apartments);

export const fmt = (n) => Math.floor(n).toLocaleString('en-US');

// ---- Clothes ---------------------------------------------------------------
// Everyone starts in the city's own clothes; every piece here is bought once and mixed with the others,
// one piece for each place on the body. Keys, places and prices are also in hartna_cloth() (049_winter_looks.sql). How each one looks is PIECES in clothes.js, under the same key.
export const CLOTHES_PLACES = [
  { key: 'hair', ar: 'شعر', emoji: '💇' },
  { key: 'body', ar: 'لبس', emoji: '👕' },
  { key: 'head', ar: 'راس', emoji: '🧢' },
  { key: 'feet', ar: 'إجرين', emoji: '👟' },
  { key: 'extra', ar: 'إضافات', emoji: '🎒' },
];
// who: only a boy or only a girl wears it
export const CLOTHES = [
  { key: 'santa', on: 'body', ar: 'بدلة بابا نويل', price: 250, who: 'boy' },
  { key: 'santadress', on: 'body', ar: 'فستان بابا نويل', price: 250, who: 'girl' },
  { key: 'snowqueen', on: 'body', ar: 'فستان ملكة الثلج', price: 250, who: 'girl' },
  { key: 'farwa', on: 'body', ar: 'فروة شتوية', price: 250, who: 'boy' },
  { key: 'elf', on: 'body', ar: 'لبس قزم بابا نويل', price: 250 },
  { key: 'parka', on: 'body', ar: 'معطف ثلج بفرو', price: 250 },
  { key: 'skisuit', on: 'body', ar: 'بدلة تزلّج', price: 250 },
  { key: 'nordic', on: 'body', ar: 'كنزة ندف الثلج', price: 250 },
  { key: 'graduate', on: 'body', ar: 'روب التخرّج', price: 250 },
  { key: 'varsity', on: 'body', ar: 'جاكيت مدينتنا الأخضر', price: 250 },
  { key: 'tracksuit', on: 'body', ar: 'بدلة رياضة خضرا', price: 250 },
  { key: 'puffer', on: 'body', ar: 'جاكيت منفوخ أحمر', price: 250 },
  { key: 'camelcoat', on: 'body', ar: 'معطف طويل بحزام', price: 250 },
  { key: 'denimjacket', on: 'body', ar: 'جاكيت جينز', price: 250 },
  { key: 'doctor', on: 'body', ar: 'لبس دكتور', price: 250 },
  { key: 'pilot', on: 'body', ar: 'لبس كابتن طيار', price: 250 },
  { key: 'chef', on: 'body', ar: 'لبس شيف', price: 250 },
  { key: 'astronaut', on: 'body', ar: 'بدلة رائد فضاء', price: 250 },
  { key: 'tuxedo', on: 'body', ar: 'توكسيدو وببيونة', price: 250, who: 'boy' },
  { key: 'vest', on: 'body', ar: 'صدرية وربطة عنق', price: 250, who: 'boy' },
  { key: 'greythobe', on: 'body', ar: 'ثوب رمادي مطرّز', price: 250, who: 'boy' },
  { key: 'qumbaz', on: 'body', ar: 'قنباز وصدرية', price: 250, who: 'boy' },
  { key: 'linen', on: 'body', ar: 'قميص كتّان', price: 250, who: 'boy' },
  { key: 'polo', on: 'body', ar: 'بولو وبنطلون بيج', price: 250, who: 'boy' },
  { key: 'summer', on: 'body', ar: 'قميص صيفي وشورت', price: 250, who: 'boy' },
  { key: 'princess', on: 'body', ar: 'فستان أميرة', price: 250, who: 'girl' },
  { key: 'kaftan', on: 'body', ar: 'قفطان أخضر بحزام ذهبي', price: 250, who: 'girl' },
  { key: 'ruby', on: 'body', ar: 'فستان سهرة أحمر', price: 250, who: 'girl' },
  { key: 'openabaya', on: 'body', ar: 'عباية مفتوحة رملية', price: 250, who: 'girl' },
  { key: 'blazer', on: 'body', ar: 'بليزر وبنطلون واسع', price: 250, who: 'girl' },
  { key: 'schoolskirt', on: 'body', ar: 'كنزة وتنورة كاروهات', price: 250, who: 'girl' },
  { key: 'overall', on: 'body', ar: 'أفرول جينز', price: 250, who: 'girl' },
  { key: 'sunny', on: 'body', ar: 'فستان أصفر بأقحوان', price: 250, who: 'girl' },
  { key: 'lilac', on: 'body', ar: 'فستان ليلكي طبقات', price: 250, who: 'girl' },
  { key: 'gown', on: 'body', ar: 'فستان أسود بنقش ذهبي', price: 250, who: 'girl' },
  { key: 'rosedress', on: 'body', ar: 'فستان ورود مطرّز', price: 250, who: 'girl' },
  { key: 'blushdress', on: 'body', ar: 'فستان زهري مطرّز', price: 250, who: 'girl' },
  { key: 'jilbab', on: 'body', ar: 'جلباب ساتر', price: 250, who: 'girl' },
  { key: 'pinstripe', on: 'body', ar: 'قميص وبنطلون مقلّم', price: 250, who: 'boy' },
  { key: 'cableknit', on: 'body', ar: 'كنزة صوف وقميص', price: 250 },
  { key: 'thobe', on: 'body', ar: 'ثوب أبيض', price: 250, who: 'boy' },
  { key: 'furcoat', on: 'body', ar: 'جاكيت فرو وتنورة', price: 250, who: 'girl' },
  { key: 'hoodie', on: 'body', ar: 'هودي وجينز', price: 250 },
  { key: 'football', on: 'body', ar: 'طقم فوتبول رقم 10', price: 250 },
  { key: 'abaya', on: 'body', ar: 'عباية بخيط ذهبي', price: 250, who: 'girl' },
  { key: 'leather', on: 'body', ar: 'جاكيت جلد', price: 250 },
  { key: 'tatreez', on: 'body', ar: 'ثوب فلاحي مطرّز', price: 250, who: 'girl' },
  { key: 'suit', on: 'body', ar: 'بدلة رسمية', price: 250, who: 'boy' },
  { key: 'gold', on: 'body', ar: 'ثوب ذهبي', price: 250, who: 'boy' },
  { key: 'straight', on: 'hair', ar: 'طويل ناعم بغرّة', price: 0, who: 'girl' },
  { key: 'longcurls', on: 'hair', ar: 'كيرلي طويل', price: 0, who: 'girl' },
  { key: 'braids', on: 'hair', ar: 'ضفيرتين', price: 0, who: 'girl' },
  { key: 'sidebraid', on: 'hair', ar: 'ضفيرة عالجنب', price: 0, who: 'girl' },
  { key: 'hightail', on: 'hair', ar: 'ذيل عالي كيرلي', price: 0, who: 'girl' },
  { key: 'twobuns', on: 'hair', ar: 'كعكتين', price: 0, who: 'girl' },
  { key: 'shortbangs', on: 'hair', ar: 'قصير بغرّة', price: 0, who: 'girl' },
  { key: 'fade', on: 'hair', ar: 'فيد وفوق كيرلي', price: 0, who: 'boy' },
  { key: 'quiff', on: 'hair', ar: 'مرفوع لفوق', price: 0, who: 'boy' },
  { key: 'buzz', on: 'hair', ar: 'عالصفر', price: 0, who: 'boy' },
  { key: 'spikes', on: 'hair', ar: 'سبايكي', price: 0, who: 'boy' },
  { key: 'manlong', on: 'hair', ar: 'طويل للكتف', price: 0, who: 'boy' },
  { key: 'manbun', on: 'hair', ar: 'كعكة شباب', price: 0, who: 'boy' },
  { key: 'afro', on: 'hair', ar: 'أفرو', price: 0, who: 'boy' },
  { key: 'waves', on: 'hair', ar: 'طويل مموّج', price: 0, who: 'girl' },
  { key: 'halfup', on: 'hair', ar: 'نص مرفوع', price: 0, who: 'girl' },
  { key: 'ponytail', on: 'hair', ar: 'ذيل حصان', price: 0, who: 'girl' },
  { key: 'bun', on: 'hair', ar: 'كعكة', price: 0, who: 'girl' },
  { key: 'bob', on: 'hair', ar: 'قصير للدقن', price: 0, who: 'girl' },
  { key: 'parted', on: 'hair', ar: 'مفروق بالنص', price: 0, who: 'boy' },
  { key: 'tousled', on: 'hair', ar: 'كثيف بغرّة', price: 0, who: 'boy' },
  { key: 'curls', on: 'hair', ar: 'كيرلي', price: 0, who: 'boy' },
  { key: 'combed', on: 'hair', ar: 'مسرّح لورا', price: 0, who: 'boy' },
  { key: 'santahat', on: 'head', ar: 'طاقية بابا نويل', price: 50 },
  { key: 'snowhijab', on: 'head', ar: 'حجاب أحمر بفرو أبيض', price: 100, who: 'girl' },
  { key: 'elfhat', on: 'head', ar: 'طاقية القزم', price: 50 },
  { key: 'antlers', on: 'head', ar: 'قرون الغزال', price: 50 },
  { key: 'snowhat', on: 'head', ar: 'طاقية ثلج بضفاير', price: 50 },
  { key: 'ushanka', on: 'head', ar: 'طاقية فرو', price: 50 },
  { key: 'earmuffs', on: 'head', ar: 'دفّايات إدنين', price: 50, who: 'girl' },
  { key: 'satinhijab', on: 'head', ar: 'حجاب ساتان أخضر', price: 100, who: 'girl' },
  { key: 'turbanhijab', on: 'head', ar: 'تربان زهري', price: 100, who: 'girl' },
  { key: 'flowercrown', on: 'head', ar: 'طوق ورد', price: 50, who: 'girl' },
  { key: 'beret', on: 'head', ar: 'بيريه أحمر', price: 50, who: 'girl' },
  { key: 'strawhat', on: 'head', ar: 'طاقية قش بفيونكة', price: 50, who: 'girl' },
  { key: 'turban', on: 'head', ar: 'عمامة بنية', price: 100, who: 'boy' },
  { key: 'fedora', on: 'head', ar: 'برنيطة', price: 50, who: 'boy' },
  { key: 'gradcap', on: 'head', ar: 'طاقية التخرّج', price: 50 },
  { key: 'buckethat', on: 'head', ar: 'باكيت زيتي', price: 50 },
  { key: 'backcap', on: 'head', ar: 'كاب بالمقلوب', price: 50 },
  { key: 'headphones', on: 'head', ar: 'سماعات راس', price: 50 },
  { key: 'pilotcap', on: 'head', ar: 'طاقية كابتن', price: 50 },
  { key: 'chefhat', on: 'head', ar: 'طاقية شيف', price: 50 },
  { key: 'tiara', on: 'head', ar: 'تاج ناعم وحلق', price: 50, who: 'girl' },
  { key: 'shawl', on: 'head', ar: 'شال زهري', price: 100, who: 'girl' },
  { key: 'blushhijab', on: 'head', ar: 'حجاب زهري بطرحة', price: 100, who: 'girl' },
  { key: 'khimar', on: 'head', ar: 'خمار', price: 100, who: 'girl' },
  { key: 'niqab', on: 'head', ar: 'خمار ونقاب', price: 100, who: 'girl' },
  { key: 'hijab', on: 'head', ar: 'حجاب', price: 50, who: 'girl' },
  { key: 'shemagh', on: 'head', ar: 'شماغ أحمر وعقال', price: 50, who: 'boy' },
  { key: 'ghutra', on: 'head', ar: 'غترة بيضا وعقال', price: 50, who: 'boy' },
  { key: 'beanie', on: 'head', ar: 'طاقية صوف', price: 50 },
  { key: 'cap', on: 'head', ar: 'كاب', price: 50 },
  { key: 'tarboush', on: 'head', ar: 'طربوش', price: 50, who: 'boy' },
  { key: 'crown', on: 'head', ar: 'تاج ذهب', price: 50 },
  { key: 'santaboots', on: 'feet', ar: 'جزمة بابا نويل', price: 100 },
  { key: 'snowboots', on: 'feet', ar: 'بوت ثلج', price: 100 },
  { key: 'iceskates', on: 'feet', ar: 'حذاء تزلّج عالجليد', price: 100 },
  { key: 'hightops', on: 'feet', ar: 'بوط عالي أحمر', price: 100 },
  { key: 'runners', on: 'feet', ar: 'بوط ركض أخضر', price: 100 },
  { key: 'chelsea', on: 'feet', ar: 'بوت شمواه', price: 100 },
  { key: 'platforms', on: 'feet', ar: 'بوط أبيض عالي', price: 100, who: 'girl' },
  { key: 'goldheels', on: 'feet', ar: 'كعب ذهبي', price: 100, who: 'girl' },
  { key: 'flats', on: 'feet', ar: 'باليرينا', price: 50, who: 'girl' },
  { key: 'heels', on: 'feet', ar: 'كندرة كعب', price: 50, who: 'girl' },
  { key: 'loafers', on: 'feet', ar: 'كندرة سودا لامعة', price: 100 },
  { key: 'sandals', on: 'feet', ar: 'صندل جلد', price: 50 },
  { key: 'sneakers', on: 'feet', ar: 'بوط رياضة', price: 100 },
  { key: 'boots', on: 'feet', ar: 'جزمة جلد', price: 100 },
  { key: 'whiteboots', on: 'feet', ar: 'بوت أبيض طويل', price: 100, who: 'girl' },
  { key: 'giftbox', on: 'hand', ar: 'هدية', price: 50 },
  { key: 'candycane', on: 'hand', ar: 'عصاية حلوى', price: 50 },
  { key: 'mittens', on: 'hand', ar: 'كفوف حمرا بفرو', price: 50 },
  { key: 'book', on: 'hand', ar: 'كتب', price: 50 },
  { key: 'coffee', on: 'hand', ar: 'كاسة قهوة', price: 50 },
  { key: 'ball', on: 'hand', ar: 'طابة فوتبول', price: 50 },
  { key: 'briefcase', on: 'hand', ar: 'شنطة شغل', price: 50 },
  { key: 'goldwatch', on: 'hand', ar: 'ساعة ذهب', price: 100 },
  { key: 'bouquet', on: 'hand', ar: 'باقة ورد', price: 50, who: 'girl' },
  { key: 'tote', on: 'hand', ar: 'شنطة قماش', price: 50, who: 'girl' },
  { key: 'goldclutch', on: 'hand', ar: 'شنطة سهرة ذهبية', price: 50, who: 'girl' },
  { key: 'handbag', on: 'hand', ar: 'شنطة إيد بيضا', price: 50, who: 'girl' },
  { key: 'misbaha', on: 'hand', ar: 'مسبحة', price: 50 },
  { key: 'watch', on: 'hand', ar: 'ساعة وإسوارة', price: 50 },
  { key: 'santasack', on: 'back', ar: 'كيس هدايا بابا نويل', price: 100 },
  { key: 'skis', on: 'back', ar: 'زلّاجات', price: 100 },
  { key: 'schoolbag', on: 'back', ar: 'شنطة جامعة جلد', price: 50 },
  { key: 'wings', on: 'back', ar: 'جناحات بيض', price: 100 },
  { key: 'cape', on: 'back', ar: 'رداء بطل أحمر', price: 100 },
  { key: 'guitar', on: 'back', ar: 'جيتار', price: 50 },
  { key: 'bisht', on: 'back', ar: 'بشت أسود مذهّب', price: 100, who: 'boy' },
  { key: 'balloons', on: 'back', ar: 'بالونات', price: 50 },
  { key: 'backpack', on: 'back', ar: 'شنطة ظهر', price: 50 },
  { key: 'oud', on: 'back', ar: 'عود', price: 50 },
  { key: 'santabeard', on: 'face', ar: 'لحية بابا نويل', price: 50, who: 'boy' },
  { key: 'skigoggles', on: 'face', ar: 'نظارات ثلج', price: 50 },
  { key: 'glasses', on: 'face', ar: 'نظارات طبية', price: 50 },
  { key: 'aviators', on: 'face', ar: 'نظارات طيار', price: 50 },
  { key: 'hearts', on: 'face', ar: 'نظارات قلوب', price: 50, who: 'girl' },
  { key: 'sunglasses', on: 'face', ar: 'نظارات شمس', price: 50 },
  { key: 'candyscarf', on: 'neck', ar: 'لفحة حمرا وبيضا', price: 50 },
  { key: 'medal', on: 'neck', ar: 'ميدالية ذهب', price: 50 },
  { key: 'camera', on: 'neck', ar: 'كاميرا', price: 50 },
  { key: 'woolscarf', on: 'neck', ar: 'لفحة صوف', price: 50 },
  { key: 'pearls', on: 'neck', ar: 'عقد لولو', price: 50, who: 'girl' },
  { key: 'kufiya', on: 'neck', ar: 'كوفية فلسطينية', price: 50 },
  { key: 'chain', on: 'neck', ar: 'سلسلة ذهب', price: 50 },
];
const EXTRA = ['hand', 'face', 'neck', 'back'];
export const fits = (c, character = 'boy') => !c.who || c.who === character;
export const clothesIn = (place, character) => CLOTHES.filter((c) => fits(c, character) && (place === 'extra' ? EXTRA.includes(c.on) : c.on === place));
const cloth = (key) => CLOTHES.find((c) => c.key === key);

// What somebody wears is kept as "cap,hoodie,sneakers"; "hartna" (the city's own clothes) adds nothing.
// Only what fits this character: whoever changes from boy to girl keeps the other clothes in the closet.
export function lookOf(outfit, character) {
  const on = new Map();
  for (const key of String(outfit || '').split(',')) if (cloth(key) && fits(cloth(key), character)) on.set(cloth(key).on, key);
  return [...on.values()];
}
// put a piece on (in place of what was there), or take it off when it is already on
export const change = (look, key) => (look.includes(key) ? look.filter((k) => k !== key) : [...look.filter((k) => cloth(k).on !== cloth(key).on), key]);
export const outfitName = (look) => look.join(',') || 'hartna';
export const priceOf = (look) => look.reduce((n, k) => n + cloth(k).price, 0);

// ---- Furniture ---------------------------------------------------------------
// For one's own home, bought once each. A piece is written as 'bed' in the plain design and as 'bed:royal' in another one.
// Keys, prices and `times` are also in hartna_furniture() (046_furniture.sql). The plain design is drawn in home.js, the
// others in home-styles.js. girl: her name for a piece that is something else in her room; names: what it is in a design.
export const STYLES = [
  { key: 'plain', ar: 'عادي', emoji: '🪵', times: 1 },
  { key: 'modern', ar: 'مودرن', emoji: '💠', times: 2 },
  { key: 'heritage', ar: 'تراثي', emoji: '🪔', times: 3 },
  { key: 'royal', ar: 'ملكي', emoji: '👑', times: 5 },
];
export const FURNITURE = [
  { key: 'plant', emoji: '🪴', ar: 'نبتة', price: 25, names: { modern: 'نبتة بورق عريض', heritage: 'شجرة ليمون بجرّة', royal: 'ورد بمزهرية ذهب' } },
  { key: 'rug', emoji: '🧶', ar: 'سجادة', price: 40, names: { modern: 'سجادة دواير', heritage: 'سجادة بنجوم', royal: 'سجادة القصر' } },
  { key: 'curtains', emoji: '🪟', ar: 'برادي', price: 40, names: { modern: 'برادي بإضاءة', heritage: 'برادي مربوطة', royal: 'برادي مخمل بتاج' } },
  { key: 'lamps', emoji: '💡', ar: 'لمبتين وكومودينا', price: 40, names: { modern: 'إضاءة وكومودينا', heritage: 'فوانيس نحاس وكومودينا', royal: 'شمعدانات ذهب وكومودينا' } },
  { key: 'tray', emoji: '🫖', ar: 'صينية شاي', price: 60, names: { modern: 'طاولة شاي مدوّرة', heritage: 'طاولة شاي صدف', royal: 'طاولة شاي رخام وذهب' } },
  {
    key: 'wall', emoji: '🏆', ar: 'رف كاسات', price: 60, names: { modern: 'خلايا ضو عالحيط', heritage: 'صحون نحاس ونجمة', royal: 'لوحة المدينة بإطار ذهب' },
    girl: { emoji: '🦋', ar: 'فراشات عالحيط', names: { modern: 'قلب ضو عالحيط', heritage: 'صحون نحاس ونجمة', royal: 'لوحة المدينة بإطار ذهب' } },
  },
  {
    key: 'hobby', emoji: '⚽', ar: 'فوتبول وأثقال', price: 60, names: { modern: 'سلة وأثقال', heritage: 'عود وطاولة زهر', royal: 'شطرنج ذهب' }, icons: { modern: '🏀', heritage: '🎲', royal: '♟️' },
    girl: { emoji: '✨', ar: 'لمبات زينة وبوف', names: { modern: 'بيانو', heritage: 'عود وطاولة زهر', royal: 'قيثارة ذهب' }, icons: { modern: '🎹', heritage: '🎲', royal: '🎼' } },
  },
  { key: 'walls', emoji: '🧱', ar: 'الحيطان والأرض', price: 100, names: { modern: 'حيطان وأرض بإضاءة', heritage: 'حيطان حجر وبلاط', royal: 'أرض رخام وحيطان قصر' } },
  { key: 'wardrobe', emoji: '🗄️', ar: 'خزانة', price: 120, names: { modern: 'خزانة بمراية', heritage: 'خزانة صدف', royal: 'خزانة قصر' } },
  {
    key: 'desk', emoji: '🖥️', ar: 'مكتب وكمبيوتر', price: 150, names: { modern: 'مكتب ألعاب بشاشتين', heritage: 'مكتب صدف', royal: 'مكتب رخام وذهب' }, icons: { heritage: '🖋️', royal: '🖋️' },
    girl: { emoji: '💻', ar: 'مكتب ولابتوب وورد' },
  },
  { key: 'bed', emoji: '🛏️', ar: 'تخت خشب', price: 200, names: { modern: 'تخت بإضاءة', heritage: 'تخت صدف', royal: 'تخت ملكي بتاج' }, girl: { ar: 'تخت بستارة ودبدوب' } },
  { key: 'majlis', emoji: '🛋️', ar: 'قعدة عربية', price: 250, names: { modern: 'كنب بإضاءة', heritage: 'مجلس خشب وصدف', royal: 'مجلس مخمل وذهب' } },
  { key: 'kitchen', emoji: '🍳', ar: 'مطبخ كامل', price: 250, names: { modern: 'مطبخ مودرن', heritage: 'مطبخ خشب ونحاس', royal: 'مطبخ رخام وذهب' } },
  {
    key: 'corner', emoji: '📺', ar: 'تلفزيون ولعبة فوتبول', price: 300, names: { modern: 'شاشة كبيرة وكرسي ألعاب', heritage: 'تلفزيون بإطار صدف', royal: 'شاشة ذهب وعرش' },
    girl: { emoji: '🪞', ar: 'تسريحة بمراية ولمبات', names: { modern: 'تسريحة بمراية ضو', heritage: 'تسريحة صدف', royal: 'تسريحة الأميرة' } },
  },
];
// everything in one design: { ref, key, emoji, ar, price }. The plain walls and floor are everybody's from the start.
export function furnitureFor(character, style = 'plain') {
  const { times } = STYLES.find((s) => s.key === style);
  return FURNITURE.map((f) => {
    const own = { ...f, ...(character === 'girl' && f.girl) };
    return style === 'plain'
      ? { ref: f.key, key: f.key, emoji: own.emoji, ar: own.ar, price: f.key === 'walls' ? 0 : f.price }
      : { ref: `${f.key}:${style}`, key: f.key, emoji: own.icons?.[style] || own.emoji, ar: own.names[style], price: f.price * times };
  });
}
export const pieceOf = (ref, character) => furnitureFor(character, STYLES.find((s) => s.key === ref?.split(':')[1])?.key).find((f) => f.ref === ref);

// ---- The gift box in the square ------------------------------------------------
// In the order they stand on the wheel. Who wins what is decided by hartna_gift() in 050_gift_box.sql.
export const GIFTS = [
  { key: 'look', emoji: '👕', ar: 'لبسة', won: 'ربحت لبسة كاملة!', note: 'اختارها على ذوقك: لبس وراس وإجرين وإضافات، كلها ببلاش.', go: '👕 اختار لبستك' },
  { key: 'money:250', emoji: '🪙', ar: '250', won: 'ربحت 250 قرش!', note: 'انضافت على مصاريك.' },
  { key: 'house', emoji: '🏠', ar: 'بيت', won: 'ربحت بيت! 🤩', note: 'أندر هدية بالصندوق. بيت بالمدينة واسمك فوقه.' },
  { key: 'stall', emoji: '🛒', ar: 'بسطة', won: 'ربحت بسطة!', note: 'صارت باسمك بسوق البسطات، وبتزيد دخلك 3 قروش بالساعة.' },
  { key: 'money:500', emoji: '💰', ar: '500', won: 'ربحت 500 قرش!', note: 'انضافت على مصاريك.' },
  { key: 'car', emoji: '🚗', ar: 'سيارة', won: 'ربحت سيارة! 🤩', note: 'صارت تمشي بشوارع المدينة واسمك فوقها.' },
  { key: 'shop', emoji: '🏪', ar: 'دكان', won: 'ربحت دكان! 🤩', note: 'صار باسمك، وبيزيد دخلك 8 قروش بالساعة.' },
];

// ---- The leaderboard ---------------------------------------------------------
// Same rules as hartna_wealth() and hartna_close_week() in supabase/migrations/011_mall.sql:
// wealth = live money + the price of everything bought (gifts count as 0), the city's own accounts left out.
export const LEADERS = 10;
const NOT_RANKED = [INSTAGRAM, 'fawzi_1_1']; // keep in sync with settings.board_exclude

const pricePaid = (a, apartmentPrice) => {
  if (a.gift) return 0;
  if (a.type === 'mallshop') return MALL.shopPrice;
  if (a.type === 'apartment') return apartmentPrice;
  if (a.type === 'furniture') return pieceOf(a.ref)?.price || 0;
  if (a.type === 'outfit') return cloth(a.ref)?.price || 0;
  return SHOP.find((i) => i.key === a.type)?.price || 0;
};

export const wealthOf = (r, apartmentPrice = 0) => moneyNow(r) + r.assets.reduce((n, a) => n + pricePaid(a, apartmentPrice), 0);

export function rankByWealth(list, apartmentPrice = 0) {
  return list
    .filter((r) => !NOT_RANKED.includes(r.username))
    .map((resident) => ({ resident, wealth: wealthOf(resident, apartmentPrice) }))
    .filter((x) => x.wealth > 0)
    .sort((a, b) => b.wealth - a.wealth || a.resident.number - b.resident.number);
}

// People whose idea was built in the city: their home is decorated and says so. It is a prize, not something to buy.
export const HONOURS = { karamabughname: 'مؤسس المسجد' };
