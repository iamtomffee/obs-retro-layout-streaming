# Kick overlay – návod krok za krokom (OBS 33, macOS)

Kanál: **kick.com/iamtomffee**. Všetko sú obyčajné súbory, ktoré len vložíš do OBS. Žiadny StreamElements netreba.

---

## Čo vymeniť v OBS (retro v6) – stručne

Nový vzhľad (retro CRT televízor, pixelové písmo) má **rovnaké názvy súborov a adresy** ako doteraz. `relay`, Spotify, zvuky, `/test/…` a goal fungujú ako predtým.

1. **Zálohuj si `config.js`** (skopíruj ho napr. na plochu). Potom rozbaľ zip a priečinok `kick-overlay-pack` **prepíš cez starý** (na rovnakom mieste, aby OBS našiel súbory). Ak si mal v `config.js` vlastné čísla (goal, kanál), prepíš ich do nového `config.js`, nové riadky v ňom nechaj.
2. **Starting soon, BRB, Ending** – nič nemeníš, len v každom zdroji klikni pravým → **Properties** → **Refresh cache of current page**.
3. **Offline** (nové): vytvor scénu `Offline` a pridaj `offline.html` (Local file, 1920×1080).
4. **Gaming:** kamera má nový, väčší rámik. GoPro → **Edit Transform**: X **36**, Y **728**, šírka **560**, výška **316** (viď kapitola 4). Zdroj `Ramik kamery` len obnov (Refresh cache).
5. **Just Chatting:** GoPro → Edit Transform: X **76**, Y **160**, šírka **1216**, výška **684**. V zdroji `Chat JC` zmeň adresu na
   `http://127.0.0.1:8787/chat.html?x=1400&y=184&w=424&h=648&size=44&max=8&bg=0`
   Zdroj `Teraz hrá` v tejto scéne **skry** (oko), Just Chatting má vlastné okienko „Teraz hrá“ dole vľavo.
6. **Alerty** a **Teraz hrá** – adresy ostávajú rovnaké, len obnov (Refresh cache). Alert je teraz vertikálna karta vpravo hore, „Teraz hrá“ je tenký pásik vľavo hore.
7. Ikony v alertoch sú zatiaľ **neutrálne náhradné**. Svoje kúpené ikony nahraj do priečinka `icons/` (návod v `icons/README-SK.txt`).

**Aktualizácia z v8 na v9 (meno nového followera):** prepíš priečinok `relay/` (`kick-relay.mjs`, `start-tunnel.command`) a do `config.local.js` doplň `'kick.clientId'`, `'kick.clientSecret'` (viď kapitolu 6d a „Tajné hodnoty“ nižšie). Potom urob raz kroky z kapitoly 6d. Reštartuj `relay` aj tunel.

**Aktualizácia z v7 na v8 (menší goal, čitateľnejšie Teraz hrá s obalom albumu):** prepíš `camera-frame.html`, `now-playing.html`, `relay/kick-relay.mjs`, pridaj písma `assets/retro/fonts/BarlowCondensed-*` a do `config.js` doplň nové riadky `camera-frame.goalsize`, `camera-frame.goalw`, `camera-frame.goalscale`, `nowPlaying.bgop`, `nowPlaying.art` (nepovinné, bez nich platia predvolené hodnoty). Reštartuj `relay` a v OBS obnov zdroje Ramik kamery a Teraz hrá (Refresh cache).

**Aktualizácia z v6 na v7 (Buy Me a Coffee tipy):** stačí prepísať priečinok `relay/`, súbor `alerts.html`, pridať `icons/tip.png` do `config.js` doplniť 2 riadky `'alerts.tipsound'`, `'alerts.tipnote'` a `'bmc.secret'` do `config.local.js` (viď kapitolu 6c). Zdroj `Alerty` v OBS potom obnov (Refresh cache).

Skúška: spusti `relay` a otvor `http://127.0.0.1:8787/test/follow` (ďalšie: `test/sub`, `test/resub`, `test/gift_sub`, `test/kicks`, `test/host`).

---

## Tajné hodnoty (secrets) – `config.local.js`

Balíček je teraz v gite (GitHub). Aby sa heslá nikdy nedostali na internet, **tajné hodnoty nepíš do `config.js`**, ale do súboru **`config.local.js`**, ktorý git ignoruje:

1. V priečinku balíčka skopíruj `config.local.example.js` ako `config.local.js` (Terminál: `cp config.local.example.js config.local.js`).
2. Otvor `config.local.js` v TextEdit a vyplň `'bmc.secret'` (Buy Me a Coffee, kap. 6c), `'kick.clientId'` a `'kick.clientSecret'` (Kick appka, kap. 6d). Ulož.
3. Relay ho načíta navrch `config.js` (čo je v ňom, má prednosť) a číta ho zakaždým znova, reštart netreba. Overlay stránky v OBS ho nečítajú a relay ho do prehliadača nikdy nepošle.

Ak si mal secrets v starom `config.js`, presuň ich sem. Relay ťa na to upozorní hláškou `POZOR: tajne hodnoty su v config.js`. Rovnako ignorované sú `relay/kick-token.json` (Kick prihlásenie) a `.env`.

---

## Ovládací panel – úpravy naživo (nové)

Polohu, veľkosť, farby a texty overlayov meníš **naživo počas streamu**, bez úprav súborov a bez „Refresh cache“.

1. Spusti `relay` (`start-relay.command`) ako vždy.
2. V prehliadači na Macu otvor **http://127.0.0.1:8787/admin** (odkaz je aj na http://127.0.0.1:8787). Panel je len pre tvoj Mac, cez tunel `tips.tomffee.com` sa k nemu nikto nedostane.
3. Hore vyber scénu: **V hre**, **Just Chatting** alebo **TV scény**. V náhľade 1920×1080 sú naozajstné overlaye.
4. **Ťahaj vrstvu myšou** (kamera, goal, chat, Teraz hrá, alert…), roh vpravo dole mení veľkosť. Šípky posúvajú o 4 px (Alt = 1 px, Shift = 40 px). Presné čísla napíšeš vpravo v záložke **Vrstva**. Oko v zozname vrstiev ich skryje/ukáže. **Späť** = Cmd+Z.
5. Zmena sa hneď prejaví v OBS (aj v zdrojoch cez Local file, tam asi o 1 sekundu).

