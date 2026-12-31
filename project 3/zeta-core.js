/* ZETA SHOOTER — core — canvas setup, map, weapons, player state, wave & pickup spawning, game flow, audio.
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → render. */
"use strict";

/* ============================== SETUP ============================== */
const cvs=document.getElementById('c'), ctx=cvs.getContext('2d');
const $=id=>document.getElementById(id);
const hpfill=$('hpfill'), hpnum=$('hpnum'), ammoEl=$('ammo'), ammoMaxEl=$('ammoMax'), reloadEl=$('reload'),
      weaponEl=$('weapon'), waveEl=$('wave'), scoreEl=$('score'), cross=$('cross'), hitEl=$('hit'), toastEl=$('toast'),
      weaponsEl=$('weapons'), grenEl=$('gren');

// Internal low-res buffer (very light on CPU). Scale up via CSS.
let W=300, H=200, zbuf=null;
function resize(){
  W=300;
  H=Math.max(140, Math.min(260, Math.round(W*innerHeight/innerWidth)));
  cvs.width=W; cvs.height=H; zbuf=new Float32Array(W);
}
resize(); addEventListener('resize',resize);

// Wall palette.
const WALLCOL={ 2:[96,128,150], 3:[120,110,150], 4:[150,120,110], 5:[110,150,110] };
function wallBase(k){ return WALLCOL[k]||[110,130,140]; }

/* ============================== MAP ============================== */
const MW=24, MH=24;
const PIT_SAFE_R=4;   // pits can't spawn within this radius of the fixed player spawn (12,6)
const STUCK_TIME=45;  // seconds without approaching the player before an enemy repositions
let M=(()=>{ const g=[]; for(let y=0;y<MH;y++){ const r=new Uint8Array(MW); g.push(r); }
  for(let x=0;x<MW;x++){ g[0][x]=2; g[MH-1][x]=2; }
  for(let y=0;y<MH;y++){ g[y][0]=3; g[y][MW-1]=3; }
  const block=(bx,by,bw,bh,k)=>{ for(let dy=0;dy<bh;dy++)for(let dx=0;dx<bw;dx++) if(g[by+dy]) g[by+dy][bx+dx]=k; };
  block(5,5,3,3,2); block(16,5,3,3,3); block(5,16,3,3,4); block(16,16,3,3,5); block(10,10,4,4,2);
  return g; })();
function cellOpen(x,y){ const cx=x|0, cy=y|0; if(cx<0||cy<0||cx>=MW||cy>=MH) return false; const v=M[cy][cx]; return v===0||v===9; }
function blocked(x,y){ const r=0.24;
  return !cellOpen(x+r,y-r)||!cellOpen(x-r,y-r)||!cellOpen(x+r,y+r)||!cellOpen(x-r,y+r); }

// DDA wall distance along a ray (perpendicular), or a big number if it exits the map.
function castWall(px,py,dx,dy,maxD){
  let mapX=px|0, mapY=py|0;
  const ddx=Math.abs(1/(dx||1e-9)), ddy=Math.abs(1/(dy||1e-9));
  let stepX,sdx,stepY,sdy;
  if(dx<0){stepX=-1;sdx=(px-mapX)*ddx;} else {stepX=1;sdx=(mapX+1-px)*ddx;}
  if(dy<0){stepY=-1;sdy=(py-mapY)*ddy;} else {stepY=1;sdy=(mapY+1-py)*ddy;}
  let side=0, hit=0, guard=0;
  while(guard++<256){
    if(sdx<sdy){ sdx+=ddx; mapX+=stepX; side=0; } else { sdy+=ddy; mapY+=stepY; side=1; }
    if(mapX<0||mapY<0||mapX>=MW||mapY>=MH) break;
    const mv=M[mapY][mapX];
    if(mv===9) continue; // pit: transparent hole in floor, ray passes through
    if(mv!==0){ hit=mv; break; }
  }
  const perp = side===0 ? (sdx-ddx) : (sdy-ddy);
  if(!hit || perp>maxD) return maxD;
  return { d:perp, k:hit, side:side };
}

