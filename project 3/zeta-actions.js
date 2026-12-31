/* ZETA SHOOTER — actions — shooting, reload, melee, grenades, damage, pickups, projectiles, per-frame update.
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → render. */
"use strict";

/* ============================== ACTIONS ============================== */
function currentMag(){ const w=WEAPONS[P.weapon]; if(w.melee) return Infinity; return P.mags[P.weapon]; }
/* LIMITED AMMO: per-weapon reserve pools (max = WEAPONS[id].reserve). */
function resOf(id){ return (P.res&&P.res[id])||0; }
function resGrant(w){ return Math.min(w.reserve, Math.round(w.reserve*(0.5+Math.random()*0.25))); }
function addRes(id,amt){ const w=WEAPONS[id]; if(!w||w.melee) return; P.res[id]=Math.min(w.reserve, resOf(id)+amt); }
function fillMag(id){ const w=WEAPONS[id]; if(!w||w.melee) return;
  const take=Math.min(w.magsize-P.mags[id], resOf(id));
  P.mags[id]+=take; P.res[id]=resOf(id)-take; }
function selectWeapon(w){ if(state!=='playing') return; if(!P.owned[w]) return;
  if(P.weapon===w) return; P.weapon=w; P.reload=0; SFX.switch(); updateHUD(); }
function cycleWeapon(dir=1){
  if(state!=='playing') return;
  const owned=WEAPON_ORDER.filter(w=>P.owned[w]);
  if(owned.length<2) return;
  const i=owned.indexOf(P.weapon);
  selectWeapon(owned[(i+dir+owned.length)%owned.length]);
}
/* FIELD WEAPON (E): grab a floor weapon crate you are standing over (Halo-style).
   - Room in the loadout (< MAX_SLOTS): the crate weapon is simply picked up.
   - Loadout full: the HELD weapon is dropped at the crate's spot and swapped for
     the crate weapon (the dropped one can be re-picked later).
   - Weapon already in your loadout: it is just selected, nothing drops.
   No auto-drop and no auto-pickup — E is always the trigger. Not an inventory
   cycle — 1/2/3 still switch owned slots. */
function tradeWeapon(){
  if(state!=='playing') return;
  let best=null, bd=1e9;
  for(const p of pickups){
    if(!WEAPONS[p.type]) continue;      // weapon crates only, not med/gren/ammo
    if(p.dropCd>0) continue;            // ignore a just-dropped crate
    const d=Math.hypot(p.x-P.x,p.y-P.y);
    if(d>0.85) continue;
    if(d<bd){ bd=d; best=p; }
  }
  if(!best) return;                     // no field weapon in reach -> no-op
  const F=best.type, H=P.weapon;
  if(F===H){ toast('ALREADY HOLDING THIS WEAPON'); return; }
  if(P.owned[F]){                       // already in loadout (e.g. a gun you dropped) — just select it
    P.weapon=F; P.reload=0; P.reloadW=null;
    best.got=true; if(pickups.some(p=>p.got)) pickups=pickups.filter(p=>!p.got);
    SFX.pickup(); toast('EQUIPPED: '+WEAPONS[F].name); updateHUD();
    return;
  }
  if(P.ownedOrder.length<MAX_SLOTS){    // room in the loadout — pick up, nothing drops
    acquireWeapon(F);
    best.got=true; if(pickups.some(p=>p.got)) pickups=pickups.filter(p=>!p.got);
    SFX.pickup(); toast('PICKED UP: '+WEAPONS[F].name); updateHUD();
    return;
  }
  // Loadout full — swap: held weapon drops at the crate's spot, crate weapon comes in
  pickups.push({type:H, x:best.x, y:best.y, dropCd:1.0});   // held weapon left on the field
  P.owned[H]=false; P.ownedOrder=P.ownedOrder.filter(w=>w!==H);
  acquireWeapon(F);
  best.got=true; if(pickups.some(p=>p.got)) pickups=pickups.filter(p=>!p.got);
  SFX.pickup(); toast('SWAPPED: '+WEAPONS[H].name+' -> '+WEAPONS[F].name); updateHUD();
}
/* 3-SLOT LOADOUT CAP: P.ownedOrder holds at most MAX_SLOTS weapons. Picking up
   a new weapon type while the loadout is full is refused — floor weapons are
   handled by tradeWeapon (press E), never auto-dropped. */