Záložky vpravo:
- **Téma** – hlavná žltá farba, zlatá na rámikoch, farba textu a pozadia boxov, priehľadnosť boxov, hotové palety, jazyk (zmena jazyka overlaye raz obnoví).
- **Alerty** – farba, štítok (napr. FOLLOW) a popis pre každý typ alertu, dĺžka, hlasitosť, zvuk, poloha, **testovacie tlačidlá** (follow, sub, gift, raid, Kicks, tip, cieľ…).
- **Texty** – nadpisy Starting soon, BRB, Ending, Offline, Just Chatting, goal.
- **Stav** – či je relay pripojený ku Kicku, Spotify, Buy Me a Coffee secret, Kick webhook, ktoré overlaye sú otvorené, posledné udalosti, testy.

**Ukladanie:** každá zmena sa hneď uloží do `settings.local.json` (nie je v gite), takže prežije aj reštart relay a OBS.
- **Uložiť ako predvolené** zapíše aktuálny stav do `config.layout.js`. Ten je v gite – vyladené rozloženie potom commitneš (`git add config.layout.js && git commit -m "layout"`).
- **Export / Import** – celé nastavenie ako jeden JSON súbor (záloha, prenos na iný Mac).
- **Vynulovať** – zmaže živé zmeny, vráti sa stav z `config.layout.js` / `config.js`.
- Pri každom poli je **↺** = vrátiť predvolenú hodnotu.

**Čo v OBS meniť: nič.** Adresy a súbory ostávajú rovnaké. Keď panel nikdy neotvoríš, všetko vyzerá a funguje presne ako doteraz.

**Chat JC** (chat v Just Chatting s adresou `…/chat.html?x=1400&y=184&w=424&h=648&size=44&max=8&bg=0`) má v paneli vlastnú vrstvu „Chat správy (Chat JC)“. Zmeny v nej majú prednosť pred číslami v adrese a herný chat neovplyvnia. Tlačidlo „Prispôsobiť správy chatu panelu“ ich zarovná do rámu CHAT.

**Pozor na kameru:** keď v paneli zmeníš polohu/veľkosť kamery, nastav rovnaké čísla aj v OBS pre GoPro (Edit Transform), panel hýbe len rámikom.

---

## 0. Čo je v balíčku

| Súbor | Na čo to je | Potrebuje internet / program? |
|---|---|---|
| `starting-soon.html` | retro TV scéna „Začíname!“ s odpočtom a plávajúcimi mrakmi | nie |
| `brb.html` | TV scéna „Hneď som späť“ s odpočtom (alebo „Preč už“), pri každom prepnutí sa vynuluje | nie |
| `ending.html` | TV scéna „Ďakujem!“ | nie |
| `offline.html` | **nová** TV scéna „Offline“ (aj ako obrázok kanála, keď nevysielaš) | nie |
| `tv-scene.html` | jedna stránka pre všetky TV scény (`?scene=starting`, `brb`, `ending`, `offline`) – nepovinné | nie |
| `just-chatting-frame.html` | rozloženie pre Just Chatting (veľká kamera, panel na chat, Teraz hrá, posledný follower, goal) | goal z Kicku, ostatné cez `relay` |
| `camera-frame.html` | priehľadný jemný zlatý rámik okolo kamery + **follower goal** nad ním | goal sa číta z Kicku (inak ručne) |
| `alerts.html` | kompaktné vodorovné karty v2 (follow, sub, resub, gift, Kicks, raid, cieľ, tip) so zvukom; pôvodné vertikálne cez `'alerts.style': 'v1'` | **áno – `relay`** (alebo použi BotRix) |
| `chat.html` | priehľadný pixelový chat z Kicku | **áno – `relay`** |
| `now-playing.html` | pásik „Teraz hrá“ so Spotify (skladba, interpret; väčšie verzie s pásikom) | **áno – `relay`**, Spotify aplikácia na Macu |
| `icons/` | ikony v alertoch (náhradné, vymeň za svoje) | – |
| `panels/` | obrázky panelov pod Kick kanál (640×160, texty sú zatiaľ vzorové) | – |
| `config.js` | **hlavný súbor nastavení** (názov kanála, goal, texty…), je v gite | – |
| `config.local.js` | tvoje tajné hodnoty (secrets), **nie je v gite**, vzor `config.local.example.js` | – |
| `admin/` | ovládací panel na http://127.0.0.1:8787/admin (úpravy naživo) | `relay` |
| `config.layout.js` | rozloženie a farby uložené z panela („Uložiť ako predvolené“), je v gite | – |
| `relay/` | malý pomocný program pre alerty, chat, Spotify a Buy Me a Coffee tipy (`start-tunnel.command`) | potrebuje Node.js (tipy aj `cloudflared`) |
| `botrix-assets/` | žlté ikony a jemné zvuky pre BotRix alerty | – |
| `previews/` | náhľady, ako to vyzerá | – |

---

## 1. Rozbalenie a kam to dať

1. Dvojklikom na `kick-overlay-pack.zip` v Stiahnutých súboroch sa vytvorí priečinok `kick-overlay-pack`.
2. **Presuň ho natrvalo** napríklad do `Dokumenty` (cesta potom bude `/Users/TVOJE_MENO/Documents/kick-overlay-pack`).
3. **Po pridaní do OBS ho už nepresúvaj.** OBS si pamätá cestu. Ak ho presunieš, v každom zdroji vyber súbor znova.
4. Rýchla skúška: dvojklik na `starting-soon.html`. Otvorí sa v prehliadači a mal by si vidieť starý televízor s mrakmi, nápisom „Začíname!“ a odpočtom.

---

## 2. Ako pridať jeden súbor do OBS (robíš to pri každom súbore)

