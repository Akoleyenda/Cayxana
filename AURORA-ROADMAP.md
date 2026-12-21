# Aurora 201–300 — inkişaf planı

Bu buraxılış: Aurora / Okean / Gün batımı və əvvəlki palitra; Music Soul profilini qoruma; yeni cihaz-lokal oyun və mesaj alətləri. Bal/AZN ödəniş axını dəyişməyib. `Hazır` burada yeni yerli funksiyanın kod səviyyəsində hazır olduğunu bildirir; brauzerdə və real hesabda tam qəbul sınağı hələ tələb olunur. `İlkin` məhdud prototipdir. `Plan` bu buraxılışda həyata keçirilməyib. Botlar açıq şəkildə virtual olduğu göstərilməlidir; oyun rekordları server balına çevrilmir.

İkinci buraxılış: autentifikasiyalı server əməliyyatları, musiqi mərkəzi, mövzulu icmalar, profil kartı, admin təklifləri/tapşırıqları və bot aktivlik cədvəli. `Hazır` kod və lokal test səviyyəsini bildirir; real hesabla tam qəbul testi aparılmayıb. Məlumatların baza qaydaları dəyişdirilməyib, mövcud receipt qiymətləri uydurulmur.

Üçüncü buraxılış: fotoalbom, planlı mesaj növbəsi, kosmetik kolleksiya və mübadilə, profil görünüşü, viktorina yaradıcısı, komandalar, DJ statistika, konsert reaksiyaları, otaq əlavələri, studiya və admin endirim cədvəli. Endirim və VIP hədiyyəsi yalnız səlahiyyətli adminin seçimi ilə tətbiq olunur; standart qiymət və balans əməliyyatlarının qaydası dəyişmir. Bəzi böyük ideyalar məhdud ilkin versiyadır. Server testləri imitasiya edilmiş RTDB ilə aparılıb, real hesabda qəbul testi tələb olunur.

Dördüncü buraxılış: yeni premium alışların məxfi qiymət jurnalı, qəbz yoxlaması, həssas server admin əməliyyatlarında yenidən giriş təsdiqi, canlı admin/premium önizləməsi, perspektivli paylaşılan şəhər, kəsişən krossvord, 7 hissəli tangram, hədəf trayektoriyası və fərdi panel. Köhnə birbaşa Firebase balans əməliyyatları yenidən qurulmayıb. 20 lokal məntiq testi və sintaksis yoxlaması; real hesabda tam qəbul testi hələ tələb olunur.


Beşinci buraxılış: bütün qalan maddələr üçün funksional təkmilləşdirmələr bir commit-də. 28 avtomatlaşdırılmış test imitasiya edilmiş RTDB-də keçib; real hesab, Vercel mühiti, kamera və YouTube cihaz qəbul testi ayrıca tələb olunur. Yeni özəl məlumat yolları Firebase qaydalarında məhdudlaşdırılıb; indeksləri tətbiq etmək üçün Firebase layihəsinin qayda deploy-u ayrıca tələb olunur. Daimi planlayıcı üçün Vercel CRON_SECRET mühit dəyəri və etibarlı periodik çağırış ayrıca konfiqurasiya edilməlidir. Lisenziyalı kataloq və native saat tətbiqi üçün ayrıca hüquq/mühit lazımdır.

