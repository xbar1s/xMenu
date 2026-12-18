import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon } from './components/Icon';
import { PortAvatarImg } from './components/PortAvatar';
import { StatusDot } from './components/StatusDot';
import { CreatorModePage, FilesPage, FpsEstimatorPage, HatalarPage, InstalledModsPage, ModCatalogPage, PortTrackerPage } from './pages/PortWatchPages';
import { checkForUpdate, downloadUpdate, getAppVersion, getUserName, onUpdateProgress, openExternal } from './services/api';
import { portWatchApi } from './services/portwatch';
import './styles.css';

const primaryNav = [
  { label: 'Genel Bakış', icon: 'grid', page: 'Genel Bakış' },
  { label: 'Mod Kataloğu', icon: 'layers', page: 'Mod Kataloğu' },
  { label: 'Port Takibi', icon: 'gauge', page: 'Port Takibi' },
  { label: 'FPS Tahmini', icon: 'activity', page: 'FPS Tahmini' },
  { label: 'xMod Özel', icon: 'bolt', page: 'xMod Özel' },
  { label: 'Dosyalar', icon: 'download', page: 'Dosyalar' },
  { label: 'Hatalar', icon: 'alert', page: 'Hatalar' },
];

const OVERVIEW_MILESTONES = [
  { key: 'loads', label: 'Exe runs', pct: 6, row: 'top' },
  { key: 'boots', label: 'First frame', pct: 12, row: 'bottom' },
  { key: 'menu', label: 'Main menu', pct: 18, row: 'top' },
  { key: 'world', label: 'In the world', pct: 24, row: 'bottom' },
  { key: 'playable', label: 'Playable', pct: 30, row: 'top' },
];

const REACHED_LABELS = {
  playable: 'Playable',
  world: 'In the world',
  menu: 'Main menu',
  boots: 'First frame',
  loads: 'Exe runs',
  groundwork: 'Groundwork',
};

function PortPinAvatar({ port }) {
  return <PortAvatarImg port={port} fallbackClassName="ov-pin-fallback" />;
}

function computePinPositions(pins) {
  const sorted = [...pins].sort((a, b) => a.score - b.score);
  const minGap = 6.2;
  const placed = sorted.map((port) => ({
    port,
    anchorX: Math.min(97.5, Math.max(4, Number(port.score) || 0)),
    bubbleX: Math.min(97.5, Math.max(4, Number(port.score) || 0)),
  }));
  for (let i = placed.length - 2; i >= 0; i -= 1) {
    const next = placed[i + 1];
    if (next.bubbleX - placed[i].bubbleX < minGap) {
      placed[i].bubbleX = Math.max(4, next.bubbleX - minGap);
    }
  }
  return placed;
}