/* ============================== AUDIO (tiny synth) ============================== */
let AC=null;
function ac(){ if(!AC){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
  if(AC && AC.state==='suspended') AC.resume(); return AC; }
function beep(freq,dur,type,vol,slideTo){
  const a=ac(); if(!a) return;
  try{ const o=a.createOscillator(), g=a.createGain();
    o.type=type||'square'; o.frequency.value=freq;
    if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime+dur);
    g.gain.value=vol||0.12; g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime+dur);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime+dur);
  }catch(e){}
}
function noise(dur,vol,lo){
  const a=ac(); if(!a) return;
  try{ const len=(a.sampleRate*dur)|0; const buf=a.createBuffer(1,len,a.sampleRate); const d=buf.getChannelData(0);
    for(let i=0;i<len;i++){ d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2); }
    const s=a.createBufferSource(); s.buffer=buf; const g=a.createGain(); g.gain.value=vol||0.3;
    const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=lo||800;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }catch(e){}
}
const SFX={
  fire:     ()=>{ beep(220,0.09,'square',0.10,70); beep(1500,0.03,'square',0.05); },
  rifle:    ()=>{ beep(300,0.05,'square',0.08,90); beep(2200,0.02,'square',0.04); },
  launch:   ()=>{ beep(190,0.12,'square',0.13,60); beep(1100,0.03,'square',0.05); },
  empty:    ()=>beep(1200,0.03,'square',0.05),
  hit:      ()=>beep(340,0.05,'square',0.09),
  kill:     ()=>{ beep(620,0.10,'triangle',0.12,180); },
  hurt:     ()=>beep(140,0.14,'sawtooth',0.14,80),
  reload:   ()=>beep(420,0.10,'triangle',0.08,640),
  wave:     ()=>beep(500,0.16,'triangle',0.10,820),
  over:     ()=>beep(220,0.6,'sawtooth',0.14,60),
  melee:    ()=>{ beep(170,0.06,'square',0.13,60); },
  enemyFire:()=>{ beep(560,0.07,'square',0.06,180); },
  throw:    ()=>beep(520,0.12,'triangle',0.09,200),
  explosion:()=>{ noise(0.5,0.4,900); beep(90,0.4,'sine',0.32,40); },
  pickup:   ()=>beep(660,0.12,'triangle',0.12,1000),
  switch:   ()=>beep(320,0.04,'square',0.06,540)
};

/* ============================== WEAPONS ============================== */
const WEAPONS={
  pistol:   { name:'PISTOL',           short:'PST',  magsize:15, reserve:240, fireCd:0.16,  dmg:1.0, auto:false, projectile:false },
  rifle:    { name:'ASSAULT RIFLE',    short:'RIF',  magsize:40, reserve:240, fireCd:0.072, dmg:0.6, auto:true,  projectile:false },
  launcher: { name:'GRENADE LAUNCHER', short:'GL',   magsize:5,  reserve:30,  fireCd:0.85,  dmg:6.0, auto:false, projectile:true  },
  shotgun:  { name:'SHOTGUN',          short:'SGT',  magsize:8,  reserve:64,  fireCd:0.75,  dmg:0.5, auto:false, projectile:false, pellets:7, spread:0.13 },
  sword:    { name:'SWORD',            short:'SWORD', fireCd:0.5, dmg:5.0, melee:true }
};
const WEAPON_ORDER=['pistol','rifle','shotgun','launcher','sword'];

/* ============================== PLAYER ============================== */
const P={ x:12.0, y:6.0, h:0, a:Math.PI/2, pitch:0, hp:100, maxhp:100,
          weapon:'pistol',
          owned:{pistol:true,rifle:false,launcher:false,sword:false},
          ownedOrder:['pistol'],
          mags:{pistol:15,rifle:40,launcher:5,shotgun:8},
          res:{pistol:240,rifle:240,launcher:30,shotgun:64},
          fireCd:0, reload:0, reloadW:'pistol', recoil:0, lastHit:-9,
          score:0, kills:0, flash:0, flashW:'pistol',
          grenades:3, meleeCd:0, meleeSwing:0, grenCd:0 };
const FOV=Math.tan((66/2)*Math.PI/180); // ~0.65 camera-plane scale

let enemies=[]; let wave=1; let state='menu'; let menuT=0;
let pickups=[]; let projectiles=[]; let explosions=[]; let ebullets=[]; let barrels=[]; let tracers=[];

