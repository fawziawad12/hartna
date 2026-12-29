# مدينتنا · Madinatna

مدينة عربية قديمة ثلاثية الأبعاد بتكبر مع متابعين [@madinatna.city](https://www.instagram.com/madinatna.city/). كل واحد بيعلّق على إنستغرام بيصير ساكن بالمدينة: بيبلّش بموبايل بس، وبيمشي بالأزقة واسمه فوق راسه.

A 3D old Arabic neighbourhood (Three.js) that grows with an Instagram community. Phase 1: the map.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (deploy to Vercel / Netlify as-is)
```

## Admin mode

Visitors only see orbit, tour, follow, shop and names. Open the site once with `?admin=hartna-admin` to unlock the admin buttons in that browser (reels 9:16, clean recording, manual day/night); `?admin=off` locks them again. Esc leaves recording mode. This only hides buttons; it is not a security feature.

Day and night follow the real time in Riyadh (Asia/Riyadh).

## Money and shop

Money is virtual and is earned only while a character works: a daily shift of 8 hours for everybody (it starts at another hour for each resident, so the city always moves), and 4 more hours from every visit of its owner. An hour of work pays 4 🪙 plus the income of anything they own; food, 16 a day, comes out of the shift (`src/economy.js`, `supabase/migrations/026_work_hours.sql` and `032_shifts_around_the_clock.sql`). Buying works once the Supabase backend is connected (below); without it the shop only shows prices.

## Backend (Supabase, free)

1. Create a project on supabase.com (region Frankfurt).
2. SQL Editor: paste `supabase/schema.sql` and Run (safe to re-run).
3. Set the admin password (SQL Editor, change the text):
   `insert into settings values ('admin_password_hash', encode(extensions.digest('YOUR-PASSWORD','sha256'),'hex')) on conflict (key) do update set value = excluded.value;`
4. Put the Project URL and anon key in `src/config.js`, build and deploy.
5. Instagram: when you have a long-lived Instagram token (Instagram API with Instagram Login, professional account),
   `insert into settings values ('ig_token', 'TOKEN') on conflict (key) do update set value = excluded.value;`
   Comments are then pulled every 5 minutes automatically: new commenters join the city, each comment pays +50 (max 10 a day), and a login code in a comment logs that person in.

How login works: a visitor types their Instagram username, gets a code like `HRT-4821`, and comments it on any post. When the comment arrives, the site gives them a session; no passwords. Until Instagram is connected, the admin can approve a code by hand (admin tools in 👤 حسابي, admin mode only).

All game rules live in two places that must agree: `src/economy.js` (what the site shows) and `hartna_price` / `hartna_income` in `supabase/schema.sql` (what the server charges).

## Controls

| Key | Button | |
|---|---|---|
| O | 🌀 دوران | Orbit (drag / zoom), slow auto-rotate |
| arrows / WASD, wheel | the whole city | Slide the view, zoom |
| arrows / WASD, Shift, wheel | 🎮 امشي | Walk with your own character (signed in; a thumb stick on phones). Players walking at the same time see each other: `src/live.js` + `031_walk_together.sql` |
| C | 🎬 جولة | Cinematic fly-through, loops (for reels) |
| F | 🚶 لحّق ساكن | Follow a resident (or click anyone in the street) |
| N | 🌙 ليل/نهار | Day ↔ night |
| L | 🏷️ الأسماء | Show / hide name tags |
| R | 📱 ريلز 9:16 | Vertical 9:16 frame for screen-recording reels |
| H | 👁️ تسجيل | Hide all UI for a clean recording |

URL options: `?mode=cinema`, `?time=night`, `?reels`, `?followers=25000` (preview minaret growth), `?duration=90` (fly-through length in seconds).

## Data: `public/data/residents.json`

Only real followers live in the city. To add someone, add a line at the END of the list (order = join order):

```json
{
  "instagram": "whatif_dream",
  "followers": 5,
  "residents": [
    { "username": "mo_awad0", "name": "مُحَمَّد عَواد" },
    { "username": "fawzi_1_1", "name": "Fawzi" }
  ]
}
```

- The city has exactly **100 buildings**. The first 100 residents each get one free building (a small one-person house, two floors, with their name and a flag on the roof); the nearest buildings to the square go to the earliest residents. The rest of the land is empty foundations for future growth.
- Resident #101 and after start with only a phone 📱.
- Optional per resident: `joinedAt`, `money` (virtual), `assets`.

Later phases: an Instagram comments webhook will append residents to this data; the economy (phase 3) adds owned places as assets with a plot id, e.g. `{ "type": "stall", "plotId": "stall-12" }`, and the city shows the owner's name over that plot. The ladder lives in `src/economy.js`: 📱 phone → 🛒 stall → 🏪 shop → 🏠 house → 🚗 car → 🏢 building → 🏙️ tower.

The city is generated from a fixed seed, so plot ids (`stall-1` … `stall-78`, `house-<block>-<n>`) are stable between loads, and each house has its own random stream so changing one never reshapes the others.

## The minaret

The minaret in the square grows with the follower count (`src/minaret.js`): about 26 m at the start, 45 m at 1k, 75 m at 10k and 110 m at 1M followers.

## The mosque

`src/mosque.js`: مسجد كرم, the idea with the most likes on reel 4, by @karamabughname. Players walk into it. It stands in the south-western corner, straight with the streets; only the inside is turned: the mihrab wall and the rows of the carpet face the qibla (160.7° from north), the minbar stands to the right of the mihrab, and women have a door and a place of their own. Inside: shoes off, hijab for girls, no running and no music, and no names over people's heads. No verses on the walls, no pictures of living beings, nothing for sale. A marble way (`_way`) leads to it along the souq street, from the square and from the market gate, through an arch and the garden.

The writer's home gets a decoration of its own: `HONOURS` in `src/economy.js`, drawn by `honourHome` in `src/mall.js`.

## The university

`src/university.js`: جامعة الشام, the idea with the most likes on the stadium reel, by @ha_alhusein. It has land of its own behind the northern wall, with a gate (`NORTH_GATE`) and roads wide enough for cars: a main building with a clock tower (Riyadh time), four faculties, a green and parking. People walk everywhere on the land; the doors are closed («الافتتاح قريباً») until studying is built. The server must know the larger map: `048_walk_to_university.sql`.

`src/worksite.js`: the building site in the square, rising out of a huge wrapped present, until the tree with the presents stands there.

## Files

- `src/city.js`: alleys, houses, domes, mashrabiyas, lanterns, shops, arches, khan, walls, oasis
- `src/residents.js`: walking residents with name tags
- `src/minaret.js`: the landmark that grows
- `src/cinematic.js`: the reel camera path
- `src/economy.js`: progression ladder and data model
