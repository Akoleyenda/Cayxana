# Aurora 201–300 — inkişaf planı

Bu buraxılış: Aurora / Okean / Gün batımı və əvvəlki palitra; Music Soul profilini qoruma; yeni cihaz-lokal oyun və mesaj alətləri. Bal/AZN ödəniş axını dəyişməyib. `Hazır` burada yeni yerli funksiyanın kod səviyyəsində hazır olduğunu bildirir; brauzerdə və real hesabda tam qəbul sınağı hələ tələb olunur. `İlkin` məhdud prototipdir. `Plan` bu buraxılışda həyata keçirilməyib. Botlar açıq şəkildə virtual olduğu göstərilməlidir; oyun rekordları server balına çevrilmir.

İkinci buraxılış: autentifikasiyalı server əməliyyatları, musiqi mərkəzi, mövzulu icmalar, profil kartı, admin təklifləri/tapşırıqları və bot aktivlik cədvəli. `Hazır` kod və lokal test səviyyəsini bildirir; real hesabla tam qəbul testi aparılmayıb. Məlumatların baza qaydaları dəyişdirilməyib, mövcud receipt qiymətləri uydurulmur.

Üçüncü buraxılış: fotoalbom, planlı mesaj növbəsi, kosmetik kolleksiya və mübadilə, profil görünüşü, viktorina yaradıcısı, komandalar, DJ statistika, konsert reaksiyaları, otaq əlavələri, studiya və admin endirim cədvəli. Endirim və VIP hədiyyəsi yalnız səlahiyyətli adminin seçimi ilə tətbiq olunur; standart qiymət və balans əməliyyatlarının qaydası dəyişmir. Bəzi böyük ideyalar məhdud ilkin versiyadır. Server testləri imitasiya edilmiş RTDB ilə aparılıb, real hesabda qəbul testi tələb olunur.

Dördüncü buraxılış: yeni premium alışların məxfi qiymət jurnalı, qəbz yoxlaması, həssas server admin əməliyyatlarında yenidən giriş təsdiqi, canlı admin/premium önizləməsi, perspektivli paylaşılan şəhər, kəsişən krossvord, 7 hissəli tangram, hədəf trayektoriyası və fərdi panel. Köhnə birbaşa Firebase balans əməliyyatları yenidən qurulmayıb. 20 lokal məntiq testi və sintaksis yoxlaması; real hesabda tam qəbul testi hələ tələb olunur.

## Mesajlar
- 201. Planlı mesaj — İlkin: planlı adi mətn mesajı; bu hesabla sayt açıq olduqda və ya növbəti girişdə göndərilir, fon server planlayıcısı deyil
- 202. Göndərilən mesajı redaktə — Hazır (server): öz mətn mesajı, 15 dəqiqə, blok/mute yoxlanışı; inbox köhnə qısa mətnini saxlaya bilər
- 203. Rəngli reaksiyalar — Hazır: rəngli reaksiya kapsulları
- 204. Şəxsi saxlanılan mesajlar — Hazır (şəxsi/cihaz-lokal)
- 205. Səs sürəti — Hazır (şəxsi/cihaz-lokal)
- 206. Şəxsi söhbət adı — Hazır (şəxsi/cihaz-lokal)
- 207. Animasiyalı cavablar — İlkin: cavab sitatının yüngül animasiyası
- 208. Ortaq fotoalbom — Hazır (server): qarşılıqlı dostlar üçün 10 şəkillik ortaq albom, blok yoxlaması
- 209. Spoiler — Hazır (şəxsi/cihaz-lokal)
- 210. Avtomatik qaralama — Hazır (şəxsi/cihaz-lokal)

