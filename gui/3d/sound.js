// The sounds: street and voices, trains, and a calm future sound.
// The voices are made by a computer and the noises are synthesized. Nothing is a recording.
class Sound {
  constructor(folder) { this.folder = folder; this.on = false; this.rate = 1; this.ready = null; this.buffers = {}; }

  async load() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = 0;
    const limit = this.ctx.createDynamicsCompressor();
    this.master.connect(limit); limit.connect(this.ctx.destination);
    this.horns = this.ctx.createGain(); this.horns.gain.value = 0; this.horns.connect(this.ctx.destination);        // the alarms have their own way, so nothing makes them quiet
    await Promise.all(["street", "future", "train", "station", "truck-siren", "quake", "fall", "water", "tools",
      "say-earthquake", "say-fire", "say-repair", "say-safe", "say-tornado", "say-tsunami", "say-volcano", "say-monster",
      "say-meteors", "say-out", "heli", "boom", "fly", "panic", "alarm-earthquake", "alarm-fire", "alarm-tornado", "alarm-tsunami", "alarm-volcano", "alarm-meteors", "alarm-monster", "alarm-break", "phones",
      "wind", "flood", "eruption", "glass", "roar", "step", "flame", "power"].map(async name => {
      const file = await fetch(`${this.folder}/${name}.m4a`);
      this.buffers[name] = await this.ctx.decodeAudioData(await file.arrayBuffer());
    }));
    this.street = this.loop("street", .8);
    this.future = this.loop("future", .32);
    this.loops = {}; for (const name of ["alarm-earthquake", "alarm-fire", "alarm-tornado", "alarm-tsunami", "alarm-volcano", "alarm-meteors", "alarm-monster", "alarm-break", "heli", "panic", "truck-siren", "water", "tools", "wind", "flood"]) this.loops[name] = this.loop(name, 0);
  }

  loop(name, volume) {
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), filter = this.ctx.createBiquadFilter();
    source.buffer = this.buffers[name]; source.loop = true; gain.gain.value = volume;
    filter.type = "lowpass"; filter.frequency.value = 18000;
    source.connect(filter); filter.connect(gain); gain.connect(name.startsWith("alarm-") ? this.horns : this.master); source.start();
    return { gain, filter };
  }

  async toggle() {
    this.on = !this.on;
    if (this.on) { this.ready ??= this.load(); await this.ready; this.ctx.resume(); }     // do not wait: it may need a click first
    if (this.horns) this.horns.gain.setTargetAtTime(this.on ? .4 : 0, this.ctx.currentTime, .15);
    if (this.master) this.master.gain.setTargetAtTime(this.on ? .9 : 0, this.ctx.currentTime, .15);
    return this.on;
  }

  // Only one announcement at a time: a new one stops the old one. With 10x there is no speech at all
  say(name, volume = 1) {
    this.quiet(); if (this.rate > 3) return; const v = this.start(name, volume); if (v) this.voice = { ...v, until: this.ctx.currentTime + this.buffers[name].duration };
  }
  quiet() { if (this.voice) { const { source, gain } = this.voice, now = this.ctx.currentTime; gain.gain.setTargetAtTime(0, now, .08); source.stop(now + .5); this.voice = null; } }

  // A noise. The same noise waits a moment before it comes again, and only a few can be heard together
  play(name, volume) {
    const now = performance.now(), wait = { step: 330, boom: 260, fly: 380, train: 0, station: 0 }[name] ?? 1300; this.last ??= {}; this.live ??= [];
    if (now - (this.last[name] ?? -1e9) < wait * Math.min(3, this.rate) || (this.rate > 3 && name !== "train")) return;
    this.live = this.live.filter(v => v.until > now); if (this.live.length >= 6) return; const v = this.start(name, volume); if (!v) return;
    this.last[name] = now; this.live.push({ ...v, until: now + this.buffers[name].duration * 1000 });
  }
  start(name, volume) {
    if (!this.on || !this.buffers[name] || this.ctx.state !== "running") return null;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(); source.buffer = this.buffers[name]; gain.gain.value = volume; source.connect(gain); gain.connect(this.master); source.start();
    return { source, gain };
  }
  // The end of an event, a jump to another hour or a pause: nothing of the old event is heard any more
  stopAll() { this.quiet(); const now = this.ctx?.currentTime; for (const v of this.live ?? []) { v.gain.gain.setTargetAtTime(0, now, .1); try { v.source.stop(now + .6); } catch { /* it already ended */ } } this.live = []; }

  // Far from the street the voices are quiet. night: 0 to 1
  // extra: how loud the sounds of an emergency are, such as { alarm: .2 }
  update(height, distance, night, extra = {}) {
    if (!this.on || !this.street) return;
    const near = Math.min(1, Math.max(.12, 1.25 - height / 55 - distance / 260)), now = this.ctx.currentTime;
    this.street.gain.gain.setTargetAtTime(.95 * near * (extra.calm ?? 1), now, .3);
    if (this.voice && now > this.voice.until) this.voice = null;
    for (const name in this.loops) this.loops[name].gain.gain.setTargetAtTime((extra[name] ?? 0) * (this.voice ? (name.startsWith("alarm-") ? .3 : name === "wind" ? 1 : .4) : 1), now, extra[name] ? .35 : .12);        // quieter while somebody speaks
    this.street.filter.frequency.setTargetAtTime(1200 + 16000 * near * near, now, .3);
    this.future.gain.gain.setTargetAtTime(.14 + .24 * night, now, .8);
  }
}