## Mesajlar
- 201. Planlı mesaj — Genişləndirilib (məhdudiyyət qalır): Serverdə saxlanan planlı mesaj, alıcı blok/ban yoxlaması, birdəfəlik icra və ləğv. Aktiv sayt iştirakçısı işlədir; sayt boş olduqda CRON_SECRET ilə /api/aurora-jobs üçün xarici planlayıcı qoşulmalıdır.
- 202. Göndərilən mesajı redaktə — Hazır (server): öz mətn mesajı, 15 dəqiqə, blok/mute yoxlanışı; inbox köhnə qısa mətnini saxlaya bilər
- 203. Rəngli reaksiyalar — Hazır: rəngli reaksiya kapsulları
- 204. Şəxsi saxlanılan mesajlar — Hazır (şəxsi/cihaz-lokal)
- 205. Səs sürəti — Hazır (şəxsi/cihaz-lokal)
- 206. Şəxsi söhbət adı — Hazır (şəxsi/cihaz-lokal)
- 207. Animasiyalı cavablar — Hazır (kod/test): Cavab sitatında yumşaq animasiya, azaldılmış hərəkət ayarına hörmət.
- 208. Ortaq fotoalbom — Hazır (server): qarşılıqlı dostlar üçün 10 şəkillik ortaq albom, blok yoxlaması
- 209. Spoiler — Hazır (şəxsi/cihaz-lokal)
- 210. Avtomatik qaralama — Hazır (şəxsi/cihaz-lokal)

## Musiqi
- 211. Musiqi zövqü statistikası — Hazır (server): son 200 playlist mahnısı üzrə janr və səsvermə statistikası, dinləmə müddəti deyil
- 212. Ortaq playlist — Hazır (server): ortaq YouTube mahnı siyahısı, son 200 mahnı
- 213. Mahnının saniyəsinə şərh — Hazır (server): saniyə ilə şərh və həmin saniyəyə YouTube linki
- 214. Gündəlik Top 20 — Hazır (server): son 24 saat səsverməsi, son 200 əlavə olunan mahnıdan Top 20
- 215. Radio şou planı — Genişləndirilib (məhdudiyyət qalır): Radio sahibi mahnını Bakı vaxtı üzrə serverdə planlaşdırır; mövcud YouTube otağına sinxron startAt göndərilir. Tam boş sayt üçün ayrıca planlayıcı tələb olunur.
- 216. Janr icmaları — Hazır (server): 7 janr icmasında mövzulu paylaşımlar
- 217. Mahnı həsr etmək — Hazır (server): playlistdə ictimai həsr mətni
- 218. DJ səs keçidləri — Genişləndirilib (məhdudiyyət qalır): Musiqi otağında könüllü cihaz-lokal Virtual DJ mahnı elanı. Brauzerin səs sintezi ilə; uzaqdan ayrıca canlı DJ səs yayımı deyil.
- 219. Sevimli ifaçılar — Hazır (şəxsi/cihaz-lokal)
- 220. Aylıq DJ reytinqi — Hazır (server): aylıq DJ reytinqi, son 200 playlist mahnısı və həmin ay səsverməsi əsasında

## Oyunlar
- 221. Ping-pong — Hazır (şəxsi/cihaz-lokal)
- 222. Qüllə — Hazır (şəxsi/cihaz-lokal)
- 223. Mini qolf — Hazır (şəxsi/cihaz-lokal)
- 224. Maneəli maşın yarışı — Hazır (şəxsi/cihaz-lokal)
- 225. Rəngli toplar — Hazır (şəxsi/cihaz-lokal)
- 226. Tangram — Hazır (cihaz-lokal): yeddi həndəsi tangram hissəsi, sürüşdürmə, fırlatma, kvadrat birləşdirmə
- 227. Oxatma hədəfi — Hazır (cihaz-lokal): virtual hərəkətli hədəf, tutub buraxma və sadə cazibə trayektoriyası
- 228. Krossvord — Hazır (cihaz-lokal): kəsişən 6 üfüqi söz və şaquli Azərbaycan sözü
- 229. Reaksiya dueli — Hazır (cihaz-lokal): 5 raund simulyasiya edilmiş virtual rəqibə qarşı reaksiya dueli
- 230. Sürüşən pazl — Hazır (şəxsi/cihaz-lokal)

