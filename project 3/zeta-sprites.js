/* ZETA SHOOTER — sprite slots. Drop PNGs into sprites/<name>.png to replace procedural art.
   Missing files are ignored (procedural fallback stays). See README-SPRITES.md. */
const SPRITE_SLOTS=['enemy_chaser','enemy_shooter','enemy_boss','wall_2','wall_3','wall_4','wall_5','weapon_pistol','weapon_rifle','weapon_launcher','weapon_shotgun','weapon_sword','pickup_rifle','pickup_launcher','pickup_shotgun','pickup_med','pickup_gren','pickup_sword','pickup_ammo','barrel','ui_crosshair'];
const SPRITES={};
function spriteFor(name){ return SPRITES[name]||null; }
(function loadSprites(){
  for(const s of SPRITE_SLOTS){
    try{ const img=new Image(); img.onload=()=>{ SPRITES[s]=img; }; img.src='sprites/'+s+'.png'; }catch(e){}
  }
})();