1. V okne **Sources** (vľavo dole) klikni na **+** → **Browser**.
2. Nechaj **Create new**, napíš názov (napr. `Starting soon`) → **OK**.
3. Zaškrtni **Local file** → **Browse** → vyber súbor z priečinka `kick-overlay-pack`.
4. **Width = 1920**, **Height = 1080**.
5. Zaškrtni **Use custom frame rate** a daj **60**.
6. Zaškrtni **Shutdown source when not visible** (šetrí výkon, keď scénu nepoužívaš).
7. **OK**.

Pre **alerty** zaškrtni navyše **Control audio via OBS**, inak diváci zvuk alertov nepočujú.

> **Dôležité pre `alerts.html` a `chat.html`:** tie pridaj inak, cez **adresu** (viď kapitolu 6). Ostatné súbory idú cez **Local file**, ako je napísané vyššie.

---

## 3. Scény – ako ich vytvoriť

V okne **Scenes** (vľavo hore) klikni na **+** a pomenuj scénu. Potom do nej pridaj zdroje podľa tabuľky.

Poradie v okne Sources: **to, čo je hore, je vo výsledku navrchu.**

### Gaming (už ju máš)
Zhora nadol:
1. `Alerty` (`alerts.html`) – viď kapitola 6
2. `Chat` (`chat.html`) – viď kapitola 6
3. `Ramik kamery` (`camera-frame.html`) – Local file
4. `GoPro` (tvoja existujúca kamera)
5. macOS Screen Capture, mikrofón, zvuk z Macu (ako doteraz)

Rámik musí byť **nad** GoPro, nie pod ňou.

### Starting soon
1. Nová scéna `Starting soon`.
2. Pridaj `starting-soon.html` (Local file). Zaškrtni aj **Refresh browser when scene becomes active**, aby sa odpočet pri každom zapnutí scény začal odznova. (Stránka si to vie aj sama cez OBS udalosti, ale toto zaškrtnutie je istota, že to bude fungovať vždy.)
3. Chceš počuť hudbu alebo seba? Pridaj existujúci zdroj: **+ → Add Existing** a vyber mikrofón alebo zvuk z Macu.

### BRB
1. Nová scéna `BRB`.
2. Pridaj `brb.html` (Local file) a **zaškrtni** pri ňom **Refresh browser when scene becomes active**. Vďaka tomu sa počítadlo „Preč už“ pri každom prepnutí na BRB začne od 00:00. (Stránka sa vie vynulovať aj sama, ale toto zaškrtnutie je istota.)
3. Mikrofón sem **radšej nepridávaj**, aby ťa diváci počas pauzy nepočuli.

### Ending
1. Nová scéna `Ending`.
2. Pridaj `ending.html`.

### Offline (nové)
1. Nová scéna `Offline`.
2. Pridaj `offline.html` (Local file). Text pod nadpisom zmeníš v `config.js` (`'offline.sub'`, `'offline.pill'`).

### Just Chatting
Zhora nadol:
1. `Alerty` – **+ → Add Existing → Alerty** (ten istý zdroj ako v Gaming, netreba ho tvoriť znova)
2. `Chat JC` – **nový** Browser source (nie Add Existing!) s adresou `http://127.0.0.1:8787/chat.html?x=1400&y=184&w=424&h=648&size=44&max=8&bg=0`, 1920×1080. Chat tak vyplní pravý panel „CHAT“ a neleze na kameru.
3. `just-chatting-frame.html` (Local file)
4. `GoPro` – **+ → Add Existing → GoPro**
5. mikrofón a zvuk z Macu – **Add Existing**

Zdroj `Teraz hrá` do tejto scény **nedávaj** (alebo ho skry) – rozloženie má vlastné okienko „Teraz hrá“ dole vľavo, ktoré berie dáta z toho istého `relay`. Vedľa je „Posledný follower“ (ukáže meno po prvom follow alerte) a goal.

Rozloženie tejto scény má vľavo **priesvitné okno 1216×684**, cez ktoré je vidieť kameru. Preto musí byť GoPro **pod** `just-chatting-frame.html`.
Ak chceš v tom okne namiesto kamery ukázať prehliadač (YouTube a pod.), daj tam namiesto GoPro **macOS Screen Capture** a kameru daj ako malý zdroj navrch.

**Prepínanie scén:** klikni na názov scény v okne Scenes. Typický večer: `Starting soon` → `Gaming` → `BRB` → `Gaming` → `Ending`.

---

## 4. Kamera v ráme

Rámik v `camera-frame.html` obopína oblasť **560×316 px** vľavo dole (x = 36, y = 728) a **nad ním** je ukazovateľ goalu. Kameru treba nastaviť presne na túto oblasť:

1. Pravý klik na zdroj `GoPro` → **Transform** → **Edit Transform…**
2. Nastav:
   - **Positional Alignment:** Top Left
   - **Position X:** 36, **Position Y:** 728
   - **Bounding Box Type:** Stretch to bounds
   - **Bounding Box Width:** 560, **Bounding Box Height:** 316
   - **Crop:** všetko 0
3. **Close**. GoPro je 16:9, takže sa nič nedeformuje.

Pre **Just Chatting** je to rovnako, len s týmito hodnotami: **X = 76, Y = 160, šírka 1216, výška 684**.

**Chceš kameru inde alebo inak veľkú?** Otvor `config.js` v TextEdit a zmeň riadok:

```
'camera-frame.x': 36, 'camera-frame.y': 728, 'camera-frame.w': 560, 'camera-frame.h': 316,
```

Ulož (Cmd+S) a v OBS klikni pravým na zdroj `Ramik kamery` → **Properties** → **Refresh cache of current page**. Potom nastav Edit Transform kamery na rovnaké čísla. Predošlé hodnoty (32, 832, 384×216) a tvoju pôvodnú malú kameru (290×195) máš v `config.js` v komentári. Goal môžeš dať pod kameru (`'camera-frame.goalpos': 'bottom'`) alebo vypnúť (`'camera-frame.goal': 0`). Od v8 je goal nízky pásik (40 px, šírka 300 px). Šírku zmeníš cez `'camera-frame.goalw'`, veľkosť cez `'camera-frame.goalscale'` (napr. 0.8 alebo 1.2) a starý veľký box vrátiš cez `'camera-frame.goalsize': 'big'`.

---

## 4b. Jazyk textov

