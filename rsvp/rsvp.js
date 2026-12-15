/* 최종 참석 여부 — 정적 사이트용.
   제출 내용(이름·참석/불참)은 명단 화면의 공개키로 암호화(ECDH P-256 + AES-GCM)해 ntfy.sh 공개 중계에 올립니다.
   중계에는 알아볼 수 없는 암호문만 남고, 비밀번호로 여는 명단 화면에서만 풀 수 있습니다.
   ntfy.sh는 메시지를 12시간만 보관하므로, 어느 화면이든 열릴 때 5시간 넘게 다시 올라오지 않은 암호문을
   그대로 다시 올려(carry) 보관 시간을 이어 갑니다. 명단 화면은 받은 암호문을 이 기기에도 따로 보관합니다. */
var RSVP = (function(){
  'use strict';
  var qs = new URLSearchParams(location.search);
  var RELAY = qs.get('relay') || 'https://ntfy.sh';
  var TOPIC = 'mju2026-rsvp-SwwkQW_TpXib_w';
  var PUB = {kty:'EC',crv:'P-256',x:'oTf9wYRdjDtmswPJHbaIT5qRteYFmSyrznEvFV2pwSg',y:'eqxNDIp9tvL0hEr-SH9MqEn_jioUYYedAKAkp5eZGJc',ext:true};
  var ENC = {salt:'5XkPU6/e35muyTiP0fBI+w==',iv:'6oKECwUIL3N1aDu8',ct:'hlY7CE2w9NesuJo7ECv00+Fzdj97uaN26t4wNHOxLArniSshbAghGOu+QjlvDMlmwBh+EocXiYTf+PJPCRgDdI3aMZEqwGJRR1N7d/b7xqkghG+/OOF0d5wBk1T4UNeE0TbU2eSTsfGnkBrGsq7nHSbHKFaWXCzuacbmBrAS3klupR8iBNdtOfGECOjNE+3HCZ9UJpW7GJg+WarD3lftOGtcipKHCPSBxM9Z1FyIMyp97VMqBZo+cVnkXCg7tPDQs03HNwsx8dUPJbPdYLfzQbUZVFFrEy2R4MmS9nRxw5IVW8g='};
  var STALE = 5*3600;      // 이보다 오래 다시 안 올라온 암호문은 다시 올림 (보관 12시간)
  var CHUNK = 3300;        // ntfy 본문 4096바이트 제한 아래로 나눠 올림
  var subtle = window.crypto && crypto.subtle;
  var te = new TextEncoder(), td = new TextDecoder();

  function b64d(s){ var b=atob(s), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
  function b64e(buf){ var u=new Uint8Array(buf), s=''; for(var i=0;i<u.length;i++) s+=String.fromCharCode(u[i]); return btoa(s); }
  function supported(){ return !!(subtle && window.fetch && window.TextEncoder); }

  function post(obj){
    return fetch(RELAY+'/'+TOPIC,{method:'POST',body:JSON.stringify(obj)}).then(function(r){
      if(!r.ok) throw new Error('relay '+r.status); return r;
    });
  }
  /* 중계에 남아 있는 모든 메시지 → {seal: 마지막으로 올라온 시각(초)} */
  function fetchAll(){
    return fetch(RELAY+'/'+TOPIC+'/json?poll=1&since=all',{cache:'no-store'}).then(function(r){
      if(!r.ok) throw new Error('relay '+r.status); return r.text();
    }).then(function(txt){
      var seen={};
      txt.split('\n').forEach(function(line){
        if(!line) return; var m; try{ m=JSON.parse(line); }catch(e){ return; }
        if(m.event!=='message'||!m.message) return;
        var o; try{ o=JSON.parse(m.message); }catch(e){ return; }
        var list = o.k==='r' ? [o.s] : o.k==='c' && Array.isArray(o.l) ? o.l : [];
        list.forEach(function(s){ if(typeof s==='string' && s.length<2000 && s.split('.').length===4){ if(!seen[s]||seen[s]<m.time) seen[s]=m.time; } });
      });
      return seen;
    });
  }
  /* 오래된 암호문(+ extra: 이 기기에만 남은 것)을 묶어서 다시 올림 */
  function carry(extra){
    return fetchAll().then(function(seen){
      var now=Date.now()/1000, stale=[];
      Object.keys(seen).forEach(function(s){ if(now-seen[s]>STALE) stale.push(s); });
      (extra||[]).forEach(function(s){ if(!seen[s]) stale.push(s); });
      if(!stale.length) return seen;
      // 여러 화면이 동시에 다시 올리지 않도록 잠깐 기다렸다가 한 번 더 확인
      return new Promise(function(res){ setTimeout(res, 800+Math.random()*4000); }).then(fetchAll).then(function(seen2){
        var now2=Date.now()/1000, todo=stale.filter(function(s){ return !seen2[s] || now2-seen2[s]>STALE; });
        var chunks=[], cur=[], size=0;
        todo.forEach(function(s){ if(size+s.length+3>CHUNK && cur.length){ chunks.push(cur); cur=[]; size=0; } cur.push(s); size+=s.length+3; });
        if(cur.length) chunks.push(cur);
        return chunks.reduce(function(p,c){ return p.then(function(){ return post({k:'c',l:c}); }); }, Promise.resolve()).then(function(){ return seen2; });
      });
    });
  }

  /* 제출: {n:이름, a:1 참석/0 불참, t:시각(ms), d:기기} */
  function submit(entry){
    var kp, aes, iv=crypto.getRandomValues(new Uint8Array(12)), pubJ;
    return subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']).then(function(k){ kp=k;
      return subtle.importKey('jwk',PUB,{name:'ECDH',namedCurve:'P-256'},false,[]);
    }).then(function(adminPub){
      return subtle.deriveKey({name:'ECDH',public:adminPub},kp.privateKey,{name:'AES-GCM',length:256},false,['encrypt']);
    }).then(function(k){ aes=k; return subtle.exportKey('jwk',kp.publicKey); }).then(function(j){ pubJ=j;
      return subtle.encrypt({name:'AES-GCM',iv:iv},aes,te.encode(JSON.stringify(entry)));
    }).then(function(ct){
      var seal=[pubJ.x,pubJ.y,b64e(iv),b64e(ct)].join('.');
      return post({k:'r',s:seal}).then(function(){ return seal; });
    });
  }

  /* 명단 화면: 비밀번호로 개인키를 열고 암호문을 풂 */
  function unlock(pin){
    return subtle.importKey('raw',te.encode(pin),'PBKDF2',false,['deriveKey']).then(function(b){
      return subtle.deriveKey({name:'PBKDF2',salt:b64d(ENC.salt),iterations:300000,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
    }).then(function(k){ return subtle.decrypt({name:'AES-GCM',iv:b64d(ENC.iv)},k,b64d(ENC.ct)); })
      .then(function(plain){ return subtle.importKey('jwk',JSON.parse(td.decode(plain)),{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']); });
  }
  function open(priv, seal){
    var p=seal.split('.');
    return subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:p[0],y:p[1],ext:true},{name:'ECDH',namedCurve:'P-256'},false,[]).then(function(eph){
      return subtle.deriveKey({name:'ECDH',public:eph},priv,{name:'AES-GCM',length:256},false,['decrypt']);
    }).then(function(k){ return subtle.decrypt({name:'AES-GCM',iv:b64d(p[2])},k,b64d(p[3])); })
      .then(function(plain){ return JSON.parse(td.decode(plain)); });
  }

  return {supported:supported, submit:submit, carry:carry, fetchAll:fetchAll, unlock:unlock, open:open};
})();
