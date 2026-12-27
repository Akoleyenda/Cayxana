# Çayxana

Dostlarla eyni anda YouTube dinləmək, danışmaq və domino oynamaq üçün sayt və Android tətbiqi.

| Fayl | Nə edir |
|---|---|
| `app.js` | Giriş, sessiya, ana səhifə, yönləndirmə |
| `core.mjs` | Firebase, ikonlar, pəncərələr, YouTube axtarışı |
| `room.mjs` | Otaq: birgə video, söhbət, növbə, ayarlar |
| `domino.mjs` | Otağın içindəki domino və bot |
| `dboard.mjs` | Domino daşlarının masaya düzülüşü |
| `voice.mjs` | Səsli və kameralı söhbət (WebRTC, ən çox 6 nəfər) |
| `people.mjs` | Dostlar, yazışma, profil, qalereya |
| `picker.mjs` | Mahnı seçimi |
| `admin.mjs` | Admin paneli |
| `api/` | Vercel funksiyaları: `photo`, `album`, `turn`, `setpass` |

Baza qaydaları `database.rules.json` faylındadır. Otaqlar `rooms/{id}` (`v: 2`), masalar `tables/rm_{otaq}` altındadır.
Son adam çıxanda otaq, söhbəti və masası silinir.

Köhnə sayt `kohne-cayxana-27-12-2026` budağındadır.
