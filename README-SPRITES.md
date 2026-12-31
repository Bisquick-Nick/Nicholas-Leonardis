# ZETA SHOOTER — Custom Sprites

Drop PNG files into the `sprites/` folder to replace the procedural (generated) art.
Every sprite is **optional** — if a file is missing, the game keeps its original
procedural look for that element. Nothing is required.

File to create for each slot: `sprites/<NAME>.png`

## Entities (suggested ~128×128)
| Slot | File | What it replaces |
|---|---|---|
| enemy_chaser | sprites/enemy_chaser.png | Melee enemy (red) |
| enemy_shooter | sprites/enemy_shooter.png | Ranged/kiting enemy (yellow) |
| enemy_boss | sprites/enemy_boss.png | Boss (purple, every 5th wave) |
| barrel | sprites/barrel.png | Explosive barrel |
| pickup_rifle | sprites/pickup_rifle.png | Rifle pickup |
| pickup_launcher | sprites/pickup_launcher.png | Launcher pickup |
| pickup_shotgun | sprites/pickup_shotgun.png | Shotgun pickup |
| pickup_med | sprites/pickup_med.png | Medkit pickup |
| pickup_gren | sprites/pickup_gren.png | Grenade pickup |
| pickup_sword | sprites/pickup_sword.png | Sword pickup |
| pickup_ammo | sprites/pickup_ammo.png | Ammo pickup |

## Walls (suggested ~256×256)
| Slot | File | What it replaces |
|---|---|---|
| wall_2 | sprites/wall_2.png | Wall type 2 |
| wall_3 | sprites/wall_3.png | Wall type 3 |
| wall_4 | sprites/wall_4.png | Wall type 4 |
| wall_5 | sprites/wall_5.png | Wall type 5 |

Walls are rendered as a 1-source-pixel column per screen column, so any image width
works — use at least 16px wide for clean columns. Height is stretched to the column.

## Guns / view-models (suggested ~256×256)
| Slot | File | What it replaces |
|---|---|---|
| weapon_pistol | sprites/weapon_pistol.png | Pistol view-model |
| weapon_rifle | sprites/weapon_rifle.png | Rifle view-model |
| weapon_launcher | sprites/weapon_launcher.png | Launcher view-model |
| weapon_shotgun | sprites/weapon_shotgun.png | Shotgun view-model |
| weapon_sword | sprites/weapon_sword.png | Sword view-model |

## UI
| Slot | File | What it replaces |
|---|---|---|
| ui_crosshair | sprites/ui_crosshair.png | Center crosshair (drawn ~24px) |

## Notes
- Missing files are ignored — procedural fallback stays.
- Aspect ratio is preserved; sprites scale to each element's size.
- Reload the page after adding PNGs (they load on page load).
