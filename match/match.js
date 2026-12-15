/* 다 함께 게임 대회 — 진행자가 시작하면 모든 휴대폰이 동시에 시작하고, 3분 뒤 함께 끝나 순위를 보여 줍니다.
   중계: ntfy.sh 공개 중계(가입 없음). 진행자 메시지(대회 열기·시작·중단)는 비밀번호로 열리는 키로 서명하고,
   참가자 메시지(참가·기록)는 서명 없이 보냅니다.
   - 게임 페이지(?live=게임)에서는 이름 입력 → 대기 → 3·2·1 → 3분 → 순위 화면을 띄웁니다.
   - 진행자 화면(match/host/)은 같은 MatchCore로 상태를 읽고 서명해 보냅니다. */
(function(){
  'use strict';
  var qs = new URLSearchParams(location.search);
  var RELAY = qs.get('relay') || 'https://ntfy.sh';
  var TOPIC = 'mju2026-match-fv18zkrPjulbGw';
  var PUB = {kty:'EC',crv:'P-256',x:'QtEh4J9QL2tOQhqxdC8E4_le9c-DxOFXLPAFUrI67O4',y:'CdPaCmVrCPEV2ncxSdWpZLz01q21ZHF6s6QijeWkUIc',ext:true};
  var ENC = {salt:'qDgjyOxsQV/x/T3K2kuDaA==',iv:'7BSQFPplruDIzYOm',ct:'CuFiPonj0i4UqMQ6luHKqN2zE0aJpttIgYLpkCcrseQUffl2gFBAemgTV1703pwAgJXHYgA/EDcPM/LNPLmGL4Av+8scSZWRJLdGUfRANgbuM9ZFJahB6Rc5KUSRQtvcUrIrLcFf977vohkqJGrShJFirWA/nIQbHRdMYa+UViL68V1CmwT2X5Cr/OMqQ59Es1WGjiRwVTMBhl/Cg1uLCZ6CowZt7SOSB7QXTg7/e+yVE+qaNlEC9wWSqzJxKdF2n+5r5yuUHvu1Oze/4N2SyEj2gST9uc4CxxS1TzeA'};
  var LEAD = 6000;          // 시작 버튼 → 실제 시작까지 (3·2·1 포함)
  var TENSE = 20;           // 마지막 20초 긴장 효과음

  var GAMES = {
    long:  {name:'롱기스트',          group:'골프 대결', path:'golf/',  unit:'가장 멀리 보낸 거리'},
    near:  {name:'니어리스트',        group:'골프 대결', path:'golf/',  unit:'핀에 가장 가까이 (그린 위 우선)'},
    putt:  {name:'최장 퍼트',         group:'골프 대결', path:'golf/',  unit:'홀인 우선, 홀에 가장 가까이'},
    block: {name:'블록 쌓기',         group:'블록 게임', path:'game/',  unit:'3분 동안 얻은 점수 (판이 차면 새 판, 점수 유지)'},
    drone: {name:'드론 풍선 맞히기',  group:'드론 게임', path:'drone/', unit:'3분 동안 얻은 점수'}
  };
  var ORDER = ['long','near','putt','block','drone'];
  var ROOT = location.pathname.replace(/(golf|game|drone|match)\/.*$/,'');
  function gameUrl(g){
    var u = ROOT + GAMES[g].path + '?live=' + g;
    if(qs.get('relay')) u += '&relay=' + encodeURIComponent(qs.get('relay'));
    return u;
  }

  var subtle = window.crypto && crypto.subtle;
  function b64d(s){ var b=atob(s), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
  function b64e(buf){ var u=new Uint8Array(buf), s=''; for(var i=0;i<u.length;i++) s+=String.fromCharCode(u[i]); return btoa(s); }
  function rid(n){ var a='abcdefghijkmnpqrstuvwxyz23456789', s='', u=new Uint8Array(n); crypto.getRandomValues(u); for(var i=0;i<n;i++) s+=a[u[i]%a.length]; return s; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function clean(s,n){ return String(s||'').replace(/\s+/g,' ').trim().slice(0,n||10); }

  /* ---------------- 상태 (모든 화면이 같은 메시지 순서로 같은 상태를 만듦) ---------------- */
  var sessions = {}, latest = null, skew = 0;   // skew: 이 기기 시계 - 진행자 시계 (live로 받은 메시지로 추정)
  function sess(sid){ return sessions[sid]; }
  function cur(){ return latest ? sessions[latest] : null; }
  function apply(m, time, live){
    var s;
    if(m.t==='open'){
      if(!GAMES[m.game] || typeof m.sid!=='string') return;
      s = sessions[m.sid] = {sid:m.sid, game:m.game, dur:Math.max(20,Math.min(600,+m.dur||180))*1000, start:0, stopped:false, joins:{}, fins:{}, order:[]};
      latest = m.sid;
      if(live && m.sent){ var d=Date.now()-m.sent; skew = Math.abs(d)>2500 ? d-300 : 0; }
      return 'open';
    }
    s = sessions[m.sid]; if(!s) return;
    if(m.t==='start'){
      if(s.start||s.stopped) return;
      if(live && m.sent){ var d2=Date.now()-m.sent; skew = Math.abs(d2)>2500 ? d2-300 : 0; }
      s.start = +m.at; return 'start';
    }
    if(m.t==='stop'){ s.stopped = true; return 'stop'; }
    if(m.t==='join'){
      var pid=clean(m.pid,16), name=clean(m.name,10); if(!pid||!name) return;
      if(!s.joins[pid]) s.order.push(pid);
      s.joins[pid] = {name:name, extra:clean(m.extra,16)}; return 'join';
    }
    if(m.t==='fin'){
      var p=clean(m.pid,16); if(!p) return;
      var k=(m.k==null||m.k==='')?null:+m.k; if(k!=null&&!isFinite(k)) k=null;
      var old=s.fins[p];
      if(!old || (k!=null && (old.k==null || k>old.k)))
        s.fins[p] = {name:clean(m.name,10)|| (s.joins[p]&&s.joins[p].name) || '이름 없음', k:k, txt:clean(m.txt,16), sub:clean(m.sub,30), at:time};
      if(!s.joins[p]){ s.order.push(p); s.joins[p]={name:clean(m.name,10)||'이름 없음'}; }
      return 'fin';
    }
  }
  // 이 기기 시계 기준 시작·끝 (ms)
  function startAt(s){ return s && s.start ? s.start + skew : 0; }
  function endAt(s){ return s && s.start ? s.start + skew + s.dur : 0; }
  function phase(s, now){
    if(!s) return 'none';
    if(s.stopped) return 'stopped';
    if(!s.start) return 'lobby';
    now = now || Date.now();
    if(now < startAt(s)) return 'count';
    if(now < endAt(s)) return 'play';
    return 'done';
  }
  function ranking(s){
    var rows = [], seen = {};
    Object.keys(s.fins).forEach(function(p){ var f=s.fins[p]; seen[p]=1; rows.push({pid:p, name:f.name, k:f.k, txt:f.txt, sub:f.sub, at:f.at}); });
    rows.sort(function(a,b){
      if(a.k==null && b.k==null) return a.at-b.at; if(a.k==null) return 1; if(b.k==null) return -1;
      return b.k-a.k || a.at-b.at;
    });
    var r=0, prev=null;
    rows.forEach(function(x,i){ if(x.k==null){ x.rank=null; return; } if(prev===null || x.k!==prev){ r=i+1; prev=x.k; } x.rank=r; });
    s.order.forEach(function(p){ if(!seen[p]) rows.push({pid:p, name:s.joins[p].name, k:null, txt:'', sub:'', rank:null, pending:true}); });
    return rows;
  }

  /* ---------------- 중계 ---------------- */
  var listeners = [], connected = false, replayDone = false, statusFn = null;
  function setStatus(c,t){ if(statusFn) statusFn(c,t); }
  function post(obj, sig){
    var env = {p: JSON.stringify(obj)}; if(sig) env.s = sig;
    return fetch(RELAY+'/'+TOPIC, {method:'POST', body: JSON.stringify(env)}).then(function(r){ if(!r.ok) throw new Error(r.status); return true; });
  }
  function postRetry(obj, tries){
    return post(obj).catch(function(e){ if(tries>1) return new Promise(function(r){ setTimeout(r,1500); }).then(function(){ return postRetry(obj,tries-1); }); throw e; });
  }
  var verifyKey = null;
  function getVerifyKey(){
    if(verifyKey) return Promise.resolve(verifyKey);
    return subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify']).then(function(k){ verifyKey=k; return k; });
  }
  var chain = Promise.resolve();
  function onRelay(d, live){
    chain = chain.then(function(){
      var env; try{ env=JSON.parse(d.message); }catch(e){ return; }
      if(!env||typeof env.p!=='string') return;
      var m; try{ m=JSON.parse(env.p); }catch(e){ return; }
      if(!m||typeof m!=='object') return;
      var hostMsg = m.t==='open'||m.t==='start'||m.t==='stop';
      if(!hostMsg){ var ev=apply(m,d.time,live); if(ev) emit(ev,m,live); return; }
      if(typeof env.s!=='string') return;
      return getVerifyKey().then(function(k){
        return subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64d(env.s),new TextEncoder().encode(env.p));
      }).then(function(ok){ if(ok){ var ev=apply(m,d.time,live); if(ev) emit(ev,m,live); } });
    }).catch(function(){});
  }
  function emit(ev,m,live){ listeners.forEach(function(fn){ try{ fn(ev,m,live); }catch(e){ console.error(e); } }); }
  var readyFns = [];
  function connect(){
    if(!subtle||!window.EventSource){ setStatus('off','이 브라우저는 실시간 대회를 지원하지 않습니다'); return; }
    setStatus('','연결 중…');
    var es = new EventSource(RELAY+'/'+TOPIC+'/sse?since=12h'), replayTimer=null;
    function endReplay(){ if(replayDone) return; replayDone=true; chain.then(function(){ readyFns.forEach(function(f){ f(); }); }); }
    es.addEventListener('open',function(){
      connected=true; setStatus('on','실시간 연결됨');
      clearTimeout(replayTimer); replayTimer=setTimeout(endReplay,1200);
    });
    es.onmessage=function(ev){
      var d; try{ d=JSON.parse(ev.data); }catch(e){ return; }
      if(d.event!=='message'||typeof d.message!=='string') return;
      var live = replayDone || (Date.now()/1000 - d.time) < 2;
      if(!replayDone){ clearTimeout(replayTimer); replayTimer=setTimeout(endReplay,400); }
      onRelay(d,live);
    };
    es.onerror=function(){ connected=false; setStatus('off','연결이 끊겨 다시 연결하는 중…'); };
  }

  /* ---------------- 진행자 서명 ---------------- */
  var signKey = null;
  function unlock(pin){
    return subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']).then(function(b){
      return subtle.deriveKey({name:'PBKDF2',salt:b64d(ENC.salt),iterations:300000,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
    }).then(function(k){ return subtle.decrypt({name:'AES-GCM',iv:b64d(ENC.iv)},k,b64d(ENC.ct)); })
      .then(function(plain){ return subtle.importKey('jwk',JSON.parse(new TextDecoder().decode(plain)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']); })
      .then(function(k){ signKey=k; return k; });
  }
  function postSigned(obj){
    var p = JSON.stringify(obj);
    return subtle.sign({name:'ECDSA',hash:'SHA-256'},signKey,new TextEncoder().encode(p)).then(function(sig){
      return fetch(RELAY+'/'+TOPIC,{method:'POST',body:JSON.stringify({p:p,s:b64e(sig)})});
    }).then(function(r){ if(!r.ok) throw new Error(r.status); return true; });
  }

  /* ---------------- 소리 (Web Audio로 합성) ---------------- */
  var actx = null, muted = false;
  function audio(){
    if(!actx){ var AC=window.AudioContext||window.webkitAudioContext; if(!AC) return null; try{ actx=new AC(); }catch(e){ return null; } }
    if(actx.state==='suspended') actx.resume();
    return actx;
  }
  function env(o,g,t,a,dur,vol){ g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+a); g.gain.exponentialRampToValueAtTime(0.0001,t+dur); o.start(t); o.stop(t+dur+0.05); }
  function tone(type,f,dur,vol,at,f2){
    var a=audio(); if(!a||muted) return; var t=a.currentTime+(at||0);
    var o=a.createOscillator(), g=a.createGain(); o.type=type; o.frequency.setValueAtTime(f,t);
    if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+dur);
    o.connect(g).connect(a.destination); env(o,g,t,0.008,dur,vol);
  }
  var sfx = {
    // 심장 박동처럼 낮게 두 번 + 시계 초침
    beat: function(sec){
      var hard = sec<=10;
      tone('sine',hard?70:62,0.22,hard?0.9:0.7,0,40);
      tone('sine',hard?66:58,0.2,hard?0.6:0.45,0.2,38);
      tone('square',sec<=5?1760:1320,0.03,0.08,0.5);
      if(sec<=10) tone('triangle',sec<=5?988:784,0.12,0.18,0);
    },
    count: function(n){ tone('triangle',n>0?660:990,n>0?0.18:0.5,0.35); },
    start: function(){ tone('triangle',523,0.25,0.3); tone('triangle',659,0.25,0.3,0.12); tone('triangle',784,0.45,0.35,0.24); },
    end: function(){ tone('sawtooth',196,1.1,0.32,0,180); tone('sawtooth',147,1.1,0.32,0,135); tone('square',98,1.1,0.16,0); },
    rank: function(){ [784,988,1175,1568].forEach(function(f,i){ tone('triangle',f,0.35,0.22,i*0.11); }); }
  };
  function vibrate(p){ try{ if(navigator.vibrate) navigator.vibrate(p); }catch(e){} }
  function fmtClock(ms){ var s=Math.max(0,Math.ceil(ms/1000)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }

  var Core = {
    GAMES:GAMES, ORDER:ORDER, gameUrl:gameUrl, ROOT:ROOT, LEAD:LEAD, TENSE:TENSE,
    connect:connect, onEvent:function(fn){ listeners.push(fn); }, onReady:function(fn){ if(replayDone) chain.then(fn); else readyFns.push(fn); },
    onStatus:function(fn){ statusFn=fn; }, isConnected:function(){ return connected; },
    sessions:sessions, cur:cur, sess:sess, phase:phase, startAt:startAt, endAt:endAt, ranking:ranking,
    post:post, postRetry:postRetry, unlock:unlock, postSigned:postSigned, hasKey:function(){ return !!signKey; },
    rid:rid, esc:esc, clean:clean, fmtClock:fmtClock, audio:audio, sfx:sfx, vibrate:vibrate,
    setMuted:function(v){ muted=!!v; }, isMuted:function(){ return muted; }
  };
  window.MatchCore = Core;

  /* =====================================================================
     참가자 화면: 게임 페이지(?live=게임) 또는 대회 입구(match/)
     ===================================================================== */
  var LIVE = qs.get('live');
  var ENTRY = document.body && document.body.getAttribute('data-match')==='entry';
  if(!ENTRY && !(LIVE && GAMES[LIVE])){ window.Match = {active:false}; return; }

  var me = {pid:'', name:''};
  try{ me.pid = localStorage.getItem('mju2026-match-pid') || ''; }catch(e){}
  if(!me.pid){ me.pid = rid(10); try{ localStorage.setItem('mju2026-match-pid',me.pid); }catch(e){} }
  try{ me.name = localStorage.getItem('mju2026-match-name') || ''; }catch(e){}
  function joinedSid(){ try{ return localStorage.getItem('mju2026-match-joined') || ''; }catch(e){ return ''; } }
  function setJoined(sid){ try{ localStorage.setItem('mju2026-match-joined',sid); }catch(e){} }

  var cfg = null;              // 게임이 넘겨주는 설정 {onStart, onEnd, extra, extraLabel, extraValue}
  var played = {};             // sid → 이 기기에서 게임을 시작했는가
  var finished = {};           // sid → 기록을 보냈는가
  var myResult = {};           // sid → 내 기록
  var lastBeat = -1, lastCount = 99, shownView = '', joining = false;

  document.documentElement.classList.add('match-on');
  var root = document.createElement('div'); root.className='mx'; root.id='mx';
  root.innerHTML =
    '<div class="mx-card" id="mxCard"></div>';
  var timer = document.createElement('div'); timer.className='mx-timer'; timer.id='mxTimer'; timer.hidden=true;
  timer.innerHTML = '<span class="mx-tl">남은 시간</span><b id="mxClock">3:00</b>';
  var live = document.createElement('div'); live.className='mx-live'; live.innerHTML='<i></i><span id="mxLive">연결 중…</span>';
  function mount(){ document.body.appendChild(root); document.body.appendChild(timer); root.appendChild(live); }
  if(document.body) mount(); else document.addEventListener('DOMContentLoaded',mount);
  Core.onStatus(function(c,t){ live.className='mx-live '+c; var el=document.getElementById('mxLive'); if(el) el.textContent=t; });

  var $c = function(){ return document.getElementById('mxCard'); };
  function head(sub){
    var g = LIVE && GAMES[LIVE];
    return '<div class="mx-org">2026 총동문회 송년의 밤 · 다 함께 게임 대회</div>'+
      '<h2 class="mx-h">'+esc(g? g.name : '게임 대회')+'</h2><div class="mx-rule"></div>'+(sub?'<p class="mx-sub">'+sub+'</p>':'');
  }
  function showOverlay(on){ root.classList.toggle('show',on); }

  function view(){
    var s = cur(), ph = phase(s);
    // 다른 게임 대회가 열려 있으면 그 게임으로 이동 (경기 중이 아닐 때)
    if(s && !s.stopped && ph!=='done' && (ENTRY || s.game!==LIVE)){
      if(!(played[latest] && ph==='play')){ location.replace(gameUrl(s.game)); return; }
    }
    if(ENTRY){ renderWait(); return; }
    if(ph==='none' || ph==='stopped' || (s && s.game!==LIVE)){ renderWait(); return; }
    var joined = joinedSid()===s.sid && !!s.joins[me.pid];
    if(ph==='lobby'){ joined ? renderJoined(s) : renderJoin(s); return; }
    if(ph==='count'){ if(!joined){ renderJoin(s,true); return; } renderCount(s); return; }
    if(ph==='play'){
      if(!joined){ renderJoin(s,true); return; }
      beginPlay(s); return;
    }
    if(ph==='done'){ endPlay(s); renderRank(s); return; }
  }
  function renderWait(){
    if(shownView==='wait') return; shownView='wait';
    timer.hidden=true; showOverlay(true);
    var practice = LIVE ? location.pathname : ROOT+'recreation/';
    $c().innerHTML = head('진행자가 대회를 열면 이 화면이 저절로 바뀝니다.<br>이 화면을 켜 둔 채 기다려 주세요.')+
      '<div class="mx-wait"><span></span><span></span><span></span></div>'+
      '<div class="mx-row"><a class="mx-btn ghost" href="'+esc(ROOT+'recreation/')+'">게임 목록</a>'+
      (LIVE?'<a class="mx-btn ghost" href="'+esc(practice)+'">혼자 연습하기</a>':'')+'</div>';
  }
  function renderJoin(s, late){
    var key='join:'+s.sid+':'+(late?1:0); if(shownView===key) return; shownView=key;
    timer.hidden=true; showOverlay(true);
    var g=GAMES[s.game];
    $c().innerHTML = head(esc(g.unit)+'<br>진행자가 시작하면 모두 동시에 시작해 <b>'+Math.round(s.dur/60000*10)/10+'분</b> 동안 겨룹니다.')+
      (late?'<p class="mx-note">이미 시작했습니다. 지금 참가하면 남은 시간 동안 겨룹니다.</p>':'')+
      '<label class="mx-name"><span>내 이름</span><input id="mxName" maxlength="10" placeholder="순위에 나올 이름" autocomplete="off" value="'+esc(me.name)+'"></label>'+
      '<div id="mxExtra"></div>'+
      '<button type="button" class="mx-btn go" id="mxJoin">참가하기</button>'+
      '<p class="mx-err" id="mxErr" aria-live="polite"></p>';
    if(cfg && cfg.extra){ var box=document.getElementById('mxExtra'); if(cfg.extraLabel){ var l=document.createElement('div'); l.className='mx-lab'; l.textContent=cfg.extraLabel; box.appendChild(l); } box.appendChild(cfg.extra); }
    var inp=document.getElementById('mxName');
    inp.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); join(); } });
    document.getElementById('mxJoin').addEventListener('click',join);
  }
  function join(){
    if(joining) return;
    var s=cur(); if(!s) return;
    var nm=clean(document.getElementById('mxName').value,10), err=document.getElementById('mxErr');
    if(!nm){ err.textContent='이름을 입력해 주세요'; document.getElementById('mxName').focus(); return; }
    if(!cfg){ err.textContent='게임을 준비하고 있습니다. 잠시 후 다시 눌러 주세요'; return; }
    audio(); // 이 터치로 소리를 켭니다
    me.name=nm; try{ localStorage.setItem('mju2026-match-name',nm); }catch(e){}
    joining=true; err.textContent='참가 신청 중…'; document.getElementById('mxJoin').disabled=true;
    var extra = cfg.extraValue ? String(cfg.extraValue()||'') : '';
    postRetry({t:'join',sid:s.sid,pid:me.pid,name:nm,extra:extra},3).then(function(){
      joining=false; setJoined(s.sid); recordAttend(nm);
      // 중계에서 돌아오기 전에도 바로 대기 화면으로
      if(!s.joins[me.pid]){ s.order.push(me.pid); s.joins[me.pid]={name:nm,extra:extra}; }
      else s.joins[me.pid].name=nm;
      shownView=''; view();
    }).catch(function(){
      joining=false; err.textContent='전송에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요'; var b=document.getElementById('mxJoin'); if(b) b.disabled=false;
    });
  }
  // 게임에 참가한 사람은 사무국 '최종 참석 명단'(rsvp/list/)에도 참석으로 올림. 이 기기에서 같은 이름은 한 번만.
  // 명단 화면이 같은 이름(띄어쓰기 무시)을 한 사람으로 묶습니다.
  function recordAttend(nm){
    var key=nm.replace(/\s+/g,'');
    try{ if(localStorage.getItem('mju2026-match-rsvp')===key) return; }catch(e){}
    function go(){
      if(!window.RSVP||!RSVP.supported()) return;
      RSVP.submit({n:nm,a:1,t:Date.now(),d:me.pid,src:'game'}).then(function(){ try{ localStorage.setItem('mju2026-match-rsvp',key); }catch(e){} }).catch(function(){});
    }
    if(window.RSVP){ go(); return; }
    var sc=document.createElement('script'); sc.src=ROOT+'rsvp/rsvp.js'; sc.onload=go; document.head.appendChild(sc);
  }
  function renderJoined(s){
    var n=s.order.length, key='joined:'+s.sid+':'+n+':'+me.name;
    if(shownView===key) return; shownView=key;
    timer.hidden=true; showOverlay(true);
    var names=s.order.map(function(p){ return '<li'+(p===me.pid?' class="mx-me"':'')+'>'+esc(s.joins[p].name)+'</li>'; }).join('');
    $c().innerHTML = head('<b>'+esc(me.name)+'</b>님, 참가 완료!<br>진행자가 시작 버튼을 누르면 모두 동시에 시작합니다.')+
      '<div class="mx-wait"><span></span><span></span><span></span></div>'+
      '<div class="mx-lab">참가자 '+n+'명</div><ul class="mx-names">'+names+'</ul>'+
      '<button type="button" class="mx-btn ghost small" id="mxRename">이름·선택 바꾸기</button>';
    document.getElementById('mxRename').addEventListener('click',function(){ setJoined(''); shownView=''; view(); });
  }
  function renderCount(s){
    var left=Math.ceil((startAt(s)-Date.now())/1000), n=Math.min(3,left);
    var key='count:'+(left>3?'pre':n);
    if(shownView!==key){
      shownView=key; timer.hidden=true; showOverlay(true);
      $c().innerHTML = head(left>3?'곧 시작합니다. 준비하세요!':'')+'<div class="mx-big">'+(left>3?'준비':n)+'</div>';
    }
    if(left<=3 && left!==lastCount && left>0){ lastCount=left; sfx.count(left); vibrate(30); }
  }
  function beginPlay(s){
    timer.hidden=false; showOverlay(false);
    if(shownView!=='play:'+s.sid){
      shownView='play:'+s.sid;
      if(!played[s.sid]){
        played[s.sid]=true; lastBeat=-1;
        if(Date.now()-startAt(s)<1500){ sfx.start(); vibrate(60); }
        try{ cfg.onStart({sid:s.sid, seed:s.sid, name:me.name, remain:endAt(s)-Date.now()}); }catch(e){ console.error(e); }
      }
    }
    tickClock(s);
  }
  function tickClock(s){
    var rem = endAt(s)-Date.now(), sec=Math.ceil(rem/1000);
    document.getElementById('mxClock').textContent = fmtClock(rem);
    timer.classList.toggle('tense', sec<=TENSE);
    timer.classList.toggle('final', sec<=5);
    if(sec<=TENSE && sec>=1 && sec!==lastBeat){ lastBeat=sec; sfx.beat(sec); if(sec<=5) vibrate(40); }
  }
  function endPlay(s){
    if(!played[s.sid] || finished[s.sid]) return;
    finished[s.sid]=true; timer.hidden=true;
    sfx.end(); vibrate([200,80,200]);
    var r=null; try{ r=cfg.onEnd(); }catch(e){ console.error(e); }
    r = r || {k:null, txt:'기록 없음', sub:''};
    myResult[s.sid]=r;
    var msg={t:'fin',sid:s.sid,pid:me.pid,name:me.name,k:(r.k==null||!isFinite(r.k))?null:Math.round(r.k*1000)/1000,txt:clean(r.txt,16),sub:clean(r.sub,30)};
    // 내 기록은 바로 반영
    apply(msg, Date.now()/1000, true);
    postRetry(msg,4).catch(function(){ var e=document.getElementById('mxErr'); if(e) e.textContent='기록 전송에 실패했습니다. 인터넷 연결을 확인해 주세요'; });
    setTimeout(function(){ sfx.rank(); shownView=''; view(); }, 4000);
  }
  function renderRank(s){
    var collecting = Date.now() < endAt(s)+4000;
    var rows=ranking(s), key='rank:'+s.sid+':'+(collecting?1:0)+':'+JSON.stringify(rows.map(function(r){ return [r.pid,r.k,r.rank]; }));
    if(shownView===key) return; shownView=key;
    timer.hidden=true; showOverlay(true);
    var mine=null; rows.forEach(function(r){ if(r.pid===me.pid) mine=r; });
    var ranked=rows.filter(function(r){ return r.rank!=null; }).length;
    var top = collecting ? '<div class="mx-big small">종료!</div><p class="mx-sub">기록을 모으고 있습니다…</p>' :
      (mine && mine.rank ? '<div class="mx-mine"><span>내 순위</span><b>'+mine.rank+'<small>위</small></b><em>'+esc(mine.txt)+' · '+ranked+'명 중</em></div>' :
       (played[s.sid]? '<div class="mx-mine"><span>내 기록</span><b class="no">기록 없음</b></div>':''));
    var list = rows.map(function(r){
      return '<li class="'+(r.pid===me.pid?'mx-me ':'')+(r.rank&&r.rank<=3?'mx-top':'')+'"><span class="n">'+(r.rank||'-')+'</span>'+
        '<span class="nm">'+esc(r.name)+'<small>'+esc(r.pending?(collecting?'기록 기다리는 중':''):r.sub)+'</small></span><span class="v">'+esc(r.k==null?(r.pending&&collecting?'':'기록 없음'):r.txt)+'</span></li>';
    }).join('');
    $c().innerHTML = head(collecting?'':'최종 순위')+top+
      (collecting?'':'<ol class="mx-rank">'+(list||'<li><span class="nm"><small>기록이 없습니다</small></span></li>')+'</ol>')+
      '<p class="mx-err" id="mxErr"></p>'+
      '<p class="mx-note">진행자가 다음 대회를 열면 이 화면이 저절로 바뀝니다.</p>'+
      '<div class="mx-row"><a class="mx-btn ghost" href="'+esc(ROOT+'recreation/')+'">게임 목록</a><a class="mx-btn ghost" href="'+esc(location.pathname)+'">혼자 연습하기</a></div>';
  }

  Core.onEvent(function(ev,m,isLive){
    if(!replayDone) return;
    if(ev==='open'){ shownView=''; lastCount=99; }
    if(ev==='stop'){ var s=cur(); if(s && played[s.sid] && !finished[s.sid]){ finished[s.sid]=true; try{ cfg.onEnd(); }catch(e){} } shownView=''; }
    view();
  });
  Core.onReady(function(){ shownView=''; view(); setInterval(function(){
    var s=cur(), ph=phase(s);
    if(ph==='count'||ph==='play'||(ph==='done'&&played[s.sid]&&!finished[s.sid])) view();
    else if(ph==='done' && Date.now()<endAt(s)+6000) view();
  },200); });
  document.addEventListener('visibilitychange',function(){ if(!document.hidden && replayDone){ shownView=''; view(); } });

  window.Match = {
    active:true, game:LIVE, core:Core,
    // 게임이 준비되면 부릅니다: {onStart(info), onEnd() → {k,txt,sub}, extra: 요소, extraLabel, extraValue()}
    init:function(c){ cfg=c; if(replayDone){ shownView=''; view(); } },
    name:function(){ return me.name; },
    remaining:function(){ var s=cur(); return s? Math.max(0,endAt(s)-Date.now()) : 0; },
    playing:function(){ var s=cur(); return !!(s && played[s.sid] && !finished[s.sid] && phase(s)==='play'); },
    seed:function(str){ var h=2166136261>>>0; str=String(str); for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h; }
  };
  connect();
})();