## Musiqi
- 211. Musiqi zövqü statistikası — Hazır (server): son 200 playlist mahnısı üzrə janr və səsvermə statistikası, dinləmə müddəti deyil
- 212. Ortaq playlist — Hazır (server): ortaq YouTube mahnı siyahısı, son 200 mahnı
- 213. Mahnının saniyəsinə şərh — Hazır (server): saniyə ilə şərh və həmin saniyəyə YouTube linki
- 214. Gündəlik Top 20 — Hazır (server): son 24 saat səsverməsi, son 200 əlavə olunan mahnıdan Top 20
- 215. Radio şou planı — İlkin (server): radio tədbir təqvimi, avtomatik yayım deyil
- 216. Janr icmaları — Hazır (server): 7 janr icmasında mövzulu paylaşımlar
- 217. Mahnı həsr etmək — Hazır (server): playlistdə ictimai həsr mətni
- 218. DJ səs keçidləri — İlkin: studiyada cihaz-lokal DJ səs elanı, canlı otağa yayımlanmır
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
- 241. Hədiyyə kartları — İlkin: adminin birdəfəlik kosmetik əşya hədiyyə kodu; pul/bal kartı deyil
- 242. Gündəlik endirimlər — Hazır (server): admin aktivləşdirəndə gündəlik rotasiya olunan 5–50% endirim; server qiyməti təkrar yoxlayır
- 243. Məhdud premium paket — İlkin: vaxt məhdudiyyətli günlük premium təklif, çoxxidmətli paket deyil
- 244. VIP hədiyyə — İlkin: baş adminin təsdiqlədiyi pulsuz VIP hədiyyəsi; istifadəçi balansından satınalma deyil
- 245. Canlı önizləmə — Hazır: premium xidmətlərdə profil, ləqəb effekti, rəng, gradient, status və fon canlı nümunəsi
- 246. Rəqəmsal inventar — Hazır (server): kosmetik inventar
- 247. Sevimli xidmətlər — Hazır (şəxsi/cihaz-lokal)
- 248. Kombin dəstləri — Hazır (server): simvol, palitra və jest kombini
- 249. Fon kolleksiyaları — Hazır (server): profil fonları və aylıq DJ qalib fonu
- 250. Virtual əşya mübadiləsi — Hazır (server): iki dost arasında qəbul tələb edən atomik kosmetik əşya mübadiləsi

## Virtual otaqlar
- 251. Virtual küçə — İlkin: ortaq küçə mövzulu paylaşım icması
- 252. Terras — İlkin: terras mövzulu paylaşım icması
- 253. Çimərlik — İlkin: çimərlik mövzulu paylaşım icması
- 254. Butik — İlkin: stil müzakirəsi, alış-veriş deyil
- 255. Lisenziyalı virtual kino — İlkin: icazəli YouTube tövsiyələri, sinxron kino deyil
- 256. Sərgi — İlkin: sərgi müzakirə icması
- 257. Musiqi studiyası — İlkin: musiqi studiyası mövzulu müzakirələr, audio redaktor deyil
- 258. Piknik otağı — İlkin: piknik mövzulu paylaşım icması
- 259. Yaradıcılıq qalereyası — İlkin: yaradıcılıq müzakirəsi, media yükləmə yoxdur
- 260. Kitabxana — İlkin: kitab tövsiyələri, kitab faylları yoxdur

## Nailiyyətlər
- 261. 100 nişan — Hazır (cihaz-lokal): 10 oyun × 10 təcrübə nişanı
- 262. Şəxsi oyun rekordları — Hazır (şəxsi/cihaz-lokal)
- 263. Aktiv dost qrupları — İlkin: açıq dost komandaları; viktorina xalları üzrə aktivlik sıralaması
- 264. Aylıq musiqi nailiyyəti — Hazır: aylıq musiqi göstəriciləri və 5 playlist mahnısı meyarı
- 265. İcma dəstək nişanı — İlkin: öz playlist mahnılarında 10 səs göstəricisi; ümumi icma könüllülük göstəricisi deyil
- 266. Qalib örtüyü — Hazır (server): aylıq DJ liderinin təsdiqlənən qızılı profil fonu
- 267. Qeydiyyat ildönümü — Hazır (server): qeydiyyatdan 365 gün keçdikdə pulsuz Tac nişanı
- 268. Oyun səviyyələri — Hazır (şəxsi/cihaz-lokal)
- 269. Komanda rekordları — Hazır (server): serverdə hesablanan viktorina komanda xalları; əyləncə reytinqi
- 270. Aktivliklə avatar aksesuarları — Hazır (server): mahnı aktivliyi və qeydiyyat müddəti ilə açıla bilən kosmetik nişanlar