## Profil
- 231. Musiqi zövqü kartı — Hazır (server): ictimai musiqi kartı
- 232. Ziyarətçi salamı — Hazır (server): könüllü ictimai profil salamı
- 233. Nişan kolleksiyası — Hazır: 100 oyun nişanı və server kosmetik kolleksiya
- 234. Ortaq xatirə qalereyası — Hazır (server): iki dostun ortaq xatirə albomu
- 235. Nick simvolları — Hazır (server): kolleksiyadan nick simvolu seçimi
- 236. Həftəlik aktivlik təqvimi — Hazır (cihaz-lokal): bu yeniləmədən sonra bitirilən oyunların həftəlik aktivlik təqvimi
- 237. Profil palitrası — Hazır (server): profil üçün 4 palitra və əsas görünüş; Music Soul strukturu qalır
- 238. Əhvalın avtomatik sıfırlanması — Hazır: yeni əhval 24 saatdan sonra profildə gizlənir, köhnə qeydlər dəyişmir
- 239. Sevimli oyun vitrini — Hazır (server): profildə maksimum 3 sevimli oyun vitrini
- 240. Albom profili — Hazır (server): könüllü ictimai profil fotoalbomu

## Mağaza
- 241. Hədiyyə kartları — Hazır (kod/test): Alıcısı müəyyən Bal/AZN hədiyyə kartı; server balansdan çıxır, tək istifadə kodu ilə alıcı qəbul edir. AZN daxili kreditdir.
- 242. Gündəlik endirimlər — Hazır (server): admin aktivləşdirəndə gündəlik rotasiya olunan 5–50% endirim; server qiyməti təkrar yoxlayır
- 243. Məhdud premium paket — Hazır (kod/test): Adminin qiymət, valyuta, müddət və say seçdiyi məhdud Gold + Mega + VIP paketi; server stok rezervasiyası və birdəfəlik qəbz.
- 244. VIP hədiyyə — Hazır (kod/test): Cari premium VIP qiyməti ilə dost üçün alınan, qəbul kodlu VIP hədiyyə; mövcud admin hədiyyəsi qalır.
- 245. Canlı önizləmə — Hazır: premium xidmətlərdə profil, ləqəb effekti, rəng, gradient, status və fon canlı nümunəsi
- 246. Rəqəmsal inventar — Hazır (server): kosmetik inventar
- 247. Sevimli xidmətlər — Hazır (şəxsi/cihaz-lokal)
- 248. Kombin dəstləri — Hazır (server): simvol, palitra və jest kombini
- 249. Fon kolleksiyaları — Hazır (server): profil fonları və aylıq DJ qalib fonu
- 250. Virtual əşya mübadiləsi — Hazır (server): iki dost arasında qəbul tələb edən atomik kosmetik əşya mübadiləsi

## Virtual otaqlar
- 251. Virtual küçə — Hazır (kod/test): Ayrı küçə görünüşü, könüllü ziyarətçi siyahısı, gəzinti/söhbət mövzuları, ictimai paylaşım və bəyənmə.
- 252. Terras — Hazır (kod/test): Terras görünüşü, çay/qəhvə/musiqi mövzusu, könüllü iştirak, paylaşım və reaksiya.
- 253. Çimərlik — Hazır (kod/test): Çimərlik səhnəsi, cihazda orijinal sintez olunan dalğa səsi, gündəlik paylaşım və iştirak.
- 254. Butik — Hazır (kod/test): Butik görünüşü, stil müzakirələri, aktiv kolleksiya və görünüş alətlərinə keçid.
- 255. Lisenziyalı virtual kino — Genişləndirilib (məhdudiyyət qalır): Sinxron YouTube seansı: sahibi seçir, dayandırır/davam etdirir; iştirakçı özü dinləməyə başlayır. Məzmun lisenziyası alınmayıb.
- 256. Sərgi — Hazır (kod/test): İstifadəçi icazəli JPEG əsərini yükləyir, sərgidə nümayiş, reaksiya və moderasiya.
- 257. Musiqi studiyası — Hazır (kod/test): Studiya məkanı, ritm/vokal/melodiya müzakirəsi və mövcud işlək orijinal ritm studiyası.
- 258. Piknik otağı — Hazır (kod/test): Piknik mövzusu, könüllü ziyarət və birgə proqram paylaşımı.
- 259. Yaradıcılıq qalereyası — Hazır (kod/test): Orijinal və icazəli əsərlərin JPEG qalereyası; paylaşım, bəyənmə, silmə.
- 260. Kitabxana — Hazır (kod/test): Kitab tövsiyəsi, orijinal qısa yazı və HTTPS mənbə, hüquq təsdiqi.