Všetky texty v balíčku sú **predvolene po slovensky** („Začíname!“, „Hneď som späť“, „Ďakujem!“, „Offline“, „Cieľ: followeri“, „nový follower“, chat a alerty). Ak chceš angličtinu, v `config.js` zmeň riadok `lang: 'sk'` na `lang: 'en'`. Vlastné texty (napr. `'brb.title'`, `'ending.sub'`, `'offline.pill'`; znak `|` v nadpise = nový riadok) môžeš prepísať v `config.js`; keď ich necháš prázdne, použije sa predvolený text v zvolenom jazyku. Slovenské znaky (ľ, š, č, ť, ž, ý, á, í, é, ä, ô) píšu oba fonty správne.

**Odpočty:** Starting soon odpočítava 5 minút (`'starting-soon.min'`, alebo presný čas `'starting-soon.at': '20:30'`). BRB odpočítava `'brb.min'` minút; ak chceš staré počítadlo „Preč už“, daj `'brb.timer': 'up'`. Oba sa pri každom prepnutí scény vynulujú.

---

## 5. Follower goal – ako zmeniť

Goal je nad kamerou (`camera-frame.html`) a v Just Chatting dole vpravo. Všetko sa nastavuje v `config.js`:

| Riadok | Čo robí |
|---|---|
| `current: ''` | **Prázdne = počet followerov sa číta zo živého Kicku** (každých 30 s). Ak by sa to nenačítalo, napíš sem číslo, napr. `7`. |
| `target: ''` | Cieľ, napr. `25`. Prázdne = cieľ sa sám posúva po desiatkach (10, 20, 30…). |
| `step: 10` | Krok pre automatický cieľ. |
| `label: ''` | Nápis nad ukazovateľom. Prázdne = „CIEĽ: FOLLOWERI“. |

Po uložení `config.js` v OBS: pravý klik na zdroj → **Properties** → **Refresh cache of current page**.

Keď je cieľ splnený, nápis sa zmení na „CIEĽ SPLNENÝ!“, pásik sa celý rozsvieti a (ak beží `relay`) vyskočí aj zlatý alert „CIEĽ“. Ten vypneš v `config.js` riadkom `'alerts.goalalert': 0,`.

**Ako zistíš, či ide živé čítanie:** do `config.js` pridaj riadok `'camera-frame.debug': 1,` (pred posledný riadok so `}`), ulož a obnov zdroj. V rohu goalu sa objaví malý štvorček: **zelený = živé z Kicku**, **žltý = ručné číslo z `config.js`**, **ružový = nepodarilo sa načítať, zobrazuje sa 0**. Potom riadok zase zmaž.

Živé čítanie berie verejné údaje z `kick.com/api/v2/channels/iamtomffee`. V mojom teste (Chrome, stránka otvorená zo súboru) to fungovalo bez problémov. Kick (Cloudflare) to ale môže kedykoľvek zablokovať a v samotnom OBS som to nemohol vyskúšať. Vtedy napíš číslo ručne do `current`. Ak beží `relay`, goal si číslo vezme aj od neho.

---

## 6. Alerty a chat

### Najdôležitejšie (pravda o tom, čo ide)

Kick **nemá jednoduchý oficiálny spôsob**, ako dostať alerty do OBS bez služby ako StreamElements. Existujú dve cesty:

**A) BotRix (najjednoduchšie, nič neinštaluješ)** – bezplatná služba pre Kick. Prihlásiš sa cez Kick, pridáš BotRix ako moderátora a vložíš jednu adresu do OBS ako Browser source.
**B) Moje alerty a chat (`alerts.html`, `chat.html`)** – vyzerajú presne ako zvyšok balíčka, ale potrebujú, aby na Macu **počas streamu bežal malý program `relay`**.

Prečo treba `relay`: živý server Kicku prijíma spojenia iba od stránky `kick.com`. Browser source v OBS to nemôže splniť, preto sa o spojenie postará `relay` (obyčajný program, nie prehliadač) a udalosti pošle do `alerts.html` a `chat.html`.

**Ktoré udalosti naozaj fungujú (overené na živých veľkých kanáloch, nie na tvojom, ten je offline):**

| Udalosť | Funguje? | Poznámka |
|---|---|---|
| Chat správy | ✅ áno | aj mazanie správ a bany |
| Nový sub | ✅ áno | aj resub (mesiace) |
| Darované suby (gift subs) | ✅ áno | meno darcu a počet |
| Kicks (dary) | ✅ áno | meno, počet a názov daru |
| Raid / host | ✅ áno | meno a počet divákov |
| **Follow s menom** | ✅ od v9 | Živé spojenie meno neposiela, preto ho `relay` berie z **oficiálneho webhooku Kicku** (jednorazové nastavenie, kapitola 6d). Bez neho ukáže iba alert **bez mena** („Niekto super“) podľa počtu followerov. |
| Channel points odmeny | ⚠️ nezistené | v kóde je, ale počas testu som žiadnu nevidel, takže to **nie je overené** |

Na **meno nového followera** nastav raz Kick webhook (kapitola 6d). Ide cez ten istý tunel ako Buy Me a Coffee.

Upozornenie: toto živé spojenie Kicku nie je oficiálne zdokumentované a Kick ho už raz zmenil (13. 10. 2026). Môže sa to znova pokaziť. Ak sa to stane, použi BotRix.

### A) BotRix (zjednodušene)

1. Choď na **botrix.live** a prihlás sa cez **Kick**.
2. Pridaj **Botrix** ako moderátora tvojho kanála (návod ti ukáže sama stránka, alebo napíš v chate `/mod botrix`) a v BotRixe klikni **Verify**.
3. V BotRixe otvor **Alerts** a zapni Followers, Subscription, Gifted sub, Kicks, Host.
4. V každom alerte môžeš nahrať vlastný obrázok a zvuk. **Použi súbory z priečinka `botrix-assets/`** (žlté ikony: srdce, hviezda, darček, blesk, ľudia, a jemné zvuky), aby to ladilo.
5. Skopíruj **Widget URL**.
6. V OBS: **Sources + → Browser**, **Local file nechaj odškrtnuté**, vlož adresu, **1920×1080**, zaškrtni **Control audio via OBS**. Zdroj daj v scéne úplne hore.
7. V BotRixe klikni na testovacie tlačidlá a skontroluj, že sa alert zobrazí v OBS.