function randomOpen(minR, avoid){
  for(let i=0;i<90;i++){ const x=1.5+Math.random()*(MW-3), y=1.5+Math.random()*(MH-3);
    if(M[y|0][x|0]!==0) continue;
    if(Math.hypot(x-P.x,y-P.y)<minR) continue;
    if(avoid && avoid.some(a=>Math.hypot(a.x-x,a.y-y)<1.6)) continue;
    return {x,y}; }
  return null;
}
function spawnWave(){
  enemies=[]; const n=2+wave; const hp=2+((wave/3)|0);
  const minR=7+Math.min(7, wave*0.4);
  const shooters=Math.min(n, Math.max(1, Math.round(n*0.35))); // a share of each wave kites and shoots
  for(let i=0;i<n;i++){
    const s=randomOpen(minR, enemies);
    if(!s) continue;
    const isShooter = i < shooters;
    const ehp = isShooter ? hp+1 : hp;
    enemies.push({
      x:s.x, y:s.y, h:0, hp:ehp, maxhp:ehp, alive:true,
      kind: isShooter?'shooter':'chaser',
      spd: isShooter
            ? (1.0+Math.random()*0.5)+Math.min(1.0, wave*0.08)
            : (1.35+Math.random()*0.85)+Math.min(1.1, wave*0.10),
      t:Math.random()*10, wob:Math.random()*6.28,
      wobSpd:1.1+Math.random()*2.4, wobAmp:0.3+Math.random()*0.8,
      drift:0, burst:1, spawn:0.9,
      stuckT:0, lastProg:Math.hypot(s.x-P.x,s.y-P.y),   // stuck tracking (see update loop)
      // shooter behaviour
      fireCd:1.0+Math.random()*1.6,   // initial delay before first shot
      fireRate:1.0+Math.random()*0.8, // seconds between shots
      spread:0.16+Math.random()*0.18, // aim inaccuracy (radians)
      bulletSpd:6.5+Math.random()*2.0,
      bulletDmg:8+Math.min(8, wave),
      bulletLife:1.7,                 // bullet travel time
      minR2:3.4+Math.random()*0.8,    // retreat if closer than this
      maxR2:7.5+Math.random()*1.5     // close in if farther than this
    });
  }
  if(wave%5===0){                                // boss every 5th wave
    const s=randomOpen(minR, enemies);
    if(s){
      const bhp=hp*12;                           // 12x a chaser
      enemies.push({ x:s.x, y:s.y, h:0, hp:bhp, maxhp:bhp, alive:true,
        kind:'boss', spd:0.65+Math.min(0.45,wave*0.03),
        t:Math.random()*10, wob:Math.random()*6.28,
        wobSpd:0.8+Math.random()*0.6, wobAmp:0.25,
        drift:0, burst:1, spawn:0.9, hitR:1.8, score:100,
        stuckT:0, lastProg:Math.hypot(s.x-P.x,s.y-P.y) });
    }
  }
  spawnPickups();
}
function spawnPickups(){
  pickups=[]; const types=['rifle','launcher','shotgun','med','gren','sword'];
  for(const t of types){
    const s=randomOpen(3, pickups);
    if(s) pickups.push({type:t, x:s.x, y:s.y});
  }
  // 3-5 ammo crates scattered on open cells
  const nAmmo=3+((Math.random()*3)|0);
  for(let i=0;i<nAmmo;i++){
    const s=randomOpen(2.5, pickups);
    if(s) pickups.push({type:'ammo', x:s.x, y:s.y});
  }
}
function spawnBarrels(){
  barrels=[]; const n=3+(Math.random()*4|0); // 3-6 barrels
  for(let i=0;i<n;i++){
    const s=randomOpen(3, barrels); // strict floor (M===0), >3 from spawn, >1.6 from other barrels
    if(s) barrels.push({x:s.x, y:s.y, dead:false});
  }
}

/* ============================== ENEMY (vector) ============================== */
/* Enemies are drawn as plain red rectangles on the canvas — no external image,
   so they stay crisp and the game runs well without hardware acceleration. */

