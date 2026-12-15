/* 게임 대회 진행자 화면 — 게임 고르기 → 참가 받기 → 동시에 시작 → 3분 → 최종 순위 */
(function(){
  'use strict';
  var C = window.MatchCore, $ = function(id){ return document.getElementById(id); };
  var qs = new URLSearchParams(location.search);
  var DUR = Math.max(20, Math.min(600, +qs.get('dur') || 180));   // 초 (기본 3분, 시험용 ?dur=)
  var pick = null, forceSetup = false, busy = false, lastBeat = -1, lastCount = 99, endedSid = '', rankedSid = '';

  /* ---------- 잠금 ---------- */
  function opened(pin){
    $('lock').hidden = true; try{ sessionStorage.setItem('mju2026-match-pin',pin); }catch(e){}
    C.audio(); render();
  }
  $('lockForm').addEventListener('submit',function(e){
    e.preventDefault(); var pin=$('pin').value.trim(); if(!pin) return;
    $('lockErr').textContent='확인 중…';
    C.unlock(pin).then(function(){ opened(pin); }).catch(function(){ $('lockErr').textContent='비밀번호가 맞지 않습니다'; $('pin').select(); });
  });
  if(!window.crypto||!crypto.subtle) $('lockErr').textContent='이 브라우저에서는 진행 화면을 쓸 수 없습니다 (https 주소로 열어 주세요)';
  else { try{ var saved=sessionStorage.getItem('mju2026-match-pin'); if(saved) C.unlock(saved).then(function(){ opened(saved); }).catch(function(){}); }catch(e){} }

  /* ---------- 도구 ---------- */
  C.onStatus(function(c,t){ $('live').className='live '+c; $('liveText').textContent=t; });
  $('soundBtn').addEventListener('click',function(){ C.setMuted(!C.isMuted()); this.textContent=C.isMuted()?'소리 꺼짐':'소리 켜짐'; C.audio(); });
  $('fsBtn').addEventListener('click',function(){
    var d=document; if(!d.fullscreenElement){ (d.documentElement.requestFullscreen||function(){}).call(d.documentElement); } else d.exitFullscreen();
  });

  /* ---------- 게임 고르기 ---------- */
  var box=$('games');
  C.ORDER.forEach(function(g,i){
    var b=document.createElement('button'); b.type='button'; b.className='game'; b.dataset.g=g;
    b.innerHTML='<span class="no">0'+(i+1)+'</span><span class="tx"><b>'+C.GAMES[g].name+'</b><small>'+C.GAMES[g].group+' · '+C.GAMES[g].unit+'</small></span>';
    b.addEventListener('click',function(){ pick=g; box.querySelectorAll('.game').forEach(function(x){ x.classList.toggle('on',x===b); }); $('openBtn').disabled=false; });
    box.appendChild(b);
  });
  function fail(msg){ busy=false; alertLine(msg||'전송에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요'); }
  function alertLine(t){ var el=document.querySelector('.view:not([hidden]) .hint') || $('playSub'); if(el) el.textContent=t; }
  function openGame(g){
    if(busy||!C.hasKey()) return; busy=true; C.audio();
    var sid=C.rid(8);
    C.postSigned({t:'open',sid:sid,game:g,dur:DUR,sent:Date.now()}).then(function(){ busy=false; forceSetup=false; }).catch(function(){ fail(); });
  }
  $('openBtn').addEventListener('click',function(){ if(pick) openGame(pick); });
  $('startBtn').addEventListener('click',function(){
    var s=C.cur(); if(busy||!s||s.start) return; busy=true; C.audio();
    var now=Date.now();
    C.postSigned({t:'start',sid:s.sid,at:now+C.LEAD,sent:now}).then(function(){ busy=false; }).catch(function(){ fail(); });
  });
  function stop(){
    var s=C.cur(); if(busy||!s) return; busy=true;
    C.postSigned({t:'stop',sid:s.sid}).then(function(){ busy=false; }).catch(function(){ fail(); });
  }
  $('cancelBtn').addEventListener('click',stop);
  $('stopBtn').addEventListener('click',function(){ if(confirm('경기를 중단할까요? 기록은 남지 않습니다.')) stop(); });
  $('againBtn').addEventListener('click',function(){ var s=C.cur(); if(s) openGame(s.game); });
  $('otherBtn').addEventListener('click',function(){ forceSetup=true; render(); });

  /* ---------- 화면 ---------- */
  function showView(id){ ['vSetup','vLobby','vPlay','vDone'].forEach(function(v){ $(v).hidden = v!==id; }); document.body.dataset.view=id; }
  var esc=C.esc;
  function render(){
    var s=C.cur(), ph=C.phase(s);
    if(forceSetup || ph==='none' || ph==='stopped'){
      $('title').textContent='다 함께 게임 대회'; showView('vSetup'); return;
    }
    var g=C.GAMES[s.game];
    $('title').textContent=g.name;
    if(ph==='lobby'){
      showView('vLobby');
      $('joinCount').textContent=s.order.length;
      $('names').innerHTML=s.order.map(function(p){ var j=s.joins[p]; return '<li>'+esc(j.name)+(j.extra?'<small>'+esc(j.extra)+'</small>':'')+'</li>'; }).join('') || '<li class="empty">아직 참가자가 없습니다</li>';
      $('startBtn').disabled = busy;
      return;
    }
    if(ph==='count'||ph==='play'){
      showView('vPlay');
      var now=Date.now();
      if(ph==='count'){
        var left=Math.ceil((C.startAt(s)-now)/1000);
        $('playLead').textContent='곧 시작합니다';
        $('clock').textContent = left>3 ? '준비' : String(left);
        $('clock').className='clock count';
        if(left<=3 && left>0 && left!==lastCount){ lastCount=left; C.sfx.count(left); }
      } else {
        var rem=C.endAt(s)-now, sec=Math.ceil(rem/1000);
        if(lastCount!==0){ lastCount=0; C.sfx.start(); }
        $('playLead').textContent='경기 중';
        $('clock').textContent=C.fmtClock(rem);
        $('clock').className='clock'+(sec<=C.TENSE?' tense':'')+(sec<=5?' final':'');
        if(sec<=C.TENSE && sec>=1 && sec!==lastBeat){ lastBeat=sec; C.sfx.beat(sec); }
      }
      $('playSub').textContent='참가자 '+s.order.length+'명 · '+g.unit;
      return;
    }
    // done
    showView('vDone');
    if(endedSid!==s.sid){ endedSid=s.sid; if(Date.now()-C.endAt(s)<3000) C.sfx.end(); }
    var collecting = Date.now() < C.endAt(s)+4000;
    if(collecting){
      $('doneLead').textContent='종료! 기록을 모으고 있습니다…';
      $('podium').innerHTML=''; $('rank').innerHTML='';
      return;
    }
    if(rankedSid!==s.sid){ rankedSid=s.sid; if(Date.now()-C.endAt(s)<6000) C.sfx.rank(); }
    var rows=C.ranking(s), ranked=rows.filter(function(r){ return r.rank!=null; });
    $('doneLead').textContent='최종 순위 · '+ranked.length+'명 기록';
    $('podium').innerHTML = ranked.slice(0,3).map(function(r){
      return '<li class="p'+r.rank+'"><span class="n">'+r.rank+'<small>위</small></span><b>'+esc(r.name)+'</b><em>'+esc(r.txt)+'</em><small>'+esc(r.sub)+'</small></li>';
    }).join('') || '<li class="none">기록이 없습니다</li>';
    $('rank').innerHTML = rows.slice(ranked.length>=3?3:ranked.length).map(function(r){
      return '<li><span class="n">'+(r.rank||'-')+'</span><span class="nm">'+esc(r.name)+'<small>'+esc(r.sub)+'</small></span><span class="v">'+esc(r.k==null?'기록 없음':r.txt)+'</span></li>';
    }).join('');
  }
  C.onEvent(function(ev){ if(ev==='open'){ lastBeat=-1; lastCount=99; } render(); });
  C.onReady(function(){ render(); setInterval(function(){ var ph=C.phase(C.cur()); if(ph==='count'||ph==='play'||ph==='done') render(); },200); });
  C.connect();
})();