function OverallProgressSection({ ports, meta, error, onNavigate }) {
  const ranked = useMemo(
    () => [...ports].filter((item) => portWatchApi.assessPortTrust(item).trusted).sort((a, b) => b.score - a.score),
    [ports],
  );
  const leader = ranked[0];
  const totalTesters = useMemo(
    () => meta?.totals?.testers ?? ports.reduce((sum, port) => sum + Number(port.testers || 0), 0),
    [ports, meta],
  );

  const furthestMilestone = useMemo(() => {
    const order = ['playable', 'world', 'menu', 'boots', 'loads', 'groundwork'];
    for (const key of order) {
      if (ranked.some((item) => item.reached === key)) return REACHED_LABELS[key];
    }
    return 'Groundwork';
  }, [ranked]);

  const pinItems = useMemo(() => computePinPositions(ranked.slice(0, 6)), [ranked]);

  if (error) {
    return <section className="ov-progress-card error"><p>{error}</p></section>;
  }
  if (!leader) {
    return (
      <section className="ov-progress-card is-loading">
        <span className="loading-ring" />
        <p>Genel ilerleme yükleniyor...</p>
      </section>
    );
  }

  const leaderScore = Math.max(0, Math.min(100, Number(leader.score) || 0));
  const leaderStage = REACHED_LABELS[leader.reached] || leader.reached || 'Groundwork';

  return (
    <section className="ov-progress-card">
      <div className="ov-top">
        <div className="ov-top-left">
          <span className="ov-kicker">GENEL İLERLEME | TOPLULUK LAB TESTLERİ</span>
          <div className="ov-score-row">
            <strong>{leaderScore.toFixed(1)}</strong>
            <span>%</span>
          </div>
          <div className="ov-leader-row">
            <span className="ov-leader-tag"><Icon name="crown" size={12} /> LİDER</span>
            <button type="button" className="ov-leader-pill" onClick={() => onNavigate('Port Takibi')}>
              <PortPinAvatar port={leader} />
              <b>{leader.name}</b>
            </button>
            <span className={`ov-rt-pill ${leader.rt === 'on' ? 'is-on' : ''}`}>
              <Icon name={leader.rt === 'on' ? 'rayon' : 'rayoff'} size={11} />
              {leader.rt === 'on' ? 'RT on' : 'RT off'}
            </span>
            <span className="ov-stage-pill">
              <Icon name="check" size={11} />
              {leaderStage}
            </span>
          </div>
        </div>

        <div className="ov-kpis">
          <div className="ov-kpi-box">
            <strong>{furthestMilestone}</strong>
            <span><Icon name="flag" size={12} /> En ileri aşama</span>
          </div>
          <div className="ov-kpi-box">
            <strong>{Number(totalTesters || 0).toLocaleString('tr-TR')}</strong>
            <span><Icon name="users" size={12} /> Tester</span>
          </div>
          <div className="ov-kpi-box">
            <strong>{ranked.length}</strong>
            <span><Icon name="list" size={12} /> Sıralanan port</span>
          </div>
        </div>
      </div>

      <div className="ov-bar-stage">
        <div className="ov-pins-layer" aria-hidden="true">
          <svg className="ov-pins-lines" viewBox="0 0 1000 56" preserveAspectRatio="none">
            {pinItems.map(({ port, anchorX, bubbleX }) => {
              const x1 = bubbleX * 10;
              const x2 = anchorX * 10;
              const isLeader = port.id === leader.id;
              return (
                <g key={port.id}>
                  <path
                    d={`M ${x1} 26 C ${x1} 42, ${x2} 38, ${x2} 54`}
                    fill="none"
                    stroke={isLeader ? '#3b82f6' : 'rgba(148,163,184,0.28)'}
                    strokeWidth={isLeader ? '2' : '1.2'}
                  />
                  <circle
                    cx={x2}
                    cy="53"
                    r={isLeader ? '3.5' : '2.2'}
                    fill={isLeader ? '#60a5fa' : 'rgba(203,213,225,0.55)'}
                  />
                </g>
              );
            })}
          </svg>
          {pinItems.map(({ port, bubbleX }) => {
            const isLeader = port.id === leader.id;
            return (
              <button
                type="button"
                key={port.id}
                className={`ov-pin-avatar ${isLeader ? 'is-leader' : ''}`}
                style={{ left: `${bubbleX}%` }}
                onClick={() => onNavigate('Port Takibi')}
                title={`${port.name} · ${port.score.toFixed(1)}%`}
              >
                {isLeader && <span className="ov-pin-tooltip">{port.name} | {port.score.toFixed(1)}%</span>}
                <PortPinAvatar port={port} />
              </button>
            );
          })}
        </div>

        <div className="ov-track">
          <div className="ov-track-fill" style={{ width: `${leaderScore}%` }} />
          <div className="ov-track-ticks" aria-hidden="true">
            {OVERVIEW_MILESTONES.map((item) => <span key={item.key} style={{ left: `${item.pct}%` }} />)}
          </div>
        </div>

        <div className="ov-scale-row">
          <div className="ov-milestones-wrap">
            {OVERVIEW_MILESTONES.map((item) => (
              <div
                key={item.key}
                className={`ov-ms-marker row-${item.row} ${leaderScore >= item.pct ? 'is-reached' : ''}`}
                style={{ left: `${item.pct}%` }}
              >
                <small>{item.pct}%</small>
                <span><i /> {item.label}</span>
              </div>
            ))}
          </div>
          <div className="ov-track-legend">
            <span><Icon name="gauge" size={11} /> Kare hızı</span>
            <span><Icon name="image" size={11} /> Grafik kalitesi</span>
            <span><Icon name="memory" size={11} /> Bellek kullanımı</span>
          </div>
          <div className="ov-scale-end">
            <small>100%</small>
            <span><i /> Tamamlandı</span>
          </div>
        </div>
      </div>

      <footer className="ov-footer">
        <div className="ov-footer-pills">
          <span><Icon name="monitor" size={12} /> 1440p → 4K upscaled</span>
          <span><Icon name="rayoff" size={12} /> Frame generation kapalı</span>
        </div>
        <button type="button" className="ov-cta-btn" onClick={() => onNavigate('Port Takibi')}>
          Portları İncele <Icon name="arrow" size={14} />
        </button>
      </footer>
    </section>
  );
}

