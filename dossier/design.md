# AURELIA VALE — design dossier

## Concept
A complete, original, third-person open-world adventure on one island
(radius ~235 m, fully traversable). The Sunspire crystal tower went dark;
its 12 sun-crystals scattered to named places across the vale. The player,
Wren, restores the light through exploration, dialogue, collection and
combat, finishing by relighting the spire.

## World
- Bramblewick village (14 procedural cottages, market, well, lamps, NPCs,
  chickens) at the centre-south; dirt roads radiate to every landmark.
- Lighthouse with rotating beam (west shore), windmill with turning sails
  (south rise), castle ruins (northwest hill), boat harbor (southwest),
  dense pinewood (east), Sunspire (northeast snowy hill).
- Terrain is a heightfield with grass/dry/sand/rock/snow vertex colours,
  sea, sky shader, sun, clouds, pollen particles, 330+ instanced trees,
  rocks and flowers, sheep and chickens with wander AI.
- Full day/night cycle (~6 min): sky, fog, sun, lamp glow and HUD clock
  all follow it.

## Gameplay loop
Move / sprint / jump → follow the golden quest beacon and minimap route →
talk to villagers (6 NPCs, branching-free but characterful dialogue) →
collect crystals (light pillars, rings, chime of gold/XP) → fight wolf
packs (sword swings, knockback, bites, health, respawn at the well) →
ride the hover-cart for long crossings → level up → relight the Sunspire
for the win state, then free-roam.

## Quest chain
1. Speak with Elder Mira. 2. First light: 3 crystals. 3. The wide vale:
7 crystals. 4. Wolf packs: defeat 5 wolves. 5. All twelve suns.
6. Relight the Sunspire. Each step pays gold and XP; progress, crystals,
gold and quest step auto-save to localStorage.

## Presentation
Warm storybook low-poly art direction, serif HUD panels with gold trim,
quest panel with live distance, compass, canvas minimap (roads, landmark
icons, crystal dots, pulsing objective ring, player arrow), toasts,
interaction prompts and dialogue box. Title screen orbits the village.
