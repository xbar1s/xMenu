import { useEffect, useMemo, useState } from 'react';

const resolvedAvatarCache = new Map();

function buildAvatarCandidates(port) {
  const urls = [];
  if (port?.avatarUrl) urls.push(port.avatarUrl);
  const owner = port?.repoSlug?.split('/')[0]?.trim();
  if (owner && /^[a-z0-9-]+$/i.test(owner)) {
    const cdn = `https://avatars.githubusercontent.com/${owner}?s=96`;
    const web = `https://github.com/${owner}.png?size=96`;
    if (!urls.includes(cdn)) urls.push(cdn);
    if (!urls.includes(web)) urls.push(web);
  }
  return urls;
}

export function PortAvatarImg({ port, className = '', fallbackClassName = '' }) {
  const cacheKey = port?.repoSlug?.split('/')[0]?.toLowerCase() || port?.id || port?.name || '';
  const candidates = useMemo(() => buildAvatarCandidates(port), [port?.avatarUrl, port?.repoSlug]);

  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAttempt(0);
    setFailed(false);
  }, [cacheKey, candidates.length]);

  const cachedUrl = resolvedAvatarCache.get(cacheKey);
  const currentUrl = cachedUrl || candidates[attempt % Math.max(1, candidates.length)] || '';
  const initials = (port?.name || '?').slice(0, 2);

  useEffect(() => {
    if (!failed || !candidates.length) return undefined;
    if (attempt >= 4) return undefined;
    const delay = attempt === 0 ? 500 : attempt === 1 ? 1200 : 2500;
    const timer = window.setTimeout(() => {
      setAttempt((prev) => prev + 1);
      setFailed(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [failed, attempt, candidates.length]);

  if (!currentUrl || failed) {
    return (
      <span className={fallbackClassName || 'ov-pin-fallback'} aria-hidden="true">
        {initials}
      </span>
    );
  }

  return (
    <img
      className={className || undefined}
      src={currentUrl}
      alt=""
      loading="eager"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => {
        if (cacheKey) resolvedAvatarCache.set(cacheKey, currentUrl);
      }}
      onError={() => {
        if (cachedUrl) resolvedAvatarCache.delete(cacheKey);
        setFailed(true);
      }}
    />
  );
}
