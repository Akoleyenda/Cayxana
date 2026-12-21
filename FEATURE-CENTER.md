# Çayxana — Mərkəzi funksiya idarəetməsi

Baş admin üçün `#featureadmin`: 155 ayrıca ayar, 10 kateqoriya, mətn axtarışı, effektiv aktiv/deaktiv sayları, valideyn funksiyadan asılılıq, mərhələli dəyişiklik, filtr/kateqoriya üzrə toplu aç-bağla, Sadə Çayxana rejimi, bütün ayarları aç və son dəyişiklikləri geri qaytar.

- Mövcud ayarlar və qiymətlər olduğu kimi qalır. Heç bir funksiya avtomatik söndürülmür.
- Ayarların bir server əməliyyatında atomik saxlanması, baş admin yoxlanması, son giriş təsdiqi, köhnə sessiya ilə yazma münaqişəsi, audit qeydi və geri qaytarma.
- Mövcud adminin premium qiymət redaktoru ilə eyni satış bayraqları, klassik bot ayarları, qeydiyyat, söyüş filtri və saatlıq bonus ayarları istifadə edilir. Bal/AZN məbləğləri dəyişdirilmir.
- Əsas giriş, profil, çıxış, şikayət, bloklama, ban apellyasiyası, əməliyyat tarixçəsi, ödənilmiş hədiyyə qəbulu, bankdan bal çıxarma və admin idarəetməsi qorunur.
- İstifadəçi menyuları, yeni girişlər, birbaşa hash marşrutları, müvafiq form və düymələr, serverlə işləyən Club / Premium / şəkil API-ləri mərkəzi ayarları izləyir. Aktiv səhifənin ayarları dəyişdikdə yenidən yüklənir, kamera/səs kimi səhifə resursları mövcud cleanup vasitəsilə bağlanır.
- Planlı iş vaxtı çatanda onun növü söndürülübsə göndərilmədən bloklanmış kimi tarixçədə saxlanılır. Əvvəl satın alınmış premium effektlər və hədiyyələr silinmir.
- Gündəlik tapşırıqlar əvvəlki kodda sərt söndürülmüş və aktiv olmayan funksiyadır; işlək olmayan ayrıca mükafat açarı uydurulmur.
- `database.rules.json` əlavə birbaşa Firebase yazma qorumasını (məsaj, hədiyyə, yeni qeydiyyat, oyun, otaq, köçürmə və s.) ehtiva edir. Qaydalar repozitoriyada hazırlanıb; Firebase layihəsinə ayrıca deploy olunmalıdır. Vercel deploy RTDB qaydalarını avtomatik yeniləmir. Köhnə birbaşa Firebase oxuma və owner/admin irsi icazələri tam server miqrasiyası deyil.
- 33 Node test imitasiya edilmiş RTDB ilə keçib; canlı admin hesabı, autentifikasiya, Firebase qayda deploy/emulator və mobil cihaz qəbul testi ayrıca tələb olunur.