/* ============================== GAME FLOW ============================== */
function generateMap(depth){
  depth=depth||0;
  const g=[]; for(let y=0;y<MH;y++){ const r=new Uint8Array(MW); g.push(r); }
  for(let x=0;x<MW;x++){ g[0][x]=2; g[MH-1][x]=2; }
  for(let y=0;y<MH;y++){ g[y][0]=3; g[y][MW-1]=3; }
  const cols=[2,3,4,5];
  const put=(x,y,k)=>{ if(x>0&&y>0&&x<MW-1&&y<MH-1&&g[y][x]===0&&Math.hypot(x-12,y-6)>3.2) g[y][x]=k; };
  const n=5+((Math.random()*4)|0);
  for(let i=0;i<n;i++){
    const bw=2+((Math.random()*2)|0), bh=2+((Math.random()*2)|0);
    const bx=1+((Math.random()*(MW-bw-2))|0), by=1+((Math.random()*(MH-bh-2))|0);
    const k=cols[(Math.random()*4)|0];
    for(let dy=0;dy<bh;dy++) for(let dx=0;dx<bw;dx++) put(bx+dx,by+dy,k);
  }
  const p=3+((Math.random()*4)|0);
  for(let i=0;i<p;i++) put(1+((Math.random()*(MW-2))|0),1+((Math.random()*(MH-2))|0),cols[(Math.random()*4)|0]);
  let pits=0,tries=0;
  while(pits<12&&tries++<250){
    const x=2+((Math.random()*(MW-4))|0), y=2+((Math.random()*(MH-4))|0);
    if(g[y][x]!==0||Math.hypot(x-12,y-6)<PIT_SAFE_R) continue;
    g[y][x]=9; pits++;
  }
  let open=0; for(let y=1;y<MH-1;y++) for(let x=1;x<MW-1;x++) if(g[y][x]===0) open++;
  const seen=[]; for(let y=0;y<MH;y++) seen.push(new Uint8Array(MW));
  const q=[[12,6]]; seen[6][12]=1; let reach=1;
  while(q.length){ const c=q.pop(), cx=c[0], cy=c[1];
    const nb=[[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]];
    for(let i=0;i<4;i++){ const nx=nb[i][0], ny=nb[i][1];
      if(nx<1||ny<1||nx>=MW-1||ny>=MH-1||seen[ny][nx]) continue;
      const v=g[ny][nx]; if(v!==0&&v!==9) continue;
      seen[ny][nx]=1; if(v===0){ reach++; q.push([nx,ny]); } } }
  if(reach<open*0.55&&depth<10) return generateMap(depth+1);
  M=g;
  return g;
}
function reset(){
  generateMap();
  P.x=12.0; P.y=6.0; P.h=0; P.a=Math.PI/2; P.pitch=0; P.hp=P.maxhp;
  P.weapon='pistol'; P.owned={pistol:true,rifle:false,launcher:false,sword:false}; P.ownedOrder=['pistol'];
  P.mags={pistol:WEAPONS.pistol.magsize, rifle:WEAPONS.rifle.magsize, launcher:WEAPONS.launcher.magsize, shotgun:WEAPONS.shotgun.magsize};
  P.res={pistol:WEAPONS.pistol.reserve, rifle:WEAPONS.rifle.reserve, launcher:WEAPONS.launcher.reserve, shotgun:WEAPONS.shotgun.reserve};
  P.fireCd=0; P.reload=0; P.recoil=0; P.lastHit=-9;
  P.score=0; P.kills=0; P.flash=0;
  P.grenades=3; P.meleeCd=0; P.meleeSwing=0; P.grenCd=0;
  projectiles=[]; explosions=[]; ebullets=[]; tracers=[];
  wave=1; spawnWave(); spawnBarrels();
}
function startGame(){ ac(); reset(); setState('playing'); tryLock(); toast('WAVE 1'); }
function toMenu(){ setState('menu'); }
function exitToMenu(){ setState('menu'); spawnWave(); }
function togglePause(){ if(state==='playing') setState('paused'); else if(state==='paused'){ setState('playing'); tryLock(); } }

function setState(s){
  state=s;
  $('menu').classList.toggle('hidden', s!=='menu');
  $('pause').classList.toggle('hidden', s!=='paused');
  $('over').classList.toggle('hidden', s!=='over');
  if(s==='over'){ $('overScore').textContent=P.score; $('overWave').textContent=wave; SFX.over(); if(typeof onGameOver==='function') onGameOver(); }
  if(document.pointerLockElement && s!=='playing') document.exitPointerLock && document.exitPointerLock();
}

let toastTimer=0;
function toast(msg){ toastEl.textContent=msg; toastEl.style.opacity=1; toastTimer=1.8; }
