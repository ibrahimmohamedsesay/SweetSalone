# DI KONTRI

A 3D open-world game set in Sierra Leone. Walk the streets of Freetown, talk to townspeople who have names, jobs and daily routines, buy food at market stalls, go inside mosques, churches, schools, clinics, police stations, banks, bars, shops and guest houses, ride okadas and kekes, drive poda-podas, taxis, 4x4s and lorries, take passenger and delivery jobs, and travel upcountry to Bo, Kenema, Makeni and more. It runs in a web browser on a computer, tablet or phone.

## Run it in VS Code

1. Unzip the folder, then in VS Code choose **File → Open Folder…** and pick `SweetSalone`.
2. Install the **Live Server** extension (by Ritwick Dey). VS Code suggests it when you open the folder; otherwise search for "Live Server" in the Extensions panel.
3. Right-click `index.html` and choose **Open with Live Server**. The game opens in your browser.
4. Click **Play**. Sound starts after this first click, because browsers block sound until you click.

Double-clicking `index.html` will not work: browsers block game files opened straight from disk. Always use Live Server, or another local server.

**With npm and Vite instead:** run `npm install`, then `npm run dev`. `npm run build` makes an optimised copy in `dist/`.

**Online multiplayer:** run `npm run multiplayer` in one terminal, then run the game in another terminal. The browser sends and receives player positions through the relay on port 3001. Open the same game URL on other computers with `?mp=http://YOUR_SERVER_IP:3001/api/multiplayer`.

**Without VS Code:** open a terminal in the folder, run `python -m http.server 8000`, then go to http://localhost:8000.

**Offline:** three.js (the 3D engine) is included in `vendor/`, and the interface uses system fonts, so the game runs without internet.

## Start menu and live play

- **Play** starts local free play.
- **Load game** restores the latest saved settings, money, player, properties and progress.
- **Story mode** gives a short earn → buy land → build a shop objective.
- **Play live** enables the multiplayer relay and shares your position with other players.
- **Microphone voice chat** connects live players peer-to-peer. Use the microphone button in the HUD.
- **Create avatar** opens the camera-based player registration page.
- **Settings → Exit to start screen** saves and returns to the start menu.
- **Autosave** saves every 30 seconds; it can be switched off in Settings.

## Controls

| Keyboard | Action |
|---|---|
| W A S D or arrow keys | Move / steer |
| Shift | Run, or boost a vehicle |
| Space | Jump, or brake |
| E | Whatever is nearest: talk to someone, buy food, go in a door, ride a vehicle, leave a building |
| F | Get on or off a vehicle |
| 1–6 | Answer in a conversation |
| H | Horn |
| R | Car radio; press again for the next station |
| M / J / C | Map / Jobs / Character studio |
| Esc | Close a conversation or menu, or leave a building |
| Mouse drag, scroll wheel | Look around, zoom |

On phones, the movement stick and arrow pad sit at the bottom, with action, run, brake, horn, map, rides, radio and autopilot buttons. Open **Settings → Customize controls** to move every phone control or rebind PC keys.

While talking to an NPC, type a destination in the dialogue box, for example `go to Lumley`, `take me to Bo` or `go to Kroo Bay`. The character walks there automatically. Use Cancel or Escape to stop.

Open **Rides** to book a taxi, poda-poda or Waka Fine bus. The selected vehicle drives to your destination while its position is shown on the radar. Waka Fine buses wait at bus stops and drivers shout destinations at nearby stops.

On touch screens: drag in the lower-left area to move, drag anywhere else to look around, and use the round buttons. The big green button changes to Talk, Buy, Enter, Ride or Leave depending on what is next to you.

## Life in the city