const MAX_SLOTS=3;
function acquireWeapon(id){
  if(P.owned[id]) return false;
  if(P.ownedOrder.length>=MAX_SLOTS){
    toast('LOADOUT FULL (3) - press E over a floor weapon to swap');
    return false;
  }
  P.owned[id]=true; P.ownedOrder.push(id);
  if(!WEAPONS[id].melee){
    if(!P.mags[id]) P.mags[id]=Math.ceil(WEAPONS[id].magsize*(0.6+Math.random()*0.2));
    if(resOf(id)<=0) P.res[id]=resGrant(WEAPONS[id]); }
  P.weapon=id; updateHUD();
  return true;   // true = picked up
}

function startReload(){
  if(state!=='playing') return;
  if(WEAPONS[P.weapon].melee) return;
  if(P.reload>0) return;
  if(currentMag()>=WEAPONS[P.weapon].magsize) return;
  if(resOf(P.weapon)<=0) return;            // reserve empty -> nothing to reload
  P.reload=1.0; P.reloadW=P.weapon; SFX.reload();
}
function melee(){
  if(state!=='playing') return;
  if(P.meleeCd>0) return;
  P.meleeCd=0.45; P.meleeSwing=0.22;
  const dx=Math.cos(P.a), dy=Math.sin(P.a); let hitAny=false;
  for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
    const ex=e.x-P.x, ey=e.y-P.y; const d=Math.hypot(ex,ey);
    if(d > 2.1 + (e.hitR?e.hitR-1.2:0)) continue;   // boss has a bigger body
    if((ex*dx+ey*dy)/(d||1)>0.45){
      hitEnemy(e,6,d); hitAny=true;
      // melee knockback: shove away from player (boss is heavier), never through walls
      const kd=e.kind==='boss'?0.25:0.55;
      const ux=ex/(d||1), uy=ey/(d||1);
      e.kb=0.25;
      const nxe=e.x+ux*kd;
      if(!blocked(nxe,e.y) && cellOpen(nxe,e.y)) e.x=nxe;
      const nye=e.y+uy*kd;
      if(!blocked(e.x,nye) && cellOpen(e.x,nye)) e.y=nye;
    } }
  for(const b of barrels){ if(b.dead) continue;
    const bx=b.x-P.x, by=b.y-P.y; const bd=Math.hypot(bx,by);
    if(bd<1.6 && (bx*dx+by*dy)/(bd||1)>0.45){ explodeBarrel(b); hitAny=true; } }
  SFX.melee();
}
function swordSwing(){
  if(state!=='playing') return;
  if(P.meleeCd>0) return;
  P.meleeCd=WEAPONS.sword.fireCd; P.meleeSwing=0.3;
  const dx=Math.cos(P.a), dy=Math.sin(P.a);
  let hitAny=false;
  for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
    const ex=e.x-P.x, ey=e.y-P.y; const d=Math.hypot(ex,ey);
    if(d > 3.0 + (e.hitR?e.hitR-1.2:0)) continue;
    if((ex*dx+ey*dy)/(d||1)>0.30){
      hitEnemy(e, 5.0, d); hitAny=true;
      const kd=e.kind==='boss'?0.4:0.8;
      const ux=ex/(d||1), uy=ey/(d||1);
      e.kb=0.35;
      const nxe=e.x+ux*kd;
      if(!blocked(nxe,e.y) && cellOpen(nxe,e.y)) e.x=nxe;
      const nye=e.y+uy*kd;
      if(!blocked(e.x,nye) && cellOpen(e.x,nye)) e.y=nye;
    } }
  for(const b of barrels){ if(b.dead) continue;
    const bx=b.x-P.x, by=b.y-P.y; const bd=Math.hypot(bx,by);
    if(bd<3.0 && (bx*dx+by*dy)/(bd||1)>0.30){ explodeBarrel(b); hitAny=true; } }
  SFX.melee();
}
function throwGrenade(){
  if(state!=='playing') return;
  if(P.grenCd>0) return;
  if(P.grenades<=0){ SFX.empty(); return; }
  P.grenades--; P.grenCd=0.35;
  const dx=Math.cos(P.a), dy=Math.sin(P.a);
  projectiles.push({ x:P.x+dx*0.5, y:P.y+dy*0.5, z:0.5, h:P.h, vx:dx*7.5, vy:dy*7.5, vz:3.0,
                     fuse:1.0, r:2.4, dmg:6, fromPistol:false });
  SFX.throw();
}
function fireLauncher(){
  // Flat shot from the player's POV: straight along the aim, no arc/gravity,
  // constant height (p.h + z) so it can't miss over the target.
  const dx=Math.cos(P.a), dy=Math.sin(P.a);
  projectiles.push({ x:P.x, y:P.y, z:0.3, h:P.h, vx:dx*8, vy:dy*8, vz:0,
                     fuse:1.1, r:2.4, dmg:WEAPONS.launcher.dmg, fromLauncher:true, flat:true });
}
function addTracer(ang, dist){ const dx=Math.cos(ang), dy=Math.sin(ang); tracers.push({x1:P.x+dx*0.4, y1:P.y+dy*0.4, x2:P.x+dx*dist, y2:P.y+dy*dist, t:0.15}); if(tracers.length>48) tracers.splice(0, tracers.length-48); }

