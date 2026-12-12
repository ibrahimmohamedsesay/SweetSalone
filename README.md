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

Open **Settings → Customize controls** to rebind PC keys.

While talking to an NPC, type a destination in the dialogue box, for example `go to Lumley`, `take me to Bo` or `go to Kroo Bay`. The character walks there automatically. Use Cancel or Escape to stop.

Open **Rides** to book a taxi, poda-poda or Waka Fine bus. The selected vehicle drives to your destination while its position is shown on the radar. Waka Fine buses wait at bus stops and drivers shout destinations at nearby stops.

## Playing on a phone or tablet

The game notices a touch screen by itself and switches to phone controls.

- **Sideways (landscape).** The game is laid out for a phone held sideways. Held upright, it asks you to turn the phone; tap **Play upright anyway** if you would rather play upright (change it back in **Settings → Phone held upright**). Turning the phone mid-game swaps the layout straight away.
- **Full screen.** Tap **Full screen** on the start screen, or the expand button in the top bar. Pressing **Play** also fills the screen and locks it sideways where the browser allows it (switch this off in **Settings → Full screen when you start**). Chrome on Android supports this. Safari on iPhone does not let web pages go full screen, so the button is hidden there: add the game to the Home Screen instead (below).
- **Analog stick.** The stick rests at the bottom left. Push it a little to walk slowly, further to walk, and all the way to run. You can also put your thumb anywhere in the lower-left area and the stick jumps under it. Prefer arrows? **Settings → Moving on the touch screen → Arrow buttons**.
- **Buttons on the right.** The big green button does whatever is nearest: Talk, Buy, Enter, Ride, Get off, Leave, or skip the ride to the station when you are arrested. Around it: **Run** (Boost in a vehicle), **Jump** (Brake in a vehicle), **Horn** and **Radio**. A small **Get on** button appears when a vehicle is close but the big button is busy with someone to talk to. Inside a building a **Leave** button appears at the top.
- **Camera.** Drag anywhere outside the stick area to look around. Pinch with two fingers to zoom in and out.
- **Top bar.** Map, Jobs, Studio, Property, Wealth, Rides, Autopilot, Mic, Full screen and Settings, as icons.
- **Move the controls.** **Settings → Customize controls** lets you drag every button and the stick area. Sideways and upright each keep their own layout; **Auto layout** puts them back.

**Try it on your phone from your computer:** run `python -m http.server 8000` in the game folder, find your computer's IP address (`ipconfig` on Windows), and on a phone on the same Wi-Fi open `http://THAT-IP:8000`.

**Install it like an app.** Put the folder on a free https host (GitHub Pages, Netlify or similar), open it on the phone, then choose **Add to Home screen** (Chrome menu on Android, Share button on iPhone). It then opens from its own DI KONTRI icon without the browser bars: on Android full screen and locked sideways, on iPhone with the turn-sideways prompt. The `manifest.webmanifest` file and the icons in `assets/` make this work. Installing needs an https address; the microphone also needs https.

## New in this version

