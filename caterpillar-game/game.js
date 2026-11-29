const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let W, H;
function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }
resize();
window.addEventListener('resize', resize);

// ===== IMAGES =====
const dogImg = new Image();
dogImg.src = 'images/dog.png';

// ===== BG =====
// 背景画像（縦長 1024×1536）。横幅に合わせて下にそろえる（左右の遊具が切れないように）。
// 縦長のスマホで上が空くときは、画像のいちばん上の行（空の色）を伸ばして埋める。
// 横長の画面では、はみ出た上の空を切る。
const bgImg = new Image();
bgImg.src = 'images/bg-park.webp';
function drawBackground() {
  if(bgImg.complete&&bgImg.naturalWidth>0){
    const iw=bgImg.naturalWidth,ih=bgImg.naturalHeight;
    const dh=ih*W/iw,top=H-dh;
    if(top>0) ctx.drawImage(bgImg,0,0,iw,1,0,0,W,top+1);
    ctx.drawImage(bgImg,0,top,W,dh);
  } else {
    ctx.fillStyle='#A8DBF7';
    ctx.fillRect(0,0,W,H);
  }
}
bgImg.onload=()=>{ if(!gameRunning) drawBackground(); };

// ===== STAR =====
function drawStar(cx,cy,r,a){
  ctx.save(); ctx.translate(cx,cy); ctx.rotate(a);
  // Glow
  ctx.shadowColor='rgba(255,215,0,0.8)'; ctx.shadowBlur=15;
  ctx.beginPath();
  for(let i=0;i<10;i++){
    const ri=i%2===0?r:r*0.42;
    const angle=(i/10)*Math.PI*2-Math.PI/2;
    if(i===0) ctx.moveTo(Math.cos(angle)*ri,Math.sin(angle)*ri);
    else ctx.lineTo(Math.cos(angle)*ri,Math.sin(angle)*ri);
  }
  ctx.closePath();
  ctx.fillStyle='#FFD700'; ctx.fill();
  ctx.strokeStyle='#FFA000'; ctx.lineWidth=2; ctx.stroke();
  ctx.restore();
}

// ===== CATERPILLAR =====
const COLORS=['#FF3B30','#FF9500','#FFCC00','#34C759','#30B0C7','#5856D6','#FF2D55','#FF6B35'];
const SEG_R=26;

