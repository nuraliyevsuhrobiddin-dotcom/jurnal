# Audit tuzatishlari — 2026-12-01

Next.js 16.4.6 ga yangilandi. Oldingi 16.4.3 versiyada npm audit 7 ta o‘rta darajali zaiflik ko‘rsatgan edi, jumladan `next/image` orqali SVG tekshiruvini chetlab o‘tish. Yangi versiyani deploy qiling.

Nashr paytida sahifalar band bo‘lsa, maqola sonning keyingi bo‘sh sahifasidan qayta joylanadi. Avval bunda shu saqlashdagi boshqa tahrirlar (DOI, jurnal soni, nashr sanasi, litsenziya, adabiyotlar) yo‘qolar edi. Endi ular yangi sahifalar va PDF bilan birga saqlanadi. Sahifa to‘qnashuvi xato matni bo‘yicha emas, alohida xato turi bo‘yicha aniqlanadi. Allaqachon nashr qilingan maqolaning sahifalari avtomatik ko‘chirilmaydi: muharrir xatoda tavsiya etilgan bo‘sh sahifalarni o‘zi tanlaydi.

Eski maqolalarning PDF’i yuklab olinganda qo‘lyozmadan qayta yaratiladi. Endi bu nusxa Supabase’dagi yopiq `journal-pdfs` bucketida `<maqola-id>/delivery-<kalit>.pdf` nomi bilan saqlanadi. Shu tufayli maqola o‘zgarguncha yoki yangi deploygacha u qayta yaratilmaydi. Bu nusxalar nashr versiyasi hisoblanmaydi va zaxira arxiviga kirmaydi. Joriy kod bilan qo‘lyozmadan yaratilgan va ko‘rinadigan ma’lumotlari o‘zgarmagan PDF esa saqlanganicha beriladi. DOCX yoki PDF ramkasi o‘zgarsa, `src/lib/pdf/publication-design.ts` dagi `PUBLICATION_SOURCE_LAYOUT` raqamini oshiring.

DOCX tekshiruvi arxivdagi har bir fayl hajmini haqiqiy ma’lumot bilan solishtiradi. Hajmi soxta ko‘rsatilgan arxiv (zip-bomba) xotirani to‘ldirmasdan rad etiladi.

Butun saytga `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff` va `Strict-Transport-Security` qo‘shildi.

Supabase bazasida `supabase/migrations/018_function_search_path.sql` ni bajaring. U `is_admin_or_editor()` va `set_editorial_board_updated_at()` funksiyalariga bo‘sh `search_path` belgilaydi; Supabase linteri shu ogohlantirishni beradi. Ma’lumotlar o‘zgarmaydi. Yangi baza uchun `FULL_SETUP.sql` ham yangilandi.

Testlarni `npm test` bilan ishga tushiring. Windows’da terminal `c:\...` dan ochilsa, to‘g‘ridan-to‘g‘ri `npx vitest` barcha testlarni bir xil xato bilan yiqitadi. `scripts/vitest.mjs` testlarni loyihaning kanonik `C:\...` yo‘lidan ishga tushiradi.

## Sertifikat, logotiplar va nizomlar

Muallif sertifikati endi faqat ingliz tilida va har doim bitta A4 sahifada (`src/lib/pdf/certificate.ts`). Uzun ism kichraytiriladi, lekin hech qachon qisqartirilmaydi. Juda uzun sarlavha eng kichik o‘lchamda ham sig‘masa qisqartiriladi; to‘liq yozuv QR orqali ochiladigan reyestrda turadi. Sarlavhalar uchun Noto Serif shrifti (`public/fonts`, OFL litsenziyasi) qo‘shildi. `/certificate/<raqam>` sahifasi ham inglizchaga o‘tkazildi.

Bosh sahifa va footer’ga Open Access va CC BY 4.0 belgilari qo‘shildi. DOAJ va boshqa indekslash bazalarining logotipi faqat Admin → Sozlamalar → Indekslash bazalari bo‘limida jurnalning o‘sha bazadagi rasmiy yozuvi havolasi kiritilgandan keyin ko‘rinadi. Havola bazaning o‘z domenida bo‘lishi shart va logotip o‘sha yozuvga olib boradi. Ariza yuborilgan, lekin qabul qilinmagan bazani kiritmang.

