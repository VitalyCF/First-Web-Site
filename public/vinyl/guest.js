'use strict';
// Use the official Spotify player. It chooses the available audio for this listener.
class GuestStream {
  constructor(panel, notify, directTap = false) {
    this.directTap = directTap;
    this.panel = panel;
    this.slot = panel.querySelector('.receiver-slot');
    this.notify = notify;
    this.serial = 0;
  }
  prepare() {
    if (this.api || this.script) return;
    const script = this.script = document.createElement('script');
    window.onSpotifyIframeApiReady = api => {
      if (this.script !== script) return;
      this.api = api;
      if (this.wanted) this.mount();
    };
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    script.onerror = () => {
      if (this.script !== script) return;
      this.script = null;
      script.remove();
      if (this.wanted) this.unavailable();
    };
    document.head.appendChild(script);
  }
  clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.retry);
    this.retry = this.timer = null;
  }
  static uri(url) {
    return 'spotify:' + new URL(url).pathname.slice(1).replace('/', ':');
  }
  waitForPlayback() {
    const uri = this.uri;
    this.clearTimers();
    this.wanted = true;
    this.started = this.progressed = false;
    this.panel.hidden = false;
    this.notify('loading');
    this.timer = setTimeout(() => {
      if (!this.wanted || this.progressed || this.uri !== uri) return;
      if (!this.ready) return this.unavailable();
      this.promptPlay();
    }, 12000);
  }
  promptPlay() {
    this.clearTimers();
    this.wanted = this.started = false;
    if (this.directTap) this.notify('tap', 'Tap Play in Spotify to start the music.');
    else this.notify('error', 'No sound yet. Try the Spotify control or choose another track.');
  }
  retryStart() {
    // Keep the frame and the selected track. A pending creation already has
    // a callback that sends play as soon as the controller arrives.
    this.waitForPlayback();
    if (!this.controller) return;
    this.request(this.resuming ? 'resume' : 'play');
    this.checkStart();
  }
  play(song, resume = false, album = null) {
    const uri = GuestStream.uri(album ? album.spotify : song.stream);
    const same = uri === this.uri;
    this.album = album;
    if (!same) this.current = null;
    this.uri = uri;
    this.resuming = same && resume;
    this.waitForPlayback();
    if (!this.api) { this.prepare(); return; }
    if (!this.controller) { this.mount(); return; }
    if (same) {
      this.request(resume ? 'resume' : this.ready ? 'restart' : 'play');
      this.checkStart();
      return;
    }
    // Keep the active Spotify controller. Send the change and play request
    // inside the original click, without an intervening pause or a new widget.
    const c = this.controller;
    this.ready = false;
    try {
      (c.loadEntity || c.loadUri).call(c, uri);
    } catch { this.mount(); return; }
    this.request('play');
    this.checkStart();
  }
  checkStart() {
    if (this.retry || !this.wanted || this.progressed) return;
    const uri = this.uri;
    // A cold embed may drop a play request during the handoff. Recover once
    // only if Spotify hasn't advanced and there is still a request to play.
    this.retry = setTimeout(() => {
      if (this.uri !== uri || !this.wanted || this.progressed) return;
      if (this.directTap && this.ready) this.promptPlay();
      else this.request('resume');
    }, 2400);
  }
  mount() {
    this.removePlayer();
    const id = this.serial;
    const slot = document.createElement('div');
    this.slot.replaceChildren(slot);
    try {
      this.api.createController(slot, {uri:this.uri, width:'100%', height:80}, controller => {
        if (id !== this.serial) { controller.destroy(); return; }
        this.controller = controller;
        const listen = (event, handler) => controller.addListener(event, e => {
          if (id === this.serial) handler(e?.data || {});
        });
        listen('ready', data => {
          if (!this.album && data.playingURI && data.playingURI !== this.uri) return;
          this.ready = true;
          if (!this.wanted) this.clearTimers();
          if (this.wanted && !this.started) this.request('play');
          this.checkStart();
        });
        listen('playback_started', data => this.update(data, true));
        listen('playback_update', data => this.update(data, false));
        // Some controllers queue the first gesture until the embed is ready.
        if (this.wanted) this.request('play');
        this.checkStart();
      });
    } catch { this.unavailable(); }
  }
  request(method) {
    try { this.controller[method](); }
    catch {
      if (!this.ready) return;
      if (method === 'play' || method === 'resume') this.promptPlay();
      else this.unavailable();
    }
  }
  update(data, start) {
    const track = data.playingURI;
    if (!this.album && track && track !== this.uri) return;
    if (this.album && track && track.startsWith('spotify:album:') && track !== this.uri) return;
    // At the end of a preview Spotify can send position === duration twice
    // with isPaused still false. A real user pause must never change grooves.
    if (!start && data.duration > 0 && data.position >= data.duration - 1) {
      if (!this.started || (this.current && track && this.current !== track)) return;
      this.clearTimers();
      this.started = this.wanted = false;
      this.notify('ended', '', track);
      return;
    }
    if (!start && data.isBuffering) return;
    if (start || data.isPaused === false) {
      this.ready = true;
      if (data.position > 0) {
        this.progressed = true;
        this.clearTimers();
      }
      // A zero-position event can precede a rejected play() on iOS.
      if (this.directTap && !this.progressed) return;
      if (this.started && this.wanted && (!track || this.current === track)) return;
      this.current = track || this.current;
      this.started = this.wanted = true;
      this.notify('playing', '', this.current);
    } else if (data.isPaused && this.started) {
      if (track && this.current && track !== this.current) return;
      // Spotify can emit paused at position zero while loading a different URI.
      if (this.wanted && !this.progressed && data.position === 0) return;
      this.clearTimers();
      this.wanted = this.started = false;
      this.notify('paused');
    }
  }
  pause() {
    this.clearTimers();
    this.wanted = false;
    if (!this.started) this.removePlayer();
    else {
      this.started = false;
      this.request('pause');
    }
    if (!this.controller) this.panel.hidden = true;
    this.notify('paused');
  }
  unavailable() {
    this.stop();
    this.notify('error', 'Spotify could not load. Try another track or open it in Spotify.');
  }
  removePlayer() {
    this.serial++;
    const old = this.controller;
    this.controller = null;
    this.ready = false;
    if (old) {
      try { old.pause(); } catch {}
      try { old.destroy(); } catch {}
    }
    this.slot.replaceChildren();
  }
  stop() {
    this.clearTimers();
    this.uri = '';
    this.album = this.current = null;
    this.wanted = this.started = this.progressed = false;
    this.removePlayer();
    this.panel.hidden = true;
  }
}