function shoot(){
  if(state!=='playing') return;
  if(WEAPONS[P.weapon].melee){ swordSwing(); return; }
  if(P.reload>0) return;
  if(P.fireCd>0) return;
  if(currentMag()<=0){ SFX.empty(); startReload(); return; }
  const w=WEAPONS[P.weapon];
  P.mags[P.weapon]--; P.fireCd=w.fireCd; P.recoil=1; P.flash=0.05; P.flashW=P.weapon;
  const snd = P.weapon==='rifle'?SFX.rifle : P.weapon==='launcher'?SFX.launch : SFX.fire;
  snd();
  if(w.projectile){ fireLauncher(); return; }
  if(w.pellets){
    for(let i=0;i<w.pellets;i++){
      const ang=P.a+(Math.random()*2-1)*w.spread;
      const pdx=Math.cos(ang), pdy=Math.sin(ang);
      let be=null, bd=1e9;
      for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
        const ex=e.x-P.x, ey=e.y-P.y; const d=Math.hypot(ex,ey);
        const dot=(ex*pdx+ey*pdy)/d;
        if(dot<0.93) continue;
        const ww=castWall(P.x,P.y,ex/d,ey/d,d);
        if(typeof ww!=='number' && ww.d<d*0.98) continue;
        if(d<bd){ be=e; bd=d; } }
      if(be) hitEnemy(be, w.dmg, bd);
      const pw=castWall(P.x,P.y,pdx,pdy,1e6);
      const pl=(typeof pw==='number')?24:pw.d;
      addTracer(ang, (be&&bd<pl)?bd:pl);
    }
    return;
  }
  // hitscan
  const dx=Math.cos(P.a), dy=Math.sin(P.a);
  let best=null, bestDot=-1, bestDist=1e9;
  for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
    const ex=e.x-P.x, ey=e.y-P.y; const d=Math.hypot(ex,ey);
    const dot=(ex*dx+ey*dy)/d;
    if(dot<0.86) continue;
    const ww=castWall(P.x,P.y,ex/d,ey/d,d);
    if(typeof ww!=='number' && ww.d<d*0.98) continue;
    if(dot>bestDot){ bestDot=dot; best=e; bestDist=d; } }
  if(best) hitEnemy(best, w.dmg, bestDist);
  // barrels on the aim ray (nearest, within 0.4 of the ray, before the first wall)
  let bb=null, bbT=1e9;
  for(const b of barrels){ if(b.dead) continue;
    const t=(b.x-P.x)*dx+(b.y-P.y)*dy; if(t<0.3||t>12) continue;
    if(Math.hypot(b.x-(P.x+dx*t), b.y-(P.y+dy*t))>0.4) continue;
    if(t>=bbT) continue;
    const wb=castWall(P.x,P.y,dx,dy,t);
    if(typeof wb!=='number' && wb.d<t*0.98) continue;
    bb=b; bbT=t; }
  if(bb) explodeBarrel(bb);
  const tw=castWall(P.x,P.y,dx,dy,1e6);
  let endD=(typeof tw==='number')?24:tw.d;
  if(best&&bestDist<endD) endD=bestDist;
  if(bb&&bbT<endD) endD=bbT;
  addTracer(P.a, endD);
}
function hitEnemy(e,dmg){
  e.hp-=dmg; SFX.hit(); flashHit();
  if(e.hp<=0){ e.alive=false; P.kills++; P.score+=e.score||10; SFX.kill(); }
}
let hitTimer=0;
function flashHit(){ hitEl.style.opacity=1; clearTimeout(hitTimer); hitTimer=setTimeout(()=>hitEl.style.opacity=0,100); }