- **Townspeople** each have a name, a job (55 kinds, from market trader and okada rider to imam, nurse and police officer), needs (hunger, tiredness, company) and a routine: they walk to work, eat at stalls, chat, wander, and go home to sleep, so streets are busiest by day and quiet late at night. Office workers, teachers and nurses go inside when they reach work; traders stay at their stalls.
- **Talking**: walk up to someone and press E. They answer in Krio or Sierra Leonean English (read aloud by your browser's voice unless you turn **Spoken dialogue** off in Settings), and you can ask their name, ask what they do, give them NLe 5, or say goodbye. They remember you, and gifts make them friendlier.
- **Conversations**: people who meet stop and talk about the market, gossip, work and family. Their words show in speech bubbles.
- **Food and rest**: the FOOD and ENERGY bars go down over the game day. Buy food at a market stall; sleep at a guest house (8 hours). Very hungry or tired, you run slower.
- **Buildings you can enter** have a door you can use: mosques, churches and schools, and buildings with a sign over the door (POLICE STATION, HEALTH CENTRE, BANK, BAR & RESTAURANT, GUEST HOUSE), plus some shops. Someone works inside each.
- **Sounds of the day**: the call to prayer from mosques (5:00, 13:00, 16:00, 19:00, 20:00), church bells on Sunday morning and in the evening, school bells on weekdays, market bells, and poda-poda apprentices calling out their destinations ("Kissy! Kissy!", "We dey go Lumley!").
- **Car radio**: Salone Highlife 96.4, Krio Talk 98.1, Grace Gospel 101.7, Salone Afrobeats 104.2.
- **Police**: driving fast at people, or crashing into vehicles, where people can see it gives you a wanted level (stars). Police officers who spot you chase you on foot; if one catches you, you pay a fine. Stay out of sight and it fades. There are no weapons. Sometimes a pickpocket strikes in a busy street: catch the thief for a reward.

## What is in each file

| File | What it does |
|---|---|
| `index.html` | The page: title screen, HUD, menus, conversation box and styles |
| `js/main.js` | Game loop, player, camera, vehicles, jobs, buildings you are inside, saving |
| `js/world/index.js` | Connects the townspeople, sound and interior systems to the game |
| `js/places.js` | **Real places**: neighbourhoods, named roads, landmarks, towns, hills and rivers, by longitude and latitude |
| `js/geodata.js` | Sierra Leone's border, highways and rivers (Natural Earth data) |
| `js/geo.js` | Map projection, ground height, coast and river lookups |
| `js/roads.js` | Road network, road surfaces, street lights, poles and signs |
| `js/buildings.js` | Houses, shops, markets, mosques, churches, landmarks, collisions |
| `js/terrain.js` | Ground and sea |
| `js/nature.js` | Palms, trees, bushes and grass |
| `js/people.js` | 3D people with faces, clothes and animations |
| `js/vehicles.js` | Okada, keke, taxi, poda-poda, jeep, lorry; driving and traffic |
| `js/audio.js` | City, market, beach and engine sounds, made in code |
| `js/ui.js` | Controls, HUD, radar, map, jobs board, settings, character studio, conversation box |
| `js/tex.js` | Textures painted in code (walls, roofs, roads, signs) |
| `js/render.js` | Renderer, sky, sun, lighting and quality settings |
| `js/util.js` | Small helpers |
| `js/npc/` | Townspeople: minds (`npc.js`), the crowd (`manager.js`), walking network (`navgraph.js`), jobs (`occupations.js`), looks (`appearance.js`, `look.js`), talk (`dialogue.js`, `voice.js`, `speech.js`, `llm.js`), memory, perception, conversations, crime, interactions and interiors. See `js/npc/README.md`. |
| `js/audio/` | Call to prayer and bells (`signals.js`, `ambient-zones.js`), radio stations (`radio.js`), voice barks (`barks.js`), apprentices' shouts (`engine-barks.js`) |
| `js/economy/money.js` | Money in leones for the townspeople and you |
| `js/player/stats.js` | Your hunger and tiredness |
| `assets/barks/` | Where recorded voice clips can go (see its README) |
| `vendor/three/` | three.js r160 (MIT licence) |
| `package.json`, `vite.config.js` | Optional npm / Vite set-up |

## Notes on the systems that were added from pasted code

The `js/npc/`, `js/audio/` and `js/world/` folders came from code written in another chat, adapted to plug into this game's engine:

- `npc/crimes.js` was cut off half-way in the paste and has been completed.
- `economy/money.js` and `player/stats.js` were listed but not included, so small versions were written.
- The paste's `main.js`, `index.html`, `util.js` and `input.js` were not used: this game's own versions do the same jobs and more (sky, terrain, cars, detailed people).
- The paste's three "buildings.js fixes" were checked and not applied: in this game building fronts already face the road and collisions match the walls, and those changes would have reversed both.
- Listed but not included: `ui/`, `save/`, `vehicles/`, `characters/`, `effects/` (weather, dust), `tutorial/`, `world/story.js`, `economy/osusu.js`, `buildings/banks.js`, `npc/shops.js` and `patches/`.
- `npc/llm.js` can make townspeople answer with an AI chat model, but it is off: it needs your own chat server at `/api/chat` (the Vite config forwards that to `localhost:3001`). To use one, set `enabled: true` in `js/world/index.js`.

## Changing the map

Open `js/places.js`. Each line is one place, for example:

```js
["Kroo Bay", -13.2425, 8.4905, 260, "informal"],
```

That is the name, longitude, latitude, size in metres and type of area. Add a line, save, and reload the browser.

To find a spot's numbers, right-click it in Google Maps or OpenStreetMap. Google Maps shows latitude first (`8.4905, -13.2425`), but this file wants **longitude first** (`-13.2425, 8.4905`). In Sierra Leone the longitude is the negative number.

Freetown is drawn at about one third of its real size and the rest of the country at about 1:40, so the country map looks stretched around Freetown. Main roads follow their real routes; small streets and houses are generated.

## Saving

Your money, finished jobs, hunger and energy, the game day, your character, the townspeople you design and your settings are saved in the browser. **Settings → Reset** clears money and progress.

## Credits

- Country borders, highways and rivers: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- 3D engine: [three.js](https://threejs.org/) (MIT licence).
- Places, game code, textures and sounds: made for this project.