function formatTimeAgo(timestamp) {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  return new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp));
}

function buildEfficiencyNotifications(ports) {
  const items = [];
  const trustedPorts = ports.filter((port) => portWatchApi.assessPortTrust(port).trusted);
  trustedPorts.forEach((port) => {
    const off = port.modes?.off;
    const on = port.modes?.on;
    if (off?.fps && on?.fps) {
      const fpsGain = Number((off.fps - on.fps).toFixed(1));
      const ramSaved = off.ramGb && on.ramGb ? Number((on.ramGb - off.ramGb).toFixed(1)) : 0;
      const vramSaved = off.vramGb && on.vramGb ? Number((on.vramGb - off.vramGb).toFixed(1)) : 0;
      if (fpsGain > 0 || ramSaved > 0 || vramSaved > 0) {
        const badges = [];
        if (fpsGain > 0) badges.push({ kind: 'fps-up', text: `+${fpsGain} FPS` });
        if (ramSaved > 0) badges.push({ kind: 'ram-down', text: `RAM -${ramSaved} GB` });
        if (vramSaved > 0) badges.push({ kind: 'ram-down', text: `VRAM -${vramSaved} GB` });
        items.push({
          id: `rt-${port.id}`,
          category: 'efficiency',
          port,
          title: `${port.name} · RT Kapalı Mod Kazancı`,
          detail: `RT kapatıldığında ${on.fps} → ${off.fps} FPS ve ${off.ramGb ?? '—'} GB RAM / ${off.vramGb ?? '—'} GB VRAM tüketimi`,
          badges,
          sortScore: fpsGain * 2 + ramSaved * 3 + vramSaved * 2,
          metaText: `${off.reports || port.reports || 0} rapor`,
        });
      }
    }
  });

  const lowMemPorts = [...trustedPorts]
    .filter((port) => (port.fps || port.gta?.fps) && (port.gta?.ramGb || port.gta?.vramGb))
    .sort((a, b) => (b.fps || 0) - (a.fps || 0))
    .slice(0, 4);

  lowMemPorts.forEach((port) => {
    const fps = port.fps || port.gta?.fps;
    const ram = port.gta?.ramGb;
    const vram = port.gta?.vramGb;
    const badges = [{ kind: 'fps-up', text: `${fps} FPS` }];
    if (ram) badges.push({ kind: 'ram-info', text: `${ram} GB RAM` });
    if (vram) badges.push({ kind: 'ram-info', text: `${vram} GB VRAM` });
    items.push({
      id: `stat-${port.id}`,
      category: 'efficiency',
      port,
      title: `${port.name} · Güncel Kaynak Profili`,
      detail: `Ortalama ${fps} FPS · ${port.crashesPerHour != null ? `${port.crashesPerHour.toFixed(2)} çökme/saat` : 'Kararlılık verisi bekleniyor'}`,
      badges,
      sortScore: Number(fps || 0),
      metaText: `${port.score ? `${port.score.toFixed(1)}%` : '—'}`,
    });
  });

  return items.sort((a, b) => b.sortScore - a.sortScore);
}

