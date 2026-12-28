# Quizzer: dizajn

Dátum: 2026-12-26. Stav: schválené 2026-12-26 so zmenou: mená v záverečnom prehľade.
Značka **[návrh]** znamená, že to nepovedal Jozef, ale doplnil som to ja.

## 1. Zámer

Živá anketa pre kurzy a prezentácie. Tvorca pustí otázky na veľkej obrazovke, ľudia v sále naskenujú QR kód a hlasujú mobilom. Po vypršaní času všetci vidia, koľko ľudí zvolilo čo.

### Ciele
- Od QR kódu po prvý hlas bez registrácie: stačí meno.
- Tvorca vidí a upravuje len svoje kvízy.
- Hra je prístupná iba kým beží (`quizRunning`).
- Vzhľad na úrovni ocenených firemných stránok, zeleno-biely, v tmavom režime čierno-zelený.
- Čitateľný kód s ľudskými komentármi, písaný cez testy (TDD).

### Čo nerobíme
- Správne odpovede, body ani rebríček. Je to len anketa.
- Nahrávanie obrázkov. Obrázok je iba link.
- Vlastnú MongoDB. Appka dostane hotový connection string.
- Obnovu hesla e-mailom, lebo nie je poštový server. **[návrh]**

### Čo by bolo zlyhanie
- Mobil stratí signál a hráč vypadne z hry.
- Cudzí človek vidí otázky, ktoré tvorca nezdieľal.
- Hra ostane otvorená, lebo ju niekto zabudol ukončiť.

## 2. Zvažované cesty

| Cesta | Výhoda | Nevýhoda |
|---|---|---|
| **Socket.IO (vybrané)** | reconnect, skupiny aj potvrdenia má hotové | knižnica navyše |
| Čistý WebSocket | menší | to isté treba napísať ručne |
| Opakované HTTP dotazy | najjednoduchšie | oneskorenie a zbytočná záťaž |

Jozef nechal výber na mne. Rozhodol reconnect: mobily v sále strácajú signál.

## 3. Ako to celé drží pokope

```
             quizzer.waldhauser.sk (traefik ingress, TLS)
                /                          \
     /  (všetko ostatné)          /api, /socket.io, /s
              |                             |
      frontend :3000                 backend :5000
   React (Vite), statické      Express + Socket.IO + Mongoose
              súbory                        |
                                  MongoDB (MONGODB_URI zo secretu)
```

- `frontend/`: React, Vite, react-router, čisté CSS. Rovnaký `serve.mjs` princíp ako website-blog.
- `backend/`: Node.js 24, Express 5, Socket.IO, Mongoose.
- Každá časť má svoj `package.json`, `Dockerfile` a testy.
- Backend beží v **jednej replike** (`RollingUpdate`, pri výmene bežia chvíľu dva a zosúladia sa cez MongoDB), lebo drží časovače a spojenia. Po reštarte si načíta bežiace hry z Monga a časovače obnoví podľa `phaseEndsAt`.

## 4. Vysvetlenie pre Jozefa

### WebSocket
Bežný web je ako list: mobil sa opýta, server odpovie, koniec. Server sám od seba nenapíše. WebSocket je ako telefonát: spojenie ostane otvorené a hovoriť môžu obaja. Keď sa zmení otázka, server ju hneď povie všetkým mobilom v hre. Socket.IO pridáva, že po výpadku mobil zavolá znova sám.

### Token hráča
Hráč nemá účet. Pošle meno a server mu vráti podpísaný lístok (JWT), v ktorom je `playerId`, `gameId` a meno. Mobil ho priloží ku každému spojeniu. Obsah lístka si môže ktokoľvek prečítať, ale nezmení ho, lebo podpis vie vyrobiť len server s `JWT_SECRET`. Preto server vie, kto hlasoval, a po obnovení stránky je to stále ten istý hráč. Lístok platí len pre jednu hru a na správu kvízov je nanič.

### Dva tokeny tvorcu
- **Access token**: platí 30 minút, je len v pamäti stránky, posiela sa s každou požiadavkou.
- **Refresh token**: platí 30 dní, je v `httpOnly` cookie, takže ho JavaScript neprečíta. Slúži len na vypýtanie nového access tokenu.

