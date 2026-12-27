'use strict';
// The Client ID is public. Authorization uses PKCE and never requires a client secret.
class RecordStream {
  constructor(callbacks) {
    this.events = callbacks;
    this.redirect = new URL('/', location.origin).href;
    this.client = document.querySelector('meta[name="spotify-client-id"]')?.content || '';
    this.session = this.read('session');
    if (this.session?.client !== this.client) this.session = null;
    this.device = '';
    this.player = null;
    this.run = 0;
    this.authRun = 0;
    this.sequence = Promise.resolve();
    this.tracks = [];
    this.started = false;
    this.intent = false;
    this.error = '';
  }
  read(key) {
    try { return JSON.parse(sessionStorage.getItem('records.'+key)); } catch { return null; }
  }
  save(key, data) {
    try {
      if (data === null) sessionStorage.removeItem('records.'+key);
      else sessionStorage.setItem('records.'+key,JSON.stringify(data));
      return true;
    } catch { return false; }
  }
  get connected() { return !!this.session; }
  static encode(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
  }
  static random() { return this.encode(crypto.getRandomValues(new Uint8Array(48))); }
  async signIn(id,record) {
    if (!/^[a-zA-Z0-9]{32}$/.test(id) || id!==this.client) throw Error('The playback connection is unavailable.');
    const verifier=RecordStream.random(), state=RecordStream.random();
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    const details={verifier,state,client:id,when:Date.now(),record};
    if (!this.save('request',details)) throw Error('Allow session storage in your browser and try again.');
    const query=new URLSearchParams({
      response_type:'code',client_id:id,redirect_uri:this.redirect,state,
      scope:'streaming user-read-email user-read-private user-modify-playback-state',
      code_challenge_method:'S256',code_challenge:RecordStream.encode(digest)
    });
    location.assign('https://accounts.spotify.com/authorize?'+query);
  }
  async start() {
    const params=new URLSearchParams(location.search);
    if ((params.has('code')||params.has('error')) && params.has('state')) {
      const flow=this.read('request');
      this.save('request',null);
      history.replaceState(null,'',location.pathname);
      if (!flow||flow.state!==params.get('state')||flow.client!==this.client||Date.now()-flow.when>900000) {
        this.fail('That sign-in link has expired. Connect Spotify again.'); return;
      }
      if (params.get('error')) {this.fail('Spotify sign-in was cancelled.');return;}
      this.events.restore(flow.record);
      try {
        await this.exchange({grant_type:'authorization_code',code:params.get('code'),redirect_uri:this.redirect,code_verifier:flow.verifier});
      } catch {this.fail('Could not complete sign-in. Please reconnect Spotify.'); return;}
    }
    if(this.session) this.connect();
    else this.events.account();
  }
  async exchange(data) {
    const sessionId=this.authRun;
    const r=await fetch('https://accounts.spotify.com/api/token',{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({...data,client_id:this.client}),cache:'no-store',credentials:'omit'
    });
    if(!r.ok) throw Error('Sign in again to continue.');
    const json=await r.json();
    if(sessionId!==this.authRun||!json.access_token) throw Error('Sign-in expired.');
    this.session={client:this.client,access:json.access_token,refresh:json.refresh_token||this.session?.refresh,
      expires:Date.now()+1000*(json.expires_in||3600)};
    this.save('session',this.session);
    return this.session.access;
  }
  async token(renew=false) {
    if (!this.session) throw Error('Sign in first.');
    if (!renew&&Date.now()<this.session.expires-60000) return this.session.access;
    if (!this.session.refresh) throw Error('Sign in again.');
    if(!this.refreshing) this.refreshing=this.exchange({grant_type:'refresh_token',refresh_token:this.session.refresh})
      .catch(e=>{this.clearAccess();throw e}).finally(()=>{this.refreshing=null});
    return this.refreshing;
  }
  clearAccess() {
    this.authRun++;
    this.session=null;
    this.save('session',null);this.save('request',null);
  }
  fail(message) {
    this.intent=false;this.started=false;clearTimeout(this.watchdog);
    this.error=message;
    this.events.account();this.events.problem(message);
  }
  async connect() {
    if(!this.session||this.connecting||this.device) return;
    this.connecting=true;this.error='';this.events.account();
    const auth=this.authRun;
    try{
      if(!window.Spotify?.Player) await new Promise((resolve,reject)=>{
        const failure=()=>reject(Error('Spotify could not load. Check your connection or try Safari or Chrome.'));
        const timer=setTimeout(failure,15000);
        window.onSpotifyWebPlaybackSDKReady=()=>{clearTimeout(timer);resolve()};
        const script=document.createElement('script');
        script.src='https://sdk.scdn.co/spotify-player.js';
        script.onerror=()=>{clearTimeout(timer);failure()};
        document.head.appendChild(script);
      });
      if(auth!==this.authRun||!this.session) return;
      if(this.player) this.player.disconnect();
      const p=this.player=new window.Spotify.Player({
        name:'Our Records',volume:.55,enableMediaSession:true,
        getOAuthToken:done=>this.token().then(t=>{if(this.player===p)done(t)})
          .catch(()=>{if(this.player===p)this.fail('Your session expired. Connect Spotify again.')})
      });
      const listen=(name,cb)=>p.addListener(name,data=>{if(p===this.player)cb(data)});
      listen('ready',({device_id})=>{
        clearTimeout(this.connectionTimer);this.device=device_id;this.connecting=false;this.error='';
        this.events.account();
        if(this.intent&&this.tracks.length) this.dispatch();
      });
      listen('not_ready',()=>{
        this.device='';this.connecting=false;
        this.fail('The turntable went offline. Tap Play to reconnect.');
      });
      const broken=(message,forget=false)=>{
        this.device='';this.connecting=false;clearTimeout(this.connectionTimer);
        if(forget)this.clearAccess();
        this.fail(message);
      };
      listen('initialization_error',()=>broken('Enable protected playback or open this page in Safari or Chrome.'));
      listen('authentication_error',()=>broken('Spotify could not verify your account. Connect again.',true));
      listen('account_error',()=>broken('Sign in with a Spotify Premium account.',true));
      listen('autoplay_failed',()=>this.fail('Tap Play to allow sound in this browser.'));
      listen('playback_error',()=>this.fail('This recording is unavailable. Try another track.'));
      listen('player_state_changed',state=>this.onState(state));
      this.connectionTimer=setTimeout(()=>{if(this.player===p&&!this.device)broken('Spotify did not connect. Tap Play to try again.')},18000);
      if(!(await p.connect())&&this.player===p&&!this.error) broken('Spotify could not connect. Try again.');
    }catch(e){if(auth===this.authRun){this.connecting=false;this.fail('Spotify could not load. Try Safari or Chrome with protected playback enabled.')}}
  }
  activate() {
    try {this.player?.activateElement()?.catch(()=>{});}catch{}
  }
  play(songs) {
    this.activate();
    this.run++;this.intent=true;this.started=false;this.currentURI=null;this.error='';
    this.tracks=songs.map(song=>'spotify:track:'+new URL(song.stream).pathname.split('/').pop());
    this.events.state('loading');
    if (!this.device) this.connect();
    else this.dispatch();
  }
  dispatch() {
    const run=this.run,device=this.device,uris=[...this.tracks];
    if(!device||!uris.length||!this.intent)return;
    const valid=()=>this.run===run&&this.device===device&&this.intent;
    this.sequence=this.sequence.then(async()=>{
      if(!valid())return;
      // Target only this browser, never the user's phone or speakers.
      const call=async(refresh)=>{
        const token=await this.token(refresh);
        if(!valid())return;
        return fetch('https://api.spotify.com/v1/me/player/play?device_id='+encodeURIComponent(device),{
          method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify({uris,position_ms:0}),signal:AbortSignal.timeout(12000)
        });
      };
      let reply=await call(false);
      if(!valid())return;
      if(reply.status===401)reply=await call(true);
      if(!valid())return;
      if(!reply.ok){
        if(reply.status===404){this.device='';this.fail('The turntable went offline. Tap Play to reconnect.');return;}
        this.fail(reply.status===403?'Check your Premium account and app access in Spotify.':reply.status===429?'Spotify is busy. Try again shortly.':'Spotify could not play this track. Try another song.');
        return;
      }
      clearTimeout(this.watchdog);
      if(!this.started) this.watchdog=setTimeout(()=>{if(valid()&&!this.started)this.fail('Tap Play to start sound in this browser.')},7500);
    }).catch(()=>{if(this.run===run)this.fail(this.session?'Playback failed. Check your connection and tap Play.':'Connect Spotify again.')});
  }
  indexOfTrack(s) {
    const track=s?.track_window?.current_track;
    return this.tracks.findIndex(uri=>uri===track?.uri||uri===track?.linked_from?.uri);
  }
  async confirmOutsideQueue() {
    // An event from the previous queue can arrive after the next song started.
    // Never pause a replacement track based on that delayed event alone.
    const run=this.run,player=this.player,current=this.currentURI;
    if(!player||!this.started||!this.intent)return;
    try {
      const now=await player.getCurrentState();
      if(this.run!==run||player!==this.player||this.currentURI!==current||!this.intent)return;
      if(now&&!now.loading&&this.indexOfTrack(now)<0){
        this.stop();this.events.state('ended');
      }
    } catch {}
  }
  onState(s) {
    if(!this.tracks.length||s?.loading)return;
    if(!s){if(this.started){this.started=false;this.intent=false;this.events.state('paused')}return}
    const index=this.indexOfTrack(s);
    if(index<0){this.confirmOutsideQueue();return;}
    // Both pause and seek can emit a paused state at zero, even on the last track.
    if(this.scrub?.run===this.run){
      if(this.currentURI===this.tracks[index]&&(s.paused||!this.scrub.resuming))return;
      if(!s.paused)this.scrub=null;
    }
    if(!s.paused){
      if(!this.started&&(index!==0||!this.intent))return;
      this.currentURI=this.tracks[index];
      this.timing=s.disallows?.seeking||!Number.isFinite(s.position)||!Number.isFinite(s.duration)||s.duration<=0
        ? null : {position:s.position,duration:s.duration,at:performance.now()};
      this.started=true;this.intent=true;this.error='';clearTimeout(this.watchdog);
      this.events.state('playing',this.tracks[index]);return;
    }
    if(!this.started||this.currentURI!==this.tracks[index])return;
    this.intent=false;clearTimeout(this.watchdog);
    if((s.position===0||s.duration>0&&s.position>=s.duration-300)&&index===this.tracks.length-1){
      this.started=false;this.events.state('ended');
    }else this.events.state('paused');
  }
  beginScrub() {
    const p=this.player,device=this.device,uri=this.currentURI,time=this.timing;
    if(!this.started||!this.intent||!p?.seek||!device||!time||this.scrub?.run===this.run)return null;
    const scrub=this.scrub={run:++this.run,resuming:false};
    const valid=()=>this.scrub===scrub&&this.run===scrub.run&&this.player===p&&this.device===device
      &&this.started&&this.intent&&this.currentURI===uri;
    const {duration}=time;
    const clamp=ms=>Math.max(0,Math.min(duration-1,Math.round(ms)));
    const position=clamp(time.position+performance.now()-time.at);
    this.sequence=this.sequence.then(()=>{if(valid())return p.pause()}).catch(()=>{});
    let released=false;
    const release=target=>{
      if(released||!valid())return;
      released=true;
      this.activate();this.events.state('loading');
      this.sequence=this.sequence.then(async()=>{
        if(!valid())return;
        const now=await p.getCurrentState();
        if(!valid())return;
        const index=this.indexOfTrack(now);
        if(this.tracks[index]!==uri){
          this.scrub=null;
          if(index>=0&&!now.paused&&!now.loading)return this.onState(now);
          this.started=this.intent=false;
          this.events.state('paused');return;
        }
        if(Number.isFinite(target)&&!now.disallows?.seeking){
          // A restriction can change during the gesture. Still resume on rejection.
          try{await p.seek(clamp(target))}catch{}
          if(!valid())return;
        }
        scrub.resuming=true;
        this.watchdog=setTimeout(()=>{if(valid())this.fail('Tap Play again to resume.')},7500);
        await p.resume();
        if(valid()){const state=await p.getCurrentState();if(valid())this.onState(state)}
      }).catch(()=>{if(valid())this.fail('Tap Play again to resume.')});
    };
    return {position,duration,release};
  }
  pause() {
    this.intent=false;this.run++;clearTimeout(this.watchdog);
    const p=this.player;
    this.sequence=this.sequence.then(()=>p?.pause()).catch(()=>{});
    this.events.state('paused');
  }
  resume(songs) {
    if(!this.started||!this.player||!this.device) {this.play(songs);return}
    const run=++this.run;
    this.intent=true;this.activate();this.events.state('loading');
    this.sequence=this.sequence.then(async()=>{
      if(this.run!==run)return;
      await this.player.resume();
      if(this.run===run){const state=await this.player.getCurrentState();if(this.run===run)this.onState(state)}
    }).catch(()=>{if(run===this.run)this.fail('Tap Play again to resume.')});
  }
  stop() {
    const active=this.tracks.length&&(this.intent||this.started);
    this.run++;this.tracks=[];this.started=false;this.intent=false;
    clearTimeout(this.watchdog);
    if(active&&this.player){
      const p=this.player;
      this.sequence=this.sequence.then(()=>p.pause()).catch(()=>{});
    }
  }
  disconnect(){
    this.stop();this.clearAccess();clearTimeout(this.connectionTimer);
    const p=this.player;this.player=null;this.device='';this.error='';this.connecting=false;
    try{p?.disconnect()}catch{}
    this.events.account();
  }
}
