/* 행운권 추첨 — 진행자 화면(host)과 관람 화면(viewer) 공용 스크립트.
   진행자가 추첨하면 서명된 메시지를 ntfy.sh 공개 중계 서버로 보내고, 관람 화면은 그것을 실시간으로 받아 같은 연출을 보여 줍니다.
   메시지는 진행자 비밀번호로만 풀리는 개인키로 서명되어, 주소를 아는 다른 사람이 가짜 번호를 보내도 관람 화면은 무시합니다. */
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

  /* ---------------- shared state ---------------- */
  var KEY = 'mju2026-lucky-v2';
  var state = {from:1,to:40,exclude:'',prize:'',noRepeat:true,dur:5,winners:[]};
  if(MODE==='host'){ try{ var s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s) for(var k in s) state[k]=s[k]; }catch(e){} }
  function save(){ if(MODE==='host') try{ localStorage.setItem(KEY,JSON.stringify(state)); }catch(e){} }

  function excluded(){
    var set={}; (state.exclude||'').split(/[,\s]+/).forEach(function(p){
      if(!p) return; var m=p.match(/^(\d+)\s*[-~]\s*(\d+)$/);
      if(m){ var x=+m[1], y=+m[2]; if(x>y){ var t=x; x=y; y=t; } for(var i=x;i<=y&&i-x<100000;i++) set[i]=1; }
      else if(/^\d+$/.test(p)) set[+p]=1;
    }); return set;
  }
  function pool(){
    var ex=excluded(), won={}, out=[];
    if(state.noRepeat) state.winners.forEach(function(w){ won[w.n]=1; });
    for(var i=state.from;i<=state.to;i++) if(!ex[i]&&!won[i]) out.push(i);
    return out;
  }

  var busy=false;
  function setMsg(t,dim){ var m=$('msg'); m.textContent=t; m.className=dim?'msg dim':'msg'; }
  function showIdle(){ var n=$('num'); n.className='num idle'; n.textContent='?'; $('unit').hidden=true; }
  function showWinner(w,animate){
    var n=$('num'); n.textContent=String(w); n.className='num';
    if(animate){ void n.offsetWidth; n.className='num won'; }
    $('unit').hidden=false;
  }
  function renderList(){
    $('prize').textContent = busy||MODE==='host' ? (state.prize||'') : ($('prize').textContent);
    var ol=$('list'); ol.innerHTML='';
    state.winners.forEach(function(w){
      var li=document.createElement('li'), b=document.createElement('b'); b.textContent=w.n; li.appendChild(b);
      if(w.p){ var sp=document.createElement('span'); sp.textContent=w.p; li.appendChild(sp); }
      ol.appendChild(li);
    });
    $('empty').hidden = state.winners.length>0;
  }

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

  /* ---------------- buttons shared by both screens ---------------- */
  $('soundBtn').textContent = soundOn ? '소리 켜짐' : '소리 켜기';
  $('soundBtn').setAttribute('aria-pressed', soundOn);
  $('soundBtn').addEventListener('click',function(){
    soundOn=!soundOn; this.textContent=soundOn?'소리 켜짐':'소리 꺼짐'; this.setAttribute('aria-pressed',soundOn);
    this.classList.remove('solid');
    if(soundOn){ audio(); } else { stopRoll(); }
  });
  $('fsBtn').addEventListener('click',function(){
    var d=document; if(!d.fullscreenElement&&!d.webkitFullscreenElement){ var r=d.documentElement; (r.requestFullscreen||r.webkitRequestFullscreen||function(){}).call(r); }
    else { (d.exitFullscreen||d.webkitExitFullscreen||function(){}).call(d); }
  });

  function setLive(cls,text){ var l=$('live'); if(!l) return; l.className='live '+cls; $('liveText').textContent=text; }

  /* =====================================================================
     HOST
     ===================================================================== */
  if(MODE==='host'){
    var signKey=null, lastSent=0;
    function nextSeq(){ var t=Date.now(); lastSent = t>lastSent ? t : lastSent+1; return lastSent; }

    function unlock(pin){
      var base;
      return subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']).then(function(b){
        return subtle.deriveKey({name:'PBKDF2',salt:b64d(ENC.salt),iterations:300000,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
      }).then(function(k){
        return subtle.decrypt({name:'AES-GCM',iv:b64d(ENC.iv)},k,b64d(ENC.ct));
      }).then(function(plain){
        var jwk=JSON.parse(new TextDecoder().decode(plain));
        return subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
      });
    }
    function publish(obj){
      if(!signKey) return Promise.resolve(false);
      var p=JSON.stringify(obj);
      return subtle.sign({name:'ECDSA',hash:'SHA-256'},signKey,new TextEncoder().encode(p)).then(function(sig){
        return fetch(RELAY+'/'+TOPIC,{method:'POST',body:JSON.stringify({p:p,s:b64e(sig)})});
      }).then(function(r){
        if(r.ok){ setLive('on','휴대폰 화면에 전송 중'); return true; }
        setLive('off','휴대폰 전송 실패 ('+r.status+')'); return false;
      }).catch(function(){ setLive('off','휴대폰 전송 실패 (인터넷 확인)'); return false; });
    }
    function slim(){ return state.winners.map(function(w){ return {n:w.n,p:w.p||''}; }); }
    function sendState(){ return publish({t:'state',seq:nextSeq(),prize:state.prize,winners:slim()}); }

    function load(){ $('from').value=state.from; $('to').value=state.to; $('exclude').value=state.exclude;
      $('prizeName').value=state.prize; $('noRepeat').checked=state.noRepeat; $('dur').value=state.dur; }
    function read(){
      var a=parseInt($('from').value,10), b=parseInt($('to').value,10);
      if(isNaN(a)) a=1; if(isNaN(b)) b=a; if(a>b){ var t=a; a=b; b=t; }
      state.from=a; state.to=b; state.exclude=$('exclude').value.trim(); state.prize=$('prizeName').value.trim();
      state.noRepeat=$('noRepeat').checked; var d=parseFloat($('dur').value); state.dur=isNaN(d)?5:Math.min(15,Math.max(2,d));
      save(); render();
    }
    function render(){
      renderList();
      var p=pool();
      $('stat').innerHTML='추첨 대상 <b>'+p.length+'</b>장 · 지금까지 당첨 <b>'+state.winners.length+'</b>명';
      if(!busy){ $('go').disabled=p.length===0; if(p.length===0) setMsg('추첨할 번호가 남아 있지 않습니다',true); }
    }

    function draw(){
      if(busy||!signKey) return; read();
      var p=pool(); if(!p.length){ render(); return; }
      busy=true; $('go').disabled=true; $('panel').classList.remove('open'); $('setBtn').setAttribute('aria-expanded','false');
      var winner=p[rand(p.length)], sec=state.dur;
      publish({t:'start',seq:nextSeq(),dur:sec,prize:state.prize,pool:p.length<=400?p:p.slice(0,400),winners:slim()});
      setMsg('두구두구두구…'); drumRoll(sec); spin(sec,p);
      setTimeout(function(){
        if(spinStop) spinStop(); hit();
        state.winners.push({n:winner,p:state.prize,t:Date.now()}); save();
        showWinner(winner,true);
        setMsg('축하합니다! '+winner+'번 행운권 당첨입니다');
        busy=false; render();
        publish({t:'result',seq:nextSeq(),n:winner,prize:state.prize,winners:slim()});
      }, sec*1000);
    }

    $('go').addEventListener('click',draw);
    document.addEventListener('keydown',function(e){
      if($('panel').classList.contains('open')||!signKey) return;
      if(e.target&&/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)&&e.target.id!=='go') return;
      if(e.key===' '||e.key==='Enter'){ e.preventDefault(); draw(); }
    });
    $('setBtn').addEventListener('click',function(){
      var o=$('panel').classList.toggle('open'); this.setAttribute('aria-expanded',o?'true':'false'); if(!o) read();
    });
    $('closePanel').addEventListener('click',function(){ read(); $('panel').classList.remove('open'); $('setBtn').setAttribute('aria-expanded','false'); });
    ['from','to','exclude','prizeName','noRepeat','dur'].forEach(function(id){ $(id).addEventListener('change',read); });
    $('undoBtn').addEventListener('click',function(){
      if(busy||!state.winners.length) return; state.winners.pop(); save();
      showIdle(); setMsg('마지막 당첨을 취소했습니다',true); render(); sendState();
    });
    var armed=0;
    $('resetBtn').addEventListener('click',function(){
      if(busy) return; var b=this;
      if(Date.now()-armed>4000){ armed=Date.now(); b.textContent='한 번 더 누르면 지웁니다'; setTimeout(function(){ b.textContent='기록 모두 지우기'; },4000); return; }
      armed=0; b.textContent='기록 모두 지우기'; state.winners=[]; save();
      showIdle(); setMsg('버튼을 누르면 추첨을 시작합니다',true); render(); sendState();
    });

    // lock screen
    function opened(key){
      signKey=key; $('lock').hidden=true; try{ sessionStorage.setItem('mju2026-lucky-pin',$('pin').value||sessionStorage.getItem('mju2026-lucky-pin')); }catch(e){}
      setLive('','휴대폰 화면 연결 확인 중'); sendState(); $('go').focus();
    }
    $('lockForm').addEventListener('submit',function(e){
      e.preventDefault(); var pin=$('pin').value.trim(); if(!pin) return;
      $('lockErr').textContent='확인 중…';
      unlock(pin).then(opened).catch(function(){ $('lockErr').textContent='비밀번호가 맞지 않습니다'; $('pin').select(); });
    });
    load(); render();
    if(state.winners.length){ var w=state.winners[state.winners.length-1]; showWinner(w.n,false); setMsg('직전 당첨: '+w.n+'번',true); }
    if(!subtle){ $('lockErr').textContent='이 브라우저에서는 진행자 화면을 쓸 수 없습니다 (https 주소로 열어 주세요)'; }
    else { try{ var saved=sessionStorage.getItem('mju2026-lucky-pin'); if(saved) unlock(saved).then(opened).catch(function(){}); }catch(e){} }
    return;
  }

  /* =====================================================================
     VIEWER (휴대폰 관람 화면)
     ===================================================================== */
  var verifyKey=null, lastSeq=0, waitingResult=null, prizeNow='';
  function getVerifyKey(){
    if(verifyKey) return Promise.resolve(verifyKey);
    return subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify']).then(function(k){ verifyKey=k; return k; });
  }
  function applyWinners(list){ state.winners=(list||[]).map(function(w){ return {n:w.n,p:w.p}; }); renderList(); }
  function setPrize(p){ prizeNow=p||''; $('prize').textContent=prizeNow; }
  function fresh(seq,windowMs){ return Math.abs(Date.now()-seq) < windowMs; }

  function handle(m){
    if(!m||typeof m.seq!=='number'||m.seq<=lastSeq) return;
    lastSeq=m.seq;
    if(m.t==='start'){
      applyWinners(m.winners); setPrize(m.prize);
      var dur=Math.min(15,Math.max(2,+m.dur||5));
      if(fresh(m.seq,dur*1000+20000)){
        busy=true; setMsg('두구두구두구…');
        var left=Math.max(0.5,dur-(Date.now()-m.seq)/1000);
        spin(left,(m.pool&&m.pool.length)?m.pool:[1]); drumRoll(left,4);
        clearTimeout(waitingResult);
        waitingResult=setTimeout(function(){ if(busy){ busy=false; if(spinStop) spinStop(); stopRoll(); showIdle(); setMsg('결과를 기다리는 중입니다',true); } },(left+25)*1000);
      }
      return;
    }
    if(m.t==='result'){
      clearTimeout(waitingResult);
      var animate=busy || fresh(m.seq,8000);
      busy=false; if(spinStop) spinStop();
      applyWinners(m.winners); setPrize(m.prize);
      if(animate) hit(); else stopRoll();
      showWinner(m.n,animate);
      setMsg(animate ? '축하합니다! '+m.n+'번 행운권 당첨입니다' : '직전 당첨: '+m.n+'번', !animate);
      return;
    }
    if(m.t==='state'){
      if(busy) return; // a state refresh never interrupts a draw in progress
      applyWinners(m.winners); setPrize(m.prize);
      if(state.winners.length){ var w=state.winners[state.winners.length-1]; showWinner(w.n,false); setMsg('직전 당첨: '+w.n+'번',true); }
      else { showIdle(); setMsg('진행자가 추첨을 시작하면 여기에 바로 나타납니다',true); }
    }
  }

  // messages must be handled in arrival order even though verification is async
  var chain=Promise.resolve();
  function onRaw(text){
    chain=chain.then(function(){
      var env; try{ env=JSON.parse(text); }catch(e){ return; }
      if(!env||typeof env.p!=='string'||typeof env.s!=='string') return;
      return getVerifyKey().then(function(k){
        return subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64d(env.s),new TextEncoder().encode(env.p));
      }).then(function(ok){ if(ok){ var m; try{ m=JSON.parse(env.p); }catch(e){ return; } handle(m); } });
    }).catch(function(){});
  }

  function connect(){
    if(!subtle||!window.EventSource){ setLive('off','이 브라우저는 실시간 보기를 지원하지 않습니다'); return; }
    setLive('','연결 중…');
    var es=new EventSource(RELAY+'/'+TOPIC+'/sse?since=12h');
    es.addEventListener('open',function(){ setLive('on','실시간 연결됨'); });
    es.onmessage=function(ev){
      var d; try{ d=JSON.parse(ev.data); }catch(e){ return; }
      if(d.event==='message'&&typeof d.message==='string') onRaw(d.message);
    };
    es.onerror=function(){ setLive('off','연결이 끊겨 다시 연결하는 중…'); };
  }
  renderList(); showIdle(); setMsg('진행자가 추첨을 시작하면 여기에 바로 나타납니다',true);
  $('soundBtn').classList.add('solid');
  connect();
})();