function PortNotificationsSection({ ports, events, meta, loading, refreshing, lastUpdated, onRefresh, onNavigate }) {
  const [tab, setTab] = useState('all');

  const efficiencyItems = useMemo(() => buildEfficiencyNotifications(ports), [ports]);
  const dataUpdatedText = useMemo(() => {
    if (!meta?.updated) return '';
    return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date(meta.updated));
  }, [meta]);

  const combinedFeed = useMemo(() => {
    const liveItems = events.map((ev) => {
      const matchedPort = ports.find((p) => p.id === ev.portId) || { id: ev.portId, name: ev.portName, avatarUrl: ev.avatarUrl };
      return {
        id: ev.id,
        category: 'live',
        port: matchedPort,
        title: `${ev.portName} · Anlık Değişim Algılandı`,
        detail: ev.deltas.map((d) => d.label).join(' · '),
        badges: ev.deltas.map((d) => ({ kind: d.kind, text: d.label.split(' (')[0] })),
        metaText: formatTimeAgo(ev.timestamp),
      };
    });

    if (tab === 'live') return liveItems;
    if (tab === 'efficiency') return efficiencyItems;
    return [...liveItems, ...efficiencyItems];
  }, [events, efficiencyItems, ports, tab]);

  return (
    <section className="ov-notifications">
      <div className="ov-notif-head">
        <div>
          <span className="ov-kicker">ANLIK TELEMETRİ & DEĞİŞİM AKIŞI</span>
          <h2>Port Bildirimleri</h2>
          <p>Hangi portun ne kadar FPS artışı ve RAM/VRAM düşüşü sağladığını canlı takip et.</p>
        </div>

        <div className="ov-notif-actions">
          <div className="ov-notif-tabs">
            <button type="button" className={tab === 'all' ? 'is-active' : ''} onClick={() => setTab('all')}>Tümü</button>
            <button type="button" className={tab === 'live' ? 'is-active' : ''} onClick={() => setTab('live')}>
              Canlı Değişimler {events.length > 0 && <i>{events.length}</i>}
            </button>
            <button type="button" className={tab === 'efficiency' ? 'is-active' : ''} onClick={() => setTab('efficiency')}>FPS & RAM Kazancı</button>
          </div>
          <button type="button" className={`ov-refresh-btn ${refreshing ? 'is-spinning' : ''}`} onClick={onRefresh} disabled={refreshing}>
            <Icon name="refresh" size={13} />
            <span>{refreshing ? 'Kontrol ediliyor' : lastUpdated ? `Yenile · ${lastUpdated}` : 'Yenile'}</span>
          </button>
        </div>
      </div>

      <div className="ov-notif-panel">
        {loading && !ports.length ? (
          <div className="ov-notif-empty"><span className="loading-ring" /><p>Bildirim akışı hazırlanıyor...</p></div>
        ) : !combinedFeed.length ? (
          <div className="ov-notif-empty">
            <Icon name="bell" size={20} />
            <div>
              <strong>{tab === 'live' ? 'Henüz yeni değişim kaydedilmedi' : 'Bildirim bulunamadı'}</strong>
              <p>
                {tab === 'live'
                  ? `Lab verileri yaklaşık 15 dakikada bir güncellenir; uygulama 5 dakikada bir kontrol eder${dataUpdatedText ? ` (son veri: ${dataUpdatedText})` : ''}.`
                  : 'Seçili filtre için kayıt yok.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="ov-notif-list">
            {combinedFeed.slice(0, 8).map((item) => (
              <button type="button" className="ov-notif-row" key={item.id} onClick={() => onNavigate('Port Takibi')}>
                <div className="ov-notif-avatar">
                  <PortPinAvatar port={item.port} />
                  {item.category === 'live' && <i className="ov-live-badge" />}
                </div>
                <div className="ov-notif-copy">
                  <div className="ov-notif-title">
                    <b>{item.title}</b>
                    {item.category === 'live' && <span className="ov-tag-live">Canlı</span>}
                  </div>
                  <p>{item.detail}</p>
                </div>
                <div className="ov-notif-badges">
                  {item.badges.slice(0, 3).map((badge, idx) => (
                    <span key={`${item.id}-${idx}`} className={`ov-delta-badge is-${badge.kind}`}>{badge.text}</span>
                  ))}
                </div>
                <span className="ov-notif-time">{item.metaText}</span>
                <Icon name="arrow" size={14} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let index = 0;
  let size = value;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function readUpdateError(reason) {
  const raw = String(reason?.message || reason || '').trim();
  return raw.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '') || 'Güncelleme alınamadı.';
}

function UpdateTile({ onVersion }) {
  const [phase, setPhase] = useState('checking');
  const [info, setInfo] = useState(null);
  const [progress, setProgress] = useState({ percent: 0, received: 0, total: 0 });
  const [message, setMessage] = useState('');

  const runCheck = useCallback(async (force = false) => {
    if (!window.xMenuDesktop?.checkForUpdate) {
      setPhase('unsupported');
      return;
    }
    setPhase('checking');
    setMessage('');
    try {
      const result = await checkForUpdate({ force });
      setInfo(result);
      onVersion?.(result.current);
      setPhase(result.hasUpdate ? 'available' : 'latest');
    } catch (reason) {
      setMessage(readUpdateError(reason));
      setPhase('error');
    }
  }, [onVersion]);

  useEffect(() => {
    runCheck(false);
  }, [runCheck]);

  useEffect(() => onUpdateProgress((payload) => {
    if (!payload) return;
    if (payload.phase === 'downloading') {
      setPhase('downloading');
      setProgress({
        percent: Number(payload.percent) || 0,
        received: Number(payload.received) || 0,
        total: Number(payload.total) || 0,
      });
    } else if (payload.phase === 'installing') {
      setPhase('installing');
      setProgress((prev) => ({ ...prev, percent: 100 }));
    } else if (payload.phase === 'error') {
      setMessage(payload.message || 'Güncelleme indirilemedi.');
      setPhase('error');
    }
  }), []);

  const startDownload = async () => {
    setPhase('downloading');
    setMessage('');
    setProgress({ percent: 0, received: 0, total: Number(info?.asset?.size) || 0 });
    try {
      await downloadUpdate();
    } catch (reason) {
      setMessage(readUpdateError(reason));
      setPhase('error');
    }
  };

  const openReleasePage = () => {
    const bridge = window.xMenuDesktop;
    if (!info?.releaseUrl || !(bridge?.openReleasePage || bridge?.openExternal)) return;
    const request = bridge.openReleasePage ? bridge.openReleasePage(info.releaseUrl) : bridge.openExternal(info.releaseUrl);
    Promise.resolve(request).catch((reason) => {
      setMessage(readUpdateError(reason));
      setPhase('error');
    });
  };

  const handleClick = () => {
    if (phase === 'checking' || phase === 'downloading' || phase === 'installing') return;
    if (phase === 'available') {
      if (info?.canAutoInstall) startDownload();
      else openReleasePage();
      return;
    }
    runCheck(true);
  };

  if (phase === 'unsupported') return null;

  const percent = Math.max(0, Math.min(100, progress.percent || 0));
  const progressTotal = progress.total || Number(info?.asset?.size) || 0;
  const sizeText = formatBytes(progressTotal);
  const iconName = {
    checking: 'refresh',
    latest: 'check',
    available: 'download',
    downloading: 'download',
    installing: 'refresh',
    error: 'alert',
  }[phase] || 'download';
  const titles = {
    checking: 'Güncellemeler kontrol ediliyor',
    latest: 'Güncel sürümdesin',
    available: `v${info?.latest ?? ''} hazır`,
    downloading: `İndiriliyor %${percent}`,
    installing: 'Kurulum başlatılıyor',
    error: 'Güncelleme alınamadı',
  };
  const details = {
    checking: info?.current ? `v${info.current} kontrol ediliyor` : 'GitHub sürümleri',
    latest: `v${info?.current ?? ''} · Yeniden kontrol et`,
    available: info?.canAutoInstall ? `Güncelle · ${sizeText || 'GitHub'}` : 'Sürüm sayfasını aç',
    downloading: `${formatBytes(progress.received) || '0 B'} / ${sizeText || '...'}`,
    installing: 'xMenu yeniden açılacak',
    error: message || 'Yeniden dene',
  };

  return (
    <button
      type="button"
      className={`update-tile is-${phase}`}
      onClick={handleClick}
      disabled={phase === 'downloading' || phase === 'installing'}
      title={phase === 'error' ? message : `xMenu v${info?.current ?? ''} · GitHub sürümleri`}
    >
      <span className="update-icon"><Icon name={iconName} size={16} /></span>
      <span className="update-copy">
        <b>{titles[phase]}</b>
        <small>{details[phase]}</small>
        {(phase === 'downloading' || phase === 'installing') && (
          <span className="update-progress">
            <i style={{ width: `${phase === 'installing' ? 100 : percent}%` }} />
          </span>
        )}
      </span>
      <span className="update-arrow"><Icon name="arrow" size={14} /></span>
    </button>
  );
}

const LIVE_REFRESH_MS = 5 * 60_000;

function Dashboard({ onNavigate, userName }) {
  const [ports, setPorts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [events, setEvents] = useState([]);
  const [portError, setPortError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');

  const todayLabel = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('tr-TR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, []);

  const loadData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const { ports: items, meta: metaInfo } = await portWatchApi.getPortsBundle();
      setPorts(items);
      setMeta(metaInfo);
      setEvents(portWatchApi.syncPortChangeEvents(items));
      setPortError('');
      setLastUpdated(new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
    } catch (reason) {
      setPortError(reason.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let lastFetchAt = Date.now();
    loadData(false);
    const timer = window.setInterval(() => {
      lastFetchAt = Date.now();
      loadData(false);
    }, LIVE_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchAt >= LIVE_REFRESH_MS) {
        lastFetchAt = Date.now();
        loadData(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadData]);

  return (
    <div className="overview-colored">
      <section className="hero-row">
        <div>
          <p className="eyebrow">{todayLabel}</p>
          <h1>Hoş geldin, <span>{userName || 'xMenu'}</span></h1>
          <p className="hero-copy">Canlı port ilerlemeleri, performans değişimleri ve bellek kazanımları tek ekranda.</p>
        </div>
      </section>

      <OverallProgressSection ports={ports} meta={meta} error={portError} onNavigate={onNavigate} />
      <PortNotificationsSection
        ports={ports}
        events={events}
        meta={meta}
        loading={loading}
        refreshing={refreshing}
        lastUpdated={lastUpdated}
        onRefresh={() => loadData(true)}
        onNavigate={onNavigate}
      />
    </div>
  );
}

function App() {
  const [activePage, setActivePage] = useState('Genel Bakış');
  const [focusedEstimatePort, setFocusedEstimatePort] = useState(null);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [externalMessage, setExternalMessage] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [userName, setUserName] = useState('');

  useEffect(() => {
    getAppVersion()
      .then((value) => setAppVersion(value === 'web-preview' ? '' : value))
      .catch(() => {});
    getUserName()
      .then((value) => setUserName(value.trim()))
      .catch(() => {});
  }, []);

  const navigate = (page, options = {}) => {
    setActivePage(page);
    setFocusedEstimatePort(options.estimatePort ?? null);
    setShowMobileNav(false);
    window.xMenuDesktop?.setDiscordActivity?.(page);
  };

  const openDiscordProfile = () => {
    openExternal('https://discord.com/users/1476335124135149750')
      .catch((reason) => setExternalMessage(reason.message));
  };

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <aside className={`sidebar ${showMobileNav ? 'is-open' : ''}`}>
        <div className="brand"><span className="brand-copy"><strong>xMenu</strong><small>Barış Tarafından</small></span></div>
        <nav>
          {primaryNav.map((item) => (
            <button key={item.page} className={`nav-item ${activePage === item.page ? 'is-active' : ''}`} onClick={() => navigate(item.page)}>
              <Icon name={item.icon} size={17} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <UpdateTile onVersion={setAppVersion} />
          <button className="help-tile" onClick={openDiscordProfile}>
            <span className="support-icon"><Icon name="help" size={17} /></span>
            <span><b>Yardıma mı ihtiyacın var?</b><small>Merkezimizi ziyaret et</small></span>
            <Icon name="arrow" size={15} />
          </button>
          <div className="sidebar-footer">
            <span>v{appVersion || '1.0.0'}</span>
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setShowMobileNav(!showMobileNav)} aria-label="Menüyü aç"><span /><span /></button>
          <div className="breadcrumb"><b>{activePage}</b></div>
        </header>
        <div className="page-content">
          {activePage === 'Genel Bakış' ? <Dashboard onNavigate={navigate} userName={userName} /> :
            activePage === 'Mod Kataloğu' ? <ModCatalogPage /> :
            activePage === 'Port Takibi' ? <PortTrackerPage onOpenEstimate={(port) => navigate('FPS Tahmini', { estimatePort: port })} /> :
            activePage === 'FPS Tahmini' ? <FpsEstimatorPage focusedPort={focusedEstimatePort} onClearFocus={() => setFocusedEstimatePort(null)} onNavigate={navigate} /> :
            activePage === 'xMod Özel' ? <CreatorModePage /> :
            activePage === 'Dosyalar' ? <FilesPage /> :
            activePage === 'Hatalar' ? <HatalarPage /> :
            activePage === 'Yüklü Modlar' ? <InstalledModsPage /> :
            null}
        </div>
      </main>
      {externalMessage && <div className="toast"><StatusDot color="orange" /> {externalMessage}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