(Postup je podľa návodov BotRix a komunity, ja som ho nemohol vyskúšať s tvojím účtom.)

### B) Moje alerty a chat cez `relay`

**Jednorazová príprava**
1. Nainštaluj **Node.js** (verzia 22 alebo novšia): na **nodejs.org** stiahni **LTS** pre macOS (Apple Silicon) a nainštaluj ako obyčajný program.
2. V priečinku `kick-overlay-pack/relay` dvojklikni na **`start-relay.command`**.
   Prvýkrát to macOS zablokuje: **pravý klik → Open → Open**.
   Otvorí sa okno Terminálu s hláškou `OK pripojene ku Kicku`. **Okno nechaj otvorené počas celého streamu.**
   `start-relay.command` si sám nájde Node.js 22 alebo novší (aj ten z nvm). Ak píše, že Node chýba, napíš v Termináli `nvm install 22` a spusti ho znova.
   Plán B, ak `.command` nejde: otvor Terminál a napíš `cd ~/Documents/kick-overlay-pack/relay` a potom `node kick-relay.mjs`.
3. Do prehliadača napíš **http://127.0.0.1:8787** – uvidíš zoznam adries a či je relay pripojený ku Kicku.

**Pridanie do OBS (adresou, nie cez Local file)**
Prečo adresou: stránky, ktoré OBS číta ako „Local file“, novšie verzie Chromia nepúšťajú ku `relay`. Keď ich načítaš priamo z `relay`, všetko ide bez obmedzení.

1. **Sources + → Browser** → názov `Alerty` → **OK**.
2. **Local file NECHAJ ODŠKRTNUTÉ.**
3. **URL:** `http://127.0.0.1:8787/alerts.html`
4. **Width 1920, Height 1080**, **Use custom frame rate 60**, **Control audio via OBS** zaškrtnuté.
5. Rovnako pridaj chat s adresou `http://127.0.0.1:8787/chat.html`.
6. Zdroj `Alerty` daj v scéne **úplne navrch**, `Chat` hneď pod neho.

**Test bez čakania na followera (najjednoduchšie)**
1. Spusti `relay` (okno Terminálu nechaj otvorené) a v OBS maj zdroj `Alerty` s adresou `http://127.0.0.1:8787/alerts.html`.
2. Do **prehliadača** (Safari/Chrome) napíš jednu z týchto adries. Alert sa hneď ukáže v OBS:
   - `http://127.0.0.1:8787/test/follow` – nový follower
   - `http://127.0.0.1:8787/test/sub` – nový sub
   - `http://127.0.0.1:8787/test/kicks` – Kicks
   - ďalšie: `/test/resub`, `/test/gift_sub`, `/test/host` (raid), `/test/reward` (zlatá karta ODMENA)
3. Chceš iné meno? Pridaj `?user=Janko`, napr. `http://127.0.0.1:8787/test/follow?user=Janko`.
4. Na stránke uvidíš „Hotovo“. Ak napíše, že nie je pripojený žiadny zdroj alertov, zdroj `Alerty` v OBS buď chýba, alebo je v scéne skrytý.

**Alternatíva bez relay:** daj do OBS zdroju adresu `http://127.0.0.1:8787/alerts.html?test=1`. Alerty sa budú samy striedať dokola (aj bez Kicku). Pre jeden typ: `?test=follow`. Test chatu: `…/chat.html?test=1`. Po teste adresu vráť späť na obyčajnú `…/alerts.html`.

**Alerty v2 (predvolené):** kompaktná vodorovná karta 520 px na stred obrazovky, horná hrana na y = 200 (pod scoreboardom, nezakrýva kameru ani minimapu). Ikona 72×72 z `icons/v2/`, meno, riadok pod menom a pri GIFT, SUB, RESUB, KICKS a tipe aj **správa od diváka** – len keď nejaká príde: krátka = 1 riadok, dlhšia = 2 riadky, ešte dlhšia sa oreže na celom slove a skončí „…“. FOLLOW, RAID a CIEĽ správu nemajú nikdy. Polohu, farby, ikony, štítky a popisy zmeníš v ovládacom paneli (záložka **Alerty**, alebo ťahaním vrstvy **Alert** v scéne V hre). Pôvodné vertikálne karty vrátiš v paneli prepínačom **Štýl alertu → v1** alebo v `config.js` riadkom `'alerts.style': 'v1',`.

Pozor: Kick pri suboch a darovaných suboch cez svoje živé spojenie správu zatiaľ neposiela, takže riadok so správou sa reálne ukáže hlavne pri **Kicks** (správa k daru) a **tipe z Buy Me a Coffee**. Skúška so správou: `http://127.0.0.1:8787/test/gift_sub?text=ďakujem za stream`.

**Nastavenie** (v `config.js` alebo cez `?parametre` v adrese): jazyk alertov (a celého balíčka) `lang`, zvuk `alerts.sound` (0 = vypnúť), hlasitosť `alerts.vol`, ako dlho alert svieti `alerts.dur` (sekundy), štýl `alerts.style` (`v2` / `v1`), poloha v2 `alerts.v2x`, `alerts.v2y`, ikony v2 `alerts.icon.follow` atď. (názov súboru z `icons/v2/` bez .png), správa `alerts.msg` (0 = nikdy), kde sa ukáže karta v1 `alerts.pos` (`tr` hore vpravo, `tl` hore vľavo, `tc` hore v strede, `bl` dole vľavo, `br` dole vpravo), poloha a veľkosť chatu `chat.x`, `chat.y`, `chat.w`, `chat.h`, miznutie správ `chat.fade`. Skryť bota z chatu: `chat.html?hide=nightbot,botrix`.

**Iný Kick kanál:** `node kick-relay.mjs nazovkanala`.

**Chat bez relay (jednoduchá náhrada, bez môjho štýlu):** Browser source s adresou `https://kick.com/popout/iamtomffee/chat` (strana existuje, vzhľad si upravíš cez **Custom CSS** v zdroji).

