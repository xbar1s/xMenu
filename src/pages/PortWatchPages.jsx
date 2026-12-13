import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { PortAvatarImg } from '../components/PortAvatar';
import { StatusDot } from '../components/StatusDot';
import { launchInstaller, openExternal } from '../services/api';
import { portWatchApi } from '../services/portwatch';

function DataState({ loading, error, empty, children }) {
  if (loading) return <div className="data-state"><span className="loading-ring" /><h3>Veriler yükleniyor</h3><p>Güvenli masaüstü bağlantısı hazırlanıyor.</p></div>;
  if (error) return <div className="data-state"><span className="state-mark error-mark"><Icon name="close" size={22} /></span><h3>Veri alınamadı</h3><p>{error}</p></div>;
  if (empty) return <div className="data-state"><span className="state-mark"><Icon name="layers" size={22} /></span><h3>Henüz kayıt yok</h3><p>Bu bölüm için henüz sonuç döndürülmedi.</p></div>;
  return children;
}

function PageHeader({ eyebrow, title, description, action, onAction }) {
  return <div className="page-intro compact-intro">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1><p>{description}</p>{action && <button className="primary-button" onClick={onAction}><Icon name="arrow" size={16} /> {action}</button>}</div>;
}

async function openSafeUrl(url, setMessage) {
  if (!url) return;
  try { await openExternal(url); } catch (reason) { setMessage(reason.message); }
}

function ModVisual({ mod }) {
  const [failed, setFailed] = useState(false);
  const imageUrl = mod.bannerUrl || mod.iconUrl;
  if (!imageUrl || failed) {
    return (
      <div className="mod-visual mod-visual-fallback" aria-hidden="true">
        <div className="mod-no-banner-frame">
          <Icon name="imageOff" size={26} stroke={1.6} />
        </div>
      </div>
    );
  }
  return <div className="mod-visual"><img src={imageUrl} alt="" onError={() => setFailed(true)} /></div>;
}