- **One build for phone and computer.** It detects touch screens and shows the analog stick and buttons; on a computer you get the keyboard hints. Settings has analog sensitivity, the walk/run threshold, button size and an editor to drag every control where you want it.
- **Walk and run.** Push the stick half way to walk, all the way to run. Run (Shift) and Jump (Space) work on foot.
- **Cars.** Car centres sell nine vehicles, from okadas and kekes up to SUVs and supercars. Headlights and tail lights come on at night, traffic is denser, and gaps between vehicles are tighter. Bump a car and nearby people run over shouting YOU DON BANG DI MOTOCAR. You can pull a driver out of a car and steal it (the police are told).
- **Fighting.** Press V (or the Punch button) to hit people. They hit back, you can die (you wake at a clinic and pay a fee), and a person who is beaten enough runs away or dies. A death is murder and makes you wanted. Thieves also snatch money from you; punch them to get it back.
- **Jail.** Serving your sentence now runs the 24 game hours on the clock instead of skipping them.
- **Food and shops.** Market women sell food, bars sell drinks, grocery, clothes and pharmacy shops show what they sell. 20 restaurants have a menu (Sierra Leone and international dishes): sit, call the waiter, order, eat, and take a selfie with the food if you own a phone.
- **Phone shops** sell phones with better and better cameras. Press P to open your phone: take photos and videos; they are saved in the in-game gallery.
- **Hotels.** Six tall hotels with a lobby, reception, restaurant, bar, stairs, lifts, corridors and rooms on every floor. Book a room to sleep in it.
- **Live play.** With the relay running (see below) players can talk by voice, ride in the same vehicle (stand next to a friend's car and press E), enter the same building, and if the police catch one of you, the friends with them are arrested too.

### Renaming cars and phones
Names and prices of cars, phones, food, shops and hotel rooms are in `js/extras/catalog.js`. The car and phone names are generic on purpose. Change the `name` fields if you want your own.

### Running the live relay
Voice chat and shared play need the small relay server on a machine all players can reach:

```
python3 multiplayer_server.py        # listens on port 3001
```

Open the game with `?mp=http://YOUR-SERVER:3001/api/multiplayer`. Voice chat needs HTTPS (or localhost) because browsers only allow the microphone there. The preview inside claude.ai blocks the microphone and other servers, so live play only works from your own copy.

### Map, guide and pins
Press the Map button: drag to move the map, scroll or pinch to zoom. Press **Drop pin** and tap the map to mark a place. Tap a place or pin, then **Guide me**: the road route (found on the game's road network) shows as a blue line on the radar, with turn hints at the top of the screen. Pins are saved with your game.

## Life in the city

- **Townspeople** each have a name, a job (55 kinds, from market trader and okada rider to imam, nurse and police officer), needs (hunger, tiredness, company) and a routine: they walk to work, eat at stalls, chat, wander, and go home to sleep, so streets are busiest by day and quiet late at night. Office workers, teachers and nurses go inside when they reach work; traders stay at their stalls.
- **Talking**: walk up to someone and press E. They answer in Krio or Sierra Leonean English (read aloud by your browser's voice unless you turn **Spoken dialogue** off in Settings), and you can ask their name, ask what they do, give them NLe 5, or say goodbye. They remember you, and gifts make them friendlier.
- **Conversations**: people who meet stop and talk about the market, gossip, work and family. Their words show in speech bubbles.
- **Food and rest**: the FOOD and ENERGY bars go down over the game day. Buy food at a market stall; sleep at a guest house (8 hours). Very hungry or tired, you run slower.
- **Buildings you can enter** have a door you can use: mosques, churches and schools, and buildings with a sign over the door (POLICE STATION, HEALTH CENTRE, BANK, BAR & RESTAURANT, GUEST HOUSE), plus some shops. Someone works inside each.
- **Sounds of the day**: the call to prayer from mosques (5:00, 13:00, 16:00, 19:00, 20:00), church bells on Sunday morning and in the evening, school bells on weekdays, market bells, and poda-poda apprentices calling out their destinations ("Kissy! Kissy!", "We dey go Lumley!").
- **Car radio**: Salone Highlife 96.4, Krio Talk 98.1, Grace Gospel 101.7, Salone Afrobeats 104.2.
- **Police**: driving fast at people, or crashing into vehicles, where people can see it gives you a wanted level (stars). Ramming a police pickup adds a star. There are no weapons. Sometimes a pickpocket strikes in a busy street: catch the thief for a reward.
  - **Patrol pickups** (one per star, up to five) come after you on the real roads with sirens and flashing red and blue lights; other drivers pull over to let them through. They show on the minimap as flashing dots, and officers on foot as blue dots.
  - **On foot**: a pickup pulls up near you and the two officers riding in the back jump down and run after you (round walls and parked cars too). If one gets close he grabs you. Outrun them and the pickup picks them up and gets ahead of you again.
  - **In a vehicle**: they chase and ram you (harder from 3 stars). Stop, or get boxed in, and they jump out and pull you out.
  - **Busted**: you're cuffed, walked to a pickup, put in the back between the officers and driven to the nearest police station (press E or **Skip ride** to skip; long rides skip on their own), then walked into the holding cell. Pay bail (NLe 20 per star) or sleep in the cell until tomorrow. Press E in the cell to call the desk officer again.
  - **Getting away**: get out of their sight and stay hidden. Going inside a building works, but not with the police right behind you. They give up after 15 seconds at 1 star, up to 35 seconds at 5 stars. While wanted you can't fast-travel or book a ride.
  - You can also hand yourself in by talking to any police officer.

## What is in each file

| File | What it does |
|---|---|
| `index.html` | The page: title screen, HUD, menus, conversation box and styles |
| `manifest.webmanifest`, `assets/icon-192.png`, `assets/icon-512.png` | Lets phones add the game to the home screen as an app that opens full screen and sideways |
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
| `js/vehicles.js` | Okada, keke, taxi, poda-poda, jeep, lorry and the police pickup; driving and traffic |
| `js/police.js` | Police chases: patrol pickups, route finding on the road network, officers on foot, arrests and the ride to the station |
| `js/audio.js` | City, market, beach and engine sounds, made in code |
| `js/ui.js` | Controls (keyboard, analog stick, phone buttons, pinch zoom, full screen, turn-sideways prompt), HUD, radar, map, jobs board, settings, character studio, conversation box |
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

## Voices and ambient sound
- 10 NPC voices (5 male, 5 female) in `js/npc/voices.js`: each has its own pitch, pace, throat size, breathiness and roughness; every NPC keeps one voice.
- Speech uses the best natural voice your device has (matched to male/female), spoken in short phrases with rising and falling pitch. The built-in synth has moving formants, consonants and breath.
- Market chatter is now a murmur of syllables instead of hiss; crickets are softer.

## New game, Load game and autosave
- "New game" replaces Story mode: it wipes saved progress (tap twice to confirm) and starts with NLe 1,000.
- The game autosaves every 30 s, on every important change, and when you leave the page: money, position, time of day, property, pins, stats.
- "Load game" continues from the last saved spot.
- Pinning a place on the map now starts guiding at once: a round arrow in the top pill points the way, and the blue line shows on the radar.
