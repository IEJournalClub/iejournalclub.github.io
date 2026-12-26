(() => {
  'use strict';

  const videoFile = /\.(?:mp4|webm)$/i;
  const unsafe = /[\x00-\x1f\x7f-\x9f\\]/;
  const youtube = /^(?:(?:www|m|music)\.)?youtube\.com$/;
  const privacy = /^(?:www\.)?youtube-nocookie\.com$/;
  const short = /^(?:www\.)?youtu\.be$/;

  function youtubeVideo(url) {
    const {hostname, pathname, searchParams} = url;
    let id;
    if (short.test(hostname)) {
      id = pathname.match(/^\/([^/]+)\/?$/)?.[1];
    } else if (privacy.test(hostname)) {
      id = pathname.match(/^\/embed\/([^/]+)\/?$/)?.[1];
    } else if (/^\/watch\/?$/.test(pathname)) {
      const ids = searchParams.getAll('v');
      if (ids.length === 1) id = ids[0];
    } else {
      id = pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
    }
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    return {
      kind: 'youtube', id,
      src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0',
      watch: 'https://www.youtube.com/watch?v=' + id,
      poster: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
    };
  }

  // Check paths before URL normalizes dot segments. Disallow nested path escapes.
  function safePath(path) {
    if (/%(?:2f|5c|25)/i.test(path)) return false;
    const decoded = decodeURIComponent(path);
    return !unsafe.test(decoded) && !/[?#]/.test(decoded)
      && !decoded.split('/').some(part => part === '.' || part === '..');
  }

  // DNS names only. A client-side parser cannot verify DNS, redirects or file permissions.
  function mediaHost(host) {
    if (host.length > 253 || !/\.[a-z]{2,63}$/.test(host)) return false;
    if (!host.split('.').every(p => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))) return false;
    if (/\.(?:localhost|local|localdomain|internal|home|lan|corp|arpa|test|invalid|example|onion)$/.test(host)) return false;
    if (/(?:^|\.)(?:nip\.io|sslip\.io|lvh\.me|localtest\.me|localhost\.direct)$/.test(host)) return false;
    return !/(?:^|\.)(?:google\.com|sheets\.googleapis\.com|youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host);
  }

  function file(src) {
    return {kind: 'file', src, watch: src, poster: ''};
  }

  function parse(value) {
    if (typeof value !== 'string' || value.length > 16384 || unsafe.test(value)) return null;
    const text = value.trim();
    if (!text || /%(?![0-9a-f]{2})/i.test(text)) return null;
    try {
      if (text.startsWith('./media/')) {
        const path = text.slice(8);
        if (!safePath(path) || !videoFile.test(path)) return null;
        const parts = decodeURIComponent(path).split('/');
        if (parts.some(p => !p || /^[.\s]/.test(p) || /[<>:"|*]/.test(p))) return null;
        return file(text);
      }

      const raw = text.match(/^https:\/\/([a-z0-9.-]+)(?::443)?(\/[^?#]*)/i);
      if (!raw || !safePath(raw[2])) return null;
      const url = new URL(text);
      if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
      const host = url.hostname;
      if (youtube.test(host) || privacy.test(host) || short.test(host)) return youtubeVideo(url);
      if (!mediaHost(host) || !videoFile.test(url.pathname) || /\/\.(?:mp4|webm)$/i.test(url.pathname)) return null;
      return file(url.href);
    } catch {
      return null;
    }
  }

  window.ClubVideo = Object.freeze({parse});
})();