export function ModCatalogPage() {
  const [mods, setMods] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Tümü');
  const [portFilter, setPortFilter] = useState('Tümü');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedMod, setSelectedMod] = useState(null);
  const categories = ['Tümü', 'Başlatıcılar', 'Mod Menüsü', 'Multiplayer', 'Script Hook', 'Graphics', 'Fixes', 'Fun', 'Other'];
  const portOptions = useMemo(() => [...new Set(mods.flatMap((mod) => mod.works.map((item) => item.name ?? item.build).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'tr')), [mods]);
  useEffect(() => {
    let active = true;
    portWatchApi.getMods().then((items) => { if (active) setMods(items); }).catch((reason) => { if (active) setError(reason.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const filtered = useMemo(() => mods.filter((mod) => {
    const text = `${mod.name} ${mod.summary} ${mod.repo}`.toLocaleLowerCase('tr');
    const worksOnPort = portFilter === 'Tümü' || mod.works.some((item) => (item.name ?? item.build) === portFilter);
    return (category === 'Tümü' || mod.category === category) && worksOnPort && text.includes(query.toLocaleLowerCase('tr'));
  }), [mods, query, category, portFilter]);
  return (
    <section className="data-page">
      <PageHeader eyebrow="Canlı mod kataloğu" title="Mod Kataloğu" description="GTA VI PC modlarını, kategorilerini ve port uyumluluklarını güvenli bağlantı üzerinden keşfet." />
      <div className="data-toolbar">
        <label className="search-field"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mod, açıklama veya repo ara" /></label>
        <span className="result-count">{mods.length} mod</span>
      </div>
      <div className="filter-row">
        {categories.map((item) => <button key={item} className={category === item ? 'filter-chip is-active' : 'filter-chip'} onClick={() => setCategory(item)}>{item}</button>)}
        <label className="port-select filter-port-select"><span>Port</span><select value={portFilter} onChange={(event) => setPortFilter(event.target.value)}><option>Tümü</option>{portOptions.map((port) => <option key={port}>{port}</option>)}</select></label>
      </div>
      <DataState loading={loading} error={error} empty={!filtered.length && !loading && !error}>
        <div className="mod-grid">
          {filtered.map((mod) => (
            <article className="mod-card panel-glow" key={mod.id} onClick={() => setSelectedMod(mod)} onKeyDown={(event) => { if (event.key === 'Enter') setSelectedMod(mod); }} tabIndex={0} role="button">
              <ModVisual mod={mod} />
              <div className="mod-card-body">
                <div className="mod-card-top"><span className="mod-category">{mod.category}</span></div>
                <h3>{mod.name}</h3>
                <p>{mod.summary || 'Bu mod için açıklama bulunmuyor.'}</p>
                <div className="mod-meta"><span><StatusDot /> {mod.status}</span><span>{mod.likes} beğeni</span></div>
                <div className="mod-actions"><button className="ghost-button" onClick={(event) => { event.stopPropagation(); setSelectedMod(mod); }}>Detayları gör <Icon name="arrow" size={14} /></button><span>{mod.works.length} port</span></div>
              </div>
            </article>
          ))}
        </div>
      </DataState>
      {message && <div className="inline-message"><StatusDot color="orange" /> {message}</div>}
      {selectedMod && (
        <div className="modal-backdrop" onMouseDown={() => setSelectedMod(null)}>
          <section className="mod-modal panel-glow" role="dialog" aria-modal="true" aria-labelledby="mod-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label="Kapat" onClick={() => setSelectedMod(null)}><Icon name="close" size={16} /></button>
            <ModVisual mod={selectedMod} />
            <div className="mod-modal-body">
              <span className="mod-category">{selectedMod.category}</span>
              <h2 id="mod-modal-title">{selectedMod.name}</h2>
              <p>{selectedMod.summary || 'Bu mod için açıklama bulunmuyor.'}</p>
              <div className="mod-detail-grid">
                <span><small>Durum</small><b>{selectedMod.status}</b></span>
                <span><small>Beğeni</small><b>{selectedMod.likes}</b></span>
                <span><small>Uyumlu port</small><b>{selectedMod.works.length}</b></span>
              </div>
              {selectedMod.works.length > 0 && <div className="worked-ports"><small>Çalıştığı portlar</small><div>{selectedMod.works.map((item) => <span key={item.build ?? item.name}>{item.name ?? item.build}</span>)}</div></div>}
              <div className="modal-actions">
                {selectedMod.repoUrl && <button className="ghost-button" onClick={() => openSafeUrl(selectedMod.repoUrl, setMessage)}>GitHub reposu <Icon name="arrow" size={14} /></button>}
                {selectedMod.externalUrl && <button className="primary-button" onClick={() => openSafeUrl(selectedMod.externalUrl, setMessage)}>Sürüm sayfası <Icon name="arrow" size={14} /></button>}
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

const MILESTONES = [
  { key: 'loads', label: 'Exe runs', fallbackOrder: 0 },
  { key: 'boots', label: 'First frame', fallbackOrder: 1 },
  { key: 'menu', label: 'Main menu', fallbackOrder: 2 },
  { key: 'world', label: 'In the world', fallbackOrder: 3 },
  { key: 'playable', label: 'Playable', fallbackOrder: 4 },
];

const REACHED_LABELS = {
  playable: 'Playable',
  world: 'In the world',
  menu: 'Main menu',
  boots: 'First frame',
  loads: 'Exe runs',
  groundwork: 'Groundwork',
};

const FEATURE_LABELS = {
  lighting: 'Işıklandırma',
  shadows: 'Gölgeler',
  textures: 'Dokular',
  characters: 'Karakterler',
  vegetation: 'Bitki örtüsü',
  water: 'Su',
  sky: 'Gökyüzü',
  reflections: 'Yansımalar',
  raytracing: 'Ray tracing',
  vehicles: 'Araçlar',
  hud: 'HUD / Arayüz',
};

const TRACK_LABELS = {
  perf: 'Performans',
  render: 'Grafik kalitesi',
  renderCounted: 'Sayılan render',
  memory: 'Bellek verimi',
};

function PortAvatar({ port }) {
  return <PortAvatarImg port={port} className="pt-avatar" fallbackClassName="pt-avatar pt-avatar-fallback" />;
}

function resolvePortMode(port, modeKey) {
  const chosen = port.modes?.[modeKey];
  if (chosen && (chosen.reports > 0 || chosen.score > 0)) {
    return {
      modeKey,
      score: Number(chosen.score ?? port.score ?? 0),
      reached: chosen.reached ?? port.reached ?? 'groundwork',
      fps: chosen.fps ?? null,
      fpsRange: chosen.fpsRange ?? [],
      render: chosen.render ?? chosen.gta?.render ?? chosen.tracks?.render ?? null,
      vramGb: chosen.vramGb ?? chosen.gta?.vramGb ?? null,
      ramGb: chosen.ramGb ?? chosen.gta?.ramGb ?? null,
      reports: chosen.reports ?? port.reports ?? 0,
      testers: chosen.testers ?? port.testers ?? 0,
      withEvidence: chosen.withEvidence ?? port.withEvidence ?? 0,
      worksShare: chosen.worksShare ?? port.worksShare ?? null,
      crashesPerHour: chosen.crashesPerHour ?? port.crashesPerHour ?? null,
      tracks: chosen.tracks ?? port.tracks ?? {},
      gta: chosen.gta ?? port.gta ?? {},
      byVendor: Object.keys(chosen.byVendor ?? {}).length ? chosen.byVendor : (port.byVendor ?? {}),
      byOs: Object.keys(chosen.byOs ?? {}).length ? chosen.byOs : (port.byOs ?? {}),
    };
  }
  return {
    modeKey: port.rt === 'on' ? 'on' : 'off',
    score: Number(port.score ?? 0),
    reached: port.reached || 'groundwork',
    fps: port.fps ?? port.gta?.fps ?? null,
    fpsRange: port.fpsRange ?? [],
    render: port.gta?.render ?? port.tracks?.render ?? null,
    vramGb: port.gta?.vramGb ?? null,
    ramGb: port.gta?.ramGb ?? null,
    reports: port.reports ?? 0,
    testers: port.testers ?? 0,
    withEvidence: port.withEvidence ?? 0,
    worksShare: port.worksShare ?? null,
    crashesPerHour: port.crashesPerHour ?? null,
    tracks: port.tracks ?? {},
    gta: port.gta ?? {},
    byVendor: port.byVendor ?? {},
    byOs: port.byOs ?? {},
  };
}

function crashTier(crashes) {
  if (crashes == null) return 'is-neutral';
  if (crashes <= 0.35) return 'is-good';
  if (crashes <= 1.0) return 'is-warn';
  return 'is-bad';
}

function PortDetailedCard({ port, rank, onOpenEstimate, onMessage }) {
  const defaultMode = port.rt === 'on' ? 'on' : 'off';
  const [modeKey, setModeKey] = useState(defaultMode);
  const [expanded, setExpanded] = useState(false);

  const hasOff = Boolean(port.modes?.off && (port.modes.off.reports > 0 || port.modes.off.score > 0));
  const hasOn = Boolean(port.modes?.on && (port.modes.on.reports > 0 || port.modes.on.score > 0));
  const canToggleRt = hasOff && hasOn;

  const active = resolvePortMode(port, modeKey);
  const scorePct = Math.max(0, Math.min(100, Number(active.score) || 0));
  const fidelityPct = active.render != null ? Math.round(Number(active.render) * 100) : null;
  const perfPct = active.tracks?.perf != null
    ? Math.min(100, Math.round(Number(active.tracks.perf) * 100))
    : (active.fps ? Math.min(100, Math.round((active.fps / 35) * 100)) : 0);
  const memoryPct = active.tracks?.memory != null
    ? Math.min(100, Math.round(Number(active.tracks.memory) * 100))
    : (active.vramGb || active.ramGb ? 65 : 0);

  const memoryParts = [];
  if (active.vramGb) memoryParts.push(`${active.vramGb} GB video`);
  if (active.ramGb) memoryParts.push(`${active.ramGb} GB RAM`);
  const memoryLabel = memoryParts.length ? memoryParts.join(' | ') : '—';

  const fallbackReachedIndex = MILESTONES.findIndex((item) => item.key === active.reached);
  const osList = Object.keys(active.byOs || {});
  const vendorList = Object.keys(active.byVendor || {});
  const statusBadge = port.status && port.status !== 'testing' ? port.status : null;

  return (
    <article className="pt-card" data-rank={rank}>
      <div className="pt-rank">{rank}</div>
      <div className="pt-card-body">
        <header className="pt-header">
          <div className="pt-identity">
            <PortAvatar port={port} />
            <div className="pt-title-block">
              <div className="pt-title-line">
                <h3>{port.name}</h3>
                {port.burst && <span className="pt-status-chip is-burst">Aktif yükseliş</span>}
                {statusBadge && <span className={`pt-status-chip is-${statusBadge}`}>{statusBadge}</span>}
              </div>
              <small>{port.repoSlug || 'Yerel / Bilinmeyen repo'}</small>
            </div>
          </div>
          <div className="pt-score-block">
            <strong>{active.score ? active.score.toFixed(1) : '0.0'}<span>%</span></strong>
            <small>{REACHED_LABELS[active.reached] || active.reached || 'Groundwork'}</small>
          </div>
        </header>

        <div className="pt-tags-row">
          <div className="pt-tags-left">
            <button
              type="button"
              className={`pt-tag pt-tag-rt ${active.modeKey === 'on' ? 'is-rt-on' : 'is-rt-off'} ${canToggleRt ? 'is-clickable' : ''}`}
              onClick={() => { if (canToggleRt) setModeKey((current) => (current === 'on' ? 'off' : 'on')); }}
              title={canToggleRt ? 'RT Off / RT On modları arasında geçiş yap' : 'Ray Tracing modu'}
              disabled={!canToggleRt}
            >
              <Icon name={active.modeKey === 'on' ? 'rayon' : 'rayoff'} size={12} />
              <span>{active.modeKey === 'on' ? 'RT on' : 'RT off'}</span>
            </button>

            {osList.map((osName) => (
              <span key={osName} className="pt-tag pt-tag-os">
                <Icon name={osName.toLowerCase() === 'linux' ? 'linux' : 'windows'} size={12} />
                <span>{osName}</span>
              </span>
            ))}

            {vendorList.map((vendor) => (
              <span key={vendor} className={`pt-tag pt-tag-vendor is-${vendor.toLowerCase()}`}>
                {vendor}
              </span>
            ))}
          </div>

          <div className="pt-tags-right">
            <span className="pt-meta-pill" title={`${active.testers || 0} tester · ${active.reports || 0} rapor`}>
              <Icon name="users" size={12} />
              <span>{active.reports || active.testers || 0}</span>
            </span>
            <span className={`pt-crash-pill ${crashTier(active.crashesPerHour)}`} title="Saatlik ortalama çökme oranı">
              <Icon name="bolt" size={12} />
              <span>{active.crashesPerHour != null ? `${active.crashesPerHour.toFixed(2)}/h` : '—/h'}</span>
            </span>
          </div>
        </div>

        <div className="pt-progress-wrap">
          <div className="pt-progress-track">
            <div className="pt-progress-fill" style={{ width: `${scorePct}%` }} />
          </div>
          <div className="pt-milestones">
            {MILESTONES.map((item, idx) => {
              const gtaVal = active.gta?.[item.key];
              const reached = gtaVal != null ? Number(gtaVal) >= 1 : idx <= fallbackReachedIndex;
              const partial = !reached && gtaVal != null && Number(gtaVal) > 0;
              return (
                <span key={item.key} className={`pt-milestone ${reached ? 'is-reached' : partial ? 'is-partial' : ''}`}>
                  <i />
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="pt-submetrics">
          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="gauge" size={12} /> Kare hızı</span>
              <b>
                {active.fps ? `${active.fps} fps` : '—'}
                {active.fpsRange?.length === 2 && <small> ({active.fpsRange[0]}–{active.fpsRange[1]})</small>}
              </b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${perfPct}%` }} /></div>
          </div>

          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="image" size={12} /> Grafik kalitesi</span>
              <b>{fidelityPct != null ? `${fidelityPct}%` : '—'}</b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${fidelityPct ?? 0}%` }} /></div>
          </div>

          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="memory" size={12} /> Bellek kullanımı</span>
              <b>{memoryLabel}</b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${memoryPct}%` }} /></div>
          </div>
        </div>

        <footer className="pt-actions">
          <div className="pt-actions-left">
            <button
              className="pt-btn-report"
              onClick={() => openSafeUrl(`https://portwatch-vi.xyz/lab/#report/${encodeURIComponent(port.id || String(port.name || '').toLowerCase())}`, onMessage)}
            >
              Test Raporla
            </button>
            <button
              className={`pt-btn-stats ${expanded ? 'is-open' : ''}`}
              onClick={() => setExpanded((current) => !current)}
            >
              <Icon name="chart" size={13} />
              <span>İstatistikler</span>
              <Icon name="chevron" size={13} />
            </button>
            <button className="pt-btn-fps" onClick={() => onOpenEstimate(port)}>
              <Icon name="gauge" size={13} />
              <span>FPS Tahmini</span>
            </button>
          </div>

          <button
            className="pt-btn-github"
            onClick={() => openSafeUrl(port.repo, onMessage)}
            disabled={!port.repo}
          >
            <Icon name="github" size={14} />
            <span>GitHub</span>
          </button>
        </footer>

        {expanded && (
          <div className="pt-drawer">
            <div className="pt-drawer-kpis">
              <div><small>Çalışma oranı</small><b>{active.worksShare != null ? `%${Math.round(active.worksShare * 100)}` : '—'}</b></div>
              <div><small>Tester / Rapor</small><b>{active.testers || 0} / {active.reports || 0}</b></div>
              <div><small>Kanıtlı rapor</small><b>{active.withEvidence || 0}</b></div>
              <div><small>Topluluk onayı</small><b>{port.endorsements || 0}</b></div>
            </div>

            {canToggleRt && (
              <div className="pt-rt-compare">
                <span className="pt-drawer-title">Ray Tracing Karşılaştırması</span>
                <div className="pt-rt-compare-grid">
                  <button type="button" className={modeKey === 'off' ? 'is-active' : ''} onClick={() => setModeKey('off')}>
                    <small>RT Off</small>
                    <b>{port.modes.off.score.toFixed(1)}% · {port.modes.off.fps || '—'} fps</b>
                    <span>{port.modes.off.reports} rapor · {port.modes.off.crashesPerHour ?? '—'}/h</span>
                  </button>
                  <button type="button" className={modeKey === 'on' ? 'is-active' : ''} onClick={() => setModeKey('on')}>
                    <small>RT On</small>
                    <b>{port.modes.on.score.toFixed(1)}% · {port.modes.on.fps || '—'} fps</b>
                    <span>{port.modes.on.reports} rapor · {port.modes.on.crashesPerHour ?? '—'}/h</span>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-drawer-columns">
              {Object.keys(active.tracks || {}).length > 0 && (
                <div className="pt-drawer-box">
                  <span className="pt-drawer-title">Performans Katmanları</span>
                  <div className="pt-bar-list">
                    {Object.entries(active.tracks).map(([key, value]) => {
                      const pct = Math.min(100, Math.round(Number(value) * 100));
                      return (
                        <div className="pt-bar-row" key={key}>
                          <span>{TRACK_LABELS[key] || key}</span>
                          <b>{pct}%</b>
                          <i><em style={{ width: `${pct}%` }} /></i>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-drawer-box">
                <span className="pt-drawer-title">GPU & İşletim Sistemi Dağılımı</span>
                <div className="pt-split-grid">
                  {Object.entries(active.byVendor || {}).map(([vendor, val]) => (
                    <div className="pt-split-card" key={`v-${vendor}`}>
                      <span>{vendor}</span>
                      <b>{val.fps ? `${val.fps} fps` : '—'}</b>
                      <small>{val.reports || 0} rapor</small>
                    </div>
                  ))}
                  {Object.entries(active.byOs || {}).map(([osName, val]) => (
                    <div className="pt-split-card" key={`os-${osName}`}>
                      <span>{osName}</span>
                      <b>{val.fps ? `${val.fps} fps` : '—'}</b>
                      <small>{val.reports || 0} rapor</small>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {Object.keys(port.features || {}).length > 0 && (
              <div className="pt-drawer-box pt-features-box">
                <span className="pt-drawer-title">Görsel & Özellik Matrisi</span>
                <div className="pt-feature-grid">
                  {Object.entries(port.features).map(([key, value]) => {
                    const pct = Math.min(100, Math.round(Number(value) * 100));
                    return (
                      <div className="pt-bar-row" key={key}>
                        <span>{FEATURE_LABELS[key] || key}</span>
                        <b>{pct}%</b>
                        <i><em style={{ width: `${pct}%` }} /></i>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function FpsEstimatorModal({ targetPort, onClose }) {
  const [samples, setSamples] = useState([]);
  const [selection, setSelection] = useState({ gpu: '', cpu: '', ram: '16', os: 'Windows', rayTracing: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    portWatchApi.getSamples()
      .then((items) => {
        if (!active) return;
        setSamples(items);
        setSelection((current) => ({
          ...current,
          gpu: current.gpu || optionValues(items, ['gpu', 'gpuName'])[0] || '',
          cpu: current.cpu || optionValues(items, ['cpu', 'cpuName'])[0] || '',
        }));
      })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const gpuOptions = useMemo(() => optionValues(samples, ['gpu', 'gpuName']), [samples]);
  const cpuOptions = useMemo(() => optionValues(samples, ['cpu', 'cpuName']), [samples]);
  const results = useMemo(() => portWatchApi.estimateFps(samples, selection), [samples, selection]);
  const targetResult = useMemo(
    () => results.find((item) => item.name.toLowerCase() === targetPort?.name?.toLowerCase()),
    [results, targetPort],
  );
  const change = (key, value) => setSelection((current) => ({ ...current, [key]: value }));

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="port-fps-modal panel-glow" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="Kapat" onClick={onClose}><Icon name="close" size={16} /></button>
        <span className="card-kicker">xMenu Lab · Donanım Simülatörü</span>
        <h2>{targetPort ? `${targetPort.name} — FPS Tahmini` : 'FPS Tahmini'}</h2>
        <p className="pt-modal-sub">Donanımını seç ve {samples.length ? `${samples.length.toLocaleString('tr-TR')} gerçek test raporuna` : 'gerçek laboratuvar raporlarına'} göre tahmini performansı gör.</p>

        <div className="estimator-layout pt-modal-estimator">
          <div className="estimator-form">
            <label>GPU<select value={selection.gpu} onChange={(event) => change('gpu', event.target.value)}><option value="">GPU seç</option>{gpuOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>CPU<select value={selection.cpu} onChange={(event) => change('cpu', event.target.value)}><option value="">CPU seç</option>{cpuOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>RAM<select value={selection.ram} onChange={(event) => change('ram', event.target.value)}><option value="8">8 GB</option><option value="16">16 GB</option><option value="32">32 GB</option><option value="64">64 GB</option></select></label>
            <label>İşletim sistemi<select value={selection.os} onChange={(event) => change('os', event.target.value)}><option>Windows</option><option>Linux</option></select></label>
            <button type="button" className={`ray-toggle ${selection.rayTracing ? 'is-active' : ''}`} onClick={() => change('rayTracing', !selection.rayTracing)}>
              <span /><span>Ray tracing</span>
            </button>
          </div>

          <div className="estimate-results">
            <DataState loading={loading} error={error} empty={!results.length && !loading && !error}>
              {targetResult && (
                <div className="pt-target-estimate">
                  <div>
                    <small>Seçili port tahmini</small>
                    <strong>{targetResult.name}</strong>
                    <span>{targetResult.reports} benzer rapor · %1 düşük {targetResult.onePercentLow} FPS</span>
                  </div>
                  <div className="pt-target-fps">
                    <strong>{targetResult.fps} <small>FPS</small></strong>
                    <span>Aralık: {targetResult.low}–{targetResult.high}</span>
                  </div>
                </div>
              )}
              <div className="estimate-list">
                {results.map((result) => (
                  <div className={`estimate-row ${result.name === targetResult?.name ? 'is-highlighted' : ''}`} key={result.name}>
                    <div><b>{result.name}</b><small>{result.reports} rapora göre · %1 düşük {result.onePercentLow} FPS</small></div>
                    <strong>{result.fps}<small>FPS</small></strong>
                    <span className="estimate-range">{result.low}–{result.high}</span>
                  </div>
                ))}
              </div>
            </DataState>
          </div>
        </div>
      </section>
    </div>
  );
}

export function PortTrackerPage() {
  const [ports, setPorts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState('scored');
  const [sortBy, setSortBy] = useState('score');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [estimatePort, setEstimatePort] = useState(null);

  useEffect(() => {
    let active = true;
    portWatchApi.getPortsBundle()
      .then(({ ports: items, meta: metaInfo }) => {
        if (!active) return;
        setPorts(items);
        setMeta(metaInfo);
      })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const summary = useMemo(() => {
    const activeCount = ports.filter((item) => item.status === 'testing').length;
    const playableCount = ports.filter((item) => item.reached === 'playable').length;
    const totalReports = meta?.totals?.reports ?? ports.reduce((sum, item) => sum + Number(item.reports || 0), 0);
    const totalTesters = meta?.totals?.testers ?? ports.reduce((sum, item) => sum + Number(item.testers || 0), 0);
    return { total: ports.length, activeCount, playableCount, totalReports, totalTesters };
  }, [ports, meta]);

  const visiblePorts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('tr');
    const filtered = ports.filter((port) => {
      if (filterMode === 'scored' && !(port.score > 0)) return false;
      if (filterMode === 'testing' && port.status !== 'testing') return false;
      if (filterMode === 'playable' && port.reached !== 'playable') return false;
      if (filterMode === 'retired' && port.status !== 'retired') return false;
      if (!normalizedQuery) return true;
      const hay = `${port.name} ${port.repoSlug} ${port.status}`.toLocaleLowerCase('tr');
      return hay.includes(normalizedQuery);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'fps') return (b.fps || 0) - (a.fps || 0) || b.score - a.score;
      if (sortBy === 'reports') return (b.reports || 0) - (a.reports || 0) || b.score - a.score;
      if (sortBy === 'stability') {
        const aCrash = a.crashesPerHour ?? 999;
        const bCrash = b.crashesPerHour ?? 999;
        return aCrash - bCrash || b.score - a.score;
      }
      return (b.score || 0) - (a.score || 0) || (b.reports || 0) - (a.reports || 0);
    });
  }, [ports, query, filterMode, sortBy]);

  const filterOptions = [
    { key: 'scored', label: 'Sıralananlar' },
    { key: 'testing', label: 'Aktif (Testing)' },
    { key: 'playable', label: 'Playable' },
    { key: 'retired', label: 'Arşiv (Retired)' },
    { key: 'all', label: 'Tümü' },
  ];

  return (
    <section className="data-page port-tracker-detailed">
      <PageHeader
        title="Port Takibi"
        description={meta?.reference ? `Referans test sistemi: ${meta.reference}` : 'Portların aşama ilerlemelerini, FPS, grafik kalitesi, bellek kullanımı ve kararlılık metriklerini canlı karşılaştır.'}
      />

      {!loading && !error && (
        <div className="pt-summary-strip">
          <div><small>Takip edilen port</small><b>{summary.total}</b></div>
          <div><small>Aktif testte</small><b>{summary.activeCount}</b></div>
          <div><small>Playable aşaması</small><b>{summary.playableCount}</b></div>
          <div><small>Toplam test raporu</small><b>{summary.totalReports.toLocaleString('tr-TR')}</b></div>
          <div><small>Toplam tester</small><b>{summary.totalTesters.toLocaleString('tr-TR')}</b></div>
        </div>
      )}

      <div className="pt-controls">
        <label className="search-field">
          <Icon name="search" size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Port adı veya GitHub reposu ara (örn. vodka, larpcity)" />
        </label>
        <div className="pt-sort-wrap">
          <span>Sırala</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="score">Puana göre</option>
            <option value="fps">FPS değerine göre</option>
            <option value="reports">Rapor sayısına göre</option>
            <option value="stability">Kararlılığa göre (en az çökme)</option>
          </select>
        </div>
      </div>

      <div className="filter-row">
        {filterOptions.map((item) => (
          <button
            key={item.key}
            className={filterMode === item.key ? 'filter-chip is-active' : 'filter-chip'}
            onClick={() => setFilterMode(item.key)}
          >
            {item.label}
          </button>
        ))}
        <span className="result-count pt-count-right">{visiblePorts.length} port gösteriliyor</span>
      </div>

      <DataState loading={loading} error={error} empty={!visiblePorts.length && !loading && !error}>
        <div className="pt-list">
          {visiblePorts.map((port, index) => (
            <PortDetailedCard
              key={port.id}
              port={port}
              rank={index + 1}
              onOpenEstimate={setEstimatePort}
              onMessage={setMessage}
            />
          ))}
        </div>
      </DataState>

      {message && <div className="inline-message"><StatusDot color="orange" /> {message}</div>}
      {estimatePort && <FpsEstimatorModal targetPort={estimatePort} onClose={() => setEstimatePort(null)} />}
    </section>
  );
}

function optionValues(samples, keys) {
  const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
  return [...new Set(samples.map((sample) => keys.map((key) => sample[key]).find(Boolean)).filter(Boolean))]
    .sort((a, b) => collator.compare(String(a), String(b)));
}

export function FpsEstimatorPage() {
  const [samples, setSamples] = useState([]);
  const [selection, setSelection] = useState({ gpu: '', cpu: '', ram: '16', os: 'Windows', rayTracing: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; portWatchApi.getSamples().then((items) => { if (!active) return; setSamples(items); setSelection((current) => ({ ...current, gpu: optionValues(items, ['gpu', 'gpuName'])[0] || '', cpu: optionValues(items, ['cpu', 'cpuName'])[0] || '' })); }).catch((reason) => { if (active) setError(reason.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const gpuOptions = optionValues(samples, ['gpu', 'gpuName']);
  const cpuOptions = optionValues(samples, ['cpu', 'cpuName']);
  const results = useMemo(() => portWatchApi.estimateFps(samples, selection), [samples, selection]);
  const change = (key, value) => setSelection((current) => ({ ...current, [key]: value }));
  return <section className="data-page"><PageHeader eyebrow="xMenu Lab" title="FPS Tahmini" description="Donanımını seç ve gerçek test raporlarına dayalı port performans aralığını gör." /><div className="estimator-layout"><div className="estimator-form panel-glow"><span className="card-kicker">Donanım profili</span><h3>Test ortamını seç</h3><label>GPU<select value={selection.gpu} onChange={(event) => change('gpu', event.target.value)}><option value="">GPU seç</option>{gpuOptions.map((value) => <option key={value}>{value}</option>)}</select></label><label>CPU<select value={selection.cpu} onChange={(event) => change('cpu', event.target.value)}><option value="">CPU seç</option>{cpuOptions.map((value) => <option key={value}>{value}</option>)}</select></label><label>RAM<select value={selection.ram} onChange={(event) => change('ram', event.target.value)}><option value="8">8 GB</option><option value="16">16 GB</option><option value="32">32 GB</option><option value="64">64 GB</option></select></label><label>İşletim sistemi<select value={selection.os} onChange={(event) => change('os', event.target.value)}><option>Windows</option><option>Linux</option></select></label><button className={`ray-toggle ${selection.rayTracing ? 'is-active' : ''}`} onClick={() => change('rayTracing', !selection.rayTracing)}><span /><span>Ray tracing</span></button></div><div className="estimate-results panel-glow"><div className="results-heading"><div><span className="card-kicker">Tahmin sonuçları</span><h3>{results.length ? `${results.length} port eşleşti` : 'Eşleşme bekleniyor'}</h3></div><span className="sample-count">{samples.length} rapor tarandı</span></div><DataState loading={loading} error={error} empty={!results.length && !loading && !error}>{<div className="estimate-list">{results.map((result) => <div className="estimate-row" key={result.name}><div><b>{result.name}</b><small>{result.reports} rapora göre · 1% düşük {result.onePercentLow} FPS</small></div><strong>{result.fps}<small>FPS</small></strong><span className="estimate-range">{result.low}—{result.high}</span></div>)}</div>}</DataState></div></div></section>;
}

export function InstalledModsPage() {
  const [message, setMessage] = useState('');
  const install = async () => { try { await launchInstaller(); setMessage('xMenu.cmd ayrı pencerede başlatıldı.'); } catch (reason) { setMessage(reason.message); } };
  return <section className="data-page"><PageHeader eyebrow="Yerel mod yönetimi" title="Yüklü Modlar" description="Bilgisayarındaki kurulumları yönet. Yerel kurulum listesi bağlanana kadar xMenu.cmd aracını kullanabilirsin." action="Kurulum aracını aç" onAction={install} /><div className="empty-local panel-glow"><span className="state-mark"><Icon name="toolbox" size={24} /></span><h3>Yerel mod listesi hazır değil</h3><p>Kurulum verisi henüz dosya sistemi taramasına bağlanmadı. Mevcut kurulum akışını değiştirmeden aracı ayrı Windows penceresinde açabilirsin.</p>{message && <span className="inline-message"><StatusDot /> {message}</span>}</div></section>;
}

