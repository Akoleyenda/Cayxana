# Çayxana — quraşdırma (təxminən 15 dəqiqə)

## 1. Firebase layihəsi
1. console.firebase.google.com → **Add project** → ad: `cayxana`.
   (CeyRav-ın layihəsini istifadə etmə: qaydalar onunkuları əvəz edər.)
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Realtime Database → Create database** (Belgium) → "locked mode".
4. Realtime Database → **Rules** → içini sil, `database.rules.json` faylının hamısını yapışdır → **Publish**.
5. ⚙️ **Project settings → Your apps → Web (</>)** → app əlavə et → göstərilən `firebaseConfig`-i `config.js`-ə yapışdır.

## 2. Sayta qoymaq (Vercel)
1. vercel.com → **Add New → Project → Deploy (Drop)** → bu qovluğu (və ya zip-i) at.
2. Sayt ünvanını kopyala (məs. `cayxana.vercel.app`).
3. Firebase → Authentication → **Settings → Authorized domains → Add domain** → həmin ünvanı yaz.

## 3. Özünü admin et
1. Saytda qeydiyyatdan keç.
2. **Profilim** səhifəsinin altında **UID** yazılıb — kopyala.
3. Firebase → Realtime Database → **Data** → kökdə `+` → açar: `admins`, onun içində açar: *sənin UID*, dəyər: `true`.
4. Saytı yenilə — yuxarıda qalxan ikonu (Admin panel) çıxacaq.
5. Admin paneldə **Mağaza qiymətləri**ni doldur və yadda saxla (məs. Rəngli nick 50000 bal / 2 AZN).

## 4. Mahnı axtarışı (YouTube açarı)
1. console.cloud.google.com → Firebase-in eyni layihəsini seç.
2. **APIs & Services → Library → "YouTube Data API v3" → Enable.**
3. **Credentials → Create credentials → API key.**
4. Açarı məhdudlaşdır: **Application restrictions → Websites** → `https://cayxana.vercel.app/*`;
   **API restrictions → YouTube Data API v3**.
5. Açarı `config.js`-də `YOUTUBE_API_KEY`-ə yaz və saytı yenidən yüklə.
   Açar olmasa da, YouTube linkini yapışdırmaq işləyir.

## Bilməli olduqların
- Gündə ~100 YouTube axtarışı pulsuzdur; eyni axtarış 7 gün yaddaşdan gəlir və limiti yemir.
- AZN-i istifadəçiyə admin paneldən sən yazırsan (ödənişi əl ilə qəbul edib).
- Söyüş siyahısını `config.js`-də `BAD_WORDS`-də dəyiş.
