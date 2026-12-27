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
      if (this.uri) this.mount();
    };
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    script.onerror = () => {
      if (this.script !== script) return;
      this.script = null;
      script.remove();
      if (this.uri) this.unavailable();
    };
    document.head.appendChild(script);
  }
  clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.retry);
    clearTimeout(this.prompt);
    this.prompt = this.retry = this.timer = null;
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
      if (!this.controller) return this.unavailable();
      this.promptPlay();
    }, 12000);
  }
  promptPlay() {
    this.clearTimers();
    this.wanted = this.started = false;
    this.notify('tap', this.directTap && this.album
      ? 'Tap Play or choose a song in the Spotify player above.'
      : 'Tap Play in Spotify to start the music.');
  }
  retryStart() {
    // Keep the frame and the selected track. A pending creation already has
    // a callback that sends play as soon as the controller arrives.
    this.waitForPlayback();
    if (!this.controller) return;
    this.request('resume');
    this.checkStart();
  }
  // The sleeve and the arm can move while Spotify prepares the widget.
  // Selecting a recording alone must never send a playback command.
  select(song, album = null) {
    const uri = GuestStream.uri(album ? album.spotify : song.stream);
    if (uri === this.uri) return;
    this.clearTimers();
    this.wanted = this.started = this.progressed = false;
    this.current = null;
    this.album = album;
    this.uri = uri;
    // On iOS a tap inside the album player can start a song directly, even
    // when Safari doesn't transfer the page's tap to the Spotify iframe.
    this.panel.classList.toggle('album-list', this.directTap && !!album);
    this.panel.hidden = false;
    if (!this.api) { this.prepare(); return; }
    if (!this.controller) { this.mount(); return; }
    const c = this.controller;
    this.ready = false;
    try {
      (c.loadEntity || c.loadUri).call(c, uri);
    } catch { this.mount(); }
  }
  play(song, resume = false, album = null) {
    // Keep the selection and first request together in the click handler.
    this.select(song, album);
    if (!this.uri) return;
    this.waitForPlayback();
    if (!this.controller) return;
    this.request(resume ? 'resume' : this.ready && this.current ? 'restart' : 'play');
    this.checkStart();
  }
  checkStart() {
    if (!this.wanted || this.progressed) return;
    // Changing the entity can drop play() without a second ready event.
    // resume() also starts a fresh track and never toggles a running one off.
    if (!this.retry) this.retry = setTimeout(() => {
      if (this.wanted && !this.progressed) this.request('resume');
    }, 650);
    if (this.ready && !this.prompt) this.prompt = setTimeout(() => {
      if (this.wanted && !this.progressed) this.promptPlay();
    }, 3000);
  }
  mount() {
    this.removePlayer();
    const id = this.serial;
    const slot = document.createElement('div');
    this.slot.replaceChildren(slot);
    try {
      const height = this.directTap && this.album ? 352 : 80;
      this.api.createController(slot, {uri:this.uri, width:'100%', height}, controller => {
        if (id !== this.serial) { controller.destroy(); return; }
        this.controller = controller;
        const listen = (event, handler) => controller.addListener(event, e => {
          if (id === this.serial) handler(e?.data || {});
        });
        listen('ready', data => {
          if (!this.album && data.playingURI && data.playingURI !== this.uri) return;
          this.ready = true;
          if (!this.wanted) this.clearTimers();
          if (this.wanted && !this.progressed) this.request('resume');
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
    // A reused controller can report the new track without another ready event.
    if (!this.ready && !data.isBuffering && (start || track === this.uri || data.isPaused === false)) {
      this.ready = true;
      if (this.wanted && data.isPaused && !data.position) this.request('resume');
      this.checkStart();
    }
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
      if (this.wanted && !this.progressed && !data.position) return;
      this.clearTimers();
      this.wanted = this.started = false;
      this.notify('paused');
    }
  }
  pause() {
    this.clearTimers();
    this.wanted = this.started = false;
    if (this.controller) this.request('pause');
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
