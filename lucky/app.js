/* 행운권 추첨 — 누구나 추첨하기를 누를 수 있고, 모든 화면이 ntfy.sh 공개 중계의 같은 메시지 순서로 같은 결과를 보여 줍니다.
   먼저 도착한 추첨이 끝나기 전에 들어온 추첨과 이미 뽑힌 번호는 모든 화면에서 똑같이 무시됩니다.
   범위·상품·취소 같은 설정은 비밀번호로 열리는 설정 화면(host)에서만 서명해 보낼 수 있습니다. */
(function(){
  'use strict';
  var MODE = document.body.getAttribute('data-mode'); // 'host' | 'viewer'
  var qs = new URLSearchParams(location.search);
  var RELAY = qs.get('relay') || 'https://ntfy.sh';
  var TOPIC = 'mju2026-lucky-3iLbgWbp19jiFa';
  var PUB = {kty:'EC',crv:'P-256',x:'3jefeCEjbUNLVvSL0sGbUrub34FehVTEgeKm-Su53q0',y:'OMSlxyXg7ZkssVBFd-18BwxpESjfix7Zh7iADeKBWyA',ext:true};
  var ENC = {salt:'dYeNKtgpPC4rRDRQ2RbODA==',iv:'uR/mUCibq0aZpLjp',ct:'rC1w7V/x1ET7pQn1dd5VnPz+ZA7vANyFkwixbnGEPOJXY+yeKc1+s+BWONTn1eAakwWQe0faTmTg9osv1EzIdtqtj8ojBXE48+Ga3W7EaIFdYeK+0cr5tn4l6OPcwnX8uHP0fkVlxhMyBLEGe8/cNsQ1M2+NNdK3i3/MhkmeI6IUEQeQ7FAXlneCSPY2GaVWiDBH/gBkdw+v1fU/ARO+aOj6WrhyTD4Ef2kUqiEQVoNmHMHrVjX6Xm6urfhXkiMyPTa4Uopp+3OF5Ui79Fl0ZEk4GOANE9G7csRoXBo1'};

  var $ = function(id){ return document.getElementById(id); };
  var subtle = window.crypto && crypto.subtle;
  function b64d(s){ var b=atob(s), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
  function b64e(buf){ var u=new Uint8Array(buf), s=''; for(var i=0;i<u.length;i++) s+=String.fromCharCode(u[i]); return btoa(s); }
  function rand(n){ if(window.crypto&&crypto.getRandomValues){ var u=new Uint32Array(1), lim=Math.floor(4294967296/n)*n;
      do{ crypto.getRandomValues(u); }while(u[0]>=lim); return u[0]%n; } return Math.floor(Math.random()*n); }

  /* ---------------- sound (Web Audio, synthesized; no recordings) ---------------- */
  var ctx=null, noiseBuf=null, master=null, rollNodes=[];
  var soundOn = MODE==='host';
  function audio(){
    if(!ctx){ var AC=window.AudioContext||window.webkitAudioContext; if(!AC) return null; ctx=new AC();
      noiseBuf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate); var d=noiseBuf.getChannelData(0);
      for(var i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
    if(ctx.state==='suspended') ctx.resume(); return ctx;
  }
  function snare(t,gain,out){
    var n=ctx.createBufferSource(); n.buffer=noiseBuf; n.playbackRate.value=0.9+Math.random()*0.2;
    var bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=2600+Math.random()*600; bp.Q.value=0.7;
    var hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=700;
    var g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(gain,t+0.003); g.gain.exponentialRampToValueAtTime(0.0001,t+0.11);
    n.connect(bp); bp.connect(hp); hp.connect(g); g.connect(out); n.start(t,Math.random()*1.5); n.stop(t+0.13);
    var o=ctx.createOscillator(); o.type='triangle'; o.frequency.setValueAtTime(220,t); o.frequency.exponentialRampToValueAtTime(150,t+0.06);
    var og=ctx.createGain(); og.gain.setValueAtTime(gain*0.45,t); og.gain.exponentialRampToValueAtTime(0.0001,t+0.07);
    o.connect(og); og.connect(out); o.start(t); o.stop(t+0.08);
  }
  function timpani(t,freq,gain,len,out){
    var o=ctx.createOscillator(); o.type='sine'; o.frequency.setValueAtTime(freq*1.08,t); o.frequency.exponentialRampToValueAtTime(freq,t+0.08);
    var g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(gain,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t+len+0.05);
  }
  function stopRoll(){ if(master){ try{ master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0,ctx.currentTime); master.disconnect(); }catch(e){} master=null; } }
  function drumRoll(sec,extra){
    stopRoll(); if(!soundOn||!audio()) return;
    master=ctx.createGain(); master.gain.value=0.9;
    var comp=ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
    var t0=ctx.currentTime+0.05, t=t0, end=t0+sec+(extra||0);
    while(t<end){
      var p=Math.min(1,(t-t0)/sec);
      var rate=14+p*10, gain=0.12+0.55*Math.pow(p,1.6);
      snare(t,gain*(0.85+Math.random()*0.3),master);
      if(Math.floor((t-t0)*2)!==Math.floor((t-t0+1/rate)*2)) timpani(t,62,0.18+0.4*p,0.45,master);
      t+=1/rate*(0.92+Math.random()*0.16);
    }
  }
  function hit(){
    if(!soundOn||!audio()) return;
    stopRoll();
    var out=ctx.createGain(); out.gain.value=0.9; var comp=ctx.createDynamicsCompressor(); out.connect(comp); comp.connect(ctx.destination);
    var t=ctx.currentTime+0.01;
    snare(t,1,out); timpani(t,55,0.9,0.9,out);
    var n=ctx.createBufferSource(); n.buffer=noiseBuf;
    var hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=5000;
    var g=ctx.createGain(); g.gain.setValueAtTime(0.55,t); g.gain.exponentialRampToValueAtTime(0.0001,t+1.9);
    n.connect(hp); hp.connect(g); g.connect(out); n.start(t); n.stop(t+2);
    [261.6,329.6,392,523.3].forEach(function(f){
      var o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=f;
      var lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.setValueAtTime(900,t+0.05); lp.frequency.linearRampToValueAtTime(2200,t+0.25);
      var og=ctx.createGain(), s=t+0.06;
      og.gain.setValueAtTime(0.0001,s); og.gain.exponentialRampToValueAtTime(0.07,s+0.05); og.gain.setValueAtTime(0.07,s+0.9); og.gain.exponentialRampToValueAtTime(0.0001,s+1.8);
      o.connect(lp); lp.connect(og); og.connect(out); o.start(s); o.stop(s+1.9);
    });
  }

  /* ---------------- spinning numbers ---------------- */
  var spinStop=null;
  function spin(sec,candidates){
    if(spinStop) spinStop();
    var num=$('num'); num.className='num rolling'; $('unit').hidden=true;
    var start=performance.now(), last=-1, alive=true;
    spinStop=function(){ alive=false; spinStop=null; };
    (function tick(now){
      if(!alive) return;
      var e=(now-start)/1000, prog=Math.min(1,e/sec);
      var interval=0.045+Math.pow(prog,3)*0.32;
      if(e-last>=interval && candidates.length){ last=e; num.textContent=String(candidates[rand(candidates.length)]); }
      requestAnimationFrame(tick);
    })(start);
  }

  /* ---------------- shared state (rebuilt identically on every screen from the relay's message order) ---------------- */
  var MAXN = 40;            // 행운권은 1~40번 고정
  var cfg = {from:1,to:MAXN,exclude:'',prize:'',noRepeat:true,dur:5};
  var winners = [];          // [{n,p}]
  var lastStart = {time:0,dur:0};   // relay (server) time of the last accepted draw
  var busy = false, myId = Math.random().toString(36).slice(2,10);
  var sawCfg = false, replayDone = false;

  function excluded(){
    var set={}; (cfg.exclude||'').split(/[,\s]+/).forEach(function(p){
      if(!p) return; var m=p.match(/^(\d+)\s*[-~]\s*(\d+)$/);
      if(m){ var x=+m[1], y=+m[2]; if(x>y){ var t=x; x=y; y=t; } for(var i=x;i<=y&&i-x<100000;i++) set[i]=1; }
      else if(/^\d+$/.test(p)) set[+p]=1;
    }); return set;
  }
  function pool(){
    var ex=excluded(), won={}, out=[];
    if(cfg.noRepeat) winners.forEach(function(w){ won[w.n]=1; });
    for(var i=cfg.from;i<=cfg.to;i++) if(!ex[i]&&!won[i]) out.push(i);
    return out;
  }

  function setMsg(t,dim){ var m=$('msg'); m.textContent=t; m.className=dim?'msg dim':'msg'; }
  function showIdle(){ var n=$('num'); n.className='num idle'; n.textContent='?'; $('unit').hidden=true; }
  function showWinner(w,animate){
    var n=$('num'); n.textContent=String(w); n.className='num';
    if(animate){ void n.offsetWidth; n.className='num won'; }
    $('unit').hidden=false;
  }
  function renderList(){
    var ol=$('list'); ol.innerHTML='';
    winners.forEach(function(w){
      var li=document.createElement('li'), b=document.createElement('b'); b.textContent=w.n; li.appendChild(b);
      if(w.p){ var sp=document.createElement('span'); sp.textContent=w.p; li.appendChild(sp); }
      ol.appendChild(li);
    });
    $('empty').hidden = winners.length>0;
  }
  function renderIdle(){
    renderList();
    if(busy) return;
    $('prize').textContent=cfg.prize||'';
    var left=pool().length;
    $('go').disabled = left===0;
    if(winners.length){ var w=winners[winners.length-1]; showWinner(w.n,false); setMsg(left? '직전 당첨: '+w.n+'번' : '추첨할 번호가 모두 뽑혔습니다',true); }
    else { showIdle(); setMsg(left? '누구나 추첨하기를 누르면 모든 화면에서 함께 추첨됩니다' : '추첨할 번호가 없습니다',true); }
    if(MODE==='host') hostStat();
  }

  /* ---------------- relay ---------------- */
  var connected=false;
  function setLive(cls,text){ var l=$('live'); if(!l) return; l.className='live '+cls; $('liveText').textContent=text; }
  function post(env){
    return fetch(RELAY+'/'+TOPIC,{method:'POST',body:JSON.stringify(env)}).then(function(r){
      if(!r.ok) throw new Error(r.status); return true;
    });
  }

  var verifyKey=null;
  function getVerifyKey(){
    if(verifyKey) return Promise.resolve(verifyKey);
    return subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify']).then(function(k){ verifyKey=k; return k; });
  }

  // apply one message; time = relay server time (seconds), live = arrived after the replay
  var revealTimer=null;
  function apply(m,time,live){
    if(m.t==='cfg'){                                   // signed by the organiser page only
      var c=m.cfg||{}; sawCfg=true;
      cfg={from:1,to:MAXN,exclude:String(c.exclude||''),prize:String(c.prize||''),noRepeat:c.noRepeat!==false,dur:Math.min(15,Math.max(2,+c.dur||5))};
      if(Array.isArray(m.winners)) winners=m.winners.map(function(w){ return {n:+w.n,p:String(w.p||'')}; });
      if(MODE==='host') hostLoad();
      if(!busy) renderIdle(); else renderList();
      return;
    }
    if(m.t==='start'){                                 // anyone may send this
      var n=+m.n;
      if(time < lastStart.time + lastStart.dur) return;          // another draw is still running → ignored everywhere
      if(pool().indexOf(n)<0) return;                            // out of range, excluded or already won → ignored everywhere
      var dur=cfg.dur, prize=cfg.prize, cand=pool();
      lastStart={time:time,dur:dur};
      winners.push({n:n,p:prize});
      var elapsed=Date.now()/1000-time;
      if(live && elapsed < dur+3){
        var left=Math.max(0.8,dur-Math.max(0,elapsed));
        busy=true; $('go').disabled=true; $('prize').textContent=prize;
        if(MODE==='host'){ $('panel').classList.remove('open'); }
        setMsg(m.by===myId?'두구두구두구…':'두구두구두구…'); drumRoll(left); spin(left,cand);
        clearTimeout(revealTimer);
        revealTimer=setTimeout(function(){
          if(spinStop) spinStop(); hit(); busy=false;
          showWinner(n,true); renderList();
          $('go').disabled = pool().length===0;
          setMsg('축하합니다! '+n+'번 행운권 당첨입니다');
          if(MODE==='host') hostStat();
        },left*1000);
        renderList(); // list shows winner only after reveal: remove the last item until then
        var ol=$('list'); if(ol.lastChild) ol.removeChild(ol.lastChild); $('empty').hidden=winners.length>1;
      } else if(!busy){ renderIdle(); }
      return;
    }
  }

  var chain=Promise.resolve();
  function onRelay(d,live){
    chain=chain.then(function(){
      var env; try{ env=JSON.parse(d.message); }catch(e){ return; }
      if(!env||typeof env.p!=='string') return;
      var m; try{ m=JSON.parse(env.p); }catch(e){ return; }
      if(!m||typeof m!=='object') return;
      if(m.t==='start'){ apply(m,d.time,live); return; }
      if(typeof env.s!=='string') return;
      return getVerifyKey().then(function(k){
        return subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64d(env.s),new TextEncoder().encode(env.p));
      }).then(function(ok){ if(ok) apply(m,d.time,live); });
    }).catch(function(){});
  }

  function connect(){
    if(!subtle||!window.EventSource){ setLive('off','이 브라우저는 실시간 추첨을 지원하지 않습니다'); return; }
    setLive('','연결 중…');
    var es=new EventSource(RELAY+'/'+TOPIC+'/sse?since=12h'), openedAt=0, replayTimer=null;
    function endReplay(){ if(replayDone) return; replayDone=true; chain.then(function(){ renderIdle(); if(MODE==='host') hostReady(); }); }
    es.addEventListener('open',function(){
      connected=true; setLive('on','실시간 연결됨'); openedAt=Date.now();
      clearTimeout(replayTimer); replayTimer=setTimeout(endReplay,1200);
      chain.then(function(){ if(!busy) $('go').disabled = pool().length===0; });
    });
    es.onmessage=function(ev){
      var d; try{ d=JSON.parse(ev.data); }catch(e){ return; }
      if(d.event!=='message'||typeof d.message!=='string') return;
      // messages streamed within the first moment after connecting are the cached history
      var live = replayDone || (Date.now()/1000 - d.time) < 2;
      if(!replayDone){ clearTimeout(replayTimer); replayTimer=setTimeout(endReplay,400); }
      onRelay(d,live);
    };
    es.onerror=function(){ connected=false; setLive('off','연결이 끊겨 다시 연결하는 중…'); };
  }

  /* ---------------- 추첨하기 (any screen) ---------------- */
  var pressLock=0;
  function press(){
    if(busy||Date.now()<pressLock) return;
    if(!connected){ setMsg('아직 추첨 서버에 연결되지 않았습니다. 인터넷 연결을 확인하고 잠시 후 다시 눌러 주세요',true); return; }
    chain.then(function(){
      var p=pool(); if(!p.length){ renderIdle(); return; }
      pressLock=Date.now()+2500; $('go').disabled=true; setMsg('추첨을 시작합니다…',true);
      audio(); // unlock sound on this tap
      var n=p[rand(p.length)];
      post({p:JSON.stringify({t:'start',n:n,by:myId})}).catch(function(){
        pressLock=0; if(!busy){ $('go').disabled=false; setMsg('전송에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요',true); }
      });
      setTimeout(function(){ if(!busy){ $('go').disabled = pool().length===0; if($('msg').textContent==='추첨을 시작합니다…') renderIdle(); } },2600);
    });
  }
  $('go').addEventListener('click',press);
  document.addEventListener('keydown',function(e){
    if(MODE==='host'&&($('panel').classList.contains('open')||!$('lock').hidden)) return;
    if(e.target&&/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)&&e.target.id!=='go') return;
    if(e.key===' '||e.key==='Enter'){ e.preventDefault(); press(); }
  });

  /* ---------------- buttons ---------------- */
  $('soundBtn').textContent = soundOn ? '소리 켜짐' : '소리 켜기';
  $('soundBtn').setAttribute('aria-pressed', soundOn);
  if(!soundOn) $('soundBtn').classList.add('solid');
  $('soundBtn').addEventListener('click',function(){
    soundOn=!soundOn; this.textContent=soundOn?'소리 켜짐':'소리 꺼짐'; this.setAttribute('aria-pressed',soundOn);
    this.classList.remove('solid'); if(soundOn) audio(); else stopRoll();
  });
  $('fsBtn').addEventListener('click',function(){
    var d=document; if(!d.fullscreenElement&&!d.webkitFullscreenElement){ var r=d.documentElement; (r.requestFullscreen||r.webkitRequestFullscreen||function(){}).call(r); }
    else { (d.exitFullscreen||d.webkitExitFullscreen||function(){}).call(d); }
  });

  /* ---------------- organiser page: settings, undo, reset (signed) ---------------- */
  var signKey=null;
  function hostStat(){ if(MODE!=='host') return; $('stat').innerHTML='추첨 대상 <b>'+pool().length+'</b>장 · 지금까지 당첨 <b>'+winners.length+'</b>명'; }
  function hostLoad(){ if(MODE!=='host'||$('panel').classList.contains('open')) return;
    $('exclude').value=cfg.exclude; $('prizeName').value=cfg.prize; $('noRepeat').checked=cfg.noRepeat; $('dur').value=cfg.dur; hostStat(); }
  function hostSend(withWinners,list){
    if(!signKey) return Promise.resolve();
    var m={t:'cfg',cfg:cfg}; if(withWinners) m.winners=list;
    var p=JSON.stringify(m);
    return subtle.sign({name:'ECDSA',hash:'SHA-256'},signKey,new TextEncoder().encode(p)).then(function(sig){
      return post({p:p,s:b64e(sig)});
    }).then(function(){ try{ localStorage.setItem('mju2026-lucky-cfg',JSON.stringify(cfg)); }catch(e){} })
      .catch(function(){ setLive('off','설정 전송 실패 (인터넷 확인)'); });
  }
  function hostReady(){
    // nothing in the relay's 12-hour memory yet → send the organiser's last settings so every screen agrees
    if(signKey&&!sawCfg){ try{ var c=JSON.parse(localStorage.getItem('mju2026-lucky-cfg')||'null'); if(c){ cfg=c; cfg.from=1; cfg.to=MAXN; } }catch(e){} hostSend(true,winners); }
  }
  if(MODE==='host'){
    function readForm(){
      var d=parseFloat($('dur').value);
      return {from:1,to:MAXN,exclude:$('exclude').value.trim(),prize:$('prizeName').value.trim(),noRepeat:$('noRepeat').checked,dur:isNaN(d)?5:Math.min(15,Math.max(2,d))};
    }
    function closePanel(){ $('panel').classList.remove('open'); $('setBtn').setAttribute('aria-expanded','false'); }
    function applyForm(){ if(busy) return; cfg=readForm(); hostSend(false); renderIdle(); }
    $('setBtn').addEventListener('click',function(){
      var o=$('panel').classList.toggle('open'); this.setAttribute('aria-expanded',o?'true':'false'); if(!o) applyForm();
    });
    $('closePanel').addEventListener('click',function(){ closePanel(); applyForm(); });
    $('undoBtn').addEventListener('click',function(){
      if(busy||!winners.length) return; hostSend(true,winners.slice(0,-1)); closePanel();
    });
    var armed=0;
    $('resetBtn').addEventListener('click',function(){
      if(busy) return; var b=this;
      if(Date.now()-armed>4000){ armed=Date.now(); b.textContent='한 번 더 누르면 지웁니다'; setTimeout(function(){ b.textContent='기록 모두 지우기'; },4000); return; }
      armed=0; b.textContent='기록 모두 지우기'; hostSend(true,[]); closePanel();
    });
    function unlock(pin){
      return subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']).then(function(b){
        return subtle.deriveKey({name:'PBKDF2',salt:b64d(ENC.salt),iterations:300000,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
      }).then(function(k){ return subtle.decrypt({name:'AES-GCM',iv:b64d(ENC.iv)},k,b64d(ENC.ct)); })
        .then(function(plain){ return subtle.importKey('jwk',JSON.parse(new TextDecoder().decode(plain)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']); });
    }
    function opened(key,pin){
      signKey=key; $('lock').hidden=true; try{ sessionStorage.setItem('mju2026-lucky-pin',pin); }catch(e){}
      hostLoad(); if(replayDone) hostReady();
    }
    $('lockForm').addEventListener('submit',function(e){
      e.preventDefault(); var pin=$('pin').value.trim(); if(!pin) return;
      $('lockErr').textContent='확인 중…';
      unlock(pin).then(function(k){ opened(k,pin); }).catch(function(){ $('lockErr').textContent='비밀번호가 맞지 않습니다'; $('pin').select(); });
    });
    if(!subtle) $('lockErr').textContent='이 브라우저에서는 설정 화면을 쓸 수 없습니다 (https 주소로 열어 주세요)';
    else { try{ var saved=sessionStorage.getItem('mju2026-lucky-pin'); if(saved) unlock(saved).then(function(k){ opened(k,saved); }).catch(function(){}); }catch(e){} }
  }

  /* ---------------- 당첨자 초기화 (추첨 화면, 비밀번호 확인 후 모든 화면에 반영) ---------------- */
  function unlockKey(pin){
    return subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']).then(function(b){
      return subtle.deriveKey({name:'PBKDF2',salt:b64d(ENC.salt),iterations:300000,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
    }).then(function(k){ return subtle.decrypt({name:'AES-GCM',iv:b64d(ENC.iv)},k,b64d(ENC.ct)); })
      .then(function(plain){ return subtle.importKey('jwk',JSON.parse(new TextDecoder().decode(plain)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']); });
  }
  if($('resetOpen')){
    var box=$('resetBox');
    function closeBox(){ box.hidden=true; $('resetPin').value=''; $('resetErr').textContent=''; }
    $('resetOpen').addEventListener('click',function(){
      if(busy){ return; }
      box.hidden=false; $('resetErr').textContent=''; setTimeout(function(){ $('resetPin').focus(); },50);
    });
    $('resetCancel').addEventListener('click',closeBox);
    box.addEventListener('click',function(e){ if(e.target===box) closeBox(); });
    $('resetForm').addEventListener('submit',function(e){
      e.preventDefault(); var pin=$('resetPin').value.trim(); if(!pin) return;
      if(busy){ $('resetErr').textContent='추첨이 끝난 뒤에 다시 눌러 주세요'; return; }
      $('resetErr').textContent='확인 중…';
      unlockKey(pin).then(function(key){
        var p=JSON.stringify({t:'cfg',cfg:cfg,winners:[]});
        return subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(p)).then(function(sig){
          return post({p:p,s:b64e(sig)}).then(function(){ closeBox(); setMsg('당첨자 기록을 초기화했습니다',true); },
            function(){ $('resetErr').textContent='전송에 실패했습니다. 인터넷 연결을 확인해 주세요'; });
        });
      },function(){ $('resetErr').textContent='비밀번호가 맞지 않습니다'; $('resetPin').select(); });
    });
  }

  renderList(); showIdle(); setMsg('연결 중입니다…',true);
  connect();
})();
