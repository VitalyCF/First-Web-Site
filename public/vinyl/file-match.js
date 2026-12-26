function matchAlbumFiles(sides, files) {
  const clean = s => s.normalize('NFKD').toLowerCase().replace(/[\p{M}’‘'`]/gu,'')
    .replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const tracks = sides.flat().map(({name}) => [clean(name), clean(name.replace(/\s*\([^)]*\)\s*$/, ''))]);
  const result = Array(tracks.length).fill(null), rank = Array(tracks.length).fill(0);
  const start = i => sides.slice(0,i).reduce((n,s) => n+s.length,0);
  for (const file of files) {
    if (!/\.(?:mp3|m4a|aac|wav|flac|ogg|oga|opus|aif|aiff|webm|mp4)$/i.test(file.name)) continue;
    const raw = file.name.replace(/\.[^.]+$/, '').trim();
    const prefix = raw.match(/^(?:(?:side[ ._-]*)?([a-z])[ ._-]*)?(?:track[ ._-]*)?(\d{1,3})(?:[\s.)_:\-\u2013\u2014]+|$)/i);
    let index = -1;
    if (prefix) {
      const side = prefix[1]?.toUpperCase().charCodeAt(0) - 65;
      const n = Number(prefix[2])-1;
      if (n>=0) index = !prefix[1] ? n : n<sides[side]?.length ? start(side)+n : -1;
    }
    const stem = raw.slice(prefix?.[0].length || 0);
    const title = stem.replace(/(?:\s*[-\u2013\u2014([]\s*|\s+)(?:\d{4}\s+)?(?:live|remaster(?:ed)?|stereo|mono|official audio|album version|radio edit|explicit)\b.*$/i,'');
    const exact=clean(stem), name=clean(title), last=clean(title.split(/[-_\u2013\u2014]/).pop()), original=clean(raw);
    // Trust the song title over numbers, which may vary across editions.
    let best = 0, target = -1;
    tracks.forEach(([full,short],i) => {
      const fits = t => t && (name===t || last===t || (t.includes(' ') && name.endsWith(' '+t)));
      let score = exact===full ? 10 : original===full || name===full ? 8 : fits(full) ? 6 : fits(short) ? 4 : 0;
      if (!score && !stem && i===index) score = 1;
      if (score && i===index) score++;
      if (score>best) { target=i; best=score; }
      else if (score===best) target=-1;
    });
    if (target>=0 && best>rank[target]) { rank[target]=best; result[target]=file; }
  }
  return result;
}
