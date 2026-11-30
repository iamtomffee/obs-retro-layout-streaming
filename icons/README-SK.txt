IKONY V ALERTOCH
================

ALERTY V2 (predvolene) - priecinok icons/v2/
--------------------------------------------
Sada 40 pixelovych ikon 72 x 72 od dizajnera, kreslia sa 1:1 (bez zvacsovania).
Predvolene: follow = notif-follower-2, sub = notif-sub-2, resub = heart-winged-violet,
gift = notif-gift-t6, raid = knight-t7, kicks = gem-diamond, ciel/odmena = sparkle-gold,
tip (Buy Me a Coffee) = potion.

Inu ikonu vyberies v ovladacom paneli (http://127.0.0.1:8787/admin -> Alerty -> Ikony)
alebo v config.js, napr.  'alerts.icon.follow': 'heart-ruby',
Vlastnu ikonu: PNG 72 x 72 s priehladnym pozadim uloz do icons/v2/ (napr. moja.png)
a vyber ju rovnako ('alerts.icon.follow': 'moja').

ALERTY V1 (povodne vertikalne karty, 'alerts.style': 'v1') - subory nizsie
-------------------------------------------------------------------------
Súbory v tomto priečinku sú len NEUTRÁLNE NÁHRADNÉ ikony.
Nahraď ich svojimi kúpenými ikonami (napr. Golden Pixel z Etsy).

Ako:
1. Ikonu ulož ako PNG s priehľadným pozadím.
2. Veľkosť: ideálne 144 × 144 px (štvorec). Pixelové ikony zväčši
   na celé násobky (napr. 24 × 24 → ×6 = 144), aby ostali ostré.
   Iná štvorcová veľkosť funguje tiež, alert ju zmenší/zväčší na 144 × 144.
3. Súbor pomenuj presne takto (malými písmenami) a prepíš starý:

   follow.png  – nový follower            (ružová karta FOLLOW)
   sub.png     – nové predplatné          (fialová karta SUB)
   resub.png   – predĺžené predplatné     (purpurová karta RESUB)
   gift.png    – darované suby            (modrá karta GIFT)
   raid.png    – raid / host              (oranžová karta RAID)
   kicks.png   – Kicks (dary)             (zelená karta KICKS)
   goal.png    – splnený cieľ a odmeny    (zlatá karta CIEĽ / ODMENA)
   tip.png     – Buy Me a Coffee tip      (hnedá karta KÁVA / TIP)

4. V OBS: pravý klik na zdroj Alerty → Properties →
   Refresh cache of current page.
5. Skúška: http://127.0.0.1:8787/test/follow (beží relay).

Pozor: iba PNG. Relay nevie posielať .svg ani .webp.
Rovnaké ikony sa hodia aj do obrázkov panelov (panels/).