function damagePlayer(amount){
  if(state!=='playing') return;
  P.hp-=amount; P.lastHit=perfTime(); hurtFlash();
  if(P.hp<=0){ P.hp=0; gameOver(); }
}
let hurtTimer=0;
function hurtFlash(){ document.body.classList.add('hurt'); clearTimeout(hurtTimer);
  hurtTimer=setTimeout(()=>document.body.classList.remove('hurt'),120); }
function gameOver(){ setState('over'); }

function tryPickups(){
  for(const p of pickups){
    if(p.dropCd>0) continue;            // freshly dropped: not grabbable yet
    const d=Math.hypot(p.x-P.x,p.y-P.y);
    if(d>0.85) continue;
    if(WEAPONS[p.type]) continue;       // weapon crates never auto-pick — press E over them to grab/swap (Halo-style)
    if(p.type==='med'){ P.hp=Math.min(P.maxhp,P.hp+35); toast('+35 HEALTH'); }
    else if(p.type==='gren'){ P.grenades=Math.min(9,P.grenades+3); toast('+3 GRENADES'); }
    else if(p.type==='ammo'){ WEAPON_ORDER.forEach(w=>{ if(P.owned[w]&&!WEAPONS[w].melee){ addRes(w,resGrant(WEAPONS[w])); fillMag(w); } }); toast('+AMMO'); }
    p.got=true; SFX.pickup();
  }
  if(pickups.some(p=>p.got)) pickups=pickups.filter(p=>!p.got);
}

