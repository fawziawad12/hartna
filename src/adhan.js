import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';

// The call to prayer, at the times of Makkah (Umm al-Qura calendar), the same moment for everybody in the city.
const MAKKAH = new Coordinates(21.4225, 39.8262);
const NAMES = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const RECORDINGS = {
  fajr: { url: './audio/adhan-fajr.mp3', seconds: 263 }, // the one with «الصلاة خير من النوم»
  other: { url: './audio/adhan.mp3', seconds: 231 },
};
const MUEZZIN = 'مشاري العفاسي (إسلام ويب)'; // the source has to be named, see public/credits.txt

const makkahDate = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', year: 'numeric', month: 'numeric', day: 'numeric' });
const hijriMonth = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { timeZone: 'Asia/Riyadh', month: 'numeric' });

export function prayerTimes(now = new Date()) {
  const part = Object.fromEntries(makkahDate.formatToParts(now).map((p) => [p.type, Number(p.value)]));
  const t = new PrayerTimes(MAKKAH, new Date(part.year, part.month - 1, part.day), CalculationMethod.UmmAlQura());
  // in Ramadan, Umm al-Qura has Isha two hours after Maghrib instead of an hour and a half
  const ramadan = parseInt(hijriMonth.format(t.maghrib), 10) === 9;
  return { fajr: t.fajr, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: ramadan ? new Date(+t.isha + 30 * 60000) : t.isha };
}

const call = (prayer, start) => ({ id: `${prayer}${+start}`, start: +start, text: `🕌 أذان ${NAMES[prayer]} بتوقيت مكة · ${MUEZZIN}`, ...(RECORDINGS[prayer] || RECORDINGS.other) });

// the call to prayer that is going on now, or null
export function callNow(now = new Date()) {
  for (const [prayer, start] of Object.entries(prayerTimes(now))) {
    const c = call(prayer, start);
    if (now >= start && now < c.start + c.seconds * 1000) return c;
  }
  return null;
}

// for the admin: hear one now
export const testCall = (prayer) => (NAMES[prayer] ? call(prayer, Date.now()) : null);
