'use strict';
// Use the official Spotify player. It chooses the available audio for this listener.
class GuestStream {
  constructor(panel, notify) {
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
    clearTimeout(this.pausedAtStart);
    this.pausedAtStart = this.prompt = this.retry = this.timer = null;
  }
  static uri(url) {
    return 'spotify:' + new URL(url).pathname.slice(1).replace('/', ':');
  }
  waitForPlayback() {
    const uri = this.uri;
    this.clearTimers();
    this.scrub = this.timeline = this.seekRequest = null;
    this.wanted = true;
    this.started = this.progressed = this.acknowledged = false;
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
    this.notify('tap', 'Tap Play in Spotify to start the music.');
  }
  retryStart() {
    // Keep the frame and the selected track. A pending creation already has
    // a callback that sends play as soon as the controller arrives.
    this.waitForPlayback();
    if (!this.controller) return;
    this.request(this.current ? 'resume' : 'play');
    this.checkStart();
  }
  // The sleeve and the arm can move while Spotify prepares the widget.
  // Selecting a recording alone must never send a playback command.
  select(song, album = null) {
    const uri = GuestStream.uri(album ? album.spotify : song.stream);
    if (uri === this.uri) return;
    this.clearTimers();
    this.scrub = this.timeline = this.seekRequest = null;
    this.wanted = this.started = this.progressed = false;
    this.current = null;
    this.album = album;
    this.albumTracks = album && new Set(album.sides.flat().map(track => GuestStream.uri(track.stream)));
    this.uri = uri;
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
    // A prepared source is reused at needle contact without reloading it.
    this.select(song, album);
    if (!this.uri) return;
    this.waitForPlayback();
    if (!this.controller) return;
    this.request(resume ? 'resume' : this.ready && this.current ? 'restart' : 'play');
    this.checkStart();
  }
  checkStart() {
    if (!this.wanted || this.progressed) return;
    // A new widget can miss its first play() and have nothing to resume.
    // Once Spotify acknowledges the start, never restart a buffering track.
    if (!this.retry) this.retry = setTimeout(() => {
      if (this.wanted && !this.progressed && !this.acknowledged && !this.pausedAtStart)
        this.request(this.ready && this.fresh ? 'play' : 'resume');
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
      this.api.createController(slot, {uri:this.uri, width:'100%', height:80}, controller => {
        if (id !== this.serial) { controller.destroy(); return; }
        this.controller = controller;
        this.fresh = true;
        const listen = (event, handler) => controller.addListener(event, e => {
          if (id === this.serial) handler(e?.data || {});
        });
        listen('ready', data => {
          if (!this.album && data.playingURI && data.playingURI !== this.uri) return;
          this.ready = true;
          this.onReady?.();
          if (this.scrub) return;
          if (!this.wanted) this.clearTimers();
          if (this.wanted && !this.progressed && !this.acknowledged) this.request('resume');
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
    // A standby Embed can still report the last album while its source changes.
    if (this.albumTracks && track?.startsWith('spotify:track:') && !this.albumTracks.has(track)) return;
    if (this.panel.inert && !this.wanted) {
      if (!data.isBuffering && data.isPaused === false && data.position > 0) this.request('pause');
      return;
    }
    if (start || data.isBuffering || data.isPaused === false) this.fresh = false;
    // Once Spotify has accepted Play, do not send a second start while
    // the playback clock is waiting for the first audio buffer.
    if (this.wanted && data.isPaused === false) this.acknowledged = true;
    // Ignore pause acknowledgements and late end events. If the album has
    // already advanced, never apply a pending seek to the next song.
    if (this.scrub) {
      if (!this.album || !track?.startsWith('spotify:track:') || track === this.current ||
          data.isBuffering || (!start && (data.isPaused !== false || data.position >= data.duration - 1))) return;
      this.scrub = null;
    }
    // A reused controller can report the new track without another ready event.
    if (!this.ready && !data.isBuffering && (start || track === this.uri || data.isPaused === false)) {
      this.ready = true;
      if (this.wanted && data.isPaused && !data.position) this.request('resume');
      this.checkStart();
    }
    // WebKit can leave a loaded song paused at zero after a delayed Play.
    // Give Spotify a moment to enter buffering, then offer a direct tap.
    if (data.isBuffering || data.isPaused === false) {
      clearTimeout(this.pausedAtStart);
      this.pausedAtStart = null;
    } else if (this.ready && this.wanted && !this.progressed && !this.acknowledged &&
        data.isPaused && data.position === 0 && data.duration > 0 && !this.pausedAtStart) {
      this.pausedAtStart = setTimeout(() => this.promptPlay(), 700);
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
      if (track && this.current && this.current !== track) this.timeline = this.seekRequest = null;
      let message = '';
      if ((!start || data.position > 0) && Number.isFinite(data.position) && data.duration > 0) {
        const now = performance.now();
        this.timeline = { position: data.position, duration: data.duration, at: now };
        // The embed only documents seek for episodes. Some music players
        // ignore the command, so the next real playback position wins.
        const request = this.seekRequest;
        if (request && !start && (request.failed || now - request.at >= 1000)) {
          // Buffering can consume part of the time since release.
          if (request.failed || data.position < request.target - 750 || data.position > request.target + (now - request.at) + 750)
            message = 'Spotify didn’t seek on this track. Playback has resumed.';
          this.seekRequest = null;
        }
      }
      if (data.position > 0) {
        this.progressed = true;
        this.clearTimers();
      }
      // A start event at position zero can precede a blocked play().
      // Keep Play available until Spotify reports actual progress.
      if (!this.progressed) return;
      if (!message && this.started && this.wanted && (!track || this.current === track)) return;
      this.current = track || this.current;
      this.started = this.wanted = true;
      this.notify('playing', message, this.current);
    } else if (data.isPaused && this.started) {
      if (track && this.current && track !== this.current) return;
      // Spotify can emit paused at position zero while loading a different URI.
      if (this.wanted && !this.progressed && !data.position) return;
      this.clearTimers();
      this.wanted = this.started = false;
      this.notify('paused');
    }
  }
  beginScrub() {
    // A track can already expose its timeline at 0:00, before progress
    // confirms playback. An album must first identify the current song.
    if (!this.wanted || !this.timeline || !this.controller || this.scrub) return null;
    if (this.album && !this.started) return null;
    const { position, duration, at } = this.timeline;
    const hold = this.scrub = {
      position: Math.min(duration - 1, position + performance.now() - at),
      duration,
      release: target => {
        if (this.scrub !== hold) return;
        this.waitForPlayback();
        if (target !== null) {
          // Events are in milliseconds, EmbedController.seek takes whole seconds.
          const seconds = Math.min(Math.round(target / 1000), Math.ceil(duration / 1000) - 1);
          const request = this.seekRequest = { target: seconds * 1000, at: performance.now() };
          try { this.controller.seek(seconds); } catch { request.failed = true; }
        }
        // Keep resume in the original pointer-up gesture, including on iOS.
        this.request('resume');
        this.checkStart();
      }
    };
    this.clearTimers();
    try { this.controller.pause(); } catch { this.scrub = null; }
    return this.scrub;
  }
  pause() {
    this.scrub = this.timeline = this.seekRequest = null;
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
    this.scrub = this.timeline = this.seekRequest = null;
    this.clearTimers();
    this.uri = '';
    this.album = this.albumTracks = this.current = null;
    this.wanted = this.started = this.progressed = false;
    this.removePlayer();
    this.panel.hidden = true;
  }
}