/* ============================== PROJECTILES ============================== */
function stepProjectiles(dt){
  for(const p of projectiles){
    if(p.dead) continue;
    p.fuse-=dt;
    p.x+=p.vx*dt; p.y+=p.vy*dt;
    if(!p.flat){ p.z+=p.vz*dt; p.vz-=9.5*dt; }   // flat projectiles (launcher) skip gravity
    const nx=p.x+p.vx*dt, ny=p.y+p.vy*dt;
    if(blocked(nx,p.y)){ p.vx*=-0.5; } else p.x=nx;
    if(blocked(p.x,ny)){ p.vy*=-0.5; } else p.y=ny;
    if(!p.flat && p.z<0){ p.z=0; if(p.vz<0) p.vz*=-0.5; p.vx*=0.75; p.vy*=0.75; if(Math.abs(p.vz)<0.4) p.vz=0; }
    if(barrelHit(p.x,p.y)){ p.dead=true; continue; }
    if(p.fromLauncher){ for(const e of enemies){ if(!e.alive||e.spawn>0) continue; const d=Math.hypot(p.x-e.x,p.y-e.y); if(d<0.5+(e.hitR||0.4)){ p.dead=true; explode(p); break; } } if(p.dead) continue; }
    if(p.fuse<=0){ p.dead=true; explode(p); }
  }
  if(projectiles.some(p=>p.dead)) projectiles=projectiles.filter(p=>!p.dead);
}
function explode(p){
  SFX.explosion();
  explosions.push({x:p.x,y:p.y,z:p.z,t:0.28,dur:0.28,r:p.r});
  for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
    const d=Math.hypot(e.x-p.x,e.y-p.y);
    if(d<p.r) hitEnemy(e, Math.max(1, p.dmg*(1-d/p.r*0.6)), d); }
  const pd=Math.hypot(P.x-p.x,P.y-p.y);
  if(pd<p.r*0.75) damagePlayer((1-pd/(p.r*0.75))*3);
}
/* Explosive barrels: radius blast to enemies AND player, chains into nearby barrels. */
function explodeBarrel(b){
  if(b.dead) return; b.dead=true;
  const R=3.5, DMG=25, bh=0;
  SFX.explosion();
  explosions.push({x:b.x,y:b.y,z:bh,t:0.34,dur:0.34,r:R});
  for(const e of enemies){ if(!e.alive||e.spawn>0) continue;
    const d=Math.hypot(e.x-b.x,e.y-b.y);
    if(d<R) hitEnemy(e, Math.max(2, DMG*(1-d/R*0.6)), d); }
  const pd=Math.hypot(P.x-b.x,P.y-b.y);
  if(pd<R*0.75) damagePlayer(Math.max(1,(1-pd/(R*0.75))*14));
  for(const o of barrels){ if(o===b||o.dead) continue;
    if(Math.hypot(o.x-b.x,o.y-b.y)<R*0.85) explodeBarrel(o); }
  if(barrels.some(x=>x.dead)) barrels=barrels.filter(x=>!x.dead);
}
function barrelHit(x,y){
  for(const b of barrels){ if(b.dead) continue;
    if(Math.hypot(b.x-x,b.y-y)<0.4){ explodeBarrel(b); return true; } }
  return false;
}
function stepExplosions(dt){
  for(const x of explosions) x.t-=dt;
  explosions=explosions.filter(x=>x.t>0);
}

