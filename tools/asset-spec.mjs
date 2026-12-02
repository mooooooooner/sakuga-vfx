// Complete art specification for Koma Sakuga Fishing (35 AI generation jobs -> 188+ crisp WebP assets).
// Unified aesthetic: Modern Japanese Anime Cel-Shaded Game Art ("Sakuga VFX") with clean deep indigo outlines (#1d1a4a),
// luminous two-tone hard cel shadows, crisp specular highlights, and vibrant candy-storybook-meets-anime energy.

export const STYLE_BIBLE_SCENE = [
  'Masterpiece modern Japanese anime background illustration, Makoto Shinkai meets Studio Trigger cel-shaded game art style.',
  'Crisp deep-indigo ink linework accents, vibrant clean colors, luminous cel-shaded clouds and sparkling animated water.',
  'COMPOSITION REQUIREMENT (CRITICAL): Wide 3:2 side-view backdrop. On the far LEFT (0% to 28% width, around 56% vertical height from top), place a clear horizontal flat pier, dock, ledge, or platform edge extending rightward slightly. Leave the entire dock and the entire water surface completely EMPTY.',
  'STRICT EXCLUSIONS: NO characters, NO cats, NO people, NO animals, NO fish, NO leaping fish, NO fishing rods, NO bobbers, NO floats, NO boats on the foreground water, NO UI, NO text, NO watermark, NO borders. The middle and right lower half (30% to 100% width, bottom 44% height) must be pure uncluttered open water/cloud-sea/cosmic-river surface.',
].join(' ');

export const STYLE_BIBLE_SPRITE = [
  'Exquisite modern Japanese anime game sprite illustration, cel-shaded sticker art style matching a cute anime cat game.',
  'Crisp bold dark-indigo ink outlines (#1d1a4a), clean two-tone flat cel shading with bright glossy highlights, charming expressive silhouette, vivid harmonious colors, high craft polish.',
  'Pure completely transparent background (zero shadows on floor, zero scenery).',
  'CRITICAL: Every single item must be 100% complete, centered cleanly inside its invisible grid cell with generous empty transparent padding on all 4 sides, never cut off, never leaning or extending into neighbor cells (keep long items like rods compact inside their cell), NO text, NO letters, NO numbers, NO frames, NO boxes, NO grid lines.',
].join(' ');

function makeSetJob(id, folder, theme, descriptions) {
  const slots = ['rod', 'reel', 'line', 'bobber', 'hook', 'hat', 'creel', 'emblem'];
  return {
    id,
    kind: 'gear',
    size: '1536x1024',
    cols: 4,
    rows: 2,
    targetPx: 256,
    items: slots.map((slot, i) => ({
      out: `gear/${folder}/${slot}.webp`,
      prompt: `[${theme} ${slot}] ${descriptions[i]}`,
    })),
  };
}

