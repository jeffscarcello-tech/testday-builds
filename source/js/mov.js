/* Reads what is really inside a video file (MOV / MP4): how many frames and over how long. Nothing is played or sent. */
const Mov = (() => {
  const str = (u, o) => String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]);
  const view = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
  async function read(file, a, b) { return new Uint8Array(await file.slice(a, b).arrayBuffer()); }
  /* find the "moov" index without loading the whole (large) file */
  async function moov(file) {
    let o = 0;
    for (let i = 0; i < 200 && o + 8 <= file.size; i++) {
      const h = await read(file, o, o + 16), dv = view(h);
      let size = dv.getUint32(0), head = 8;
      if (size === 1) { size = dv.getUint32(8) * 4294967296 + dv.getUint32(12); head = 16; }
      if (size === 0) size = file.size - o;
      if (size < head) break;
      if (str(h, 4) === 'moov') { if (size > 60e6) break; return read(file, o + head, o + size); }
      o += size;
    }
    return null;
  }
  function boxes(u) {
    const out = [], dv = view(u);
    let o = 0;
    while (o + 8 <= u.length) {
      let size = dv.getUint32(o), head = 8;
      if (size === 1) { size = dv.getUint32(o + 8) * 4294967296 + dv.getUint32(o + 12); head = 16; }
      if (size === 0) size = u.length - o;
      if (size < head || o + size > u.length) break;
      out.push({ type: str(u, o + 4), body: u.subarray(o + head, o + size) });
      o += size;
    }
    return out;
  }
  const child = (u, t) => { const b = boxes(u).find(x => x.type === t); return b && b.body; };
  const path = (u, ...p) => p.reduce((b, t) => b && child(b, t), u);

  async function info(file) {
    const m = await moov(file);
    if (!m) return null;
    for (const trak of boxes(m).filter(b => b.type === 'trak')) {
      const mdia = child(trak.body, 'mdia');
      const hdlr = mdia && child(mdia, 'hdlr');
      if (!hdlr || str(hdlr, 8) !== 'vide') continue;
      const mdhd = child(mdia, 'mdhd'), v1 = mdhd[0] === 1;
      const scale = view(mdhd).getUint32(v1 ? 20 : 12);
      const stbl = path(mdia, 'minf', 'stbl'), stts = stbl && child(stbl, 'stts'), stsd = stbl && child(stbl, 'stsd');
      if (!scale || !stts) return null;
      const dv = view(stts), runs = dv.getUint32(4);
      let frames = 0, ticks = 0; const deltas = new Map();
      for (let i = 0; i < runs; i++) {
        const n = dv.getUint32(8 + i * 8), d = dv.getUint32(12 + i * 8);
        frames += n; ticks += n * d; deltas.set(d, (deltas.get(d) || 0) + n);
      }
      if (!frames || !ticks) return null;                    // a fragmented file keeps its frames elsewhere
      const common = [...deltas].sort((a, b) => b[1] - a[1])[0][0];
      const shortest = Math.min(...[...deltas].filter(([d, n]) => d > 0 && n >= Math.max(3, frames * 0.02)).map(([d]) => d), common);
      const elst = path(trak.body, 'edts', 'elst');
      let speed = false;                                     // an edit list that slows part of the clip
      if (elst) {
        const e = view(elst), size = elst[0] === 1 ? 20 : 12, count = e.getUint32(4);
        for (let i = 0; i < count; i++) { const rate = e.getInt16(8 + i * size + size - 4) + e.getUint16(8 + i * size + size - 2) / 65536; if (rate !== 1) speed = true; }
      }
      return { frames, seconds: ticks / scale, fps: frames / (ticks / scale), topFps: scale / shortest, codec: stsd ? str(stsd, 12) : '?', speedEdit: speed };
    }
    return null;
  }

  /* recorded = how long the person filmed, in real seconds. Frames per filmed second is what counts for a jump. */
  function verdict(i, recorded) {
    const per = recorded > 0 ? i.frames / recorded : null;
    const have = per || i.topFps;
    const rate = have > 180 ? 240 : have > 90 ? 120 : have > 45 ? 60 : 30;
    return { per, rate, full: per ? per > 150 : i.topFps > 150 };
  }
  return { info, verdict };
})();