---

## 6b. Spotify – karta „Teraz hrá“

Pásik s **obalom albumu**, názvom skladby a interpretom v úzkom čitateľnom písme (Barlow Condensed) na tmavom pozadí. Ak obal chýba, ukáže sa nota. Veľká verzia má aj pásik priebehu. Pri zmene skladby sa vysunie, keď pauzneš hudbu, schová sa. Funguje s **aplikáciou Spotify na Macu** a nepotrebuješ žiadny účet ani kľúč. `relay` sa Spotify spýta cez systém každé 2 sekundy (a len keď Spotify beží, sám ho nezapína).

1. Spusti `relay` ako v kapitole 6 a **otvor aplikáciu Spotify**.
2. V OBS pridaj **Sources + → Browser**, názov `Teraz hrá`, **Local file odškrtnuté**, **URL:** `http://127.0.0.1:8787/now-playing.html`, 1920×1080. Daj ho v scéne navrch.
3. **Prvýkrát** sa macOS spýta: „Terminal chce ovládať Spotify“. Klikni **OK** (Povoliť). Ak si klikol Nepovoliť: **Systémové nastavenia → Súkromie a bezpečnosť → Automatizácia** a zapni **Terminal → Spotify**.
4. Pusti skladbu. Pásik sa ukáže vľavo hore. Ak tam máš v hre minimapu, presuň kartu (viď „Veľkosť a poloha“ nižšie).

### Veľkosť a poloha karty (jednoduché úpravy)

Karta je predvolene **mini** (tenký pásik), rámik je jemný zlatý (`frame=subtle`, výraznejší je `frame=loud`). Všetko nastavíš v `config.js` (riadky `nowPlaying.…`) **alebo** priamo v adrese zdroja v OBS pridaním `?…` (adresa má prednosť pred `config.js`, takže každý zdroj môže mať iné nastavenie).

| Voľba | Čo robí | Príklad v adrese |
|---|---|---|
| `size` | `mini` (predvolené, tenký pásik), `compact` (vyšší pásik), `full` (veľká s nápisom Práve hrá a pásikom) | `?size=full` |
| `frame` | `subtle` (jemný zlatý rámik, predvolené) alebo `loud` (hrubý žiarivý) | `?frame=loud` |
| `bgop` | tmavosť pozadia: 0 = priehľadné … 1 = plné (predvolene 0.8) | `?bgop=0.9` |
| `art` | `1` = obal albumu (predvolené), `0` = vždy nota | `?art=0` |
| `scale` | ďalšie zmenšenie/zväčšenie, 0.6 až 1.5 | `?scale=0.8` |
| `pos` | roh: `tl` hore vľavo, `tr` hore vpravo, `bl` dole vľavo, `br` dole vpravo | `?pos=br` |
| `margin` | vzdialenosť od okraja v pixeloch (predvolene 32) | `?margin=20` |
| `x`, `y` | presná vzdialenosť od zvoleného rohu v pixeloch (prepíše `margin`) | `?pos=br&x=40&y=40` |
| `show` | `8` = karta sa ukáže len 8 sekúnd po zmene skladby | `?show=8` |

Viac volieb spojíš cez `&`, napr. `http://127.0.0.1:8787/now-playing.html?size=mini&pos=bl&x=40&y=40&scale=0.9`. V `config.js` ich napíšeš takto: `'nowPlaying.size': 'mini',` `'nowPlaying.pos': 'br',`. Po zmene v OBS: pravý klik na zdroj → **Properties** → **Refresh cache of current page**.

**Čo odporúčam:** nechaj zdroj `Teraz hrá` na **celé plátno 1920×1080** a polohu a veľkosť meň cez `?pos=`, `?x=`, `?y=` a `?scale=` (alebo v `config.js`). Karta je potom vždy presne tam, kde chceš, a netreba ťahať myšou. Druhá možnosť: zmenšiť zdroj v OBS (Edit Transform) a ťahať ho myšou. To ide tiež, ale okraje zdroja môžu kartu odrezať, takže to nechaj len keď ti prvý spôsob nestačí.

**Hlasitosť hudby:** Spotify je často hlasnejší ako hlas. V Audio Mixeri stíš **macOS Audio Capture** (zvuk Macu) približne na −20 až −25 dB. Hlas z mikrofónu má byť hlasnejší ako hudba.

Skúška bez Spotify: `http://127.0.0.1:8787/now-playing.html?test=1`.

Dobré vedieť: karta sa schová pri pauze (`?hidepause=0` ju nechá). Reklamy vo Free verzii Spotify sa ukážu ako názov reklamy. Čítanie Spotify ide len na Macu (na iných systémoch karta nič neukáže). Plugin Tuna pre OBS ti neodporúčam, pre OBS 33 ho používatelia hlásia ako pokazený.

---

## 6c. Buy Me a Coffee tipy

Keď ti niekto pošle kávu na **buymeacoffee.com/iamtomffee**, v OBS vyskočí hnedá karta **KÁVA** (alebo **TIP**) s menom, sumou (napr. „kúpil 3 kávy · 15 €“) a krátkou správou, ak ju podporovateľ neskryl. Funguje cez ten istý zdroj `Alerty`, v OBS nič nové nepridávaš.

Buy Me a Coffee potrebuje **verejnú https adresu**, ale `relay` beží len u teba na Macu. Preto ju spojí **Cloudflare Tunnel** (zadarmo). Tvoja doména **tomffee.com** už je na Cloudflare, takže adresa bude `https://tips.tomffee.com/bmc`.

**Jednorazová príprava tunela**
1. V Termináli: `brew install cloudflared`
2. Spusti `relay` (`start-relay.command`) a potom dvojklikni na **`relay/start-tunnel.command`** (prvýkrát pravý klik → Open → Open).
3. Prvýkrát sa otvorí prehliadač: prihlás sa do Cloudflare a klikni na doménu **tomffee.com** → Authorize. Skript sám vytvorí tunel `kick-tips` a adresu `tips.tomffee.com`.
4. Skúška: otvor `https://tips.tomffee.com/bmc` v prehliadači. Musí napísať „Buy Me a Coffee endpoint OK“.