## Nailiyyətlər
- 261. 100 nişan — Hazır (cihaz-lokal): 10 oyun × 10 təcrübə nişanı
- 262. Şəxsi oyun rekordları — Hazır (şəxsi/cihaz-lokal)
- 263. Aktiv dost qrupları — Hazır (kod/test): Yeni viktorina nəticələrindən həftəlik komanda xalı və fəal üzv sayı; köhnə xallar ümumi reytinqdə qalır.
- 264. Aylıq musiqi nailiyyəti — Hazır: aylıq musiqi göstəriciləri və 5 playlist mahnısı meyarı
- 265. İcma dəstək nişanı — Hazır (kod/test): Mövcud icma paylaşımları və başqalarının mahnılarına səs göstəricisinə əsaslanan profil aktivlik nişanı; ödənişsiz.
- 266. Qalib örtüyü — Hazır (server): aylıq DJ liderinin təsdiqlənən qızılı profil fonu
- 267. Qeydiyyat ildönümü — Hazır (server): qeydiyyatdan 365 gün keçdikdə pulsuz Tac nişanı
- 268. Oyun səviyyələri — Hazır (şəxsi/cihaz-lokal)
- 269. Komanda rekordları — Hazır (server): serverdə hesablanan viktorina komanda xalları; əyləncə reytinqi
- 270. Aktivliklə avatar aksesuarları — Hazır (server): mahnı aktivliyi və qeydiyyat müddəti ilə açıla bilən kosmetik nişanlar

## Botlar
- 271. Təlim botu — Hazır (cihaz-lokal): hazır cavablı virtual köməkçi, bölmə bələdçisi
- 272. Musiqi aparıcısı — Genişləndirilib (məhdudiyyət qalır): Virtual DJ səs elanı və sahibi tərəfindən serverdə planlaşdırılan radio mahnısı; otağın mövcud avto-pleylisti qalır.
- 273. Viktorina botu — Hazır (cihaz-lokal): 5 suallıq viktorina botu
- 274. Əmr köməkçisi — Hazır (cihaz-lokal): 7 mövzulu əmr köməkçisi
- 275. Bot şəxsiyyətləri — Hazır: dörd maraq profilli hazır ssenari bot cavabları
- 276. Xəta botu — Hazır (kod/test): İnternet, kamera/mikrofon, audio, server gecikməsi və admin funksiyalarının vəziyyətini yoxlayan diaqnostika köməkçisi.
- 277. Xatırlatma botu — Genişləndirilib (məhdudiyyət qalır): Server xatırlatma növbəsi və növbəti aktiv girişdə xəbərdarlıq; bağlı brauzer üçün push infrastrukturu yoxdur.
- 278. Avtomatik rəqiblər — Hazır (cihaz-lokal): ping-pong və reaksiya oyunlarında virtual rəqib
- 279. Bot aktivlik cədvəli — Hazır (server ayarı): Bakı saatı üzrə bot aktivlik cədvəli
- 280. Admin ssenari redaktoru — Hazır (kod/test): Fərdi virtual bot üçün 5 açar söz → cavab ssenarisi; standart cavab da qalır.

