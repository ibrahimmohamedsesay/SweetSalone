# NPC System

Consumes `geo.js`, `roads.js`, `buildings.js`. Produces:
- individual townspeople with names, jobs (occupations.js), needs, memory, relationships and a daily routine
- pathfinding over a pavement + door graph (navgraph.js), built in tiles around the player
- Krio-English dialogue with formant voices (voice.js) and browser text-to-speech (speech.js)
- conversations between townspeople, street crime and police (conversations.js, crimes.js)
- talking to people, buying food, going into buildings (interactions.js, interiors*.js)
- LOD: full 3D characters close up, a light instanced crowd further out (render.js), despawn far away

## Wiring (done in js/world/index.js)

    import { initNPCs, updateNPCs, getCrowd } from './npc/index.js';
    initNPCs(world, scene);
    updateNPCs(dt, world);

## Performance

- Full AI: < 80 m from the player
- Path-walk only: 80–150 m
- Despawn: > 150 m (new people walk in from doorways and side streets, out of view)
- Full 3D characters: nearest 16 / 32 / 52 (Low / Standard / High graphics), within 55–85 m
- People kept around: about 2.2 × that number by day, fewer late at night