export const ASSET_JOBS = [
  // =========================================================================
  // 1. SIX DIMENSION FISHING SCENES (1536x1024 landscape)
  // =========================================================================
  {
    id: 'spot1_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot1_reed.webp',
    prompt: 'Tranquil sunlit Japanese countryside reed pond at golden morning. On the far left at mid-lower height is an empty warm cedar wooden fishing dock jutting slightly over the pond, beside lush green reeds and swaying bamboo stalks. Across the center and right is a wide sparkling turquoise-emerald pond with lily pads, distant pastel lavender hills, soft cumulus anime clouds, and drifting cherry-pink petals. Peaceful, inviting, radiant.',
  },
  {
    id: 'spot2_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot2_coral.webp',
    prompt: 'Vibrant tropical anime turquoise coral bay under a dazzling azure summer sky with towering white cel-shaded cumulus clouds. On the far left at mid-lower height is an empty weathered pirate-style wooden pier with coiled rope and a lantern post (no characters). Across the center and right is crystal-clear sparkling ocean water revealing colorful pink and cyan coral reefs just beneath the surface, with a sunny palm island far on the horizon.',
  },
  {
    id: 'spot3_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot3_abyss.webp',
    prompt: 'Atmospheric deep-sea hydrothermal vent trench and sunken wooden galleon graveyard in vibrant anime cel-shaded style (luminous teal, deep royal indigo, warm amber volcanic glow — NOT muddy dark). On the far left at mid-lower height is an empty mossy sunken ship deck ledge with a glowing brass diving lamp. Center and right lower half is a glowing bioluminescent abyssal pool with rising cyan bubbles, distant sunken ship ribs, and shimmering sea-floor vents.',
  },
  {
    id: 'spot4_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot4_neon.webp',
    prompt: 'Dazzling anime cyberpunk floating skyport above an endless sea of cotton-candy clouds at twilight. On the far left at mid-lower height is an empty sleek futuristic metallic sky-dock deck with glowing pink and cyan neon strip edges. Across the center and right lower half is a luminous swirling iridescent sea of clouds reflecting neon magenta and electric cyan city towers and distant floating airships in the skyline. Crisp Studio Trigger aesthetic.',
  },
  {
    id: 'spot5_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot5_cosmos.webp',
    prompt: 'Breathtaking anime low-orbit star belt and cosmic stardust river. On the far left at mid-lower height is an empty smooth crystalline asteroid observation deck with glowing violet energy rails. Across the center and right lower half flows a wide shimmering river of liquid starlight, translucent nebula waves, and tiny glittering stardust eddies, framed in the background by pastel Saturn-like rings, crescent moons, and bright anime stars.',
  },
  {
    id: 'spot6_scene',
    kind: 'scene',
    size: '1536x1024',
    out: 'scenes/spot6_eldritch.webp',
    prompt: 'Surreal breathtaking anime Eldritch Abyssal Rift dimension (vivid royal purple, crimson-pink sakuga highlights, obsidian ink geometry, luminous ethereal cyan-gold runes — stylized anime art, NOT gory horror). On the far left at mid-lower height is an empty floating carved obsidian stone altar dock with glowing violet runic trim. Across the center and right lower half is an uncanny mirror-like cosmic void ocean swirling with arcane concentric ripples and huge mysterious distant underwater monolith silhouettes under fractured stained-glass skies.',
  },

  // =========================================================================
  // 2. SIXTY FISH & WEIRD CATCHES (12 sheets: 6 regular 3x2 + 6 hero 2x2)
  // =========================================================================
  {
    id: 'spot1_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/grass_carp.webp', prompt: 'Cute plump anime cel-shaded Grass Carp (草鱼), olive-emerald scales with golden belly sheen, dynamic curved swimming pose, cheerful big glossy anime eye' },
      { out: 'fish/silver_carp.webp', prompt: 'Sleek shiny anime cel-shaded Silver Carp (鲢鱼), gleaming silver-lavender metallic scales, crisp flowing fins, dynamic splash curve' },
      { out: 'fish/largemouth_bass.webp', prompt: 'Energetic anime cel-shaded Largemouth Bass (鲈鱼), vibrant forest green with dark jagged stripe pattern and fiery-eyed determined expression, leaping arc' },
      { out: 'fish/crucian_carp.webp', prompt: 'Round chubby golden-amber Crucian Carp (金鲫), warm honey-gold glistening scales, sparkling fins, adorable rounded anime proportions' },
      { out: 'fish/river_crab.webp', prompt: 'Feisty cute anime River Crab (大闸蟹), glossy vermilion-orange shell, fluffy golden claw tufts, raising both pincers heroically' },
      { out: 'fish/pond_turtle.webp', prompt: 'Wise cute ancient Pond Turtle (绿毛老龟), emerald hexagonal shell with tiny lush green moss tail and sparkling round glasses-like eye markings' },
    ],
  },
  {
    id: 'spot1_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/tricolor_koi.webp', prompt: 'Majestic anime cel-shaded Sanke Tricolor Koi fish (三色锦鲤), ivory white body with vibrant vermilion red and deep ink-black patterns, ribbon-like silk fins and golden whiskers' },
      { out: 'fish/giant_catfish.webp', prompt: 'Colossal comical-epic Giant River Catfish Boss (巨型塘鲺王), deep slate-indigo body, huge sweeping golden whiskers, tiny golden crown tilted on forehead, energetic leaping pose' },
      { out: 'fish/kappa_hat.webp', prompt: 'Magical folklore Kappa Lotus Leaf Hat & Water Plate treasure (河童斗笠), vibrant green woven lotus-leaf straw hat with a glowing turquoise water-bowl jewel and cute tiny frog charm perched on top' },
      { out: 'fish/golden_koi_king.webp', prompt: 'Mythic radiant Golden Koi Dragon-King (黄金锦鲤神), gleaming liquid-gold scales, glowing pink-gold aurora ribbon fins, floating halo of auspicious anime cloud wisps, breathtaking legendary aura' },
    ],
  },

  {
    id: 'spot2_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/clownfish.webp', prompt: 'Adorable vibrant anime Clownfish, bright tangerine orange with crisp white bands and dark indigo ink outlines, joyful dynamic pose' },
      { out: 'fish/pufferfish.webp', prompt: 'Comical inflated round anime Pufferfish, puffed up like a spiky pastel-yellow beach ball with tiny surprised eyes and flushed pink cheeks' },
      { out: 'fish/sea_turtle.webp', prompt: 'Graceful tropical anime Coral Sea Turtle, turquoise-jade geometric shell decorated with tiny pink sea-anemone blossoms, gliding smoothly' },
      { out: 'fish/electric_eel.webp', prompt: 'Dynamic anime Electric Eel, cobalt-blue coiled serpent body crackling with stylized cel-shaded yellow and cyan lightning bolts' },
      { out: 'fish/manta_ray.webp', prompt: 'Elegant anime Ocean Manta Ray, royal blue top and cream underbelly with glowing cyan wingtip markings, soaring gracefully' },
      { out: 'fish/pirate_compass.webp', prompt: 'Ornate antique Pirate Golden Compass relic, brass casing encrusted with pink coral and tiny barnacles, glowing cyan magical needle inside' },
    ],
  },
  {
    id: 'spot2_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/hammerhead_shark.webp', prompt: 'Cool shonen-anime Hammerhead Shark, sleek steel-blue body with sharp cel-shaded fin highlights and confident fierce shark grin' },
      { out: 'fish/orca_whale.webp', prompt: 'Heroic leaping anime Killer Whale Orca, crisp glossy midnight-indigo and pure white markings, curved dynamic breach silhouette with stylized white foam ribbons' },
      { out: 'fish/sunken_crown.webp', prompt: 'Legendary Sunken Sea-King Coral Crown treasure, gleaming baroque gold crown intertwined with glowing pink coral branches and a giant radiant turquoise pearl' },
      { out: 'fish/ancient_mosasaur.webp', prompt: 'Epic anime Ancient Mosasaur Sea Dinosaur, colossal teal-and-violet prehistoric marine reptile with glowing cyan dorsal ridges and majestic coiled tail' },
    ],
  },

  {
    id: 'spot3_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/anglerfish.webp', prompt: 'Charming spooky-cute anime Deep-Sea Anglerfish, deep plum-indigo body with a brilliant glowing golden lantern bulb dangling from its forehead and goofy toothy grin' },
      { out: 'fish/nautilus.webp', prompt: 'Gem-like anime Ancient Nautilus, pearlescent spiral shell with crimson-gold stripes and cute curling lavender tentacles' },
      { out: 'fish/oarfish.webp', prompt: 'Majestic undulating anime Giant Oarfish, mirror-silver ribbon body with vivid scarlet-pink crown crest and flowing dorsal fin' },
      { out: 'fish/vampire_squid.webp', prompt: 'Mysterious cute anime Vampire Squid, velvety crimson-violet cloak-like webbed arms lined with tiny glowing sky-blue photophore dots' },
      { out: 'fish/thermal_crab.webp', prompt: 'Armored anime Hydrothermal Vent Magma Crab, obsidian carapace with glowing molten-orange lava cracks and steam vents on shoulders' },
      { out: 'fish/atlantis_watch.webp', prompt: 'Mystical Atlantis Pocket Watch artifact, ornate weathered gold-and-orichalcum timepiece with glowing turquoise arcane gears visible inside' },
    ],
  },
  {
    id: 'spot3_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/giant_squid.webp', prompt: 'Dramatic anime Deep-Sea Giant Squid, vibrant scarlet-coral mantle with huge glowing amber eyes and swirling dynamic tentacles' },
      { out: 'fish/megalodon.webp', prompt: 'Colossal fierce anime Prehistoric Megalodon Shark, battle-scarred deep titanium-blue titan shark with luminous cyan gill slits and epic curved lunge' },
      { out: 'fish/blue_whale.webp', prompt: 'Breathtaking majestic anime Giant Blue Whale (蓝鲸), deep cerulean-azure body dusted with subtle glowing bioluminescent star freckles, serene magnificent whale silhouette' },
      { out: 'fish/abyssal_kraken.webp', prompt: 'Legendary Sunken Shipwreck Kraken Boss, giant royal-purple and gold-ringed colossal octopus clutching a miniature broken golden ship wheel in one tentacle, glowing pink eyes' },
    ],
  },

  {
    id: 'spot4_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/sky_flyingfish.webp', prompt: 'Sleek anime Cyberpunk Sky Flying-Fish, iridescent cyan-white body with translucent neon-magenta glowing holographic glider wings' },
      { out: 'fish/cloud_jelly.webp', prompt: 'Dreamy anime Cumulus Cloud Jellyfish, fluffy pastel cotton-candy cloud bell with glowing sunset-pink and sky-blue ribbon tentacles' },
      { out: 'fish/weather_balloon.webp', prompt: 'Cute retro-futuristic anime Weather Balloon probe, striped white-and-coral sphere with tiny radar dish and blinking neon sensor pod hanging beneath' },
      { out: 'fish/cyber_tuna.webp', prompt: 'High-tech anime Mecha Cyber Tuna, polished chrome-white mechanical fish chassis with glowing magenta thruster gills and cyan circuit lines' },
      { out: 'fish/drone_koi.webp', prompt: 'Adorable futuristic Hologram Delivery Drone shaped like a mini mechanical koi fish carrying a tiny glowing pink parcel underneath' },
      { out: 'fish/lost_satellite.webp', prompt: 'Charming anime Vintage Orbit Satellite relic, golden foil core box with crisp blue solar panel wings and a cute blinking pink antenna dish' },
    ],
  },
  {
    id: 'spot4_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/sky_beluga.webp', prompt: 'Enchanting anime Cloud-Sea White Beluga Whale, pearly snow-white smiling sky whale trailing wispy pastel lavender cloud ribbons from its fins' },
      { out: 'fish/neon_ray.webp', prompt: 'Stunning Studio-Trigger style Cyberpunk Neon Manta Ray, sleek matte-indigo stealth wings blazing with hot-pink and electric-cyan energy thrusters' },
      { out: 'fish/classic_ufo.webp', prompt: 'Iconic super-stylish anime Alien UFO Flying Saucer (UFO 飞碟), gleaming silver-violet saucer with glass dome showing a tiny cute green alien silhouette inside, glowing neon-cyan tractor beam ring underneath' },
      { out: 'fish/sky_kunpeng.webp', prompt: 'Mythic Eastern-Fantasy Sky Kunpeng (天穹鲲鹏), breathtaking giant celestial whale-bird hybrid with shimmering turquoise-and-gold feathered cloud wings soaring in majesty' },
    ],
  },

  {
    id: 'spot5_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/photon_ray.webp', prompt: 'Luminous anime Cosmic Photon Stingray, translucent crystalline body filled with tiny twinkling golden stars and aurora-violet edges' },
      { out: 'fish/comet_jelly.webp', prompt: 'Radiant anime Comet Stardust Jellyfish, icy-blue diamond star bell trailing blazing magenta-and-gold comet tail streamers' },
      { out: 'fish/astro_helmet.webp', prompt: 'Cute drifting Cat-Ear Astronaut Space Helmet artifact, glossy white helmet with little cat-ear pods on top and iridescent galaxy reflection on the dark visor' },
      { out: 'fish/meteor_crab.webp', prompt: 'Crystalline anime Meteorite Space Crab, violet asteroid-rock shell studded with glowing pink and cyan space crystals' },
      { out: 'fish/dyson_shard.webp', prompt: 'Sci-fi anime Ancient Dyson Ring Fragment relic, curved golden-white megastructure arc cradling a miniature glowing blue micro-star' },
      { out: 'fish/warp_seahorse.webp', prompt: 'Ethereal anime Warp-Drive Seahorse, iridescent lavender-and-gold armored cosmic seahorse surrounded by tiny glowing orbital rings' },
    ],
  },
  {
    id: 'spot5_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/nebula_dragon.webp', prompt: 'Glorious anime Cosmic Nebula Dragon-Fish, serpentine celestial dragon-koi woven from violet-pink nebula clouds, starlight scales, and glowing golden horns' },
      { out: 'fish/blackhole_whale.webp', prompt: 'Awe-inspiring anime Black Hole Devourer Whale, colossal deep-obsidian cosmic whale with a miniature glowing orange-violet black hole accretion ring orbiting inside its rib-like translucent belly' },
      { out: 'fish/star_destroyer.webp', prompt: 'Stylized chibi-epic Anime Space Battleship Cruiser, crisp white-and-indigo angular sci-fi starship with glowing pink ion engines and tiny bridge lights' },
      { out: 'fish/supernova_phoenix.webp', prompt: 'Mythic anime Supernova Phoenix Fish, dazzling solar-gold and hot-magenta fiery plasma fins shaped like celestial phoenix wings bursting with starlight' },
    ],
  },

  {
    id: 'spot6_fish_a',
    kind: 'fish',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'fish/tentacle_eel.webp', prompt: 'Stylized anime Eldritch Abyssal Tentacle Eel, royal-violet ribbon serpent splitting into curling magenta-tipped tentacles with tiny glowing golden eyes along its side' },
      { out: 'fish/sanity_page.webp', prompt: 'Mystical anime Floating Forbidden Grimoire Page artifact, glowing parchment inscribed with mysterious pink-violet arcane star diagrams and floating ink runes' },
      { out: 'fish/void_eye_fish.webp', prompt: 'Surreal cool anime Void-Eye Fish, sleek obsidian-violet geometric angelfish featuring one huge gleaming hypnotic golden celestial eye in its center' },
      { out: 'fish/klein_bottle.webp', prompt: 'Impossible anime Crystal Klein Bottle artifact, swirling transparent glass fourth-dimensional loop filled with glowing lavender liquid starlight' },
      { out: 'fish/deep_one_idol.webp', prompt: 'Stylized anime Ancient Jade Eldritch Idol statue, carved emerald-purple miniature winged octopus deity figurine pulsing with soft pink runic glow' },
      { out: 'fish/time_fossil.webp', prompt: 'Arcane anime Shattered Time-Spiral Fossil, floating cracked golden clock-face ammonite fossil suspended in violet temporal sparks' },
    ],
  },
  {
    id: 'spot6_fish_b',
    kind: 'fish_hero',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 384,
    items: [
      { out: 'fish/star_spawn.webp', prompt: 'Epic stylized anime Cosmic Star-Spawn Youngling, winged iridescent indigo-and-crimson miniature eldritch dragon-squid with floating golden halo rings, cool fantasy anime aesthetic' },
      { out: 'fish/primordial_leviathan.webp', prompt: 'Colossal legendary anime Primordial Abyssal Leviathan (太古利维坦), titanic armored deep-indigo and luminous-cyan sea-serpent dragon with glowing magenta rune fins and majestic coiled body' },
      { out: 'fish/old_one_cthulhu.webp', prompt: 'Grand awe-inspiring anime Great Old One Shadow of Cthulhu (旧日支配者), majestic stylized cosmic deity silhouette with ornate bat-like starlight wings, flowing violet-emerald tentacles, glowing golden eyes, and a floating shattered crown of stars — iconic epic anime boss art, not gross' },
      { out: 'fish/sakuga_keyframe.webp', prompt: 'Meta-legendary anime Dimensional Sakuga Keyframe Sheet (创世原画手稿), luminous floating cel-animation paper sheet glowing with pink and cyan pencil action impact stars, golden animator pencil, and bursting manga sparkle energy' },
    ],
  },

  // =========================================================================
  // 3. TWELVE EQUIPMENT SETS x 8 ITEMS (7 gear slots + 1 set emblem = 96 sprites)
  // Order per sheet: 1.rod 2.reel 3.line 4.bobber | 5.hook 6.hat 7.creel 8.emblem
  // =========================================================================
  makeSetJob('set01_bamboo', 'set01_bamboo', 'Bamboo Samurai', [
    'Sleek lacquered green-bamboo katana-styled fishing rod with pink silk grip wrap and golden tassel',
    'Minimalist carved bamboo and brass fly-fishing reel with cherry blossom engraving',
    'Coiled spool of shimmering emerald-white silk fishing line with tiny bamboo leaf charm',
    'Traditional Japanese red-and-white lacquered wooden float bobber with gold ring',
    'Razor-sharp silver katana-blade styled single fishing hook with tiny pink glint',
    'Cute traditional Japanese conical woven bamboo ronin straw hat (Kasa) sized for a chibi cat with pink chin ribbon',
    'Classic woven bamboo round fishing creel basket with green leaf accent and red cord',
    'Circular Japanese mon crest emblem showing crossed bamboo leaves and a pink crescent slash',
  ]),
  makeSetJob('set02_koi', 'set02_koi', 'Lucky Koi Shrine', [
    'Vermilion-red and gold shrine-staff fishing rod decorated with tiny white paper shide talismans and golden bell',
    'Ornate gold-and-red lucky carp fishing reel inlaid with pearl scales',
    'Spool of radiant golden-silk lucky thread fishing line sparkling with tiny gold coins',
    'Adorable round red-and-white daruma-koi bobber with golden auspicious swirl',
    'Golden crescent lucky charm hook adorned with a miniature red knotted tassel',
    'Festive white-and-vermilion Japanese kitsune/koi festival mask tilted as a cute hat with gold cords',
    'Glossy golden-and-red lucky porcelain koi treasure jar creel overflowing with small gold coins',
    'Ornate golden torii gate & leaping koi circular crest emblem',
  ]),
  makeSetJob('set03_pirate', 'set03_pirate', 'Pirate Captain', [
    'Heavy mahogany-and-brass cutlass-hilted pirate fishing rod with skull pommel',
    'Chunky ship-helm spoked brass pirate fishing reel with ruby center gem',
    'Spool of rugged braided hemp-and-gold anchor rope fishing line',
    'Floating miniature black-and-gold striped pirate cannonball bobber with tiny lit spark fuse',
    'Gleaming golden double-barbed mini anchor fishing hook',
    'Stylish anime Pirate Captain tricorne hat in deep navy and gold trim with a cute cat-skull emblem and pink feather',
    'Miniature treasure-chest wooden fishing creel bound in brass bands with peeking gold doubloons',
    'Bold pirate crest emblem with crossed fishing rods behind a smiling cat skull',
  ]),
  makeSetJob('set04_volt', 'set04_volt', 'Tidal Volt Eel', [
    'High-voltage cyan-and-indigo lightning-rod fishing pole with copper Tesla coil rings',
    'Spinning electric plasma turbine fishing reel glowing bright cyan and yellow',
    'Spool of crackling luminous neon-blue electric arc fishing wire',
    'Glowing glass lightning-orb bobber with electric yellow zig-zag lightning bolt antenna',
    'Twin-pronged jagged electric-yellow lightning-bolt fishing hook',
    'Cool anime electric-blue storm visor helmet with two bright yellow lightning-bolt ear fins',
    'Insulated metallic cyan-and-yellow battery-cell cooler creel with lightning bolt icon',
    'Circular electric emblem featuring a coiled neon eel forming a glowing thunderbolt',
  ]),
  makeSetJob('set05_sub', 'set05_sub', 'Titan Submarine', [
    'Heavy industrial yellow-and-steel hydraulic harpoon fishing rod with pressure gauge',
    'Reinforced deep-sea brass winch fishing reel with glowing green sonar dial',
    'Spool of braided titanium steel deep-sea tow cable line',
    'Yellow-and-black striped deep-sea sonar buoy bobber with glowing emerald radar dome',
    'Heavy-duty triple-claw mechanical titanium grappling hook',
    'Adorable round vintage brass-and-yellow deep-sea diving helmet with bright cyan glass porthole visor',
    'Pressurized yellow submarine mini-pod fish tank creel with round brass glass window',
    'Bold sonar badge emblem with concentric emerald radar rings and giant whale silhouette',
  ]),
  makeSetJob('set06_ghost', 'set06_ghost', 'Phantom Ship Spirit', [
    'Ethereal translucent spectral-cyan driftwood fishing rod wrapped in ghostly violet flames',
    'Floating haunted brass compass-wheel reel emitting pale turquoise ghost wisps',
    'Spool of luminous ghostly lavender-cyan ectoplasm filament line',
    'Miniature floating haunted ship-lantern bobber glowing with a cute blue will-o-wisp inside',
    'Curved spectral silver crescent-scythe ghost hook',
    'Tattered ethereal indigo-and-cyan phantom captain bicorne hat glowing with ghostly turquoise fire',
    'Floating spectral glass spirit-cage lantern creel filled with glowing cyan soul flames',
    'Mystical ghost-ship emblem showing a glowing cyan skull-cat inside a spectral ship wheel',
  ]),
  makeSetJob('set07_cyber', 'set07_cyber', 'Cyber Overclock', [
    'Sleek white-and-indigo futuristic lightsaber-blade fishing rod glowing hot neon pink and cyan',
    'Holographic digital gyro-ring fishing reel with glowing neon pink HUD ring',
    'Spool of glowing magenta fiber-optic laser fishing beam line',
    'Floating geometric neon hologram pyramid drone bobber with glowing cyan laser sight',
    'Sharp neon-cyan plasma energy hook with glitch-pink pixel accents',
    'Stylish anime cyberpunk cat-ear visor headset with glowing hot-pink LED lenses',
    'Sleek futuristic white-and-magenta cyber cryostasis data-pod creel with glowing status bars',
    'Sharp cyberpunk emblem with neon pink crosshair over a glowing pixelated fish',
  ]),
  makeSetJob('set08_wind', 'set08_wind', 'Zephyr Wing Cat', [
    'Aerodynamic pearl-white and sky-teal feathered wind-lance fishing rod with fluttering ribbons',
    'Turbo wind-turbine propeller fishing reel painted white and mint-cyan',
    'Spool of shimmering iridescent sky-breeze wind-ribbon fishing line',
    'Cute winged white-and-sky-blue cloud-propeller bobber spinning lightly',
    'Curved aerodynamic silver feather-talon fishing hook',
    'Charming anime aviator pilot cap with brass goggles and two cute fluttering white angel wings on the sides',
    'Sleek streamlined white-and-teal mini airship gondola creel with little side wings',
    'Dynamic wind emblem showing swirling mint-cyan tornado spirals with twin white wings',
  ]),
  makeSetJob('set09_singularity', 'set09_singularity', 'Cosmic Singularity', [
    'Crystalline obsidian-and-violet gravity-staff fishing rod cradling a tiny floating planet at the tip',
    'Orbiting golden-and-purple planetary-ring gyroscope reel',
    'Spool of shimmering dark-violet gravitational stardust tether line',
    'Miniature glowing black-hole singularity orb bobber surrounded by a bright orange-violet accretion ring',
    'Curved cosmic crescent-moon gravitational claw hook',
    'Majestic dark-indigo starlight mage hat/crown ringed by a miniature glowing golden planetary halo',
    'Floating metallic-violet mini black-hole containment backpack creel glowing with trapped stars',
    'Cosmic emblem showing a glowing black-hole vortex surrounded by bright golden star sparks',
  ]),
  makeSetJob('set10_quantum', 'set10_quantum', 'Quantum Observer', [
    'Prismatic translucent crystal-glass fishing rod refracting cyan, pink, and gold quantum waveforms',
    'Floating interlocking golden-and-cyan atomic-orbit sphere reel',
    'Spool of shimmering iridescent sine-wave quantum probability fishing string',
    'Hovering glowing Schrödinger crystal octahedron prism bobber with orbiting electron rings',
    'Twin overlapping translucent cyan-and-magenta double-state phase hook',
    'Futuristic chic white-and-gold quantum scholar monocle-beret with glowing floating prism halo',
    'Translucent glowing crystal Schrödinger mystery box creel shimmering with cyan/pink superposition glow',
    'Clean geometric quantum crest showing intersecting glowing cyan and pink atomic ellipses',
  ]),
  makeSetJob('set11_eldritch', 'set11_eldritch', 'Old Ones Pact', [
    'Ornate obsidian-and-amethyst runic eldritch staff fishing rod topped with a glowing golden eye emblem',
    'Ancient bronze-and-violet arcane astrolabe reel etched with glowing crimson runes',
    'Spool of sinuous dark-purple eldritch arcane tentacle-silk fishing cord',
    'Floating gothic gold-trimmed purple orb bobber featuring a wide glowing golden mystic eye',
    'Curved arcane obsidian-and-magenta runic fang hook',
    'Grand regal gothic dark-violet abyssal crown adorned with tiny curved horns and a glowing golden third-eye jewel',
    'Ornate iron-and-violet eldritch sealing lantern creel radiating mystical purple runes',
    'Occult anime crest emblem featuring a stylized golden celestial eye framed by symmetrical purple tentacles',
  ]),
  makeSetJob('set12_sakuga', 'set12_sakuga', 'Genesis Sakuga Animator', [
    'Legendary giant gleaming golden-pink anime key-animator pencil-brush fishing rod trailing vivid cyan and magenta ink sparks',
    'Classic anime film-reel and animation peg-bar hybrid golden-violet precision reel',
    'Spool of vibrant iridescent rainbow manga speed-line ink thread',
    'Iconic glowing Sakuga impact-star burst bobber in crisp white, lavender, and hot pink',
    'Stylized glowing golden calligraphy-nib hook sparkling with anime kira glints',
    'Charming anime master-artist beret in crisp white and hot pink pinned with a tiny golden star badge and pencil tucked behind',
    'Cool anime animator portfolio case creel overflowing with glowing colorful storyboard keyframes',
    'Ultimate Sakuga emblem showing a radiant hot-pink and white 4-point impact star bursting through a manga panel frame',
  ]),

  // =========================================================================
  // 4. SIX CHESTS (Closed 3x2 + Open 3x2 = 12 sprites)
  // =========================================================================
  {
    id: 'chests_closed',
    kind: 'chest',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'chests/chest_1_closed.webp', prompt: 'Cute anime cel-shaded Closed Green Bamboo & Cedar Wooden Fishing Chest tied with red cord and brass clasp' },
      { out: 'chests/chest_2_closed.webp', prompt: 'Vibrant anime Closed Turquoise Coral & Pearl Treasure Casket encrusted with pink coral and gleaming shells' },
      { out: 'chests/chest_3_closed.webp', prompt: 'Heavy ornate anime Closed Sunken Pirate Gold & Indigo Iron Treasure Chest with barnacles and golden skull lock' },
      { out: 'chests/chest_4_closed.webp', prompt: 'Sleek anime Closed Cyberpunk Neon Data-Pod Capsule Chest in glossy white and indigo with glowing hot-pink and cyan LED locks' },
      { out: 'chests/chest_5_closed.webp', prompt: 'Radiant anime Closed Cosmic Stardust Singularity Cube Chest crafted from dark amethyst crystal and floating golden orbital rings' },
      { out: 'chests/chest_6_closed.webp', prompt: 'Mysterious epic anime Closed Forbidden Eldritch Grimoire Relic Box in obsidian-purple and gold with a glowing golden sealed eye on the latch' },
    ],
  },
  {
    id: 'chests_open',
    kind: 'chest',
    size: '1536x1024',
    cols: 3,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'chests/chest_1_open.webp', prompt: 'Cute anime cel-shaded OPEN Green Bamboo Wooden Chest with lid flung back, warm golden light and sparkle stars bursting out from inside' },
      { out: 'chests/chest_2_open.webp', prompt: 'Vibrant anime OPEN Turquoise Coral Pearl Casket with lid open, radiant aqua-and-pink pearl glow bursting upwards' },
      { out: 'chests/chest_3_open.webp', prompt: 'Ornate anime OPEN Sunken Pirate Gold Chest with lid thrown wide, dazzling golden coins and gleaming sunburst rays pouring out' },
      { out: 'chests/chest_4_open.webp', prompt: 'Sleek anime OPEN Cyberpunk Neon Data-Pod Chest split open with glowing magenta and electric cyan holographic beam bursting upward' },
      { out: 'chests/chest_5_open.webp', prompt: 'Radiant anime OPEN Cosmic Stardust Cube Chest unfolded in midair releasing a dazzling swirl of violet-gold galaxy starlight' },
      { out: 'chests/chest_6_open.webp', prompt: 'Epic anime OPEN Forbidden Eldritch Relic Box opened wide unleashing luminous violet-crimson arcane runes and golden celestial light rays' },
    ],
  },

  // =========================================================================
  // 5. EIGHT VISUAL FISHING SPIRITS (2 sheets of 2x2 = 8 charming familiars)
  // =========================================================================
  {
    id: 'spirits_a',
    kind: 'spirit',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'spirits/bubble_slime.webp', prompt: 'Super adorable anime cel-shaded translucent aqua-cyan Water Bubble Slime familiar with shiny big happy eyes, rosy pink cheeks, and tiny water-drop crown' },
      { out: 'spirits/mimic_pup.webp', prompt: 'Adorable anime Shiba-Inu Treasure Hunter Puppy familiar wearing a tiny golden treasure-chest collar and explorer scarf, sniffing happily with wagging tail' },
      { out: 'spirits/koi_spirit.webp', prompt: 'Magical cute anime floating Golden Fortune Koi Fairy familiar, chubby glowing gold-and-pink mystical goldfish spirit wearing a tiny red shrine ribbon' },
      { out: 'spirits/volt_chick.webp', prompt: 'Spunky adorable anime Mini Thunderbird Electric Chick familiar, fluffy bright-yellow and cyan lightning-feathered baby bird crackling with cute tiny sparks' },
    ],
  },
  {
    id: 'spirits_b',
    kind: 'spirit',
    size: '1024x1024',
    cols: 2,
    rows: 2,
    targetPx: 256,
    items: [
      { out: 'spirits/clockwork_finch.webp', prompt: 'Charming anime Steampunk Clockwork Mechanical Finch Bird familiar made of gleaming brass, porcelain white plates, tiny glowing cyan eyes, and golden wind-up key on its back' },
      { out: 'spirits/chrono_moth.webp', prompt: 'Enchanting anime Time-Stop Hourglass Luna Moth fairy familiar, pastel lavender-and-gold celestial wings patterned with tiny glowing golden hourglass symbols' },
      { out: 'spirits/quantum_cube.webp', prompt: 'Cute sci-fi anime Floating Quantum Cat-Ear Rubik Prism Cube familiar, glowing white-cyan-magenta holographic energy cube with adorable happy digital LED cat face' },
      { out: 'spirits/mini_cthulhu.webp', prompt: 'Irresistibly cute chibi anime Mini Eldritch Baby Octopus familiar (Tiny Cthulhu), royal-violet chubby plush-like body, tiny bat wings, big sparkling golden starry eyes, and waving little tentacles' },
    ],
  },

  // =========================================================================
  // 6. EIGHT UTILITY / BAIT / CURRENCY ICONS (4x2)
  // =========================================================================
  {
    id: 'misc_icons',
    kind: 'icon',
    size: '1536x1024',
    cols: 4,
    rows: 2,
    targetPx: 192,
    items: [
      { out: 'icons/coin_tuna.webp', prompt: 'Glossy golden anime game coin embossed with a cute fish-and-cat-paw emblem, bright shiny highlight' },
      { out: 'icons/dust_star.webp', prompt: 'Sparkling pile of iridescent pink-and-lavender magical star-scale forging dust glowing inside a tiny glass vial' },
      { out: 'icons/crystal_abyss.webp', prompt: 'Radiant faceted deep-violet and hot-pink Abyssal Resonance Crystal shard floating with tiny sparkles' },
      { out: 'icons/spirit_egg.webp', prompt: 'Adorable mystical anime Spirit Egg, pastel pearlescent white egg decorated with golden swirl patterns, pink bow aura, and cute magical sparkles' },
      { out: 'icons/bait_giant.webp', prompt: 'Rich crimson-and-gold deluxe King-Monster Fishing Bait lure shaped like a sparkling mini golden meat-dumpling lure' },
      { out: 'icons/bait_chest.webp', prompt: 'Shiny golden magnet-key Treasure-Seeker Bait lure sparkling with tiny diamond glints' },
      { out: 'icons/bait_mutant.webp', prompt: 'Vibrant iridescent rainbow-violet Prism Mutation Bait bottle glowing with arcane nebula sparkles' },
      { out: 'icons/bait_turbo.webp', prompt: 'Electrifying hot-pink and cyan Rocket Turbo Fever Bait capsule with tiny lightning wings' },
    ],
  },
];
