/* ZETA SHOOTER — sprite slots. Drop PNGs into sprites/<name>.png to replace procedural art.
   Missing files are ignored (procedural fallback stays). See README-SPRITES.md. */
const SPRITE_SLOTS=['enemy_chaser','enemy_shooter','enemy_boss','wall_2','wall_3','wall_4','wall_5','weapon_pistol','weapon_rifle','weapon_launcher','weapon_shotgun','weapon_sword','pickup_rifle','pickup_launcher','pickup_shotgun','pickup_med','pickup_gren','pickup_sword','pickup_ammo','barrel','ui_crosshair'];
const SPRITES={};
const SPRITE_BOX={};
function spriteFor(name){ return SPRITES[name]||null; }
function spriteBox(name){ return SPRITE_BOX[name]||null; }
/* Measures the non-transparent content region [x,y,w,h] of a loaded sprite once, so
   draw code can scale the visible art (not the empty transparent padding) to fit its
   screen box. Returns null when measurement is impossible (tainted canvas under file://,
   fully transparent image) — callers fall back to the full canvas. */
function contentBox(img){
  try{
    const c=document.createElement('canvas'); c.width=img.width; c.height=img.height;
    const g=c.getContext('2d'); g.drawImage(img,0,0);
    const d=g.getImageData(0,0,img.width,img.height).data;
    let x0=img.width,y0=img.height,x1=-1,y1=-1;
    for(let y=0;y<img.height;y++){
      for(let x=0;x<img.width;x++){
        if(d[(y*img.width+x)*4+3]>16){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
      }
    }
    return x1<0?null:[x0,y0,x1-x0+1,y1-y0+1];
  }catch(e){ return null; }
}
(function loadSprites(){
  for(const s of SPRITE_SLOTS){
    try{ const img=new Image(); img.onload=()=>{ SPRITE_BOX[s]=contentBox(img); SPRITES[s]=img; }; img.src='sprites/'+s+'.png'; }catch(e){}
  }
})();