Frontend si nový access token vypýta sám tesne pred vypršaním a tiež pri odpovedi 401.

## 5. Dáta (Mongoose)

**User**: `uid`, `username`, `email` (oba unikátne, malými písmenami), `passwordHash`, `language`, `createdAt`.

**RefreshToken**: `userId`, `familyId`, `tokenHash`, `usedAt`, `expiresAt` (TTL index).

**Quiz**: `uid`, `ownerId`, `title`, `description`, `questions[]`, `isTemplate`, `share` (bool), `shareId`, `revision`, `updatedAt`.

**Question** (vnorená; od 28. 12. 2026 pribudol typ `correct` s jednou správnou možnosťou `correctId` a všetky typy okrem `yesno` majú 2 až 12 možností): `id`, `type`, `title`, `imageUrl`, `options[{id, text}]`, `answerSeconds` (5 až 600, predvolene 15), `resultSeconds` (3 až 120, predvolene 8).

| Typ | Možnosti | Výber |
|---|---|---|
| `single` | 2 až 4, píše tvorca, editor ponúkne 4 | jedna |
| `yesno` | pevne áno a nie, preložené podľa jazyka | jedna |
| `multiple` | 2 až 12, píše tvorca | jedna a viac |

**Game**: `uid`, `quizId`, `ownerId`, `joinCode`, `questions` (kópia v čase štartu, aby úprava kvízu nemenila bežiacu hru), `quizRunning`, `phase` (`lobby`, `question`, `result`, `finished`), `currentIndex`, `phaseEndsAt`, `startedAt`, `endedAt`.

**Player**: `uid`, `gameId`, `name`, `joinedAt`.

**Answer**: `gameId`, `questionId`, `playerId`, `optionIds[]`, `changes`, `updatedAt`. Unikátny index na `gameId + questionId + playerId`, takže jeden hráč má na otázku vždy najviac jednu odpoveď.

## 6. Priebeh hry

1. Tvorca klikne Spustiť. Vznikne hra, `quizRunning = true`, fáza `lobby`. Na PC je veľký QR kód, link a mená pripojených.
2. Tvorca klikne Začať. Fáza `question`, beží odpočet. QR kód je menší v rohu a pripojiť sa dá aj neskôr.
3. Počas otázky vidno len „odpovedalo 12 z 18“. Percentá sa ukážu až po čase, aby neovplyvnili ostatných. **[návrh]**
4. Čas vyprší. Fáza `result`: počty a percentá, na PC aj na mobile, na `resultSeconds`.
5. Ďalšia otázka ide sama. Tvorca má aj tlačidlá Preskočiť a Ukončiť. Preskočiť počas otázky ukončí hlasovanie hneď a ukáže výsledok, počas výsledku ide na ďalšiu otázku. Žiadna odpoveď sa tým nestratí. **[návrh]**
6. Po poslednej otázke fáza `finished`, `quizRunning = false`. Mobil ukáže poďakovanie. Nikto nový sa nepripojí a link ukáže, že hra skončila.
7. PC ukáže prehľad všetkých otázok s výsledkami a menami pri možnostiach. Tlačidlo **Autoscroll** pomaly prechádza dole po otázkach. Koliesko myši, dotyk alebo klávesa ho vypne.

Zabudnutú hru server ukončí po 4 hodinách. **[návrh]** Výsledky ostanú tvorcovi v histórii kvízu. **[návrh]**

Zmazanie kvízu zmaže aj jeho hry, hráčov a odpovede; editor sa predtým opýta. Kým hra beží, kvíz sa zmazať nedá. Zmazanie účtu najprv ukončí bežiace hry a potom zmaže všetko, čo k nemu patrí. **[návrh]**

Jeden kvíz má naraz najviac jednu bežiacu hru; Spustiť pri bežiacej hre otvorí tú bežiacu. **[návrh]** Hra beží na serveri, takže zavretie okna na PC ju nezastaví a po návrate sa zobrazí aktuálny stav.