/* ============================== UPDATE ============================== */
function perfTime(){ return performance.now()/1000; }
let lastT=performance.now()/1000;
function update(dt){
  const t=perfTime();
  if(P.fireCd>0) P.fireCd-=dt;
  if(P.recoil>0) P.recoil=Math.max(0,P.recoil-dt*6);
  if(P.flash>0) P.flash-=dt;
  if(P.meleeCd>0) P.meleeCd-=dt;
  if(P.grenCd>0) P.grenCd-=dt;
  if(P.meleeSwing>0) P.meleeSwing-=dt;
  for(const p of pickups) if(p.dropCd>0) p.dropCd-=dt;
  for(const t of tracers) t.t-=dt; tracers=tracers.filter(t=>t.t>0);
  if(toastTimer>0){ toastTimer-=dt; if(toastTimer<=0) toastEl.style.opacity=0; }
  if(P.reload>0){ P.reload-=dt;
    if(P.reload<=0){ P.reload=0;
      if(P.weapon===P.reloadW) fillMag(P.reloadW);   // refill mag from the limited reserve
      P.reloadW=null; } }

  if(!document.pointerLockElement){
    if(keys['ArrowLeft']) P.a-=2.6*dt;
    if(keys['ArrowRight']) P.a+=2.6*dt;
  }

  // Right aim stick (#joy2): analog look. Holding the stick tilted keeps turning you,
  // at a rate proportional to the push — no need to re-drag each time.
  {
    const jx=joy2Vec.x, jy=joy2Vec.y, jm=Math.hypot(jx,jy);
    if(jm>0.12){
      P.a+=jx*3.0*dt;
      const cH=H*0.35;
      P.pitch=Math.max(-cH,Math.min(cH,P.pitch-jy*300*dt));
    }
  }

  const dx=Math.cos(P.a), dy=Math.sin(P.a);
  let f=0, s=0;
  if(keys[binds.forward]) f++;
  if(keys[binds.back]) f--;
  if(keys[binds.right]) s++;
  if(keys[binds.left]) s--;
  f=Math.max(-1,Math.min(1,f+joyVec.f));
  s=Math.max(-1,Math.min(1,s+joyVec.s));
  const mx=f*dx - s*dy, my=f*dy + s*dx;
  const len=Math.hypot(mx,my);
  if(len>0){
    const sprinting=keys[binds.sprint]||joyVec.mag>0.82;
    const spd=(sprinting?5:3.2)*dt/len;
    const nx=P.x+mx*spd, ny=P.y+my*spd;
    if(!blocked(nx,P.y)) P.x=nx;
    if(!blocked(P.x,ny)) P.y=ny;
  }
  if(M[P.y|0][P.x|0]===9){ damagePlayer(9999); return; }
  if(P.hp<P.maxhp && (t-P.lastHit)>4) P.hp=Math.min(P.maxhp, P.hp+9*dt);

  // Fire: keyboard/mouse, the old FIRE button flag, or the aim stick pushed past 35%.
  const joyFire=Math.hypot(joy2Vec.x,joy2Vec.y)>0.35;
  if((keys['Space']||mouseDown||fireHold||joyFire) && P.reload<=0) shoot();

  tryPickups();
  stepProjectiles(dt);
  stepExplosions(dt);
  stepEbullets(dt);

  // enemies: chasers charge in; shooters kite to keep distance and fire
  let alive=0;
  for(const e of enemies){
    if(!e.alive) continue; alive++;
    if(e.spawn>0){ e.spawn-=dt; continue; }   // spawning: visible but not yet active
    const ex=P.x-e.x, ey=P.y-e.y; const d=Math.hypot(ex,ey);
    e.t+=dt;
    e.drift += (Math.random()-0.5)*dt*3.0;
    if(e.drift>0.8) e.drift=0.8; if(e.drift<-0.8) e.drift=-0.8;
    if(e.kb>0){ e.kb-=dt; }                    // knockback stagger: frozen, no action
    else if(e.kind==='shooter') updateShooter(e, ex, ey, d, dt);
    else updateChaser(e, ex, ey, d, dt);
    // Stuck guard: an enemy that fails to get meaningfully closer to the player
    // for STUCK_TIME seconds (e.g. walled in out of reach) is repositioned to a
    // valid open cell. It's a reposition, not a heal — hp/type are untouched.
    if(d<e.lastProg-0.3){ e.lastProg=d; e.stuckT=0; }
    else{ e.stuckT+=dt;
      if(e.stuckT>=STUCK_TIME){
        const s=randomOpen(1.5, enemies.filter(o=>o.alive&&o!==e));
        if(s){ e.x=s.x; e.y=s.y; e.lastProg=Math.hypot(P.x-e.x,P.y-e.y); e.stuckT=0;
               e.spawn=0.6; toast('AN ENEMY WAS REPOSITIONED'); SFX.pickup(); }
        else e.stuckT=0;   // no open cell found — retry on a later pass
      } }
    if(M[e.y|0][e.x|0]===9){ e.alive=false; P.kills++; P.score+=e.score||10; SFX.kill(); continue; }
    const boss=e.kind==='boss';
    if(d < (boss?1.7:1.15)) damagePlayer((boss?26:11)*dt);   // boss hits harder
  }
  if(alive===0) nextWave();
}

/* Chaser: charge straight in with weaving and random lunges/hesitation. */
function updateChaser(e, ex, ey, d, dt){
  if(e.kind!=='boss' && Math.random() < dt*0.5) e.burst = 0.3 + Math.random()*1.6;
  if(d>0.001){
    const ux=ex/d, uy=ey/d;
    const px=-uy, py=ux;
    const lat=Math.sin(e.t*e.wobSpd+e.wob)*e.wobAmp + e.drift;
    let vx=ux+px*lat, vy=uy+py*lat;
    const vl=Math.hypot(vx,vy)||1; vx/=vl; vy/=vl;
    const mv=e.spd*e.burst*dt;
    const nx2=e.x+vx*mv, ny2=e.y+vy*mv;
    if(!blocked(nx2,e.y) && cellOpen(nx2,e.y)) e.x=nx2;
    if(!blocked(e.x,ny2) && cellOpen(e.x,ny2)) e.y=ny2;
  }
}

/* Shooter: keep a preferred distance (back off when close, close in when far,
   strafe/hold in between) and fire at the player on a clear line of sight. */
