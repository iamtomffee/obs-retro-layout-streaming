# Alerty v2 — kompaktné vodorovné karty

1080p overlay pre Kick (iamtomffee). Figcraft: stránka **Alerty v2 – kompakt** v `concepts-v5/kick-overlay-v5.figcraft`.

## Veľkosť a umiestnenie

- Karta bez správy: telo **520×96 px**, export s tieňom a štítkom **556×136**.
- Karta so správou: telo **520×160 px**, export **556×200**.
- Vodorovne na stred (x = 700 pri 1920).
- Zvisle horny stred: horná hrana tela približne **y = 200**, pod scoreboardom, nad stredom bojiska. Nezakrýva webcam ani minimapu.

## Typografia (pixel fonty, ako overlay)

- Štítok: Jersey 10, 18 px
- Meno: Jersey 10, 28 px (vizuálne ~18 px)
- Detail (druhý riadok pod menom): VT323, 16 px
- Správa používateľa: VT323, 20 px, line-height 24
- Správa max 2 riadky, ~120 znakov, zvyšok sa oreže na hranici slova („…“)

Vnútorný padding tela je 12 px. Medzera medzi menom a detailom je 4 px (tesnejšia než v prvom v2).

## Ikonky (sada 72×72, bez úprav, 1:1)

| typ   | ikona                    |
|-------|--------------------------|
| FOLLOW | notif-follower-2        |
| SUB    | notif-sub-2             |
| RESUB  | heart-winged-violet     |
| GIFT   | notif-gift-t6           |
| RAID   | knight-t7               |
| KICKS  | gem-diamond             |
| CIEĽ   | sparkle-gold            |

## Správa

Riadok so správou majú **GIFT, SUB, RESUB, KICKS**. Karta sa predĺži, **len keď správa príde**. FOLLOW, RAID a CIEĽ sú bez tohto riadku. Výška stavu so správou je rezervovaná na 2 riadky, aj keď správa má len jeden.

## Premenné v alertoch (overiť v nástroji)

Názvy sa líšia. Typicky v **StreamElements** alebo **Botrix** na Kicku:

- meno: `{name}` / `{username}` / `{user}`
- počet: `{amount}` / `{months}` / `{viewers}`
- správa: `{message}`

Nie je to viazané na jeden konkrétny nástroj — pred nasadením overiť.

## Súbory

- `png/alert-*.png` — exporty z Figcraftu, priehľadné, 1:1
- `overview.png` — prehľad typov a stavov
- `mockup-1080p.png` — porovnanie so záberom zo streamu, označené ako MOCKUP
- `mockup-gift-1080p.png`, `mockup-phone.png` — ďalšie mockupy
