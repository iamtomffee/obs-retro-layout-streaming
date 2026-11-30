/*
 * =====================================================================
 *  config.js  -  JEDINE miesto, ktore musis upravit (otvor v TextEdit)
 *  Zmen hodnotu medzi '' a uloz subor (Cmd+S). V OBS potom pravy klik
 *  na zdroj -> Properties -> "Refresh cache of current page".
 *  Co necháš prázdne, to sa použije automaticky.
 *  NAZIVO bez upravy suborov: ovladaci panel http://127.0.0.1:8787/admin (bezi s relay).
 *  Co nastavis v paneli, ma prednost pred tymto suborom (Vynulovat v paneli = zase plati tento subor).
 * =====================================================================
 */
window.PACK_CONFIG = {
  channel: 'iamtomffee',        // nazov tvojho Kick kanala

  // ---- Follower goal (maly ukazovatel pri kamere) ----
  current: '',                  // nechaj PRAZDNE = pocet followerov sa nacita zivo z Kicku.
                                // Ak zivy pocet nejde, napis cislo, napr. 7
  target: '',                   // cielovy pocet, napr. 25. Prazdne = automaticky o 10 vyssie (10, 20, 30...)
  step: 10,                     // krok pre automaticky cil
  label: '',                    // napis v goale (prazdne = 'CIEĽ: FOLLOWERI')
  // 'camera-frame.debug': 1,   // odkomentuj: v rohu goalu sa ukaze bodka (zelena = zive z Kicku, zlta = rucne, cervena = chyba)

  // ---- Ramik kamery v hre (poloha okna kamery na platne 1920x1080, v pixeloch) ----
  // Retro v6 (navrh Designer v5): kamera 560x316 vlavo dole, goal tesne nad nou. GoPro v OBS nastav presne na tieto cisla.
  'camera-frame.x': 36, 'camera-frame.y': 728, 'camera-frame.w': 560, 'camera-frame.h': 316,
  'camera-frame.goalsize': 'small', // goal nad kamerou: 'small' = nizky pas (v8, predvolene) | 'big' = velky box ako v7
  'camera-frame.goalw': 300,          // sirka maleho goalu v pixeloch
  'camera-frame.goalscale': 1,        // zvacsenie/zmensenie goalu 0.6 az 2
  // Predosly balicek: x 32, y 832, w 384, h 216.   Tvoja uplne povodna mala kamera: x 0, y 885, w 290, h 195

  // ---- Starting soon ----
  'starting-soon.min': 5,       // odpocet v minutach (alebo 'starting-soon.at': '20:30' = o 20:30)
  'starting-soon.title': '',    // prazdne = 'Začíname!'          ( | = novy riadok )
  'starting-soon.sub': '',      // prazdne = 'STREAM ZAČNE O CHVÍĽU'
  'starting-soon.kicker': '',   // maly text nad nadpisom, prazdne = 'iamtomffee uvádza'
  ticker: '',                   // (retro v6 uz bezici pas nema - ostava len pre stare stranky)

  // ---- BRB / Ending / Just Chatting ----
  'brb.min': 5,                 // BRB odpocet "SPÄŤ O mm:ss" v minutach
  'brb.timer': 'down',          // 'down' = odpocet (navrh), 'up' = stare pocitadlo "PREČ UŽ mm:ss", '0' = bez casu
  'brb.title': '',              // prazdne = 'Hneď som|späť'   ( | = novy riadok )
  'brb.sub': '',                // prazdne = 'DOLEJ SI KÁVU'
  'ending.title': '',           // prazdne = 'Ďakujem!'
  'ending.sub': '',             // prazdne = 'VĎAKA ZA DNEŠNÝ STREAM'
  'ending.next': '',            // text v ramceku dole, prazdne = 'UVIDÍME SA ZAJTRA' (napr. 'ĎALŠÍ STREAM UTOROK 19:00')
  'offline.sub': '',            // Offline scena, prazdne = 'STREAMY PO – PI OD 19:00'
  'offline.pill': '',           // prazdne = 'SLEDUJ IAMTOMFFEE NA KICKU'
  'just-chatting-frame.title': '',   // zalozka hore, prazdne = 'JUST CHATTING'

  // ---- Alerty a chat (potrebuju beziaci kick-relay) ----
  lang: 'sk',                   // jazyk vsetkych textov: 'sk' (slovensky, predvolene) alebo 'en' (anglicky)
  'alerts.sound': 1,            // 0 = bez zvuku
  'alerts.vol': 0.6,            // hlasitost 0 az 1
  'alerts.dur': 5,              // ako dlho je alert na obrazovke (sekundy)
  'alerts.style': 'v2',         // 'v2' = nove kompaktne vodorovne karty (predvolene), 'v1' = povodne vertikalne karty
  'alerts.v2x': 700, 'alerts.v2y': 200,   // v2: lavy horny roh karty (700 = vodorovne na stred, 200 = pod scoreboardom)
  'alerts.pos': 'tr',           // len v1: poloha tl (hore vlavo), tc (hore v strede), tr (hore vpravo), bl, br

  // ---- TAJNE HODNOTY (secrets) sem NEPIS - patria do config.local.js (nie je v gite) ----
  // 'kick.clientId', 'kick.clientSecret' (Kick developer appka, SETUP-SK.md kap. 6d) a 'bmc.secret' (Buy Me a Coffee):
  // skopiruj config.local.example.js ako config.local.js a vypln ich tam. Relay ho nacita navrch tohto suboru.

  // ---- Mena novych followerov (Kick developer appka, navod v SETUP-SK.md kap. 6d) ----
  'kick.namelessFollows': 1,    // 1 = ak meno nepride, ukaze sa aj tak alert 'Niekto super'; 0 = follow bez mena sa neukaze

  // ---- Buy Me a Coffee tipy (relay prijima webhook na /bmc, navod v SETUP-SK.md, secret v config.local.js) ----
  'alerts.tipsound': 'gift',    // zvuk pri tipe: 'gift' (predvolene), 'sub', 'follow', 'kicks', 'host' alebo vlastny sounds/tip.wav -> 'tip'
  'alerts.tipnote': 1,          // 1 = ukaze aj kratku spravu od podporovatela (ak ju neskryl), 0 = bez spravy
  // ---- Spotify "Teraz hra" (now-playing.html) - vsetko sa da menit aj v adrese zdroja v OBS (?pos=br&scale=0.8) ----
  'nowPlaying.size': 'mini',      // velkost: 'mini' (tenky pas, predvolene - navrh v hre) | 'compact' (vyssi pas) | 'full' (velka karta s priebehom)
  'nowPlaying.frame': 'subtle',   // 'subtle' = tenky zlaty ram (predvolene) | 'loud' = vyrazny zlty ram so ziarou
  'nowPlaying.bgop': 0.8,         // tmave pozadie karty: 0 = priehladne .. 1 = plne (citatelnost nad hrou)
  'nowPlaying.art': 1,            // 1 = obal albumu zo Spotify (ked chyba, ukaze sa nota), 0 = vzdy nota
  'nowPlaying.scale': 1,          // dalsie zmensenie/zvacsenie: 0.6 az 1.5
  'nowPlaying.pos': 'tl',         // roh obrazovky: tl hore vlavo (predvolene) | tr hore vpravo | bl dole vlavo | br dole vpravo
  'nowPlaying.margin': 32,        // vzdialenost od okraja v pixeloch
  // 'nowPlaying.x': 40, 'nowPlaying.y': 40,   // odkomentuj: presna vzdialenost od zvoleneho rohu (prepise margin)
  'nowPlaying.show': 0,           // 0 = karta je vidiet stale, kym hra hudba; 8 = ukaze sa na 8 sekund po zmene skladby
  'chat.x': 32, 'chat.y': 140, 'chat.w': 440, 'chat.h': 460,   // poloha a velkost chatu v hre (medzi Teraz hra a goalom). Predtym: 32, 480, 400, 270
  'chat.size': 32,              // velkost pisma chatu (Just Chatting panel ma v adrese size=44)
  'chat.fade': 40               // po kolkych sekundach sprava zmizne (0 = nikdy)
};