class Caterpillar {
  constructor(){this.reset();}
  reset(){
    const side=Math.floor(Math.random()*4);
    if(side===0){this.x=Math.random()*W;this.y=-SEG_R*3;}
    else if(side===1){this.x=W+SEG_R*3;this.y=Math.random()*H;}
    else if(side===2){this.x=Math.random()*W;this.y=H+SEG_R*3;}
    else{this.x=-SEG_R*3;this.y=Math.random()*H;}
    this.segs=[];
    for(let i=0;i<9;i++) this.segs.push({x:this.x-i*SEG_R*1.5,y:this.y});
    this.speed=1.8;
    this.co=Math.floor(Math.random()*COLORS.length);
  }
  update(px,py){
    const h=this.segs[0];
    const dx=px-h.x,dy=py-h.y,d=Math.sqrt(dx*dx+dy*dy);
    if(d>1){h.x+=dx/d*this.speed;h.y+=dy/d*this.speed;}
    for(let i=1;i<this.segs.length;i++){
      const p=this.segs[i-1],c=this.segs[i];
      const ddx=c.x-p.x,ddy=c.y-p.y,dd=Math.sqrt(ddx*ddx+ddy*ddy);
      if(dd>SEG_R*1.5){c.x=p.x+ddx/dd*SEG_R*1.5;c.y=p.y+ddy/dd*SEG_R*1.5;}
    }
  }
  draw(ctx){
    // Shadow under caterpillar
    for(let i=this.segs.length-1;i>=0;i--){
      const s=this.segs[i];
      ctx.save();
      ctx.shadowColor='rgba(0,0,0,0.25)'; ctx.shadowBlur=8; ctx.shadowOffsetY=4;
      ctx.beginPath();ctx.arc(s.x,s.y,SEG_R-(i===0?0:3),0,Math.PI*2);
      ctx.fillStyle=COLORS[(i+this.co)%COLORS.length];
      ctx.fill();
      // Segment shine
      ctx.shadowColor='transparent';
      ctx.fillStyle='rgba(255,255,255,0.25)';
      ctx.beginPath();ctx.ellipse(s.x-4,s.y-5,SEG_R*0.35,SEG_R*0.25,-0.4,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
    // Head
    const h=this.segs[0];
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,0.3)'; ctx.shadowBlur=10; ctx.shadowOffsetY=4;
    ctx.beginPath();ctx.arc(h.x,h.y,SEG_R,0,Math.PI*2);
    ctx.fillStyle=COLORS[this.co%COLORS.length]; ctx.fill();
    ctx.restore();
    // Eyes white
    ctx.fillStyle='white';
    ctx.beginPath();ctx.arc(h.x-10,h.y-7,10,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(h.x+10,h.y-7,10,0,Math.PI*2);ctx.fill();
    // Eyes pupil
    ctx.fillStyle='#111';
    ctx.beginPath();ctx.arc(h.x-9,h.y-8,5,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(h.x+11,h.y-8,5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='white';
    ctx.beginPath();ctx.arc(h.x-7,h.y-10,2,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(h.x+13,h.y-10,2,0,Math.PI*2);ctx.fill();
    // Mouth
    ctx.fillStyle='#5a1a0a';
    ctx.beginPath();ctx.roundRect(h.x-12,h.y+7,24,9,5);ctx.fill();
    ctx.fillStyle='#FF69B4';
    ctx.beginPath();ctx.ellipse(h.x,h.y+9,7,4,0,0,Math.PI);ctx.fill();
    // Cheeks
    ctx.fillStyle='rgba(255,150,100,0.4)';
    ctx.beginPath();ctx.ellipse(h.x-17,h.y+3,8,5,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(h.x+17,h.y+3,8,5,0,0,Math.PI*2);ctx.fill();
    // Antennae
    const prev=this.segs[1]||{x:h.x-1,y:h.y};
    const ang=Math.atan2(h.y-prev.y,h.x-prev.x);
    for(const[side,col] of [[-1,'#9B59B6'],[1,'#3498DB']]){
      const ax=h.x+Math.cos(ang+side*0.5)*30,ay=h.y+Math.sin(ang+side*0.5)*30;
      ctx.strokeStyle='#5D3A00';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(h.x,h.y-12);ctx.lineTo(ax,ay-16);ctx.stroke();
      ctx.beginPath();ctx.arc(ax,ay-16,7,0,Math.PI*2);
      ctx.fillStyle=col;ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.4)';
      ctx.beginPath();ctx.arc(ax-2,ay-19,3,0,Math.PI*2);ctx.fill();
    }
  }
  hits(px,py,pr){
    const h=this.segs[0],dx=h.x-px,dy=h.y-py;
    return Math.sqrt(dx*dx+dy*dy)<SEG_R+pr-8;
  }
}

// ===== PLAYER =====
// facing：1＝右向き、-1＝左向き（犬の画像は右向き）。tilt：傾き（前のめり・上下の動きの分だけ少し）
const player={x:300,y:300,r:32,vx:0,vy:0,speed:5.2,invincible:0,facing:1,tilt:0,bounce:0,moving:false};
let keys={},joystickDx=0,joystickDy=0;

function drawPlayer(){
  const p=player;
  if(p.invincible>0&&Math.floor(p.invincible/4)%2===0) return;
  const bob=Math.sin(p.bounce)*3;
  ctx.save();
  ctx.translate(p.x,p.y);
  // 影は回さず、いつも足元に
  ctx.fillStyle='rgba(0,0,0,0.18)';
  ctx.beginPath();ctx.ellipse(0,p.r+8,p.r*0.7,p.r*0.2,0,0,Math.PI*2);ctx.fill();
  // 左へ進むときは左右反転し、傾きは少しだけ
  ctx.scale(p.facing,1);
  ctx.rotate(p.tilt);
  // Dog image
  if(dogImg.complete&&dogImg.naturalWidth>0){
    const s=p.r*2.8;
    ctx.drawImage(dogImg,-s/2,-s/2+bob,s,s);
  } else {
    // Fallback circle
    ctx.fillStyle='#E8923A';
    ctx.beginPath();ctx.arc(0,bob,p.r,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

// ===== STARS =====
let stars=[];
function spawnStar(){
  stars.push({x:70+Math.random()*(W-140),y:90+Math.random()*(H-H*0.38),r:16,angle:0,pulse:Math.random()*Math.PI*2});
}
for(let i=0;i<5;i++) spawnStar();

// ===== PARTICLES =====
let particles=[];
// 走っているときの砂けむり（足元のうしろに出て、ふくらみながら消える）
let dust=[];
function spawnDust(){
  const p=player;
  const bx=p.x-p.facing*p.r*0.5, by=p.y+p.r*0.9;
  // 大きさの違う小さな丸を2〜3個まとめて出し、もくもくした形にする
  const n=2+Math.floor(Math.random()*2);
  for(let i=0;i<n;i++){
    dust.push({x:bx+(Math.random()-0.5)*14,y:by+(Math.random()-0.5)*8,
      vx:-p.facing*(0.3+Math.random()*1.2)+(Math.random()-0.5)*0.6,vy:-(0.3+Math.random()*0.7),
      r:3+Math.random()*5,life:16+Math.floor(Math.random()*8),max:24});
  }
}
function drawDust(){
  for(const d of dust){
    const a=d.life/d.max;
    ctx.fillStyle=`rgba(225,205,165,${0.75*a})`;
    ctx.beginPath();ctx.arc(d.x,d.y,d.r,0,Math.PI*2);ctx.fill();
  }
}
function spawnParticles(x,y,color){
  for(let i=0;i<14;i++){
    particles.push({x,y,vx:(Math.random()-0.5)*8,vy:(Math.random()-0.5)*8,r:7+Math.random()*6,color:color||`hsl(${Math.random()*360},80%,60%)`,life:45});
  }
}

// ===== TIMER ITEM =====
// 60コマ＝約1秒
const TIMER_FIRST=600, TIMER_EVERY=900, TIMER_LIFE=480, FREEZE_TIME=300;
let timerItem=null,nextTimerAt=TIMER_FIRST,freeze=0;
function spawnTimer(){
  timerItem={x:70+Math.random()*(W-140),y:110+Math.random()*(H*0.75-160),r:22,life:TIMER_LIFE,pulse:0};
}
function drawTimerItem(it){
  // 消える前の2秒は点滅
  if(it.life<120&&Math.floor(it.life/6)%2===0) return;
  const sc=1+Math.sin(it.pulse)*0.12;
  ctx.save();
  ctx.translate(it.x,it.y);ctx.scale(sc,sc);
  drawClock(it.r);
  ctx.restore();
}
// 目覚まし時計（絵文字を使わず図形で描く）。原点が時計の中心
function drawClock(r){
  ctx.lineCap='round';
  // 足
  ctx.strokeStyle='#8E2B22';ctx.lineWidth=r*0.16;
  ctx.beginPath();ctx.moveTo(-r*0.55,r*0.7);ctx.lineTo(-r*0.8,r*1.0);ctx.stroke();
  ctx.beginPath();ctx.moveTo(r*0.55,r*0.7);ctx.lineTo(r*0.8,r*1.0);ctx.stroke();
  // ベル
  ctx.fillStyle='#F5B700';
  for(const sx of [-1,1]){ctx.beginPath();ctx.arc(sx*r*0.62,-r*0.78,r*0.36,Math.PI,0);ctx.closePath();ctx.fill();}
  // 本体と文字盤
  ctx.fillStyle='#E74C3C';ctx.beginPath();ctx.arc(0,0,r*0.95,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#FFFFFF';ctx.beginPath();ctx.arc(0,0,r*0.72,0,Math.PI*2);ctx.fill();
  // 針
  ctx.strokeStyle='#333';ctx.lineWidth=r*0.12;
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-r*0.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(r*0.36,r*0.12);ctx.stroke();
  ctx.fillStyle='#333';ctx.beginPath();ctx.arc(0,0,r*0.1,0,Math.PI*2);ctx.fill();
}
// ふち取りした文字（空の上でも読めるように）
function outlinedText(text,x,y,size,color){
  ctx.font=`900 ${size}px 'Hiragino Maru Gothic Pro', sans-serif`;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=size*0.28;ctx.strokeStyle='#FFFFFF';ctx.strokeText(text,x,y);
  ctx.fillStyle=color;ctx.fillText(text,x,y);
}
function drawFrozenMark(c){
  // 解ける前の1秒は点滅
  if(freeze<60&&Math.floor(freeze/6)%2===0) return;
  ctx.save();
  ctx.fillStyle='rgba(150,210,255,0.45)';
  for(const s of c.segs){ctx.beginPath();ctx.arc(s.x,s.y,SEG_R,0,Math.PI*2);ctx.fill();}
  const h=c.segs[0];
  const zy=h.y-40+Math.sin(t*0.08)*4;
  outlinedText('Z',h.x+22,zy,22,'#5856D6');
  outlinedText('z',h.x+38,zy-14,16,'#5856D6');
  ctx.restore();
}

// ===== ICONS（絵文字を使わず図形で描く） =====
const STAR_SVG='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>';
const HEART_SVG='<svg class="ico heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.3C5.4 15.6 1.5 12.1 1.5 7.9 1.5 4.9 3.9 2.6 6.8 2.6c1.9 0 3.7 1 5.2 2.8 1.5-1.8 3.3-2.8 5.2-2.8 2.9 0 5.3 2.3 5.3 5.3 0 4.2-3.9 7.7-10.5 13.4z"/></svg>';

// ===== RANK =====
// img：点数ごとの犬の画像（元のPNGは games-main/素材/caterpillar-game/）。読めないときは dog.png を出す
const RANKS=[
  {min:50,level:5,msg:'ぼくって てんさい！',img:'images/result-5.webp',color:'#FF2D55'},
  {min:40,level:4,msg:'めっちゃすごい',img:'images/result-4.webp',color:'#FF9500'},
  {min:30,level:3,msg:'すごい！',img:'images/result-3.webp',color:'#34C759'},
  {min:21,level:2,msg:'いいかんじ！',img:'images/result-2.webp',color:'#30B0C7'},
  {min:0, level:1,msg:'もうちょっと がんばれ',img:'images/result-1.webp',color:'#5856D6'},
];
// 終わりの画面ですぐ出るように、先に読み込んでおく
for(const r of RANKS){const im=new Image();im.src=r.img;}
function rankFor(s){return RANKS.find(r=>s>=r.min);}

// ===== RESPAWN =====
// ぶつかったら、イモムシからいちばん遠い場所に犬を移して再開する
const RESPAWN_WAIT=45; // 約0.75秒、イモムシも止まって待つ
let respawnWait=0;
function respawnPlayer(){
  const p=player;
  const minX=p.r+10,maxX=W-p.r-10,minY=p.r+65,maxY=H*0.75-10;
  let best=null,bestD=-1;
  for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
    const x=minX+(maxX-minX)*i/8,y=minY+(maxY-minY)*j/8;
    let d=Infinity;
    for(const c of caterpillars)for(const sg of c.segs){
      const dd=Math.hypot(sg.x-x,sg.y-y); if(dd<d) d=dd;
    }
    if(d>bestD){bestD=d;best={x,y};}
  }
  p.x=best.x;p.y=best.y;p.vx=0;p.vy=0;
  joystickDx=0;joystickDy=0;
  spawnParticles(p.x,p.y,'#FFFFFF');
  respawnWait=RESPAWN_WAIT;
}

const BGM_RATE_FOLLOW=0.5, BGM_RATE_MAX=1.3;
let lastBgmRate=1;

// ===== GAME STATE =====
let score=0,lives=3,highScore=0,gameRunning=false,speedMult=1,animId,t=0;
let caterpillars=[new Caterpillar()];

function gameLoop(){
  if(!gameRunning) return;
  t++;
  speedMult=1+Math.floor(score/10)*0.1;
  // BGMも速くする（音の高さはそのままでテンポだけ）：ゲームの速さが上がった分の半分だけ、上限1.3倍
  const bgmRate=Math.min(BGM_RATE_MAX,1+(speedMult-1)*BGM_RATE_FOLLOW);
  if(bgmRate!==lastBgmRate){lastBgmRate=bgmRate;Sound.setBgmRate(bgmRate);}

  // Input
  let dx=0,dy=0;
  if(keys['ArrowLeft']||keys['a']||joystickDx<-0.3) dx-=1;
  if(keys['ArrowRight']||keys['d']||joystickDx>0.3) dx+=1;
  if(keys['ArrowUp']||keys['w']||joystickDy<-0.3) dy-=1;
  if(keys['ArrowDown']||keys['s']||joystickDy>0.3) dy+=1;

  if(dx||dy){
    const len=Math.sqrt(dx*dx+dy*dy);
    player.vx=dx/len*player.speed*speedMult;
    player.vy=dy/len*player.speed*speedMult;
    if(dx!==0) player.facing=dx>0?1:-1;
    // 前のめり0.12＋上に進むときは頭を少し上げ、下に進むときは少し下げる（反転後の向きで）
    const targetTilt=0.12+dy*0.15;
    player.tilt+=(targetTilt-player.tilt)*0.2;
    player.moving=true;
    player.bounce+=0.25;
  } else {
    player.vx*=0.75; player.vy*=0.75;
    player.tilt*=0.8;
    player.moving=false;
    player.bounce+=0.1;
  }

  player.x=Math.max(player.r,Math.min(W-player.r,player.x+player.vx));
  player.y=Math.max(player.r+55,Math.min(H*0.75,player.y+player.vy));
  if(player.invincible>0) player.invincible--;

  // Timer item
  if(!timerItem&&t>=nextTimerAt) spawnTimer();
  if(timerItem){
    timerItem.pulse+=0.08;timerItem.life--;
    const d=Math.sqrt((player.x-timerItem.x)**2+(player.y-timerItem.y)**2);
    if(d<player.r+timerItem.r){
      freeze=FREEZE_TIME;
      Sound.se('timer');Sound.setBgmQuiet(true);
      spawnParticles(timerItem.x,timerItem.y,'#30B0C7');
      timerItem=null;nextTimerAt=t+TIMER_EVERY;
    } else if(timerItem.life<=0){
      timerItem=null;nextTimerAt=t+TIMER_EVERY;
    }
  }
  if(freeze>0){freeze--; if(freeze===0) Sound.setBgmQuiet(false);}

  // Caterpillar update（止まっている間は動かない）
  // ぶつかって移った直後（respawnWait）も、イモムシは止まって待つ
  if(respawnWait>0) respawnWait--;
  if(freeze===0&&respawnWait===0){
    for(const c of caterpillars){c.speed=1.8+speedMult*0.5;c.update(player.x,player.y);}
  }

  // Collision（止まっている間はぶつかっても平気）
  if(player.invincible===0&&freeze===0){
    for(const c of caterpillars){
      if(c.hits(player.x,player.y,player.r)){
        lives--; player.invincible=120;
        spawnParticles(player.x,player.y,'#FF6B6B');
        updateLife();
        if(lives<=0){endGame();return;}
        Sound.se('hit');
        respawnPlayer();
        break;
      }
    }
  }

  // Stars
  stars=stars.filter(s=>{
    s.pulse+=0.07; s.angle+=0.04;
    const d=Math.sqrt((player.x-s.x)**2+(player.y-s.y)**2);
    if(d<player.r+s.r){
      score++;
      document.getElementById('scoreDisplay').textContent=score;
      spawnParticles(s.x,s.y,'#FFD700');
      Sound.se('star');
      showFloat(s.x,s.y);
      if(score%10===0&&caterpillars.length<5) caterpillars.push(new Caterpillar());
      return false;
    }
    return true;
  });
  while(stars.length<5) spawnStar();

  // Dust
  if(player.moving&&t%3===0) spawnDust();
  dust=dust.filter(d=>{d.x+=d.vx;d.y+=d.vy;d.vx*=0.94;d.r+=0.45;d.life--;return d.life>0;});

  // Particles
  particles=particles.filter(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=0.15;p.life--;p.r*=0.93;return p.life>0;});

  // Draw
  ctx.clearRect(0,0,W,H);
  drawBackground();

  for(const s of stars){
    const sc=1+Math.sin(s.pulse)*0.18;
    ctx.save();ctx.scale(sc,sc);drawStar(s.x/sc,s.y/sc,s.r,s.angle);ctx.restore();
  }

  ctx.globalAlpha=1;
  for(const p of particles){
    ctx.globalAlpha=p.life/45;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
    ctx.fillStyle=p.color;ctx.fill();
  }
  ctx.globalAlpha=1;

  if(timerItem) drawTimerItem(timerItem);

  for(const c of caterpillars){c.draw(ctx);if(freeze>0) drawFrozenMark(c);}
  drawDust();
  drawPlayer();

  // Freeze badge
  if(freeze>0){
    ctx.save();
    outlinedText(`いもむし すとっぷ！ あと${Math.ceil(freeze/60)}びょう`,W/2,108,18,'#1E88A8');
    ctx.restore();
  }

  // Speed badge
  if(speedMult>1.15){
    ctx.save();
    outlinedText(`はやさ ${speedMult.toFixed(1)}ばい`,W/2,74,16,'#E74C3C');
    ctx.restore();
  }

  animId=requestAnimationFrame(gameLoop);
}

function showFloat(x,y){
  const el=document.createElement('div');
  el.className='float-star';el.textContent='+1';
  el.style.left=x+'px';el.style.top=y+'px';
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),900);
}

function updateLife(){
  document.getElementById('lifeDisplay').innerHTML=HEART_SVG.repeat(Math.max(0,lives));
}

function startGame(){
  score=0;lives=3;
  player.x=W/2;player.y=H*0.5;
  player.vx=0;player.vy=0;player.invincible=0;player.bounce=0;player.facing=1;player.tilt=0;player.moving=false;dust=[];respawnWait=0;
  caterpillars=[new Caterpillar()];
  stars=[];particles=[];
  timerItem=null;nextTimerAt=TIMER_FIRST;freeze=0;
  for(let i=0;i<5;i++) spawnStar();
  document.getElementById('scoreDisplay').textContent='0';
  updateLife();
  document.getElementById('overlay').style.display='none';
  gameRunning=true;speedMult=1;t=0;
  lastBgmRate=1;Sound.setBgmRate(1);Sound.setBgmQuiet(false);Sound.startBgm();
  gameLoop();
}

// つかまったら、まず「つかまった！」を出し、少し待ってから結果を出す
const CAUGHT_WAIT=1500;
function endGame(){
  gameRunning=false;cancelAnimationFrame(animId);
  keys={};joystickDx=0;joystickDy=0;
  Sound.stopBgm(0.3);Sound.se('caught');
  const banner=document.getElementById('caughtBanner');
  banner.style.display='flex';
  setTimeout(()=>{banner.style.display='none';showResult();},CAUGHT_WAIT);
}
function showResult(){
  const isNewBest=score>highScore&&score>0;
  if(score>highScore) highScore=score;
  const rank=rankFor(score);
  const panel=document.getElementById('gameoverPanel');
  panel.style.setProperty('--rank-color',rank.color);
  const img=document.getElementById('rankImg');
  img.onerror=()=>{img.onerror=null;img.src='images/dog.png';};
  img.src=rank.img;
  // 出るたびに動きをやり直す
  img.style.animation='none';void img.offsetWidth;img.style.animation='';
  document.getElementById('rankMsg').textContent=rank.msg;
  document.getElementById('rankMeter').innerHTML=
    [1,2,3,4,5].map(i=>`<span class="${i<=rank.level?'on':'off'}">${STAR_SVG}</span>`).join('');
  document.getElementById('finalScore').textContent=score;
  document.getElementById('newBest').style.display=isNewBest?'':'none';
  document.getElementById('highScoreDisplay').textContent=`べすと: ${highScore}`;
  Sound.se(score>=30?'resultHigh':'resultLow');
  showPanel('gameoverPanel');
}

function showPanel(id){
  for(const p of ['startPanel','gameoverPanel','pausePanel'])
    document.getElementById(p).style.display=(p===id)?'':'none';
  document.getElementById('overlay').style.display='flex';
}

// ゲームをやめる（遊んでいる最中は、いったん止めて確認する）
function pauseGame(){
  if(!gameRunning) return;
  gameRunning=false;cancelAnimationFrame(animId);
  keys={};joystickDx=0;joystickDy=0;
  Sound.pause();
  showPanel('pausePanel');
}
function resumeGame(){
  Sound.unlock();Sound.resume();Sound.se('start');
  document.getElementById('overlay').style.display='none';
  gameRunning=true;
  gameLoop();
}
function quitGame(){ location.href='../'; }

// Controls
document.addEventListener('keydown',e=>{keys[e.key]=true;});
document.addEventListener('keyup',e=>{keys[e.key]=false;});

let touchId=null;
canvas.addEventListener('touchstart',e=>{e.preventDefault();touchId=e.changedTouches[0].identifier;},{passive:false});
canvas.addEventListener('touchmove',e=>{
  e.preventDefault();
  for(const t of e.changedTouches){
    if(t.identifier===touchId){
      const r=canvas.getBoundingClientRect();
      const tx=t.clientX-r.left,ty=t.clientY-r.top;
      const dx=tx-player.x,dy=ty-player.y,d=Math.sqrt(dx*dx+dy*dy);
      if(d>10){joystickDx=dx/d;joystickDy=dy/d;}
    }
  }
},{passive:false});
canvas.addEventListener('touchend',()=>{joystickDx=0;joystickDy=0;});

document.getElementById('startBtn').addEventListener('click',()=>{Sound.unlock();Sound.se('start');startGame();});
document.getElementById('retryBtn').addEventListener('click',()=>{
  Sound.unlock();Sound.se('start');
  document.getElementById('gameoverPanel').style.display='none';
  startGame();
});
// 音のオン／オフ（遊んでいる最中の右上と、スタート画面の2か所。設定は次に開いたときも覚えている）
// スピーカーのアイコンで示す：音ありは音の波、音なしは×印
const SPEAKER_ON_SVG='<svg class="ico speaker" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="M3 9h4l5-4v14l-5-4H3z"/><path class="line" d="M15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12"/></svg>';
const SPEAKER_OFF_SVG='<svg class="ico speaker" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="M3 9h4l5-4v14l-5-4H3z"/><path class="line" d="M16 9l6 6M22 9l-6 6"/></svg>';
function updateSoundLabels(){
  const on=!Sound.isMuted();
  for(const id of ['soundBtn','soundBtn2']){
    const b=document.getElementById(id);
    b.innerHTML=on?SPEAKER_ON_SVG:SPEAKER_OFF_SVG;
    b.setAttribute('aria-label',on?'おと あり（おすと けす）':'おと なし（おすと だす）');
  }
}
for(const id of ['soundBtn','soundBtn2']){
  document.getElementById(id).addEventListener('click',()=>{
    Sound.setMuted(!Sound.isMuted());
    if(!Sound.isMuted()){Sound.unlock();Sound.se('start');}
    updateSoundLabels();
  });
}
updateSoundLabels();
// ほかのアプリに切り替えたら、ゲームを止めて音も止める
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){ if(gameRunning) pauseGame(); else Sound.pause(); }
});
document.getElementById('pauseBtn').addEventListener('click',pauseGame);
document.getElementById('resumeBtn').addEventListener('click',resumeGame);
document.getElementById('quitBtn').addEventListener('click',quitGame);
document.getElementById('quitBtn2').addEventListener('click',quitGame);

drawBackground();
updateLife();