**Počas streamu** musia bežať dve okná Terminálu: `start-relay.command` a `start-tunnel.command`.

**Nastavenie na buymeacoffee.com** (Integrations → Webhooks → New webhook)
- **Webhook name:** `Kick stream alert`
- **Endpoint URL:** `https://tips.tomffee.com/bmc`
- **Events:** `donation.created` (jednorazová káva, to je hlavné). Ak chceš, pridaj aj `extra_purchase.created` (nákup v shope), `membership.started` (nový člen), `recurring_donation.started` (mesačná podpora) a `wishlist_payment.created`. Refundy a zmeny nevyberaj, tie sa aj tak neukazujú.
- **Save.** Potom otvor detail webhooku a skopíruj **Signing secret**.

**Kam dať Signing secret:** do `config.local.js` (nie do `config.js`!) na riadok `'bmc.secret': '',`, napr. `'bmc.secret': 'tu-vloz-secret',`. Ulož. Relay ho načíta sám, reštart netreba. Kým tam secret nie je, relay všetko z internetu odmietne. Secret nikomu neposielaj a neukazuj na streame (ani `config.local.js` na obrazovke).

**Skúška**
1. Bez Buy Me a Coffee: otvor `http://127.0.0.1:8787/test/tip` (aj `?user=Janka&amount=10&coffees=2&text=Ahoj`).
2. Naozajstná cesta: na Buy Me a Coffee v detaile webhooku klikni **Send test event** → `donation.created`. V OBS sa ukáže karta a v okne relay riadok `[TIP]`. Ak relay napíše „zly podpis“, secret v `config.local.js` nesedí s tým na Buy Me a Coffee (po „Roll secret“ ho treba prepísať).

**Nastavenia v `config.js`:** zvuk `'alerts.tipsound'` (predvolene `gift`, môže byť `sub`, `follow`, `kicks`, `host`, alebo vlastný `sounds/tip.wav` → `'tip'`), `'alerts.tipnote': 0` skryje správy od ľudí. Ikona je `icons/tip.png` (zatiaľ náhradná šálka, vymeníš ju ako ostatné ikony).

**Bezpečnosť:** z internetu je dostupná **iba** adresa `/bmc`. Tunel pustí len ju a `relay` aj sám odmietne všetko ostatné, čo príde cez tunel (chat, config, stránky vrátia 404). Každý tip sa overuje podpisom `x-signature-sha256`, takže falošný alert ti nikto nepošle. Keď tunel vypneš, nič z tvojho Macu nie je vidieť.

**Rýchla skúška bez domény:** `./start-tunnel.command quick` dá dočasnú adresu `https://…trycloudflare.com`, ktorá sa mení pri každom spustení, takže na trvalé použitie sa nehodí. Alternatíva: ngrok s jednou bezplatnou stálou adresou (`ngrok http 8787 --url=tvoja-adresa.ngrok-free.app`). Funguje tiež, ale Cloudflare na vlastnej doméne je spoľahlivejší.

## 6d. Meno nového followera (Kick webhook)

Kick posiela meno followera iba cez svoj oficiálny webhook. Ide cez ten istý tunel `tips.tomffee.com` ako Buy Me a Coffee (kapitola 6c), takže tunel už musíš mať pripravený.

**Raz nastav (asi 5 minút)**
1. Na Kicku zapni 2FA (Settings → Security), inak Developer záložku neuvidíš.
2. Otvor **kick.com/settings/developer** → **Create new app**.
   - **Name:** napr. `tomffee overlay`
   - **Redirect URL:** `http://localhost:8787/kick/callback`
   - **Enable webhooks:** zapni. **Webhook URL:** `https://tips.tomffee.com/kick`
   - **Scopes:** zaškrtni `Read user information` (user:read) a `Subscribe to events` (events:subscribe)
   - Ulož.
3. Skopíruj **Client ID** a **Client Secret** do `config.local.js` (nie do `config.js`):
   `'kick.clientId': 'tu-client-id',` a `'kick.clientSecret': 'tu-secret',`. Ulož.
4. Reštartuj `start-relay.command` a spusti `start-tunnel.command`.
5. V prehliadači na Macu otvor raz **http://localhost:8787/kick/login**, prihlás sa na Kicku a klikni **Allow**. Stránka napíše „Hotovo“.
6. Skontroluj **http://localhost:8787/kick/status**. Musí tam byť `"webhook":"subscribed"`. Aj `https://tips.tomffee.com/kick` v prehliadači musí napísať „Kick webhook endpoint OK“.

**Skúška:** nech ťa niekto (alebo druhý účet) followne. V okne relay sa ukáže `[FOLLOW] meno` a v OBS alert s menom. `http://127.0.0.1:8787/test/follow` funguje ako predtým.

**Ako to funguje:** Kick pošle follow na `/kick`, `relay` overí podpis Kicku (falošný alert ti nikto nepošle) a ukáže meno. Alert bez mena podľa počítadla počká 8 až 16 s. Ak medzitým príde meno, ukáže sa iba alert s menom, takže alert nebude dvakrát. Unfollow a znova follow toho istého človeka do 10 minút sa neukáže druhýkrát. Ak nechceš ani alerty bez mena (napr. keď webhook vypadne), daj `'kick.namelessFollows': 0`.

**Bezpečnosť:** prihlasovací kľúč sa uloží do `relay/kick-token.json` a obnovuje sa sám. Tento súbor ani Client Secret nikomu neposielaj a neukazuj na streame. Odhlásiš sa tak, že súbor zmažeš. Z internetu sú dostupné iba `/bmc` a `/kick`, `/kick/login` a `/kick/status` fungujú len na tvojom Macu.

Kick webhook sám vypne, ak mu viac ako deň nikto neodpovedá (tunel vypnutý). `relay` ho pri každom štarte a každých 30 minút znova zapne, takže stačí, aby počas streamu bežal relay aj tunel.

---

## 7. Ako sa zbaviť StreamElements (SE.Live) na macOS

Dôležité: StreamElements na svojej stránke uvádza, že SE.Live pre Mac je v beta verzii (v jednom článku, že podpora skončila), a **postup odinštalovania píšu iba pre Windows**. Na Macu sa preto robí ručne. Ja som to na tvojom Macu nemohol overiť, takže po každom kroku si skontroluj výsledok.