## Admin
- 281. Qiymət tarixçəsi — Hazır (server): son 250 audit qeydi içində qiymət dəyişiklikləri
- 282. Alış tarixçəsi — Hazır (server): yeni premium alışların məxfi qiymət jurnalı və qəbz uyğunluğu; köhnə qəbzlərdə qiymət göstərilmir
- 283. Balans əməliyyatı auditi — Genişləndirilib (məhdudiyyət qalır): Yeni premium, kartlar, limitli paket, admin balans əlavəsi/çıxışı və m10 təsdiqi server qəbzi; köhnə oyun/bonus/bank/köçürmə əməliyyatları tam jurnal deyil.
- 284. İki addımlı təsdiq — Genişləndirilib (məhdudiyyət qalır): Club/Premium və yeni klassik balans, ödəniş, rütbə və ban/mute əməliyyatları 5 dəqiqəlik təzə giriş tələb edir; qalan klassik Firebase admin yazıları, parol admin xidməti və ayrıca MFA tam miqrasiya edilməyib.
- 285. Avtomatik kampaniya — Hazır (server): vaxtı təyin edilən kampaniya elanları və adminin aktivləşdirdiyi gündəlik endirim
- 286. Dəyişiklik önizləməsi — Hazır: Admin PRO rənglərinin yayımdan əvvəl lokal canlı önizləməsi
- 287. Dizaynı geri qaytarmaq — Hazır (server): bu yeniləmədən sonra admin dizayn rəng dəyişikliyini geri qaytarmaq
- 288. İstifadəçi təklifləri — Hazır (server): şəxsi təklif göndərmək, admin cavab statusu
- 289. Fırıldaq aşkarlanması — Genişləndirilib (məhdudiyyət qalır): Qəbz uyğunluğu, bağlanmamış alışlar, hədiyyə, m10 və admin ödəniş qeydlərinin yoxlanması; avtomatik ban deyil.
- 290. Admin tapşırıqları — Hazır (server): admin tapşırıqları və tamamlandı statusu

## Böyük sistemlər
- 291. Virtual dünya — Genişləndirilib (məhdudiyyət qalır): Perspektivli şəhər, 3 saniyəlik şəbəkə mövqeləri və interpolasiya. Tam fasiləsiz 3D mühərrik deyil.
- 292. Canlı jest avatarı — Genişləndirilib (məhdudiyyət qalır): Könüllü yerli kamera hərəkət analizi ilə sağ/sol avatar animasiyası; biometrik AI və şəbəkə yayımı deyil.
- 293. Oyun yaradıcısı — Hazır (server): 1–5 suallıq dərc edilə bilən viktorina yaradıcısı, serverdə cavab yoxlaması; ümumi oyun mühərriki deyil
- 294. Fərdi idarə paneli — Hazır (cihaz-lokal): 10 fərdi panel vidceti, göstər/gizlət və sıralama
- 295. İnteraktiv konsert — Genişləndirilib (məhdudiyyət qalır): Tədbir elanı, iştirak, alqış və təşkilatçıya məxsus mövcud canlı musiqi/səsli səhnə bağlantısı; yeni müstəqil video yayım infrastrukturu yoxdur.
- 296. Otaq plagin sistemi — Hazır (server): otaq sahibinin idarə etdiyi hazır sorğu, mövzu, playlist və tədbir əlavələri; kənar kod icra edilmir
- 297. Ağıllı saat tətbiqi — Genişləndirilib (məhdudiyyət qalır): Kompakt mobil/saat brauzer görünüşü və Bakı saatı, server xatırlatma linki. Native Wear OS/watchOS tətbiqi deyil.
- 298. Lisenziyalı media mərkəzi — Genişləndirilib (məhdudiyyət qalır): Şəxsi icazəli YouTube link kitabxanası, ictimai kino və istifadəçinin hüququ olan şəkil/mətn; müqaviləli media kataloqu deyil.
- 299. Ayrı icmalar — Hazır (server): 17 ayrıca mövzulu ictimai paylaşım icması
- 300. Yaradıcılıq studiyası — Hazır (cihaz-lokal): öz orijinal ritmini yaratmaq, temp, playback və yazı dəftəri
