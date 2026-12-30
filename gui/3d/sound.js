// The sounds: street and voices, trains, and a calm future sound.
// The voices are made by a computer and the noises are synthesized. Nothing is a recording.
class Sound {
  constructor(folder) { this.folder = folder; this.on = false; this.ready = null; this.buffers = {}; }

  async load() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = 0;
    const limit = this.ctx.createDynamicsCompressor();
    this.master.connect(limit); limit.connect(this.ctx.destination);
    await Promise.all(["street", "future", "train", "station"].map(async name => {
      const file = await fetch(`${this.folder}/${name}.m4a`);
      this.buffers[name] = await this.ctx.decodeAudioData(await file.arrayBuffer());
    }));
    this.street = this.loop("street", .8);
    this.future = this.loop("future", .32);
  }

  loop(name, volume) {
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), filter = this.ctx.createBiquadFilter();
    source.buffer = this.buffers[name]; source.loop = true; gain.gain.value = volume;
    filter.type = "lowpass"; filter.frequency.value = 18000;
    source.connect(filter); filter.connect(gain); gain.connect(this.master); source.start();
    return { gain, filter };
  }

  // The browser allows sound only after a click
  async toggle() {
    this.on = !this.on;
    if (this.on) { this.ready ??= this.load(); await this.ready; await this.ctx.resume(); }
    if (this.master) this.master.gain.setTargetAtTime(this.on ? .9 : 0, this.ctx.currentTime, .15);
    return this.on;
  }

  play(name, volume) {
    if (!this.on || !this.buffers[name]) return;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers[name]; gain.gain.value = volume;
    source.connect(gain); gain.connect(this.master); source.start();
  }

  // Far from the street the voices are quiet. night: 0 to 1
  update(height, distance, night) {
    if (!this.on || !this.street) return;
    const near = Math.min(1, Math.max(.12, 1.25 - height / 55 - distance / 260)), now = this.ctx.currentTime;
    this.street.gain.gain.setTargetAtTime(.95 * near, now, .3);
    this.street.filter.frequency.setTargetAtTime(1200 + 16000 * near * near, now, .3);
    this.future.gain.gain.setTargetAtTime(.14 + .24 * night, now, .8);
  }
}