**Krok 0 – záloha scén (2 minúty)**
OBS a SE.Live používajú **ten istý priečinok s nastaveniami**, takže scény zostanú. Aj tak: v OBS menu **Scene Collection → Export** a **Profile → Export**, uložené daj na Plochu.

**Krok 1 – zisti, ktorý variant máš**
Otvor Finder → **Applications (Aplikácie)**.
- Vidíš tam okrem `OBS` aj **`SE Live`** (samostatná aplikácia)? → **variant A**.
- Je tam iba `OBS` a StreamElements je len menu v OBS? → **variant B**.

**Variant A – samostatná aplikácia SE Live**
1. Zavri OBS úplne (**Cmd+Q**).
2. Presuň `SE Live.app` do Koša.
3. Stiahni **oficiálny OBS** z **obsproject.com** (macOS, Apple Silicon) a nainštaluj ho. Scény a nastavenia sa načítajú samy.

**Variant B – plugin v OBS**
1. Zavri OBS úplne (**Cmd+Q**).
2. Finder → menu **Go → Go to Folder** (**Shift+Cmd+G**) a vlož `~/Library/Application Support/obs-studio/plugins/`
3. Presuň `obs-streamelements-core.plugin` (a čokoľvek ďalšie s názvom streamelements) do Koša.
4. Skontroluj aj `~/Library/Application Support/obs-studio/data/obs-plugins/` a zmaž tam priečinok s názvom streamelements, ak je.
5. Vyprázdni Kôš.

**Krok 2 – upratanie v OBS (obe varianty)**
1. Spusti OBS. V menu hore **nesmie byť položka StreamElements**.
2. Menu **View → Docks**: odškrtni zostávajúce panely (Elements Control Center, Activity Feed, Multi-Streaming). Ak sa nechcú zavrieť: **View → Docks → Reset UI**.
3. Prejdi zdroje vo všetkých scénach a **zmaž tie, ktoré sú adresy zo streamelements.com** (widgety z Elements Control Center). Moje súbory z tohto balíčka to nie sú.
4. **Settings → Stream** ostáva **Custom** s adresou a kľúčom z Kicku, tam sa nič nemení.

**Overenie:** v hornom menu nie je StreamElements, panely Elements Control Center, Activity Feed a Multi-Streaming sú preč, tvoje scény fungujú.

---

## 8. Ak niečo nejde

| Problém | Riešenie |
|---|---|
| Biela alebo čierna plocha namiesto scény | Zdroj má iný rozmer. Daj **1920×1080** a v scéne **Cmd+F** (Fit to screen). |
| Zmenil som súbor alebo `config.js`, ale OBS ukazuje starý stav | Pravý klik na zdroj → **Properties** → **Refresh cache of current page**. |
| Zmenil som `config.js`, ale nič sa nestalo | Hodnotu asi prepisuje ovládací panel (živá zmena alebo `config.layout.js`). V paneli klikni pri poli na **↺** alebo **Vynulovať**. Poradie: adresa > panel > `config.layout.js` > `config.js`. |
| Zmena v paneli sa v OBS neprejaví | Beží `relay`? Zdroj s adresou v ňom môže mať parameter s rovnakým menom (adresa má prednosť) – v paneli je karta **Stav → Pripojené overlaye**. Zdroje cez Local file sa obnovia asi do 1 s, ak nie, daj **Refresh cache**. |
| Písmo nie je pixelové | Nepresúvaj samotný `.html` bez priečinka `assets`. Musia ostať spolu. |
| V alerte je prázdne miesto namiesto ikony | V `icons/` chýba súbor so správnym názvom (viď `icons/README-SK.txt`). |
| Karta „Teraz hrá“ sa neukáže | Beží `relay` aj Spotify aplikácia a hrá skladba (nie pauza)? Povolil si macOS „Automatizácia → Terminal → Spotify“ (kapitola 6b)? Otvor `http://127.0.0.1:8787/now-playing.json` a pozri `state` a `error`. |
| Alert sa neukáže | Beží okno `relay`? Otvor `http://127.0.0.1:8787`. Je zdroj `Alerty` v scéne navrchu a nie je skrytý? Používaš adresu `http://127.0.0.1:8787/alerts.html` (nie Local file)? |
| Alert sa ukáže, ale diváci ho nepočujú | V zdroji zaškrtni **Control audio via OBS** a v Audio Mixeri skontroluj, že zdroj nie je stlmený. |
| Follow alert nemá meno („Niekto super“) | Urob kapitolu 6d. Bežia relay aj tunel? `http://localhost:8787/kick/status` musí ukázať `"webhook":"subscribed"`. Ak ukazuje `login`, otvor znova `http://localhost:8787/kick/login`. Ak relay píše `invalid_client`, Client ID alebo Secret v `config.local.js` nesedí. Pozri riadky `[KICK]` v okne relay. |
| `relay` píše chybu s Node | Nainštaluj Node.js 22 alebo novší (nodejs.org, LTS). |
| Goal ukazuje 0 | Do `config.js` napíš číslo do `current` (viď kapitola 5). |
| Tip z Buy Me a Coffee sa neukáže | Bežia obe okná (`start-relay.command` aj `start-tunnel.command`)? Ukáže `https://tips.tomffee.com/bmc` „endpoint OK“? Je `'bmc.secret'` v `config.local.js` rovnaký ako Signing secret na Buy Me a Coffee? Pozri riadky `[BMC]` v okne relay. |
| Chat je prázdny | Počkaj na prvú správu alebo skús `chat.html?test=1`. Skontroluj `http://127.0.0.1:8787`. |
| Slovenské znaky (ľ, š, č, ž) | Fungujú vo všetkých písmach v balíčku. |

---

*Písma: Jersey 10 a VT323 (licencia SIL OFL, priložená v `assets/retro/fonts/`), staré Archivo Black a League Spartan ostávajú v `assets/fonts/`. Farby: tmavá #120e1a, žltá #ffd23f, zlatá #c9a227, krémová #fff0c0.*
