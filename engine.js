const randomUUID = () => crypto.randomUUID();

class ShowEngine {
  constructor(saved, persist = () => {}) {
    this.persist = persist;
    this.state = {
      title: saved?.title || "Campus talent show",
      cues: saved?.cues || [],
      nextId: saved?.nextId || null,
      defaultBgId: saved?.defaultBgId || null,
      activeId: null,
      pending: null,
      status: "idle",
      blackout: true,
      branding: false,
      revision: 0,
      position: 0,
      duration: 0,
      error: "",
      output: false,
      music: {
        tracks: saved?.tracks || [], trackId: null, status: "paused",
        volume: saved?.musicVolume ?? 0.6, loop: saved?.musicLoop ?? false,
        muted: false, version: 0, position: 0, duration: 0,
      },
    };
    this.seen = new Map();
  }
  snapshot() {
    return {
      ...this.state,
      cues: this.state.cues.map(({ path, ...cue }) => cue),
      music: {
        ...this.state.music,
        tracks: this.state.music.tracks.map(({ path, ...track }) => track),
      },
    };
  }
  save() {
    const { title, cues, nextId, defaultBgId } = this.state;
    const { tracks, volume, loop } = this.state.music;
    this.persist({ title, cues, nextId, defaultBgId, tracks, musicVolume: volume, musicLoop: loop });
  }
  command(command) {
    if (!command || typeof command.id !== "string" || command.id.length > 100)
      throw Error("Invalid command");
    if (this.seen.has(command.id)) return { duplicate: true };
    if (
      !Number.isFinite(command.expiresAt) ||
      command.expiresAt < Date.now() ||
      command.expiresAt > Date.now() + 15000
    )
      throw Error("Command expired. Refresh and try again.");
    if (command.type !== "music-volume" && command.revision !== this.state.revision)
      throw Error("Show changed. Check the current cue and try again.");
    const { type, cueId } = command;
    const state = this.state;
    const defaultCue = state.cues.find((cue) => cue.id === state.defaultBgId && cue.available);
    const loadDefault = type === "default-bg" || (type === "restore" && state.blackout && defaultCue);
    let action;
    if (typeof type === "string" && type.startsWith("music-")) {
      this.musicCommand(type, cueId);
      action = { type: "none" };
    } else if (type === "set-default-bg") {
      if (!state.cues.some((cue) => cue.id === cueId && cue.available))
        throw Error("Choose an available backdrop.");
      state.defaultBgId = cueId;
      action = { type: "none" };
    } else if (type === "go" || type === "take" || loadDefault) {
      if (!state.output) throw Error("Open the projector output first.");
      if (state.pending) throw Error("A cue is still loading.");
      const target = loadDefault ? defaultCue?.id : type === "go" ? state.nextId : cueId;
      if (type === "go" && cueId !== target) throw Error("Next cue changed.");
      const cue = state.cues.find((c) => c.id === target);
      if (!cue || !cue.available) throw Error("The cue file is unavailable.");
      state.pending = {
        id: command.id,
        cueId: cue.id,
        advance: type === "go",
        defaultBg: Boolean(loadDefault),
        keepBlack: false,
      };
      action = { type: "load", cue, requestId: command.id };
    } else if (type === "branding") {
      if (!state.output) throw Error("Open the projector output first.");
      state.branding = true;
      state.blackout = false;
      if (state.pending) {
        state.pending.keepBlack = false;
        state.pending.keepBrand = true;
      }
      action = { type: "branding" };
    } else if (type === "blackout") {
      state.branding = false;
      if (state.pending) state.pending.keepBrand = false;
      state.blackout = true;
      if (state.pending) state.pending.keepBlack = true;
      action = { type: "blackout", value: true };
    } else if (type === "restore") {
      state.branding = false;
      if (state.pending) state.pending.keepBrand = false;
      state.blackout = false;
      if (state.pending) state.pending.keepBlack = false;
      action = { type: "blackout", value: false };
    } else if (["pause", "resume", "restart"].includes(type)) {
      if (!state.activeId || state.pending || !state.output)
        throw Error("No active cue is ready.");
      action = { type };
    } else if (type === "arm") {
      if (state.pending) throw Error("Wait for the cue to load.");
      if (!state.cues.some((c) => c.id === cueId && c.scheduled))
        throw Error("Select an agenda cue.");
      state.nextId = cueId;
      action = { type: "none" };
    } else throw Error("Unknown control");
    this.seen.set(command.id, Date.now());
    if (this.seen.size > 1000) this.seen.delete(this.seen.keys().next().value);
    if (type !== "music-volume") state.revision++;
    this.save();
    return action;
  }
  acknowledge({ requestId, error }) {
    const pending = this.state.pending;
    if (!pending || pending.id !== requestId) return;
    if (error) this.state.error = String(error).slice(0, 300);
    else {
      this.state.activeId = pending.cueId;
      this.state.status = "playing";
      this.state.blackout = pending.keepBlack;
      this.state.branding = Boolean(pending.keepBrand);
      this.state.error = "";
      const cue = this.state.cues.find((item) => item.id === pending.cueId);
      if (!pending.defaultBg && cue?.musicAction === "fade") this.musicCommand("music-fade");
      if (!pending.defaultBg && cue?.musicAction === "play" &&
          this.state.music.tracks.some((track) => track.id === cue.musicTrackId))
        this.musicCommand("music-play", cue.musicTrackId);
      if (pending.advance) {
        const agenda = this.state.cues.filter((c) => c.scheduled);
        this.state.nextId =
          agenda[agenda.findIndex((c) => c.id === pending.cueId) + 1]?.id ||
          null;
      }
    }
    this.state.pending = null;
    this.state.revision++;
    this.save();
  }
  musicCommand(type, value) {
    const music = this.state.music;
    if (type === "music-volume") {
      if (!Number.isFinite(value) || value < 0 || value > 1) throw Error("Invalid music volume.");
      music.volume = value;
    } else if (type === "music-mute") music.muted = !music.muted;
    else if (type === "music-loop") music.loop = !music.loop;
    else if (type === "music-pause") music.status = "paused";
    else if (type === "music-fade") {
      if (music.status === "playing") music.status = "fading";
    } else if (type === "music-play" || type === "music-next") {
      const index = music.tracks.findIndex((track) => track.id === music.trackId);
      const track = type === "music-next"
        ? music.tracks[(index + 1) % music.tracks.length]
        : value ? music.tracks.find((track) => track.id === value) : music.tracks[Math.max(index, 0)];
      if (!track) throw Error("Choose a track from the music playlist.");
      if (type === "music-next" || value || track.id !== music.trackId) {
        music.version++;
        music.position = 0;
        music.duration = 0;
      }
      music.trackId = track.id;
      music.status = "playing";
    } else throw Error("Unknown music control");
  }
  add(files) {
    const added = files.map((file) => ({
      id: randomUUID(),
      name: file.name,
      path: file.path,
      available: true,
      scheduled: true,
      loop: true,
      muted: true,
      fit: "contain",
    }));
    this.state.cues.push(...added);
    if (!this.state.nextId) this.state.nextId = added[0]?.id || null;
    this.state.revision++;
    this.save();
  }
  edit(id, changes) {
    if (this.state.pending) throw Error("Wait for the cue to load.");
    const cue = this.state.cues.find((c) => c.id === id);
    if (!cue) throw Error("Cue not found");
    if (id === this.state.activeId)
      throw Error("Edit this cue after it leaves the output.");
    if (changes.musicAction === "play" &&
        !this.state.music.tracks.some((track) => track.id === changes.musicTrackId))
      throw Error("Choose a track for this cue.");
    if (typeof changes.name === "string")
      cue.name = changes.name.trim().slice(0, 100) || cue.name;
    for (const key of ["loop", "muted", "scheduled"])
      if (typeof changes[key] === "boolean") cue[key] = changes[key];
    if (["contain", "cover"].includes(changes.fit)) cue.fit = changes.fit;
    if (["keep", "play", "fade"].includes(changes.musicAction)) {
      cue.musicAction = changes.musicAction;
      cue.musicTrackId = changes.musicAction === "play" ? changes.musicTrackId : null;
    }
    if (!cue.scheduled && this.state.nextId === id)
      this.state.nextId = this.state.cues.find((c) => c.scheduled)?.id || null;
    if (cue.scheduled && !this.state.nextId) this.state.nextId = cue.id;
    this.state.revision++;
    this.save();
  }
  remove(id) {
    if (this.state.pending || this.state.activeId === id)
      throw Error("An on-air or loading cue cannot be removed.");
    this.state.cues = this.state.cues.filter((c) => c.id !== id);
    if (this.state.defaultBgId === id) this.state.defaultBgId = null;
    if (this.state.nextId === id)
      this.state.nextId = this.state.cues.find((c) => c.scheduled)?.id || null;
    this.state.revision++;
    this.save();
  }
  move(id, direction) {
    if (this.state.pending) throw Error("Wait for the cue to load.");
    const index = this.state.cues.findIndex((c) => c.id === id);
    const target = index + (direction === "up" ? -1 : 1);
    if (index < 0 || target < 0 || target >= this.state.cues.length) return;
    [this.state.cues[index], this.state.cues[target]] = [
      this.state.cues[target],
      this.state.cues[index],
    ];
    this.state.revision++;
    this.save();
  }
}
export { ShowEngine };