### Percentá
Základ je počet ľudí, ktorí odpovedali na **danú otázku**, nie počet pripojených. Pri `multiple` je to podiel ľudí, ktorí možnosť zaškrtli, takže súčet môže byť nad 100 %, a obrazovka to napíše. Bez odpovedí sú všade nuly.

### Kto čo zvolil
Počas hry ukazuje hlavná obrazovka aj mobily len súčty. Na konci, v prehľade odpovedí na PC, sú pri každej možnosti aj mená ľudí, ktorí ju zvolili (rozhodol Jozef). Rovnaký prehľad má tvorca v histórii. Mobily a verejné API mená nikdy nedostanú, len prihlásený tvorca. Mobil to hráčovi povie už pri zadaní mena: „Na konci sa tvoje odpovede ukážu na obrazovke s tvojím menom.“

### Zmena odpovede
Kým beží čas, odpoveď sa dá zmeniť pri všetkých typoch. Pri jednom výbere stačí ťuknúť, pri viacerých je tlačidlo Odoslať. Server na každé odoslanie vráti stav:

| Stav | Význam | Text na mobile |
|---|---|---|
| `accepted` | prvá odpoveď uložená | Odpoveď prijatá |
| `updated` | odpoveď zmenená | Odpoveď zmenená |
| `unchanged` | to isté poslané znova | Túto odpoveď už máme |
| `too_late` | čas vypršal | Čas vypršal |
| `invalid` | neznáma možnosť alebo zlý počet | Odpoveď sa nedá uložiť |

O čase rozhodujú hodiny servera. Server posiela `phaseEndsAt` aj `serverNow` a mobil si z nich dopočíta odpočet, aj keď má zle nastavený čas.

## 7. Rozhranie servera

