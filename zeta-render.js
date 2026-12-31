/* ZETA SHOOTER — render — wall/billboard drawing, guns, HUD, game loop, final init.
   Part of the split project3 game (see project3.html).
   Load order: core → actions → input → touch → render. */
"use strict";

/* ============================== RENDER ============================== */
const spr=n=>(typeof spriteFor==='function')?spriteFor(n):null;   // PNG sprite lookup (procedural fallback when null)
let horizon=(H/2)|0;            // shared horizon line; updated each frame by render()
let nowT=0;                    // seconds clock for idle animation (set in frame())
let camDt=0.016;               // last frame delta (for camera smoothing)

/* Smoothed camera state — improved panning: yaw/pitch ease toward the raw
   input values instead of snapping, plus walk head-bob. */
let camA=Math.PI/2, camPitch=0;
let bobPhase=0, bobY=0, lastPX=null, lastPY=null;

function angleLerp(a,b,f){
  let d=((b-a)%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI;
  return a+d*f;
}

function render(){
  ctx.imageSmoothingEnabled=false;

  // --- camera smoothing (frame-rate independent) ---
  const kf=1-Math.exp(-camDt*22);       // yaw/pitch ease
  if(state==='menu'){ camA=P.a; camPitch=0; bobY=0; lastPX=P.x; lastPY=P.y; }
  else{
    camA=angleLerp(camA,P.a,kf);
    camPitch+=(P.pitch-camPitch)*kf;
    // head-bob: accumulate phase while the player actually moves
    if(lastPX!==null){
      const moved=Math.hypot(P.x-lastPX,P.y-lastPY);
      bobPhase+=moved*4.5;      // bob frequency: 7.5 -> 4.5 rad/unit (~40% slower period)
      const amp=Math.min(1,moved/(camDt*4||1));     // 0..1 walk intensity
      bobY=Math.sin(bobPhase)*amp*(H*0.010);        // amplitude trimmed slightly (was H*0.012)
    }
    lastPX=P.x; lastPY=P.y;
  }

  const dirX=Math.cos(camA), dirY=Math.sin(camA);
  const planeX=-dirY*FOV, planeY=dirX*FOV;

  horizon=Math.max(0,Math.min(H,((H/2)+camPitch+bobY)|0));
  if(horizon<=1){ ctx.fillStyle='#3a464a'; ctx.fillRect(0,0,W,H); }
  else if(horizon>=H-1){ ctx.fillStyle='#1a3444'; ctx.fillRect(0,0,W,H); }
  else{
    const sky=ctx.createLinearGradient(0,0,0,horizon);
    sky.addColorStop(0,'#1a3444'); sky.addColorStop(1,'#5f7f7c');
    ctx.fillStyle=sky; ctx.fillRect(0,0,W,horizon);
    const flr=ctx.createLinearGradient(0,horizon,0,H);
    flr.addColorStop(0,'#3a464a'); flr.addColorStop(1,'#161c1f');
    ctx.fillStyle=flr; ctx.fillRect(0,horizon,W,H-horizon);
  }

  const invDet=1/(planeX*dirY-dirX*planeY);

  for(let x=0;x<W;x++){
    const camX=2*x/W-1;
    const rdx=dirX+planeX*camX, rdy=dirY+planeY*camX;

    /* ---- floor pass: pits rendered as recessed holes (kind 3);
       everything else stays on the base gradient. ----
       Run-length filled so we only issue one fillRect per contiguous run. */
    if(horizon<H-1){
      let runKind=-1, runY=horizon+1;
      const flush=(kind,y0,y1)=>{
        const h=y1-y0; if(h<=0) return;
        if(kind===3){                                   // pit: recessed hole
          ctx.fillStyle='rgba(4,3,2,0.93)';
          ctx.fillRect(x,y0,1,h);
          if(h>3){ ctx.fillStyle='rgba(40,26,14,0.5)'; ctx.fillRect(x,y0,1,2); }
        }
      };
      for(let y=horizon+1;y<=H;y++){
        let kind=0;
        if(y<H){
          const rd=(0.5*H)/(y-horizon);
          const fx=(P.x+rd*rdx)|0, fy=(P.y+rd*rdy)|0;
          if(fx>=0&&fy>=0&&fx<MW&&fy<MH){
            if(M[fy][fx]===9) kind=3;
          }
        }
        if(kind!==runKind){ flush(runKind,runY,y); runKind=kind; runY=y; }
      }
      flush(runKind,runY,H);
    }

    /* ---- wall pass ---- */
    const w=castWall(P.x,P.y,rdx,rdy,1e6);
    const d=(typeof w==='number')?1e6:w.d;
    zbuf[x]=d;
    if(d>1e5) continue;
    const lineH=(H/d)|0;
    const top=(horizon-lineH/2)|0;
    const wc=wallBase(w.k); let r=wc[0],g=wc[1],b=wc[2];
    if(w.side){ r*=0.72; g*=0.72; b*=0.72; }
    const sh=1/Math.sqrt(1+d*0.9);
    r=r*sh+(d>30?40:0); g=g*sh+(d>30?52:0); b=b*sh+(d>30?54:0);
    {
      const wimg=spr('wall_'+w.k);
      if(wimg){
        let wallX=(w.side===0)?(P.y+d*rdy):(P.x+d*rdx);
        wallX-=Math.floor(wallX);
        const sxi=(Math.floor(wallX*wimg.width))%wimg.width;
        ctx.drawImage(wimg, sxi, 0, 1, wimg.height, x, top, 1, lineH);
      } else {
        ctx.fillStyle='rgb('+(r|0)+','+(g|0)+','+(b|0)+')';
        ctx.fillRect(x,top,1,lineH);
      }
    }
  }

  /* ---- billboards: gather, project, sort back-to-front, draw ---- */
  let items=[];
  for(const e of enemies) if(e.alive) items.push({x:e.x,y:e.y,kind:'enemy',ref:e,h:0});
  for(const p of pickups) items.push({x:p.x,y:p.y,kind:'pickup',ref:p,h:0});
  for(const b of barrels) if(!b.dead) items.push({x:b.x,y:b.y,kind:'barrel',ref:b,h:0});
  for(const p of projectiles) items.push({x:p.x,y:p.y,z:p.z,kind:'proj',ref:p,h:(p.h||0)});
  for(const b of ebullets) items.push({x:b.x,y:b.y,z:0.4,kind:'ebullet',ref:b,h:(b.h||0)});
  for(const x of explosions) items.push({x:x.x,y:x.y,z:x.z,kind:'boom',ref:x,h:0});
  for(const it of items){
    const relX=it.x-P.x, relY=it.y-P.y;
    it.tx=invDet*(dirY*relX-dirX*relY);
    it.ty=invDet*(-planeY*relX+planeX*relY);
  }
  items=items.filter(it=>it.ty>0.1).sort((a,b)=>b.ty-a.ty);
  for(const it of items) drawBillboard(it,invDet);

  drawTracers(dirX,dirY,planeX,planeY,invDet);
  drawGun();
  const cimg=spr('ui_crosshair');
  if(cimg && state==='playing'){ const s=24; ctx.drawImage(cimg, ((W/2-s/2)|0), ((H/2-s/2)|0), s, s); }
}

function drawBillboard(it,invDet){
  const dirX=Math.cos(camA), dirY=Math.sin(camA);
  const planeX=-dirY*FOV, planeY=dirX*FOV;
  const sx=(W/2)*(1+it.tx/it.ty);
  const sh=Math.min(H*3,(H/it.ty)|0);   // pixels per world unit at this depth
  it._sx=sx; it._sh=sh;
  // base line (floor under the object) and top, elevation-aware
  it._base=horizon+(0.5-(it.h||0))*sh;
  if(it.kind==='enemy') return drawEnemy(it,sx,sh);
  if(it.kind==='pickup') return drawPickup(it,sx,sh);
  if(it.kind==='barrel') return drawBarrel(it,sx,sh);
  if(it.kind==='proj') return drawProj(it,sx,sh);
  if(it.kind==='ebullet') return drawEBullet(it,sx,sh);
  if(it.kind==='boom') return drawBoom(it,sx,sh);
}

function occluded(sx,ty){ const xi=Math.min(W-1,Math.max(0,sx|0)); return ty>=zbuf[xi]; }

function drawEnemy(it,sx,sh){
  const e=it.ref, ty=it.ty;
  if(occluded(sx,ty)) return;
  const boss=e.kind==='boss';
  const sprName='enemy_'+e.kind;
  const img=spr(sprName);
  const base=it._base;
  const hu=boss?1.5:0.95;                       // body height in world units
  const bw=(boss?1.1:0.62)*sh;
  const bh=hu*sh;
  const bob=Math.sin((nowT*(e.wobSpd||1.6))+(e.wob||0))*sh*0.03;
  const top=base-bh+bob;
  const x0=sx-bw/2, x1=sx+bw/2;
  const l=Math.max(0,x0|0), r=Math.min(W,x1|0);
  if(img){
    // sprite column-blit with z-test per pixel column
    for(let x=l;x<r;x++){
      if(ty>=zbuf[x]) continue;
      const u=((x-x0)/bw*img.width)|0;
      if(u<0||u>=img.width) continue;
      ctx.drawImage(img,u,0,1,img.height,x,top|0,1,bh|0);
    }
    return;
  }
  // procedural fallback
  const cols={chaser:[196,64,52],shooter:[92,120,196],boss:[150,52,140]};
  const c=cols[e.kind]||cols.chaser;
  const hurt=e.hp<e.maxhp?0.65+0.35*(e.hp/e.maxhp):1;
  ctx.fillStyle='rgb('+(c[0]*hurt|0)+','+(c[1]*hurt|0)+','+(c[2]*hurt|0)+')';
  ctx.fillRect(l,top|0,r-l,bh|0);
  // darker core stripe + eyes for readability at low res
  ctx.fillStyle='rgba(0,0,0,0.30)';
  ctx.fillRect(l,top|0,Math.max(1,(r-l)*0.18|0),bh|0);
  ctx.fillRect(Math.max(l,(r-Math.max(1,(r-l)*0.18|0))|0),top|0,Math.max(1,(r-l)*0.18|0),bh|0);
  const eyeY=(top+bh*0.22)|0;
  ctx.fillStyle='#ffe9b0';
  const ew=Math.max(1,bw*0.09|0);
  ctx.fillRect((sx-bw*0.16)|0,eyeY,ew,ew);
  ctx.fillRect((sx+bw*0.16-ew)|0,eyeY,ew,ew);
  // health pip above wounded bosses
  if(boss && e.hp<e.maxhp){
    const pw=Math.max(4,bw*0.8);
    ctx.fillStyle='rgba(0,0,0,0.55)';
    ctx.fillRect((sx-pw/2)|0,(top-4)|0,pw,2);
    ctx.fillStyle='#8aff9c';
    ctx.fillRect((sx-pw/2)|0,(top-4)|0,(pw*e.hp/e.maxhp)|0,2);
  }
}

const PICKUP_COL={pistol:[170,185,205],rifle:[120,200,235],launcher:[138,255,156],shotgun:[235,190,110],med:[255,110,110],gren:[200,220,120],ammo:[190,190,200],sword:[220,220,240]};
function drawPickup(it,sx,sh){
  const p=it.ref, ty=it.ty;
  if(occluded(sx,ty)) return;
  const col=PICKUP_COL[p.type]||[180,180,190];
  const bw=Math.max(3,0.5*sh), bh=bw;
  const float=Math.sin(nowT*2.4+p.x*3+p.y)*sh*0.05;    // idle hover bob
  const base=it._base;
  const by=base-bh*1.15+float, bx=sx-bw/2;
  const l=Math.max(0,bx|0), r=Math.min(W,(bx+bw)|0);
  if(r<=l) return;
  // ground shadow
  ctx.fillStyle='rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(sx,base,Math.max(1,bw*0.4),Math.max(1,bh*0.12),0,0,7); ctx.fill();
  ctx.fillStyle='rgb('+col[0]+','+col[1]+','+col[2]+')';
  ctx.fillRect(l,by|0,r-l,bh|0);
  // inner plate + letter
  const ix=bx+bw*0.22, iw=bw*0.56, iy=by+bh*0.22, ih=bh*0.56;
  if(sx>=0&&sx<W&&ty<zbuf[Math.min(W-1,Math.max(0,sx|0))]){
    ctx.fillStyle='rgba(6,16,22,.72)';
    ctx.fillRect(ix|0,iy|0,iw|0,ih|0);
    const letter=p.type==='pistol'?'P':p.type==='rifle'?'R':p.type==='launcher'?'L':p.type==='shotgun'?'S':p.type==='med'?'+':p.type==='gren'?'G':p.type==='sword'?'!':'A';
    const fs=Math.max(6,(bh*0.5)|0);
    ctx.fillStyle='rgb('+col[0]+','+col[1]+','+col[2]+')';
    ctx.font='bold '+fs+'px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(letter,sx,by+bh*0.5);
    ctx.textAlign='start'; ctx.textBaseline='alphabetic';
  }
  // Pickup prompt: a weapon crate in reach shows "Press <key> to pick up <name>"
  // NOTE: freshly spawned crates have no dropCd property, so use !(dropCd>0) — "undefined<=0" is false.
  if(WEAPONS[p.type] && state==='playing' && !(p.dropCd>0)){
    const ddx=p.x-P.x, ddy=p.y-P.y;
    if(ddx*ddx+ddy*ddy<=0.85*0.85){
      const fs=Math.max(11,Math.min(16,(bh*0.45)|0));
      const label='Press '+keyName(binds.swap)+' to pick up '+WEAPONS[p.type].name;
      ctx.font='bold '+fs+'px monospace'; ctx.textAlign='center';
      const py=by-fs*1.1, tw=ctx.measureText(label).width;
      ctx.fillStyle='rgba(4,12,18,.78)'; ctx.fillRect(sx-tw/2-6, py-fs, tw+12, fs*1.7);
      ctx.fillStyle='#ffd27a'; ctx.textBaseline='middle';
      ctx.fillText(label, sx, py-fs*0.15);
      ctx.textAlign='start'; ctx.textBaseline='alphabetic';
    }
  }
}

function drawBarrel(it,sx,sh){
  const b=it.ref, ty=it.ty;
  if(occluded(sx,ty)) return;
  const bw=Math.max(3,0.55*sh), bh=Math.max(4,0.8*sh);
  const base=it._base, top=base-bh, bx=sx-bw/2;
  const l=Math.max(0,bx|0), r=Math.min(W,(bx+bw)|0);
  if(r<=l) return;
  ctx.fillStyle='rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(sx,base,Math.max(1,bw*0.45),Math.max(1,bh*0.1),0,0,7); ctx.fill();
  ctx.fillStyle='#a8452e'; ctx.fillRect(l,top|0,r-l,bh|0);
  ctx.fillStyle='#c9573a'; ctx.fillRect(l,(top+bh*0.18)|0,r-l,Math.max(1,bh*0.14|0));
  ctx.fillStyle='#7d3220'; ctx.fillRect(l,(top+bh*0.7)|0,r-l,Math.max(1,bh*0.14|0));
  ctx.fillStyle='rgba(255,220,120,0.85)';
  ctx.fillRect((sx-Math.max(1,bw*0.1))|0,(top+bh*0.38)|0,Math.max(1,bw*0.2)|0,Math.max(1,bh*0.2)|0);
}

function drawProj(it,sx,sh){
  const p=it.ref, ty=it.ty;
  const xi=Math.min(W-1,Math.max(0,sx|0));
  if(ty>=zbuf[xi]) return;
  const size=Math.max(2,sh*0.1);
  const base=it._base;
  const cy=base-(p.z||0.3)*sh;
  const cx=Math.round(sx);
  if(cx<0||cx>=W) return;
  ctx.fillStyle='rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx,base,size*0.5,size*0.2,0,0,7); ctx.fill();
  ctx.fillStyle='#2b3034'; ctx.beginPath(); ctx.arc(cx,cy,size,0,7); ctx.fill();
  ctx.fillStyle=p.fromLauncher?'#8aff9c':'#ffd27a'; ctx.beginPath(); ctx.arc(cx-size*0.3,cy-size*0.3,size*0.4,0,7); ctx.fill();
}

function drawEBullet(it,sx,sh){
  const b=it.ref, ty=it.ty;
  const xi=Math.min(W-1,Math.max(0,Math.round(sx)));
  if(ty>=zbuf[xi]) return;
  const size=Math.max(2,sh*0.09);
  const base=it._base;
  const cy=base-(b.z||0.4)*sh;
  const cx=Math.round(sx); if(cx<0||cx>=W) return;
  ctx.fillStyle='rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx,base,size*0.5,size*0.2,0,0,7); ctx.fill();
  ctx.fillStyle='#ff5b45'; ctx.beginPath(); ctx.arc(cx,cy,size,0,7); ctx.fill();
  ctx.fillStyle='#ffd8a0'; ctx.beginPath(); ctx.arc(cx-size*0.3,cy-size*0.3,size*0.45,0,7); ctx.fill();
}

function drawBoom(it,sx,sh){
  const x=it.ref, ty=it.ty;
  const xi=Math.min(W-1,Math.max(0,sx|0));
  if(ty>=zbuf[xi]) return;
  const prog=1-x.t/x.dur;
  const cx=Math.round(sx); if(cx<0||cx>=W) return;
  const rad=sh*(0.2+prog*0.7);
  const base=it._base;
  const cy=base-0.25*sh;
  ctx.globalAlpha=Math.max(0,x.t/x.dur);
  const grd=ctx.createRadialGradient(cx,cy,1,cx,cy,rad);
  grd.addColorStop(0,'rgba(255,240,190,.95)');
  grd.addColorStop(0.4,'rgba(255,150,50,.8)');
  grd.addColorStop(1,'rgba(255,80,20,0)');
  ctx.fillStyle=grd; ctx.beginPath(); ctx.arc(cx,cy,rad,0,7); ctx.fill();
  ctx.globalAlpha=1;
}

/* Ground tracer streaks: project both endpoints and draw a fading line. */
function drawTracers(dirX,dirY,planeX,planeY,invDet){
  if(!tracers.length) return;
  ctx.save();
  ctx.lineWidth=Math.max(1,W/300);
  for(const t of tracers){
    const a=t.t/0.15;
    const pts=[];
    for(const [wx,wy] of [[t.x1,t.y1],[t.x2,t.y2]]){
      const relX=wx-P.x, relY=wy-P.y;
      const tx=invDet*(dirY*relX-dirX*relY);
      const ty=invDet*(-planeY*relX+planeX*relY);
      if(ty<=0.1){ pts.push(null); continue; }
      const sx=(W/2)*(1+tx/ty);
      const sy=horizon+(0.5-0.05)*(H/ty);   // just above the floor line
      pts.push([sx,sy]);
    }
    if(pts[0]&&pts[1]){
      ctx.strokeStyle='rgba(255,236,170,'+(0.7*a)+')';
      ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]); ctx.lineTo(pts[1][0],pts[1][1]); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGun(){
  const rec=P.recoil;
  const cx=W/2;
  const launcher=P.flashW==='launcher';
  // View-model screen box — original gun sizing: the gun occupies ~6% of screen
  // width and ~32% of height (launcher a bit larger). Sprites are scaled by their
  // visible content and anchored to the bottom of this box, so they sit at the
  // bottom of the screen like a held weapon instead of floating mid-screen.
  const gw=Math.max(6,W*0.06*(launcher?1.5:1)), gh=Math.max(10,H*0.32*(launcher?1.15:1));
  const sway=Math.sin(bobPhase)* (H*0.008);
  const baseX=cx-gw/2;
  const gx=baseX + (Math.random()*2-1)*rec*1.5 + sway;
  const gy=H-gh + rec*10 + Math.abs(Math.sin(bobPhase))*H*0.01;
  const wimg=spr('weapon_'+P.weapon);
  if(wimg && wimg.width>0 && wimg.height>0){
    // custom view-model sprite (sprites/weapon_<weapon>.png) — scale the
    // sprite's non-transparent content region (not its empty transparent
    // padding) to match the gun box HEIGHT, the same way the procedural
    // guns do, so every weapon reads at the same size on screen. Fitting to
    // min(gw/sw, gh/sh) instead let a wide/short sprite get clamped by the
    // narrow box width and render tiny. Anchored to the bottom of the box.
    const bx=spriteBox('weapon_'+P.weapon);
    const sx0=bx?bx[0]:0, sy0=bx?bx[1]:0, sw=bx?bx[2]:wimg.width, sh=bx?bx[3]:wimg.height;
    const scale=gh/sh;
    const dw=sw*scale, dh=sh*scale;
    ctx.drawImage(wimg, sx0, sy0, sw, sh, gx+(gw-dw)/2, gy+gh-dh, dw, dh);
  } else if(P.weapon==='launcher'){
    ctx.fillStyle='#3a4147'; ctx.fillRect(gx-2,gy+gh*0.4,gw+4,gh*0.6);
    ctx.fillStyle='#242a2e'; ctx.fillRect(gx+gw*0.28,gy+gh*0.12,gw*0.44,gh*0.9);
    ctx.fillStyle='#8aff9c'; ctx.fillRect(gx+gw*0.2,gy+gh*0.5,gw*0.6,3);
  } else if(P.weapon==='rifle'){
    ctx.fillStyle='#2a2f33'; ctx.fillRect(gx+gw*0.4,gy,gw*0.28,gh);
    ctx.fillStyle='#3a4147'; ctx.fillRect(gx,gy+gh*0.5,gw,gh*0.5);
    ctx.fillStyle='#5fe8ff'; ctx.fillRect(gx+gw*0.1,gy+gh*0.62,gw*0.8,2);
  } else if(P.weapon==='sword'){
    // blade held at the side, swings on melee
    const k=P.meleeSwing>0?1-P.meleeSwing/0.3:0;
    ctx.save();
    ctx.translate(cx+gw*1.4,H);
    ctx.rotate(-0.5+k*1.1);
    ctx.fillStyle='#3a4147'; ctx.fillRect(-gw*0.16,-gh*0.2,gw*0.32,gh*0.35);
    ctx.fillStyle='#dfe6ee'; ctx.fillRect(-gw*0.09,-gh*1.15,gw*0.18,gh*1.0);
    ctx.fillStyle='#9fb4c8'; ctx.fillRect(-gw*0.02,-gh*1.1,gw*0.04,gh*0.95);
    ctx.restore();
  } else {
    ctx.fillStyle='#2a2f33'; ctx.fillRect(gx+gw*0.34,gy+gh*0.1,gw*0.32,gh*0.9);
    ctx.fillStyle='#3a4147'; ctx.fillRect(gx+gw*0.18,gy+gh*0.55,gw*0.64,gh*0.45);
    ctx.fillStyle='#5fe8ff'; ctx.fillRect(gx+gw*0.2,gy+gh*0.62,gw*0.6,2);
  }
  // melee swing arc (non-sword weapons)
  if(P.meleeSwing>0 && P.weapon!=='sword'){
    const k=P.meleeSwing/0.22;
    ctx.strokeStyle='rgba(220,240,255,'+(k*0.9)+')'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(cx,H-4,gh*0.7,-Math.PI/2+0.6,-Math.PI/2+0.6+k*1.4); ctx.stroke();
    ctx.lineWidth=1;
  }
  if(P.flash>0){
    ctx.fillStyle='rgba(255,220,120,0.9)';
    const fx=gx+gw*0.5, fy=gy-2;
    ctx.beginPath(); ctx.moveTo(fx-8,fy+10); ctx.lineTo(fx,fy-14); ctx.lineTo(fx+8,fy+10); ctx.closePath(); ctx.fill();
  }
}

/* ============================== HUD ============================== */
function updateHUD(){
  const hp=Math.max(0,Math.round(P.hp));
  hpnum.textContent=hp;
  hpfill.style.width=(hp/P.maxhp*100)+'%';
  hpfill.classList.toggle('warn', hp<=35);
  const w=WEAPONS[P.weapon];
  const reloading = P.reload>0 && P.weapon===P.reloadW;
  if(w.melee){
    ammoEl.textContent='\u221e'; ammoMaxEl.textContent='';
    ammoEl.classList.remove('out'); ammoMaxEl.classList.remove('out');
  } else {
    const res=resOf(P.weapon), out=res<=0, empty=out && (P.mags[P.weapon]||0)<=0;
    ammoEl.textContent = reloading ? '--' : (empty ? 'EMPTY' : P.mags[P.weapon]);
    ammoMaxEl.textContent = (reloading||empty) ? '' : '/ '+res;
    ammoEl.classList.toggle('out', out); ammoMaxEl.classList.toggle('out', out);
  }
  reloadEl.textContent = reloading?'RELOADING':'';
  weaponEl.textContent=w.name;
  waveEl.textContent='WAVE '+wave;
  scoreEl.textContent='SCORE '+P.score;
  grenEl.textContent='GRENADES ×'+P.grenades;
  let slots='';
  /* Mobile HUD (touch device or narrow viewport): compact loadout — active-weapon
     chip (short id + slot number) plus a strip of small slot-number chips.
     Desktop keeps the full named list. Both modes render exactly MAX_SLOTS slots
     from the live loadout (P.ownedOrder); unfilled slots render dimmed. */
  const compact = (typeof touchEnabled==='function' && touchEnabled()) || innerWidth<=640;
  weaponsEl.classList.toggle('compact', compact);
  if(compact){
    const ai=P.ownedOrder.indexOf(P.weapon);
    slots='<span class="wcur">'+(w.short||w.name)+'<i>'+(ai>=0?ai+1:'')+'</i></span>';
    for(let i=0;i<MAX_SLOTS;i++){
      const id=P.ownedOrder[i];
      const cls='wslot'+(id?' owned':'')+(id===P.weapon?' active':'');
      slots+='<span class="'+cls+'">'+(i+1)+'</span>';
    }
  } else {
    for(let i=0;i<MAX_SLOTS;i++){
      const id=P.ownedOrder[i];
      if(id){
        slots+='<span class="wslot owned'+(id===P.weapon?' active':'')+'">['+(i+1)+'] '+WEAPONS[id].name+'</span>';
      } else {
        slots+='<span class="wslot">['+(i+1)+'] EMPTY</span>';
      }
    }
  }
  if(weaponsEl._last!==slots){ weaponsEl.innerHTML=slots; weaponsEl._last=slots; }
  cross.style.opacity = state==='playing' ? 1 : 0;
}

/* ============================== LOOP ============================== */
function frame(){
  requestAnimationFrame(frame);
  const now=performance.now()/1000; let dt=now-lastT; lastT=now;
  if(dt>0.05) dt=0.05; if(dt<=0) dt=0.016;
  nowT=now; camDt=dt;
  if(state==='playing') update(dt);
  else if(state==='menu'){ menuT+=dt; P.a=menuT*0.15; }
  render();
  updateHUD();
}

// reflect binds in the HUD control hints
function refreshControlHints(){
  const set=(id,code)=>{ const el=$(id); if(el) el.textContent=keyName(code); };
  set('cMove','W A S D'); set('cSprint',binds.sprint); set('cFire','Click / Space');
  set('cReload',binds.reload); set('cMelee',binds.melee); set('cGren',binds.grenade);
  set('cWeap','1 2 3'); set('cTrade',binds.swap); set('cPause',binds.pause);
}

/* ============================== BOOT ============================== */
reset();
setState('menu');
refreshControlHints();
$('tAuto').onclick=()=>{ touchMode='auto'; saveTouchMode(); applyTouch(); };
$('tOn').onclick=()=>{ touchMode='on'; saveTouchMode(); applyTouch(); };
$('tOff').onclick=()=>{ touchMode='off'; saveTouchMode(); applyTouch(); };
setupTouch();
applyTouch();
$('load').classList.add('hidden');
requestAnimationFrame(frame);