Nizomlar 1.4.0 versiyasiga yangilandi. Ichki tekshiruv iboralari ("invented", "o‘ylab topilgan") oddiy rasmiy jumlalarga almashtirildi. Indekslash siyosati yangi tasdiqlangan havolalar tartibini, maxfiylik siyosati esa ORCID cookie’larini, xeshlangan IP cheklovini va email yetkazish xizmatini tavsiflaydi. Inglizcha va ruscha sahifalar uchun manzilni Admin → Sozlamalar’dagi yangi maydonlarga kiriting; aks holda o‘zbekcha manzil ko‘rsatiladi. Kontakt sahifasidagi uydirma zaxira manzil olib tashlandi.

`seed.sql`, `FULL_SETUP.sql` va mahalliy standart ma’lumotlardan namunaviy tahrir hay’ati olib tashlandi. Unda haqiqiy akademik va uydirma ORCID/email’lar bor edi. Jonli saytdagi tahrir hay’ati alohida tekshirilishi kerak: ro‘yxatda faqat yozma rozilik bergan haqiqiy a’zolar qolsin.

## Muqovalar (2026-12-16)

Muqovalar klassik akademik uslubda (2026-12-16, tahririyat tanlovi): krem qog‘oz, yuqorida jurnalning to‘q masthead bandi (jild, son, yil), o‘rtada fotosurat (yo‘nalishga mos; son muqovasida 1-son uchun Yer, keyingi sonlarda navbat bilan boshqa suratlar), pastda fan yo‘nalishlari (yo‘nalish muqovasida — yo‘nalish doirasi) va “Maqolalar qabul qilinmoqda” bloki (yuborish manzili bilan), eng pastda nashriyot va litsenziya. Muqovada maqola sarlavhalari va muallif ismlari chiqmaydi (2026-12-18, tahririyat tanlovi): muqova jurnalning o‘ziniki, bitta muallifning maqolasi uni egallab olmasligi kerak; muqovada muhr yo‘q (tahririyat tanlovi). Fotosuratlar faqat jamoat mulki (NASA, NIH, AQSh Energetika vazirligi, Carol M. Highsmith / Kongress kutubxonasi): fayllar `public/images/covers/`, manba, muallif va litsenziya `public/images/covers/credits.json` da, qisqa manba yozuvi har bir surat ostida chiqadi. Yangi surat qo‘shishda ham faqat jamoat mulki yoki CC0 tanlang. ISSN faqat haqiqatan berilgan bo‘lsa chiqadi. Matn Noto shriftlaridan vektor konturga aylantiriladi (`src/lib/issues/vector-text.ts`); muqova serverda WebP’ga aylantirilib (`?w=320|480|720|1200`) CDN’da bir soat keshlanadi.

Son muqovasi endi `/api/issues/<id>/cover` orqali avtomatik chiziladi. Admin panelda yuklangan rasm (tasodifiy nomli fayl) o‘zgarishsiz qoladi; avtomatik muqovaga qaytish uchun Admin → Jurnal sonlari → tahrirlash → “Avtomatik muqovaga qaytarish”. Ishga tushirish skripti saqlagan eski PNG muqova (fayl nomi sonning o‘z ID’si) avtomatik yangisiga almashtiriladi — bazada hech narsa o‘zgarmaydi. To‘plam PDF’ida avtomatik muqova butun sahifani egallaydi. Dizayn o‘zgarsa, `src/lib/issues/cover-source.ts` dagi `COVER_VERSION` raqamini oshiring.

Sertifikatdagi logotiplar qatori saytdagi bilan bir xil: Google Scholar, Crossref, Zenodo, ORCID, Open Access va CC BY 4.0 — sayt ranglarida (“Google” rangli, ORCID yashil, Open Access to‘q sariq), bitta balandlikda, teng oraliqda. Avval yozuvlar har xil rangda edi, Crossref pastroq turardi, Open Access va CC BY yo‘q edi. `/certificate/<raqam>` sahifasi ham 6 ta belgini ko‘rsatadi.

Mobil sarlavhada o‘zbekcha “Maqola yuborish” tugmasi 390 px va undan tor ekranlarda menyu tugmasini ekrandan chiqarib yuborardi; endi 320 px gacha sig‘adi (320 px’da tugmada faqat belgi qoladi).