## Botlar
- 271. Təlim botu — Hazır (cihaz-lokal): hazır cavablı virtual köməkçi, bölmə bələdçisi
- 272. Musiqi aparıcısı — İlkin: köməkçi musiqi mərkəzinə yönləndirir, avtomatik DJ deyil
- 273. Viktorina botu — Hazır (cihaz-lokal): 5 suallıq viktorina botu
- 274. Əmr köməkçisi — Hazır (cihaz-lokal): 7 mövzulu əmr köməkçisi
- 275. Bot şəxsiyyətləri — Hazır: dörd maraq profilli hazır ssenari bot cavabları
- 276. Xəta botu — İlkin: xəta zamanı bələdçi və admin təklif səhifəsi
- 277. Xatırlatma botu — İlkin: şəxsi cihaz xatırlatması, sayt açıqkən
- 278. Avtomatik rəqiblər — Hazır (cihaz-lokal): ping-pong və reaksiya oyunlarında virtual rəqib
- 279. Bot aktivlik cədvəli — Hazır (server ayarı): Bakı saatı üzrə bot aktivlik cədvəli
- 280. Admin ssenari redaktoru — Mövcud: Admin PRO fərdi bot profili və hazır cavab ayarı, geniş ssenari sistemi deyil

## Admin
- 281. Qiymət tarixçəsi — Hazır (server): son 250 audit qeydi içində qiymət dəyişiklikləri
- 282. Alış tarixçəsi — Hazır (server): yeni premium alışların məxfi qiymət jurnalı və qəbz uyğunluğu; köhnə qəbzlərdə qiymət göstərilmir
- 283. Balans əməliyyatı auditi — İlkin: yeni premium əməliyyat üçün məxfi server jurnalı və qəbz uyğunluğu; köhnə bal köçürmələri/m10 mövcud qeydlərdən göstərilir, tam sistem maliyyə jurnalı deyil
- 284. İki addımlı təsdiq — İlkin: həssas Club/Premium server admin əməliyyatları üçün 5 dəqiqəlik təzə giriş təsdiqi; köhnə birbaşa Firebase admin əməliyyatları dəyişməyib, ayrıca MFA deyil
- 285. Avtomatik kampaniya — Hazır (server): vaxtı təyin edilən kampaniya elanları və adminin aktivləşdirdiyi gündəlik endirim
- 286. Dəyişiklik önizləməsi — Hazır: Admin PRO rənglərinin yayımdan əvvəl lokal canlı önizləməsi
- 287. Dizaynı geri qaytarmaq — Hazır (server): bu yeniləmədən sonra admin dizayn rəng dəyişikliyini geri qaytarmaq
- 288. İstifadəçi təklifləri — Hazır (server): şəxsi təklif göndərmək, admin cavab statusu
- 289. Fırıldaq aşkarlanması — İlkin: audit jurnalında uyğunsuz qəbzlər və bitməmiş alış cəhdləri; avtomatik ban və tam fırıldaq sistemi deyil
- 290. Admin tapşırıqları — Hazır (server): admin tapşırıqları və tamamlandı statusu

## Böyük sistemlər
- 291. Virtual dünya — İlkin: 3D koordinatlı perspektiv şəhər, 10 bina, mobil/klaviatura hərəkəti və könüllü iştirakçı mövqeləri 6 saniyədən bir; tam 3D mühərriki və fasiləsiz sinxronizasiya deyil
- 292. Canlı jest avatarı — İlkin: profildə CSS salam/rəqs/ürək jest animasiyası; kamera ilə canlı jest izləmə deyil
- 293. Oyun yaradıcısı — Hazır (server): 1–5 suallıq dərc edilə bilən viktorina yaradıcısı, serverdə cavab yoxlaması; ümumi oyun mühərriki deyil
- 294. Fərdi idarə paneli — Hazır (cihaz-lokal): 10 fərdi panel vidceti, göstər/gizlət və sıralama
- 295. İnteraktiv konsert — İlkin: radio tədbirlərinə iştirak qeydiyyatı və alqış reaksiyası; ayrıca canlı audio/video yayım deyil
- 296. Otaq plagin sistemi — Hazır (server): otaq sahibinin idarə etdiyi hazır sorğu, mövzu, playlist və tədbir əlavələri; kənar kod icra edilmir
- 297. Ağıllı saat tətbiqi — İlkin: kompakt brauzer saat görünüşü; native smartwatch tətbiqi deyil
- 298. Lisenziyalı media mərkəzi — İlkin: istifadəçinin icazəli YouTube linklərindən şəxsi media siyahısı; lisenziya razılaşması/streaming arxivi deyil
- 299. Ayrı icmalar — Hazır (server): 17 ayrıca mövzulu ictimai paylaşım icması
- 300. Yaradıcılıq studiyası — Hazır (cihaz-lokal): öz orijinal ritmini yaratmaq, temp, playback və yazı dəftəri
