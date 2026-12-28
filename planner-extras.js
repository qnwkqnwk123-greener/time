/* 집중 타이머의 잠금화면 표시, 떠 있는 버튼, 홈 화면 설치 */
app.lock = {
  key: 'appLock', enabled: true, active: false, audio: null, url: null, internal: false,
  init() {
    try { const p = JSON.parse(localStorage.getItem(this.key) || 'null'); if (p && typeof p.on === 'boolean') this.enabled = p.on; } catch (e) {}
    const cb = document.getElementById('lockOn'); if (cb) cb.checked = this.enabled;
    document.addEventListener('pointerdown', () => { if (this.active && app.timer.isRunning) this.update(); }, { passive:true });
    if (app.timer.isRunning) this.onStart();
  },
  setOn(on) {
    this.enabled = !!on;
    try { localStorage.setItem(this.key, JSON.stringify({ on:this.enabled })); } catch (e) {}
    if (!on) this.onStop(); else if (app.timer.isRunning) this.onStart();
    app.ui.showToast(on ? '잠금화면 표시를 켰어요.' : '잠금화면 표시를 껐어요.');
  },
  silentWav() {
    if (this.url) return this.url;
    const rate = 8000, n = rate * 2, buf = new ArrayBuffer(44+n), v = new DataView(buf);
    const w = (o,s) => { for (let i=0;i<s.length;i++) v.setUint8(o+i,s.charCodeAt(i)); };
    w(0,'RIFF'); v.setUint32(4,36+n,true); w(8,'WAVE'); w(12,'fmt '); v.setUint32(16,16,true);
    v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,rate,true); v.setUint32(28,rate,true);
    v.setUint16(32,1,true); v.setUint16(34,8,true); w(36,'data'); v.setUint32(40,n,true);
    new Uint8Array(buf,44).fill(128);
    this.url = URL.createObjectURL(new Blob([buf],{type:'audio/wav'})); return this.url;
  },
  ensureAudio() {
    if (this.audio) return true;
    try {
      const a = new Audio(this.silentWav()); a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline','');
      a.addEventListener('pause', () => { if (this.internal) { this.internal=false; return; } if (this.active && !app.mini.vEl && app.timer.isRunning) app.timer.pause(); });
      a.addEventListener('play', () => { if (this.internal) { this.internal=false; return; } if (this.active && !app.mini.vEl && !app.timer.isRunning) app.timer.start(true); });
      this.audio=a; return true;
    } catch (e) { return false; }
  },
  pauseAudio() {
    if (this.audio && !this.audio.paused) { this.internal=true; this.audio.pause(); }
  },
  onStart() { if (!this.enabled) return; this.active=true; this.update(); },
  onStop() {
    this.active=false; this.pauseAudio();
    if (navigator.mediaSession && !(app.mini && app.mini.vEl)) {
      try { navigator.mediaSession.playbackState='none'; navigator.mediaSession.metadata=null;
        ['play','pause','previoustrack','stop','seekto'].forEach(a=>{try {navigator.mediaSession.setActionHandler(a,null);} catch(e){}});
      } catch(e) {}
    }
  },
  update() {
    if (!this.enabled || !this.active) return;
    const t=app.timer, ms=navigator.mediaSession;
    const left=t.isRunning && t.endTimestamp ? Math.max(0,Math.round((t.endTimestamp-Date.now())/1000)) : Math.max(0,t.timeLeft);
    const total=Math.max(1,(t.mode==='study' ? t.studyMinutes : t.restMinutes)*60);
    const mmss=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
    if (app.mini && app.mini.vEl) this.pauseAudio();
    else if (this.ensureAudio()) {
      if (t.isRunning && this.audio.paused) {
        this.internal=true; try { const p=this.audio.play(); if (p) p.catch(()=>{this.internal=false;}); } catch(e) {this.internal=false;}
      } else if (!t.isRunning) this.pauseAudio();
      if (ms) {
        const set=(a,fn)=>{try {ms.setActionHandler(a,fn);} catch(e){}};
        set('play',()=>{if(!t.isRunning)t.start(true);}); set('pause',()=>{if(t.isRunning)t.pause();});
        set('previoustrack',()=>t.reset()); set('stop',()=>t.reset()); set('seekto',()=>{});
      }
    }
    if (ms) try {
      if (typeof MediaMetadata !== 'undefined') ms.metadata=new MediaMetadata({title:mmss+(t.mode==='study'?' 🔥 집중':' ☕ 휴식'),artist:'리멤버',album:'집중 타이머',artwork:[{src:new URL('./icon.svg',location.href).href,sizes:'any',type:'image/svg+xml'}]});
      ms.playbackState=t.isRunning?'playing':'paused';
      if (ms.setPositionState) ms.setPositionState({duration:total,position:Math.min(total,Math.max(0,total-left)),playbackRate:1});
    } catch(e) {}
  }
};
app.chip = {
  update() {
    const el=document.getElementById('timerChip'); if (!el) return;
    const t=app.timer, total=(t.mode==='study'?t.studyMinutes:t.restMinutes)*60;
    const left=t.isRunning && t.endTimestamp ? Math.max(0,Math.round((t.endTimestamp-Date.now())/1000)) : Math.max(0,t.timeLeft);
    const planner=document.getElementById('plannerView');
    const show=(t.isRunning || (left>0 && left<total)) && planner && planner.classList.contains('hidden') && !document.body.classList.contains('login-required');
    el.hidden=!show;
    if (show) el.textContent=(t.mode==='study'?'🔥 ':'☕ ')+String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')+(t.isRunning?'':' · 정지');
  },
  go() {
    app.ui.showPlanner(app.timer.dateStr || app.todayStr());
    setTimeout(()=>document.getElementById('timerDisplayBox')?.scrollIntoView({behavior:'smooth',block:'center'}),60);
  }
};
app.pwa = {
  deferred:null,
  init() {
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();this.deferred=e;this.sync();});
    window.addEventListener('appinstalled',()=>{this.deferred=null;this.sync();app.ui.showToast('홈 화면에 추가됐어요.');});
    this.sync();
  },
  sync() {
    const b=document.getElementById('pwaInstallBtn'); if (!b) return;
    const standalone=window.matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
    b.hidden=!!standalone;
  },
  async install() {
    if (this.deferred) { try { await this.deferred.prompt(); await this.deferred.userChoice; } catch(e) {} this.deferred=null; return; }
    app.ui.showToast(/iPad|iPhone|iPod/.test(navigator.userAgent) ? 'Safari 공유 → 홈 화면에 추가를 눌러 주세요.' : '브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 눌러 주세요.');
  }
};
app.openFromUrl = function() {
  const p=new URLSearchParams(location.search).get('open');
  if (p==='timer') app.chip.go();
  else if (p==='coach') app.ui.openCoachPlanner();
  else if (p==='today') app.ui.showPlanner(app.todayStr());
};
(function(){
  const display=app.timer.updateDisplay, start=app.timer.start, reset=app.timer.reset, complete=app.timer.completeCycle;
  app.timer.updateDisplay=function(){const r=display.apply(this,arguments);app.lock.update();app.chip.update();return r;};
  app.timer.start=function(){const r=start.apply(this,arguments);app.lock.onStart();return r;};
  app.timer.reset=function(){const r=reset.apply(this,arguments);app.lock.onStop();app.chip.update();return r;};
  app.timer.completeCycle=function(){const r=complete.apply(this,arguments);if(!this.isRunning)app.lock.onStop();app.chip.update();return r;};
  const video=app.mini.ensureVideo, close=app.mini.closeVideo;
  app.mini.ensureVideo=function(){app.lock.pauseAudio();return video.apply(this,arguments);};
  app.mini.closeVideo=function(){const r=close.apply(this,arguments);queueMicrotask(()=>app.lock.update());return r;};
  ['showPlanner','showCalendar','openDiary'].forEach(n=>{
    const original=app.ui[n]; app.ui[n]=function(){const r=original.apply(this,arguments);app.chip.update();return r;};
  });
  document.addEventListener('DOMContentLoaded',()=>{app.lock.init();app.pwa.init();app.chip.update();app.openFromUrl();});
})();