**HTTP** (`/api`)
- `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `DELETE /auth/me`
- `GET|POST /quizzes`, `GET|PUT|DELETE /quizzes/:uid`, `POST /quizzes/import`, `GET /quizzes/:uid/export`, `POST /quizzes/:uid/duplicate`, `PUT /quizzes/:uid/share`
- `POST /quizzes/:uid/games`, `GET /quizzes/:uid/games`, `GET /games/:uid/results`
- `GET /join/:joinCode` (beží hra?), `POST /join/:joinCode` (meno, vráti token hráča)
- `GET /shared/:shareId`, `POST /shared/:shareId/copy`
- `GET /healthz`, `GET /readyz` (mimo `/api`, pre Kubernetes)

Cudzí kvíz vracia 404, nie 403, aby sa nedalo zistiť, že existuje.

**Socket.IO**
- Server posiela `game:state`: celý aktuálny stav. Pošle ho pri každej zmene fázy aj hneď po pripojení, takže mobil po výpadku nič nedobieha. Percentá v ňom sú len vo fáze `result` a `finished`.
- Server posiela tvorcovi `game:progress`: pripojení a počet odpovedí.
- Hráč posiela `answer:submit` a dostane späť stav z tabuľky vyššie.
- Tvorca posiela `host:start`, `host:skip`, `host:end`.

## 8. Tvorba kvízu

- **Autosave**: sekundu po poslednej zmene. Hore vidno Ukladám, Uložené alebo Neuložené. Rozpísaný, ešte neplatný kvíz sa uloží tiež; spustiť sa dá až platný.
- Každé uloženie nesie `revision`. Ak je kvíz medzitým zmenený v inom okne, server vráti 409 a editor ponúkne načítať novšiu verziu alebo prepísať.
- **Šablóna**: kvíz sa dá uložiť ako šablóna a z nej založiť nový.
- **JSON import**: vložiť text alebo vybrať súbor. Chyba povie, v ktorej otázke je problém. Export dáva ten istý formát.

```json
{
  "title": "Úvod do Kubernetes",
  "description": "Rýchla anketa na začiatok kurzu",
  "questions": [
    {
      "type": "single",
      "title": "Koľko máš skúseností?",
      "imageUrl": "https://example.com/obrazok.png",
      "options": ["Žiadne", "Trochu", "Rok", "Viac rokov"],
      "answerSeconds": 20,
      "resultSeconds": 8
    },
    { "type": "yesno", "title": "Používaš Docker?" },
    { "type": "multiple", "title": "Čo poznáš?", "options": ["Pod", "Service", "Ingress"] }
  ]
}
```

### Zdieľanie
Prepínač Zdieľať nastaví `share = true` a vytvorí link `/s/<shareId>`. Na tejto adrese backend vráti malé HTML s Open Graph značkami (názov, popis, jeden spoločný obrázok v štýle Quizzeru pre všetky kvízy), lebo Facebook ani WhatsApp nespúšťajú JavaScript. Človeka hneď presmeruje na `/shared/<shareId>`. Tam vidí názov, popis a otázky, výsledky hier nie. Prihlásený si kvíz môže skopírovať k sebe. **[návrh]** Vypnutie zdieľania link okamžite zruší; nové zapnutie dá nový link.

## 9. Obrazovky

### Prihlásenie
```
+--------------------------------------------------------------+
| Quizzer                                    EN | SK    ( o )  |
|     lietajúce otázky pomaly plávajú v pozadí                 |
|  Ask the room.                      +---------------------+  |
|  See what it thinks.                | Username or e-mail  |  |
|                                     | Password            |  |
|   [ PC náhľad      ] [mobil]        | [ Sign in ]         |  |
|   [ menu a výsledky] [     ]        | Create account      |  |
|                                     +---------------------+  |
|  ~~~ zelené kopce, corpo art ~~~                             |
| Design by Waldhauser · Terms · GitHub                        |
+--------------------------------------------------------------+
```
Náhľady PC a mobilu sú skutočné screenshoty hotovej appky, vo svetlej aj tmavej verzii. Vyrobí ich skript, aby sa dali po zmene vzhľadu obnoviť.

### Hlavné zobrazenie na PC, počas otázky
```
+--------------------------------------------------------------+
| Otázka 3 / 10                                         0:14   |
|                                                              |
|   Koľko máš skúseností?                                      |
|   [ obrázok, ak je ]                                         |
|                                                              |
|   A  Žiadne                    B  Trochu                     |
|   C  Rok                       D  Viac rokov                 |
|                                                    +------+  |
| Odpovedalo 10 z 12       [Preskočiť] [Ukončiť]     |  QR  |  |
+----------------------------------------------------+------+--+
```

### Hlavné zobrazenie na PC, výsledok po vypršaní času
```
+--------------------------------------------------------------+
| Otázka 3 / 10                          Ďalšia otázka o 0:06  |
|                                                              |
|   Koľko máš skúseností?                                      |
|   [ obrázok, ak je ]                                         |
|                                                              |
|   A  Žiadne     ##########            40 %   (4)             |
|   B  Trochu     ############          50 %   (5)             |
|   C  Rok        ##                    10 %   (1)             |
|   D  Viac rokov                        0 %   (0)             |
|                                                    +------+  |
| Odpovedalo 10 z 12       [Preskočiť] [Ukončiť]     |  QR  |  |
+----------------------------------------------------+------+--+
```

### Mobil
Čierne pozadie, biely text, žiadne ozdoby. Obrazovky: meno, čakanie, otázka s veľkými tlačidlami, potvrdenie, výsledok, koniec.

### Ďalšie
Zoznam kvízov (vyhľadanie, kópia, šablóny, história), editor, prehľad na konci, zdieľaný kvíz, Terms, 404.

### Vzhľad
- Svetlý: biela, jemná zelenkavá plocha, tmavozelený text a zelený akcent. Tmavý: takmer čierna so sviežou zelenou. Predvolený je podľa systému, prepínač si voľbu pamätá.
- Z poslaných ukážok (Best Company, Sifonium): veľká tesná typografia, odkrývanie riadkov, jemná mriežka, pomalé prechody `cubic-bezier(.16,1,.3,1)`.
- Corpo art: vlastné ploché SVG (kopce, listy, postavy), bez cudzích obrázkov.
- Písma sú pribalené v appke, nič sa neťahá z Google.
- Pri `prefers-reduced-motion` sa pohyb vypne. Všetko sa dá ovládať klávesnicou, kontrast aspoň WCAG AA.
- Jazyky: predvolená angličtina, druhá slovenčina. Test stráži, že oba majú rovnaké kľúče.

## 10. Bezpečnosť

- Heslá: scrypt z Node.js s vlastnou soľou, aspoň 10 znakov.
- Refresh token sa pri použití vymení. Použitie starého zruší celú rodinu tokenov; výnimka je 10 sekúnd pre dve otvorené okná.
- Cookie: `httpOnly`, `Secure`, `SameSite=Strict`, len pre `/api/auth`.
- Každý vstup kontroluje schéma (Zod). Dotazy na kvízy vždy obsahujú `ownerId`. Jediná výnimka je zdieľaný kvíz, ten sa hľadá podľa `shareId` a zároveň `share = true`.
- Obmedzenie pokusov na login a registráciu. Pripojenie do hry má voľnejší limit, lebo celá sála má často jednu IP adresu.
- Obrázky len cez `https`, server ich nikdy nesťahuje. Prehliadač neposiela, z akej stránky prišiel.
- CSP a ostatné hlavičky ako na blogu. Pody bez roota, read-only disk, zahodené capabilities.
- Registrácia je otvorená. Premenná `REGISTRATION_OPEN=false` ju vypne. Otvorenú registráciu potvrdil Jozef.

## 11. Terms of Service

Stránka `/terms` v oboch jazykoch povie:
- beží to na súkromnom selfhosted serveri, bez záruky behu, dostupnosti a bez zodpovednosti za úniky dát,
- chyby treba hlásiť na https://github.com/Jozefwl/quizzer/issues,
- kód písal AI agent Claude,
- aké údaje sa ukladajú (meno, e-mail, hash hesla, kvízy, mená hráčov, odpovede) a že účet sa dá zmazať aj s nimi. **[návrh]**

Pozor: veta „neručím“ nezruší povinnosti z GDPR. Preto je tam aj zoznam údajov a mazanie účtu. Nie je to právna rada.

Pätička všade okrem mobilnej hry: Design by Waldhauser, Terms, GitHub.

## 12. Nasadenie

- Images: `harbor.waldoserver.top/quizzer/frontend` a `harbor.waldoserver.top/quizzer/backend`. Projekt `quizzer` musí v Harbore existovať a `harbor-credentials` naň musí mať prístup.
- `k8s/` v namespace `apps`: dva Deploymenty, dve Service, Ingress (traefik, `letsencrypt-prod`), NetworkPolicy, ArgoCD Application.
- Namespace `apps` má zakázanú odchádzajúcu sieť. NetworkPolicy preto backendu povolí TCP 27017, inak by sa k Mongu nedostal. Ak Mongo počúva na inom porte, treba ho zmeniť.
- Secret `quizzer-secrets` s kľúčmi `MONGODB_URI` a `JWT_SECRET` sa vytvorí ručne cez `kubectl`. V gite je len návod.
- GitHub Actions ako na blogu: ručné spustenie s verziou frontendu a backendu, testy, build, push do Harboru, zápis verzií do manifestov, commit pre ArgoCD. Beží na `[self-hosted, k8s]`. Workflow sa nespúšťa z pull requestov, aby cudzí kód nebežal na domácom clusteri.
- Deployment a secret pre runner idú len do chatu.

## 13. Testy

Najprv test, potom kód.
- Backend: `node --test` proti skutočnej MongoDB v pamäti (`mongodb-memory-server`), so skutočným HTTP a skutočnými Socket.IO klientmi. Čas sa v hernej logike podsúva, aby testy nečakali.
- Frontend: Vitest a Testing Library.
- Na konci celá hra v prehliadači: tvorca a dvaja hráči, od registrácie po prehľad.

## 14. Súbory a pravidlá repa

- `DESIGN.md`: vzhľad, ako funguje hra a vysvetlenie WebSocketov a tokenov.
- `AGENTS.md`: pravidlá pre agentov v koreni repa.
- `README.md`: spustenie, JSON formát, nasadenie.
- Commity `Frontend - zmena`, `Backend - zmena`, prípadne `Docs - ` a `K8s - `, so spoluautorom Claude. Len lokálne commity, push robí Jozef.

## 15. Necháva sa na staviteľa

Rozdelenie na súbory a komponenty, presné odtiene, texty, malé animácie, limity dĺžky textov, výber menších knižníc.
