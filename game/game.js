(function(){
'use strict';
var COLS=10, ROWS=20;
// flat print colours (no gradients): brass, paper, slate, brick, sage, steel, sand
var COLORS=[null,'#b39256','#e6dfd0','#6c7fa3','#a5645a','#7f9377','#9aa0ad','#cdb98f'];
var SHAPES=[null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  [[1,1],[1,1]],
  [[0,1,0],[1,1,1],[0,0,0]],
  [[0,1,1],[1,1,0],[0,0,0]],
  [[1,1,0],[0,1,1],[0,0,0]],
  [[1,0,0],[1,1,1],[0,0,0]],
  [[0,0,1],[1,1,1],[0,0,0]]
];
var KICKS=[[0,0],[-1,0],[1,0],[0,-1],[-2,0],[2,0],[-1,-1],[1,-1]];
var LINE_PTS=[0,100,300,500,800];

var $=function(id){return document.getElementById(id);};
var board=$('board'), ctx=board.getContext('2d');
var nextC=$('next'), nctx=nextC.getContext('2d');
var well=$('well'), overlay=$('overlay');
var elScore=$('score'), elLines=$('lines'), elLevel=$('level'), elBest=$('best');

var grid, piece, nextType, bag=[], score, lines, level, best=0;
var state='ready'; // ready | play | pause | over
var dropAcc=0, lockAcc=0, lockMoves=0, last=0, cell=24, flashRows=null, flashT=0;

try{ best=parseInt(localStorage.getItem('mju2026-block-best')||'0',10)||0; }catch(e){}
elBest.textContent=best;

function newGrid(){ var g=[]; for(var r=0;r<ROWS;r++){ g.push(new Array(COLS).fill(0)); } return g; }
function draw7(){
  if(!bag.length){ bag=[1,2,3,4,5,6,7]; for(var i=bag.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=bag[i]; bag[i]=bag[j]; bag[j]=t; } }
  return bag.pop();
}
function makePiece(t){
  var m=SHAPES[t].map(function(r){return r.slice();});
  return {t:t, m:m, x:Math.floor((COLS-m[0].length)/2), y:(t===1?-1:0)};
}
function collide(m,x,y){
  for(var r=0;r<m.length;r++) for(var c=0;c<m[r].length;c++){
    if(!m[r][c]) continue;
    var gx=x+c, gy=y+r;
    if(gx<0||gx>=COLS||gy>=ROWS) return true;
    if(gy>=0&&grid[gy][gx]) return true;
  }
  return false;
}
function rotateCW(m){ var n=m.length, o=[]; for(var r=0;r<n;r++){ o.push([]); for(var c=0;c<n;c++) o[r].push(m[n-1-c][r]); } return o; }

function spawn(){
  piece=makePiece(nextType); nextType=draw7();
  dropAcc=0; lockAcc=0; lockMoves=0;
  if(collide(piece.m,piece.x,piece.y)) gameOver();
  drawNext();
}
function touchedMove(){ if(collide(piece.m,piece.x,piece.y+1)&&lockMoves<15){ lockAcc=0; lockMoves++; } }
function move(dx){
  if(state!=='play') return false;
  if(!collide(piece.m,piece.x+dx,piece.y)){ piece.x+=dx; touchedMove(); render(); return true; }
  return false;
}
function rotate(){
  if(state!=='play'||piece.t===2) return;
  var m=rotateCW(piece.m);
  for(var i=0;i<KICKS.length;i++){
    var k=KICKS[i];
    if(!collide(m,piece.x+k[0],piece.y+k[1])){ piece.m=m; piece.x+=k[0]; piece.y+=k[1]; touchedMove(); render(); return; }
  }
}
function softDrop(){
  if(state!=='play') return;
  if(!collide(piece.m,piece.x,piece.y+1)){ piece.y++; score+=1; dropAcc=0; updateStats(); render(); }
  else lock();
}
function hardDrop(){
  if(state!=='play') return;
  var n=0; while(!collide(piece.m,piece.x,piece.y+1)){ piece.y++; n++; }
  score+=n*2; lock();
}
function lock(){
  var top=false;
  for(var r=0;r<piece.m.length;r++) for(var c=0;c<piece.m[r].length;c++){
    if(!piece.m[r][c]) continue;
    var gy=piece.y+r; if(gy<0){ top=true; continue; }
    grid[gy][piece.x+c]=piece.t;
  }
  if(top){ gameOver(); return; }
  var full=[];
  for(var y=0;y<ROWS;y++){ if(grid[y].every(function(v){return v;})) full.push(y); }
  if(full.length){
    score+=LINE_PTS[full.length]*level; lines+=full.length;
    level=Math.floor(lines/10)+1;
    flashRows=full; flashT=160; piece=null;
    try{ if(navigator.vibrate) navigator.vibrate(full.length>=4?[30,40,30]:25); }catch(e){}
  } else spawn();
  updateStats(); render();
}
function clearFlash(){
  flashRows.forEach(function(y){ grid.splice(y,1); grid.unshift(new Array(COLS).fill(0)); });
  flashRows=null; spawn();
}
function gravityMs(){ return Math.max(70, 800-(level-1)*75); }

function updateStats(){
  elScore.textContent=score; elLines.textContent=lines; elLevel.textContent=level;
  if(score>best){ best=score; elBest.textContent=best; try{ localStorage.setItem('mju2026-block-best',best); }catch(e){} }
}

/* ---------- drawing ---------- */
function resize(){
  var dpr=window.devicePixelRatio||1;
  var w=well.clientWidth-8, h=well.clientHeight-8;
  cell=Math.max(10,Math.floor(Math.min(w/COLS,h/ROWS)));
  board.style.width=(cell*COLS)+'px'; board.style.height=(cell*ROWS)+'px';
  board.width=cell*COLS*dpr; board.height=cell*ROWS*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  var nc=Math.max(12,Math.min(18,Math.floor(cell*0.65)));
  nextC.style.width=(nc*4)+'px'; nextC.style.height=(nc*3)+'px';
  nextC.width=nc*4*dpr; nextC.height=nc*3*dpr; nextC._c=nc;
  nctx.setTransform(dpr,0,0,dpr,0,0);
  render(); drawNext();
}
function block(c2,x,y,s,col){
  c2.fillStyle=col; c2.fillRect(x+1,y+1,s-2,s-2);
  c2.strokeStyle='#0b172f'; c2.lineWidth=1; c2.strokeRect(x+1.5,y+1.5,s-3,s-3);
  // one fine inner line, like an engraved tile
  c2.strokeStyle='rgba(11,23,47,.35)'; c2.strokeRect(x+Math.round(s*.28)+.5,y+Math.round(s*.28)+.5,Math.round(s*.44)-1,Math.round(s*.44)-1);
}
function render(){
  var W=cell*COLS, H=cell*ROWS;
  ctx.fillStyle='#0b172f'; ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(179,146,86,.12)'; ctx.lineWidth=1; ctx.beginPath();
  for(var i=1;i<COLS;i++){ ctx.moveTo(i*cell+.5,0); ctx.lineTo(i*cell+.5,H); }
  for(var j=1;j<ROWS;j++){ ctx.moveTo(0,j*cell+.5); ctx.lineTo(W,j*cell+.5); }
  ctx.stroke();
  if(!grid) return;
  for(var y=0;y<ROWS;y++) for(var x=0;x<COLS;x++){
    if(grid[y][x]) block(ctx,x*cell,y*cell,cell,COLORS[grid[y][x]]);
  }
  if(flashRows){ ctx.fillStyle='#fbfaf7'; flashRows.forEach(function(y){ ctx.fillRect(0,y*cell,W,cell); }); }
  if(piece){
    // landing guide: thin outline only
    var gy=piece.y; while(!collide(piece.m,piece.x,gy+1)) gy++;
    ctx.strokeStyle='rgba(214,192,149,.55)'; ctx.lineWidth=1;
    eachCell(piece,function(cx,cy){ if(gy+cy>=0) ctx.strokeRect((piece.x+cx)*cell+2.5,(gy+cy)*cell+2.5,cell-5,cell-5); });
    eachCell(piece,function(cx,cy){ if(piece.y+cy>=0) block(ctx,(piece.x+cx)*cell,(piece.y+cy)*cell,cell,COLORS[piece.t]); });
  }
}
function eachCell(p,fn){ for(var r=0;r<p.m.length;r++) for(var c=0;c<p.m[r].length;c++) if(p.m[r][c]) fn(c,r); }
function drawNext(){
  var s=nextC._c||16; nctx.clearRect(0,0,s*4,s*3);
  if(!nextType) return;
  var m=SHAPES[nextType], rows=[], minR=9,maxR=-1,minC=9,maxC=-1;
  for(var r=0;r<m.length;r++) for(var c=0;c<m[r].length;c++) if(m[r][c]){ minR=Math.min(minR,r); maxR=Math.max(maxR,r); minC=Math.min(minC,c); maxC=Math.max(maxC,c); }
  var ox=(4-(maxC-minC+1))*s/2, oy=(3-(maxR-minR+1))*s/2;
  for(r=minR;r<=maxR;r++) for(c=minC;c<=maxC;c++) if(m[r][c]) block(nctx,ox+(c-minC)*s,oy+(r-minR)*s,s,COLORS[nextType]);
}

/* ---------- loop ---------- */
function frame(t){
  var dt=Math.min(100,t-(last||t)); last=t;
  if(state==='play'){
    if(flashRows){ flashT-=dt; if(flashT<=0){ clearFlash(); render(); } }
    else if(piece){
      if(collide(piece.m,piece.x,piece.y+1)){
        lockAcc+=dt; if(lockAcc>=500) lock();
      } else {
        lockAcc=0; dropAcc+=dt;
        if(dropAcc>=gravityMs()){ dropAcc=0; piece.y++; render(); }
      }
    }
    held(dt);
  }
  requestAnimationFrame(frame);
}

/* ---------- game states ---------- */
var ovTitle=$('ovTitle'), ovText=$('ovText'), ovHow=$('ovHow'), startBtn=$('startBtn'), pauseBtn=$('pauseBtn');
function start(){
  grid=newGrid(); bag=[]; score=0; lines=0; level=1; flashRows=null;
  nextType=draw7(); spawn(); updateStats();
  state='play'; overlay.classList.remove('show'); pauseBtn.textContent='일시정지'; render();
}
function pause(){
  if(state==='play'){ state='pause'; showOv('잠시 멈춤','이어서 하려면 아래 버튼을 누르세요.',false,'계속하기'); pauseBtn.textContent='계속하기'; }
  else if(state==='pause'){ state='play'; overlay.classList.remove('show'); pauseBtn.textContent='일시정지'; last=0; }
}
function gameOver(){
  if(MATCH && state==='play'){ // 대회: 판이 차면 새 판으로 이어 가고 점수는 그대로
    grid=newGrid(); flashRows=null; piece=makePiece(nextType); nextType=draw7(); dropAcc=0; lockAcc=0; lockMoves=0;
    drawNext(); render(); toast('판이 가득 차 새 판으로 이어 갑니다 · 점수 유지'); return;
  }
  state='over'; piece=null; render();
  showOv('끝났습니다','<b>'+score+'</b>점 · '+lines+'줄<br>'+(score>0&&score>=best?'내 최고 기록입니다!':'내 최고 기록 '+best+'점'),false,'다시 하기');
}
function showOv(title,html,how,btn){
  ovTitle.textContent=title; ovText.innerHTML=html; ovHow.style.display=how?'':'none'; startBtn.textContent=btn; overlay.classList.add('show');
}
startBtn.addEventListener('click',function(){ if(MATCH) return; if(state==='pause') pause(); else start(); });
pauseBtn.addEventListener('click',function(){ if(MATCH) return; if(state==='play'||state==='pause') pause(); });
document.addEventListener('visibilitychange',function(){ if(!MATCH&&document.hidden&&state==='play') pause(); });

/* ---------- 다 함께 게임 대회 (?live=block) ---------- */
var MATCH = !!(window.Match && window.Match.active);
var toastEl=null, toastT=0;
function toast(t){
  if(!toastEl){ toastEl=document.createElement('div'); toastEl.className='toast'; well.appendChild(toastEl); }
  toastEl.textContent=t; toastEl.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(function(){ toastEl.classList.remove('show'); },1800);
}
if(MATCH){
  overlay.classList.remove('show'); pauseBtn.hidden=true;
  Match.init({
    onStart:function(){ start(); },
    onEnd:function(){
      var sc=score, ln=lines; state='over'; piece=null; hold=null; render();
      showOv('끝','<b>'+sc+'</b>점 · '+ln+'줄',false,'');
      startBtn.hidden=true;
      return {k:sc, txt:sc+'점', sub:ln+'줄 · '+level+'단계'};
    }
  });
}

/* ---------- buttons with hold-to-repeat ---------- */
var hold=null; // {act, t, rep}
function act(a){
  if(a==='left') move(-1); else if(a==='right') move(1);
  else if(a==='down') softDrop(); else if(a==='rotate') rotate(); else if(a==='drop') hardDrop();
}
function held(dt){
  if(!hold) return;
  hold.t+=dt;
  var delay=hold.act==='down'?120:170, rate=hold.act==='down'?45:60;
  while(hold.t>=delay){ act(hold.act); hold.t-=rate; }
}
Array.prototype.forEach.call(document.querySelectorAll('.pad button'),function(b){
  var a=b.getAttribute('data-act');
  b.addEventListener('pointerdown',function(e){
    e.preventDefault(); b.classList.add('on');
    if(state!=='play') return;
    act(a);
    if(a==='left'||a==='right'||a==='down') hold={act:a,t:0};
    try{ b.setPointerCapture(e.pointerId); }catch(_){}
  });
  var up=function(){ b.classList.remove('on'); if(hold&&hold.act===a) hold=null; };
  b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); b.addEventListener('lostpointercapture',up);
  b.addEventListener('contextmenu',function(e){ e.preventDefault(); });
});

/* ---------- gestures on the board ---------- */
var g=null;
well.addEventListener('pointerdown',function(e){
  if(state!=='play'||e.target!==board) return;
  g={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now(),moved:false,id:e.pointerId};
  try{ board.setPointerCapture(e.pointerId); }catch(_){}
});
well.addEventListener('pointermove',function(e){
  if(!g||e.pointerId!==g.id) return;
  var step=Math.max(18,cell*0.9);
  while(e.clientX-g.x>=step){ move(1); g.x+=step; g.moved=true; }
  while(g.x-e.clientX>=step){ move(-1); g.x-=step; g.moved=true; }
  while(e.clientY-g.y>=step*1.2&&Math.abs(e.clientX-g.sx)<step){ softDrop(); g.y+=step*1.2; g.moved=true; g.soft=true; }
});
function endG(e){
  if(!g||e.pointerId!==g.id) return;
  var dx=e.clientX-g.sx, dy=e.clientY-g.sy, dtm=performance.now()-g.t;
  if(dy>cell*2.5&&dtm<280&&Math.abs(dy)>Math.abs(dx)*1.5) hardDrop();
  else if(!g.moved&&Math.abs(dx)<10&&Math.abs(dy)<10&&dtm<400) rotate();
  g=null;
}
well.addEventListener('pointerup',endG); well.addEventListener('pointercancel',function(){ g=null; });

/* ---------- keyboard ---------- */
var KEYMAP={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'rotate',' ':'drop',x:'rotate',X:'rotate'};
document.addEventListener('keydown',function(e){
  if(MATCH&&state!=='play') return;
  if(e.key==='p'||e.key==='P'||e.key==='Escape'){ if(!MATCH) pause(); e.preventDefault(); return; }
  if(e.key==='Enter'&&(state==='ready'||state==='over')){ start(); e.preventDefault(); return; }
  var a=KEYMAP[e.key]; if(!a) return;
  e.preventDefault();
  if(state==='ready'||state==='over'){ if(a==='drop'&&!MATCH) start(); return; }
  act(a);
});

// stop double-tap zoom / pull-to-refresh while playing
document.addEventListener('touchmove',function(e){ if(state==='play') e.preventDefault(); },{passive:false});
document.addEventListener('dblclick',function(e){ e.preventDefault(); });

window.addEventListener('resize',resize);
if(window.ResizeObserver) new ResizeObserver(resize).observe(well);
resize();
requestAnimationFrame(frame);
})();