function updateShooter(e, ex, ey, d, dt){
  let ux = d>0.001 ? ex/d : 0, uy = d>0.001 ? ey/d : 0;
  if(d < e.minR2){                       // too close -> retreat
    ux=-ux; uy=-uy;
  } else if(d <= e.maxR2){              // in band -> strafe laterally
    const px=-uy, py=ux;
    const lat=Math.sin(e.t*e.wobSpd+e.wob)*e.wobAmp + e.drift;
    ux=px*lat; uy=py*lat;
  }
  // d > maxR2 -> advance toward player (ux,uy already point at player)
  const vl=Math.hypot(ux,uy);
  if(vl>0.001){
    const mvx=ux/vl*e.spd*dt, mvy=uy/vl*e.spd*dt;
    const nx2=e.x+mvx, ny2=e.y+mvy;
    if(!blocked(nx2,e.y) && cellOpen(nx2,e.y)) e.x=nx2;
    if(!blocked(e.x,ny2) && cellOpen(e.x,ny2)) e.y=ny2;
  }

  if(e.fireCd>0) e.fireCd-=dt;
  if(e.fireCd<=0 && d>1.3 && d<e.maxR2*1.1 && d>0.001){
    const ax=ex/d, ay=ey/d;
    const wall=castWall(e.x,e.y,ax,ay,d);
    const clear = (typeof wall==='number') || wall.d>=d*0.96;
    if(clear){
      const ang=Math.atan2(ay,ax)+(Math.random()-0.5)*e.spread;
      ebullets.push({ x:e.x+Math.cos(ang)*0.5, y:e.y+Math.sin(ang)*0.5,
                      vx:Math.cos(ang)*e.bulletSpd, vy:Math.sin(ang)*e.bulletSpd,
                      h:e.h, dmg:e.bulletDmg, life:e.bulletLife });
      e.fireCd=e.fireRate; SFX.enemyFire();
    } else {
      e.fireCd=0.35; // blocked -> keep moving, retry shortly
    }
  }
}

/* Enemy bullets: fly, die on walls, and damage the player on hit. */
function stepEbullets(dt){
  for(const b of ebullets){
    if(b.dead) continue;
    b.life-=dt;
    const nx=b.x+b.vx*dt, ny=b.y+b.vy*dt;
    if(blocked(nx,b.y)||blocked(b.x,ny)){ b.dead=true; continue; }
    b.x=nx; b.y=ny;
    if(barrelHit(b.x,b.y)){ b.dead=true; continue; }
    if(Math.hypot(b.x-P.x,b.y-P.y)<0.5){ b.dead=true; damagePlayer(b.dmg); }
    if(b.life<=0) b.dead=true;
  }
  if(ebullets.some(b=>b.dead)) ebullets=ebullets.filter(b=>!b.dead);
}
let mouseDown=false;
function nextWave(){
  wave++; P.score+=50; P.hp=Math.min(P.maxhp,P.hp+15);
  if(wave%5===0){
    // New arena every 5 waves: the whole map (walls + pits) is regenerated.
    generateMap();
    // Make sure the player isn't left standing on a new wall or pit:
    // keep their spot if it's still open, otherwise nudge to a nearby open cell.
    if(!cellOpen(P.x,P.y) || M[P.y|0][P.x|0]!==0){
      let placed=false;
      for(let r=1;r<12&&!placed;r++)
        for(let dy=-r;dy<=r&&!placed;dy++)
          for(let dx=-r;dx<=r&&!placed;dx++){
            const x=12+dx, y=6+dy;
            if(x>0&&y>0&&x<MW-1&&y<MH-1&&M[y|0][x|0]===0){ P.x=x+0.5; P.y=y+0.5; placed=true; }
          }
      if(!placed){ const s=randomOpen(0); if(s){ P.x=s.x; P.y=s.y; } }
    }
    P.h=0;
    projectiles=[]; ebullets=[];   // drop in-flight shots that now fly into new walls
    spawnBarrels();                // fresh barrels on the new layout
  }
  spawnWave(); toast('WAVE '+wave); SFX.wave();
}
