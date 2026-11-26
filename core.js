/* MediaHub – gemeinsamer Kern für iPad-App und TV-Ansicht */
const MH = (() => {
  const API = 'https://mediathekviewweb.de/api/query';
  const REPO = 'Coco-Loki/mediahub';

  const CHANNELS = [
    'ORF', 'ARD', 'ZDF', '3Sat', 'ARTE.DE', 'BR', 'SWR', 'NDR', 'WDR', 'MDR',
    'HR', 'RBB', 'SR', 'Radio Bremen TV', 'PHOENIX', 'ZDF-tivi', 'KiKA', 'Funk.net', 'SRF', 'DW'
  ];

  /* Live-Streams: frei empfangbare HLS-Streams (Stand 11/2026, ohne Gewähr) */
  const LIVE = [
    { name: 'ORF 1', link: 'https://on.orf.at/live' },
    { name: 'ORF 2', link: 'https://on.orf.at/live' },
    { name: 'ORF III', link: 'https://on.orf.at/live' },
    { name: 'Das Erste', url: 'https://daserste-live.ard-mcdn.de/daserste/live/hls/int/master.m3u8' },
    { name: 'ZDF', url: 'https://zdf-hls-15.akamaized.net/hls/live/2016498/de/high/master.m3u8' },
    { name: '3sat', url: 'https://zdf-hls-18.akamaized.net/hls/live/2016501/dach/high/master.m3u8' },
    { name: 'arte', url: 'https://artesimulcast.akamaized.net/hls/live/2031003/artelive_de/index.m3u8' },
    { name: 'phoenix', url: 'https://zdf-hls-19.akamaized.net/hls/live/2016502/de/high/master.m3u8' },
    { name: 'ZDFneo', url: 'https://zdf-hls-16.akamaized.net/hls/live/2016499/de/high/master.m3u8' },
    { name: 'ZDFinfo', url: 'https://zdf-hls-17.akamaized.net/hls/live/2016500/de/high/master.m3u8' },
    { name: 'KiKA', url: 'https://kikageohls.akamaized.net/hls/live/2022693/livetvkika_de/master.m3u8' },
    { name: 'tagesschau24', url: 'https://tagesschau-live.ard-mcdn.de/tagesschau/live/hls/int/master.m3u8' }
  ];

  const EXTRA_RX = /(hörfassung|audiodeskription|gebärdensprache|\(ad\)|\(dgs\)|trailer|vorschau|teaser|making-of)/i;

  /* ---------- Speicher ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mh_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mh_' + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- Hilfen ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const https = u => (u || '').replace(/^http:\/\//, 'https://');
  const fmtDur = s => { s = +s || 0; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} Std ${m} Min` : `${m} Min`; };
  const fmtDate = ts => { const d = new Date(ts * 1000); return d.toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ', ' + d.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }); };
  const isExtra = it => EXTRA_RX.test(it.title + ' ' + it.topic);
  const favKey = f => f.type + ':' + (f.channel || '') + ':' + f.value.toLowerCase();
  const encMail = m => m ? btoa(unescape(encodeURIComponent(m.split('').reverse().join('')))) : '';
  const decMail = m => { try { return m ? decodeURIComponent(escape(atob(m))).split('').reverse().join('') : ''; } catch (e) { return ''; } };

  /* ---------- Suche ---------- */
  async function query({ text = '', channel = '', topic = '', size = 50, offset = 0, minDur = 0 } = {}) {
    const queries = [];
    if (text) queries.push({ fields: ['title', 'topic'], query: text });
    if (topic) queries.push({ fields: ['topic'], query: topic });
    if (channel) queries.push({ fields: ['channel'], query: channel });
    const body = { queries, sortBy: 'timestamp', sortOrder: 'desc', future: false, offset, size };
    if (minDur) body.duration_min = minDur;
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Suche nicht erreichbar (' + r.status + ')');
    const j = await r.json();
    if (j.err) throw new Error(String(j.err));
    let list = j.result.results || [];
    if (topic) list = list.filter(x => x.topic.toLowerCase() === topic.toLowerCase());
    if (channel) list = list.filter(x => x.channel.toLowerCase() === channel.toLowerCase());
    return list;
  }

  const filterExtras = (list) => store.get('showExtras', false) ? list : list.filter(x => !isExtra(x));

  /* Favorit -> neueste Folgen */
  function favQuery(f, size = 20) {
    return f.type === 'show'
      ? query({ topic: f.value, channel: f.channel, size })
      : query({ text: f.value, size, minDur: 120 });
  }

  /* ---------- Konfiguration (Favoriten + Mail) ---------- */
  const defaults = { version: 1, favorites: [], mail: { enabled: true, to: '' }, updated: '' };

  function localCfg() { return Object.assign({}, defaults, store.get('cfg', {})); }

  async function loadCfg() {
    let cfg = localCfg();
    try {
      const r = await fetch('config.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) {
        const remote = await r.json();
        if (!cfg.updated || (remote.updated && remote.updated > cfg.updated)) {
          cfg = Object.assign({}, defaults, remote);
          store.set('cfg', cfg);
        }
      }
    } catch (e) {}
    return cfg;
  }

  let syncTimer = null;
  function saveCfg(cfg, onStatus) {
    cfg.updated = new Date().toISOString();
    store.set('cfg', cfg);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushCfg(cfg).then(
      ok => onStatus && onStatus(ok ? 'Synchronisiert' : 'Nur auf diesem Gerät gespeichert'),
      e => onStatus && onStatus('Sync-Fehler: ' + e.message)), 800);
  }

  async function pushCfg(cfg) {
    const token = store.get('token', '');
    if (!token) return false;
    const url = `https://api.github.com/repos/${REPO}/contents/config.json`;
    const h = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
    let sha;
    const g = await fetch(url, { headers: h, cache: 'no-store' });
    if (g.ok) sha = (await g.json()).sha;
    const content = btoa(unescape(encodeURIComponent(JSON.stringify(cfg, null, 2) + '\n')));
    const p = await fetch(url, { method: 'PUT', headers: h, body: JSON.stringify({ message: 'Favoriten aktualisiert', content, sha }) });
    if (!p.ok) throw new Error('GitHub ' + p.status);
    return true;
  }

  /* ---------- Weiterschauen ---------- */
  function progress(id) { return store.get('prog', {})[id]; }
  function setProgress(item, t, d) {
    const all = store.get('prog', {});
    if (d && t / d > 0.95) delete all[item.id];
    else all[item.id] = { t, d, at: Date.now(), item: slim(item) };
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(0, 30);
    store.set('prog', Object.fromEntries(keys.map(k => [k, all[k]])));
  }
  const slim = it => ({ id: it.id, channel: it.channel, topic: it.topic, title: it.title, description: (it.description || '').slice(0, 400), timestamp: it.timestamp, duration: it.duration, url_video: it.url_video, url_video_hd: it.url_video_hd, url_video_low: it.url_video_low, url_website: it.url_website });
  function continueList() { return Object.values(store.get('prog', {})).sort((a, b) => b.at - a.at); }

  function videoUrl(it) {
    const q = store.get('quality', 'hd');
    const u = q === 'hd' ? (it.url_video_hd || it.url_video) : q === 'low' ? (it.url_video_low || it.url_video) : it.url_video;
    return https(u || it.url_video);
  }

  return { CHANNELS, LIVE, store, esc, https, fmtDur, fmtDate, isExtra, favKey, encMail, decMail, query, filterExtras, favQuery, loadCfg, saveCfg, localCfg, progress, setProgress, continueList, videoUrl, slim };
})();
