const PORTWATCH_ORIGIN = 'https://portwatch-vi.xyz';

function getBridge() {
  return window.xMenuDesktop;
}

async function request(pathname) {
  const bridge = getBridge();
  if (!bridge?.fetchPortWatch) throw new Error('Canlı veriler yalnızca xMenu masaüstü uygulamasında kullanılabilir.');
  return bridge.fetchPortWatch(`${PORTWATCH_ORIGIN}${pathname}`);
}

function listFrom(value, keys) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  for (const key of keys) if (Array.isArray(value[key])) return value[key];
  return [];
}

function normalizeMod(mod) {
  const categories = {
    launchers: 'Başlatıcılar',
    menus: 'Mod Menüsü',
    multiplayer: 'Multiplayer',
    hooks: 'Script Hook',
    graphics: 'Graphics',
    fixes: 'Fixes',
    fun: 'Fun',
    other: 'Other',
  };
  return {
    id: mod.id ?? mod.slug ?? mod.name,
    name: mod.name ?? 'İsimsiz mod',
    category: categories[mod.category] ?? mod.category ?? 'Other',
    summary: mod.summary ?? mod.description ?? '',
    repo: mod.repo ?? '',
    repoUrl: mod.repoUrl ?? mod.repo_url ?? '',
    bannerUrl: mod.bannerUrl ?? mod.banner_url ?? '',
    iconUrl: mod.iconUrl ?? mod.icon_url ?? '',
    releases: Array.isArray(mod.releases) ? mod.releases : [],
    works: Array.isArray(mod.works) ? mod.works : [],
    likes: Number(mod.likes ?? 0),
    status: mod.status ?? 'unknown',
    listedAt: Number(mod.listedAt ?? mod.listed_at ?? 0) || null,
  };
}

function normalizeBuild(build) {
  return { ...build, id: build.id ?? build.slug ?? build.name, name: build.name ?? build.port ?? 'İsimsiz port' };
}

function normalizeModeData(mode) {
  if (!mode || typeof mode !== 'object') return null;
  const lab = mode.lab ?? {};
  const gta = mode.gta ?? {};
  return {
    score: Number(mode.score ?? lab.score ?? 0),
    reached: lab.reached ?? null,
    playable: Boolean(lab.playable),
    fps: Number(mode.fps ?? gta.fps ?? 0) || null,
    fpsRange: Array.isArray(mode.fpsRange) ? mode.fpsRange : [],
    render: mode.render ?? gta.render ?? lab.tracks?.render ?? null,
    vramGb: Number(gta.vramGb ?? 0) || null,
    ramGb: Number(gta.ramGb ?? 0) || null,
    reports: Number(mode.reports ?? 0),
    testers: Number(mode.testers ?? 0),
    withEvidence: Number(mode.withEvidence ?? 0),
    worksShare: mode.worksShare != null ? Number(mode.worksShare) : null,
    crashesPerHour: mode.crashesPerHour != null ? Number(mode.crashesPerHour) : null,
    tracks: lab.tracks ?? {},
    gta,
    byVendor: mode.byVendor ?? {},
    byOs: mode.byOs ?? {},
    memoryAtLeast: mode.memoryAtLeast ?? {},
    need: mode.need ?? {},
    burst: Boolean(mode.burst),
  };
}

function normalizeCommunity(id, item) {
  const lab = item.lab ?? {};
  const preferredKey = item.rt === 'on' ? 'on' : 'off';
  const mode = item.modes?.[preferredKey] ?? item.modes?.off ?? item.modes?.on ?? {};
  const gta = item.gta ?? mode.gta ?? {};
  const modes = {
    off: normalizeModeData(item.modes?.off),
    on: normalizeModeData(item.modes?.on),
  };
  return {
    id,
    name: item.name ?? item.port ?? 'İsimsiz port',
    repo: item.repo ?? '',
    status: item.status ?? 'testing',
    rt: item.rt ?? preferredKey,
    burst: Boolean(item.burst),
    score: Number(lab.score ?? item.siteScore ?? item.score ?? 0),
    reached: lab.reached ?? item.reached ?? false,
    fps: Number(mode.fps ?? gta.fps ?? item.fps ?? 0) || null,
    reports: Number(item.reports ?? mode.reports ?? 0),
    testers: Number(item.testers ?? mode.testers ?? 0),
    withEvidence: Number(item.withEvidence ?? mode.withEvidence ?? 0),
    fpsRange: Array.isArray(item.fpsRange) ? item.fpsRange : [],
    worksShare: item.worksShare != null ? Number(item.worksShare) : null,
    crashesPerHour: item.crashesPerHour != null ? Number(item.crashesPerHour) : null,
    tracks: lab.tracks ?? mode.lab?.tracks ?? {},
    features: item.features ?? {},
    byVendor: item.byVendor ?? mode.byVendor ?? {},
    byOs: item.byOs ?? mode.byOs ?? {},
    modes,
    memoryAtLeast: item.memoryAtLeast ?? {},
    need: item.need ?? {},
    gta,
    endorsements: Number(item.endorsements ?? 0),
  };
}

function firstReleaseUrl(mod) {
  const latest = mod.releases[0];
  if (typeof latest === 'string') return latest;
  return latest?.externalUrl ?? latest?.url ?? mod.repoUrl ?? mod.repo;
}

export const TRUST_RULES = {
  minTesters: 50,
  minEvidence: 5,
  minModeReports: 5,
  minModeEvidence: 3,
  minAgeHours: 24,
  minWorksShare: 0.35,
  maxReasonableFps: 180,
};

export function assessPortTrust(port, modeKey = null, now = Date.now()) {
  if (!port || typeof port !== 'object') {
    return {
      trusted: false,
      tier: 'unverified',
      reasons: ['Port doğrulama bilgisi bulunamadı'],
      testers: 0,
      withEvidence: 0,
      ageHours: null,
    };
  }

  const reasons = [];
  const testers = Number(port.testers ?? 0);
  const withEvidence = Number(port.withEvidence ?? 0);
  const score = Number(port.score ?? 0);
  const createdAt = Number(port.createdAt ?? port.created_at ?? 0);
  const ageHours = createdAt > 0 ? Math.max(0, (now - createdAt) / 3_600_000) : null;

  if (port.status !== 'testing') {
    reasons.push(`Aktif test aşamasında değil (${port.status || 'bilinmiyor'})`);
  }
  if (testers < TRUST_RULES.minTesters) {
    reasons.push(`En az ${TRUST_RULES.minTesters} tester gerekli (mevcut: ${testers})`);
  }
  if (withEvidence < TRUST_RULES.minEvidence) {
    reasons.push(`Kanıtlı rapor yetersiz (${withEvidence}/${TRUST_RULES.minEvidence})`);
  }
  if (score <= 0) {
    reasons.push('Genel doğrulama puanı yok');
  }
  if (ageHours != null && ageHours < TRUST_RULES.minAgeHours) {
    const rounded = ageHours < 1 ? '<1 sa' : `${Math.floor(ageHours)} sa`;
    reasons.push(`Çok yeni proje (${rounded}, en az ${TRUST_RULES.minAgeHours} sa gerekli)`);
  }

  if (modeKey === 'off' || modeKey === 'on') {
    const modeData = port.modes?.[modeKey];
    const modeLabel = modeKey === 'on' ? 'RT Açık' : 'RT Kapalı';
    if (!modeData) {
      reasons.push(`${modeLabel} mod verisi yok`);
    } else {
      if (Number(modeData.score ?? 0) <= 0) {
        reasons.push(`${modeLabel} modunda doğrulanmış puan yok`);
      }
      if (Number(modeData.reports ?? 0) < TRUST_RULES.minModeReports) {
        reasons.push(`${modeLabel} rapor sayısı yetersiz (${Number(modeData.reports ?? 0)}/${TRUST_RULES.minModeReports})`);
      }
      if (Number(modeData.withEvidence ?? 0) < TRUST_RULES.minModeEvidence) {
        reasons.push(`${modeLabel} kanıtlı rapor yetersiz (${Number(modeData.withEvidence ?? 0)}/${TRUST_RULES.minModeEvidence})`);
      }
      if (modeData.worksShare != null && Number(modeData.worksShare) < TRUST_RULES.minWorksShare) {
        reasons.push(`${modeLabel} çalışma oranı çok düşük (%${Math.round(Number(modeData.worksShare) * 100)})`);
      }
    }
  }

  const trusted = reasons.length === 0;
  const tier = trusted
    ? 'verified'
    : port.status === 'testing' && testers >= 15 && withEvidence >= 3 && (ageHours == null || ageHours >= TRUST_RULES.minAgeHours)
      ? 'caution'
      : 'unverified';

  return {
    trusted,
    tier,
    reasons,
    testers,
    withEvidence,
    ageHours: ageHours != null ? Number(ageHours.toFixed(1)) : null,
  };
}

function extractRepoSlug(value) {
  if (!value) return '';
  const cleaned = String(value)
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  const match = cleaned.match(/^([a-z0-9-]+)\/([a-z0-9._-]+)(?:\/.*)?$/i);
  return match ? `${match[1]}/${match[2]}` : '';
}

function repositoryUrl(value) {
  const slug = extractRepoSlug(value);
  if (slug) return `https://github.com/${slug}`;
  if (!value) return '';
  const str = String(value).trim();
  if (/^https:\/\/github\.com\//i.test(str)) return str;
  if (/^http:\/\/github\.com\//i.test(str)) return str.replace(/^http:\/\//i, 'https://');
  return '';
}

function githubAvatarUrl(slug) {
  const owner = slug?.split('/')[0]?.trim();
  if (!owner || !/^[a-z0-9-]+$/i.test(owner)) return '';
  return `https://avatars.githubusercontent.com/${owner}?s=96`;
}

export async function getMods() {
  const raw = await request('/api/lab/mods');
  return listFrom(raw, ['mods', 'items', 'data']).map(normalizeMod).map((mod) => ({ ...mod, externalUrl: firstReleaseUrl(mod) }));
}

export async function getPortsBundle() {
  const [buildsRaw, communityRaw] = await Promise.all([request('/api/lab/builds'), request('/data/community.json')]);
  const builds = listFrom(buildsRaw, ['builds', 'items', 'data']).map(normalizeBuild);
  const communityEntries = communityRaw?.builds && typeof communityRaw.builds === 'object'
    ? Object.entries(communityRaw.builds)
    : [];
  const community = communityEntries.map(([id, item]) => normalizeCommunity(id, item));
  const byId = new Map(community.map((item) => [item.id, item]));
  const ports = builds.map((build) => {
    const report = byId.get(build.id) ?? byId.get(build.name);
    const rawRepo = build.repo ?? build.repoUrl ?? report?.repo ?? '';
    const repoSlug = extractRepoSlug(rawRepo);
    return {
      id: build.id,
      name: build.name,
      repoSlug,
      repo: repositoryUrl(rawRepo),
      avatarUrl: githubAvatarUrl(repoSlug),
      status: build.status ?? report?.status ?? 'testing',
      rt: report?.rt ?? 'off',
      burst: report?.burst ?? false,
      score: Number(report?.score ?? build.score ?? 0),
      reached: report?.reached ?? build.reached ?? false,
      fps: report?.fps ?? build.fps ?? null,
      reports: Number(report?.reports ?? build.reports ?? 0),
      testers: Number(report?.testers ?? build.testers ?? 0),
      withEvidence: Number(report?.withEvidence ?? 0),
      fpsRange: report?.fpsRange ?? [],
      worksShare: report?.worksShare ?? null,
      crashesPerHour: report?.crashesPerHour ?? null,
      tracks: report?.tracks ?? {},
      features: report?.features ?? {},
      byVendor: report?.byVendor ?? {},
      byOs: report?.byOs ?? {},
      modes: report?.modes ?? {},
      memoryAtLeast: report?.memoryAtLeast ?? {},
      need: report?.need ?? {},
      gta: report?.gta ?? {},
      endorsements: Number(report?.endorsements ?? build.endorsements ?? 0),
      endorsePoints: Number(build.endorse_points ?? 0),
      createdAt: build.created_at ?? null,
      testingAt: build.testing_at ?? null,
      source: build.source ?? null,
    };
  });
  return {
    ports,
    meta: {
      updated: communityRaw?.updated ?? null,
      reference: communityRaw?.reference ?? '',
      totals: communityRaw?.totals ?? null,
    },
  };
}

export async function getPorts() {
  const { ports } = await getPortsBundle();
  return ports;
}

function inferGpuVendor(name) {
  const s = String(name || '').toUpperCase();
  if (s.includes('RTX') || s.includes('GTX') || s.includes('NVIDIA') || s.includes('GEFORCE')) return 'NVIDIA';
  if (s.includes('RX ') || s.includes('RADEON') || s.includes('AMD')) return 'AMD';
  if (s.includes('ARC') || s.includes('INTEL')) return 'Intel';
  return 'Other';
}

function inferCpuVendor(name) {
  const s = String(name || '').toUpperCase();
  if (s.includes('RYZEN') || s.includes('THREADRIPPER') || s.includes('AMD')) return 'AMD';
  if (s.includes('CORE') || s.includes('XEON') || s.includes('CELERON') || s.includes('INTEL')) return 'Intel';
  return 'Other';
}

export async function getSamplesBundle() {
  const raw = await request('/api/lab/samples');
  const gpus = Array.isArray(raw.gpus) ? raw.gpus : [];
  const cpus = Array.isArray(raw.cpus) ? raw.cpus : [];
  const builds = Array.isArray(raw.builds) ? raw.builds : [];
  const samples = [];

  builds.forEach((build) => {
    // PortWatch Lab artık (16.12.2026+) yalnızca RT Açık modda veri yayınlıyor; `modes.off` kaldırıldı.
    // RT Kapalı raporu olmayan build'lerin raporları her iki RT seçiminde de kullanılır (`rayTracing: null`).
    const hasOffRows = (build.modes?.off?.length ?? 0) > 0;
    ['off', 'on'].forEach((mode) => {
      (build.modes?.[mode] ?? []).forEach((row, index) => {
        const [gpuIndex, cpuIndex, ram, os, reached, fps, low, flags] = row;
        const gpu = gpus[gpuIndex];
        const cpu = cpus[cpuIndex];
        if (!gpu || !cpu || Number(reached) < 4 || Number(fps) <= 0 || Number(fps) > TRUST_RULES.maxReasonableFps) return;
        samples.push({
          id: `${build.id}-${mode}-${index}`,
          buildId: build.id,
          port: build.name ?? build.id,
          gpu,
          gpuVendor: inferGpuVendor(gpu),
          cpu,
          cpuVendor: inferCpuVendor(cpu),
          ram: Number(ram),
          os: os === 1 ? 'Windows' : os === 2 ? 'Linux' : '',
          rayTracing: hasOffRows ? mode === 'on' : null,
          fps: Number(fps),
          low: Number(low) > 0 ? Number(low) : null,
          reached: Number(reached),
          proof: Number(flags) & 3,
        });
      });
    });
  });

  return {
    samples,
    gpus,
    cpus,
    at: raw.at ?? Date.now(),
    days: Number(raw.days ?? 30),
  };
}

export async function getSamples() {
  const { samples } = await getSamplesBundle();
  return samples;
}

function weightedQuantile(pairs, q) {
  const sorted = pairs.filter(([val, weight]) => Number.isFinite(val) && weight > 0).sort((a, b) => a[0] - b[0]);
  const total = sorted.reduce((sum, [, weight]) => sum + weight, 0);
  if (!total) return 0;
  let acc = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const [val, weight] = sorted[i];
    const mid = acc + weight / 2;
    if (mid / total >= q) {
      if (i === 0) return val;
      const [prevVal, prevWeight] = sorted[i - 1];
      const prevMid = acc - prevWeight / 2;
      const ratio = Math.max(0, Math.min(1, (q * total - prevMid) / (mid - prevMid)));
      return prevVal + (val - prevVal) * ratio;
    }
    acc += weight;
  }
  return sorted[sorted.length - 1][0];
}

export function estimateFps(samples, selection, ports = []) {
  const wantRt = Boolean(selection.rayTracing);
  const modeKey = wantRt ? 'on' : 'off';
  const wantGpu = selection.gpu || '';
  const wantGpuVendor = wantGpu ? inferGpuVendor(wantGpu) : '';
  const wantCpu = selection.cpu || '';
  const wantCpuVendor = wantCpu ? inferCpuVendor(wantCpu) : '';
  const wantRam = Number(selection.ram) || 0;
  const wantOs = selection.os || 'Windows';

  const portMap = new Map();
  (Array.isArray(ports) ? ports : []).forEach((port) => {
    if (!port) return;
    if (port.id) portMap.set(port.id, port);
    if (port.name) portMap.set(String(port.name).toLowerCase(), port);
  });
  const hasPortMetadata = portMap.size > 0;

  const byPort = new Map();
  samples.forEach((sample) => {
    if (sample.rayTracing != null && Boolean(sample.rayTracing) !== wantRt) return;
    if (!Number.isFinite(sample.fps) || sample.fps <= 0 || sample.fps > TRUST_RULES.maxReasonableFps) return;

    const exactGpu = wantGpu ? sample.gpu === wantGpu : false;
    const sameGpuVendor = wantGpuVendor ? sample.gpuVendor === wantGpuVendor : true;
    if (wantGpu && !exactGpu && !sameGpuVendor) return;

    const proof = Number(sample.proof || 0);
    const proofMultiplier = proof >= 2 ? 1.7 : proof === 1 ? 1.35 : 0.65;

    let weight = (exactGpu ? 6 : 1) * proofMultiplier;
    if (wantCpu) {
      if (sample.cpu === wantCpu) weight += 2.5;
      else if (sample.cpuVendor === wantCpuVendor) weight += 0.6;
    }
    if (wantRam > 0 && sample.ram > 0) {
      const ramDiff = Math.abs(sample.ram - wantRam);
      if (ramDiff === 0) weight += 1.5;
      else if (ramDiff <= 16) weight += 0.7;
    }
    if (sample.os === wantOs) weight += 1.5;

    const key = sample.buildId || sample.port;
    if (!key) return;
    if (!byPort.has(key)) byPort.set(key, { id: key, name: sample.port, rows: [] });
    byPort.get(key).rows.push({
      fps: sample.fps,
      low: sample.low,
      weight,
      exactGpu,
      proof,
      os: sample.os,
      gpu: sample.gpu,
      cpu: sample.cpu,
      ram: sample.ram,
    });
  });

  return [...byPort.values()].map((group) => {
    const exactRows = group.rows.filter((row) => row.exactGpu);
    const pool = (exactRows.length >= 2 ? exactRows : group.rows)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 40);

    const fpsPairs = pool.map((row) => [row.fps, row.weight]);
    const lowPairs = pool.filter((row) => Number.isFinite(row.low) && row.low > 0 && row.low <= row.fps).map((row) => [row.low, row.weight]);

    const medianFps = weightedQuantile(fpsPairs, 0.5);
    const lowFps = weightedQuantile(fpsPairs, 0.1);
    const highFps = weightedQuantile(fpsPairs, 0.9);
    const onePct = lowPairs.length ? weightedQuantile(lowPairs, 0.5) : weightedQuantile(fpsPairs, 0.01);

    const exactGpuCount = exactRows.length;
    const proofCount = pool.filter((row) => row.proof > 0).length;
    const rawConfidence = exactGpuCount >= 4 || (exactGpuCount >= 2 && pool.length >= 6)
      ? 'high'
      : exactGpuCount >= 1 || pool.length >= 8
        ? 'medium'
        : 'low';
    const confidence = proofCount === 0 && rawConfidence !== 'low' ? 'low' : rawConfidence;

    const portObj = portMap.get(group.id) || portMap.get(String(group.name || '').toLowerCase()) || null;
    // RT Kapalı mod verisi artık yayınlanmıyorsa güven değerlendirmesi mevcut mod (RT Açık) üzerinden yapılır.
    const trustModeKey = portObj && modeKey === 'off' && !portObj.modes?.off && portObj.modes?.on ? 'on' : modeKey;
    const trust = hasPortMetadata
      ? assessPortTrust(portObj, trustModeKey)
      : { trusted: false, tier: 'unverified', reasons: ['Port doğrulama verisi yüklenemedi'], testers: 0, withEvidence: 0, ageHours: null };

    return {
      id: group.id,
      name: group.name,
      fps: Math.round(medianFps),
      fpsExact: Number(medianFps.toFixed(1)),
      low: Math.round(lowFps),
      high: Math.round(highFps),
      onePercentLow: Math.round(onePct),
      reports: pool.length,
      exactGpuCount,
      proofCount,
      confidence,
      trusted: trust.trusted,
      trustTier: trust.tier,
      trustReasons: trust.reasons,
      portTesters: trust.testers,
      portEvidence: trust.withEvidence,
      points: pool.slice(0, 32).map((row) => ({
        fps: row.fps,
        low: row.low,
        exact: row.exactGpu,
        proof: row.proof,
        gpu: row.gpu,
        cpu: row.cpu,
        ram: row.ram,
        os: row.os,
      })),
    };
  }).sort((a, b) => {
    if (a.trusted !== b.trusted) return a.trusted ? -1 : 1;
    const aConfRank = a.confidence === 'low' ? 0 : 1;
    const bConfRank = b.confidence === 'low' ? 0 : 1;
    if (aConfRank !== bConfRank) return bConfRank - aConfRank;
    return b.fps - a.fps || b.exactGpuCount - a.exactGpuCount || b.reports - a.reports;
  });
}

const SNAPSHOT_KEY = 'xmenu_port_snapshot_v1';
const EVENTS_KEY = 'xmenu_port_events_v1';

function readJsonStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors.
  }
}

export function syncPortChangeEvents(ports) {
  const previous = readJsonStorage(SNAPSHOT_KEY, null);
  const existingEvents = readJsonStorage(EVENTS_KEY, []);
  const now = Date.now();
  const nextSnapshot = {};
  const newEvents = [];

  ports.forEach((port) => {
    if (!assessPortTrust(port).trusted) return;
    const ram = Number(port.gta?.ramGb ?? 0) || null;
    const vram = Number(port.gta?.vramGb ?? 0) || null;
    const fps = Number(port.fps ?? port.gta?.fps ?? 0) || null;
    const score = Number(port.score ?? 0);
    const reached = port.reached || 'groundwork';
    nextSnapshot[port.id] = { name: port.name, fps, ram, vram, score, reached };

    const prev = previous?.[port.id];
    if (!prev) return;

    const deltas = [];
    if (fps != null && prev.fps != null && Math.abs(fps - prev.fps) >= 0.2) {
      const diff = Number((fps - prev.fps).toFixed(1));
      deltas.push({ kind: diff > 0 ? 'fps-up' : 'fps-down', label: `${diff > 0 ? '+' : ''}${diff} FPS (${prev.fps} → ${fps})` });
    }
    if (ram != null && prev.ram != null && ram !== prev.ram) {
      const diff = Number((ram - prev.ram).toFixed(1));
      deltas.push({ kind: diff < 0 ? 'ram-down' : 'ram-up', label: `RAM ${diff > 0 ? '+' : ''}${diff} GB (${prev.ram} → ${ram} GB)` });
    }
    if (vram != null && prev.vram != null && Math.abs(vram - prev.vram) >= 0.2) {
      const diff = Number((vram - prev.vram).toFixed(1));
      deltas.push({ kind: diff < 0 ? 'ram-down' : 'ram-up', label: `VRAM ${diff > 0 ? '+' : ''}${diff} GB (${prev.vram} → ${vram} GB)` });
    }
    if (Math.abs(score - (prev.score || 0)) >= 0.2) {
      const diff = Number((score - (prev.score || 0)).toFixed(1));
      deltas.push({ kind: diff > 0 ? 'score-up' : 'score-down', label: `Puan ${diff > 0 ? '+' : ''}${diff}% (${score.toFixed(1)}%)` });
    }
    if (reached !== prev.reached) {
      deltas.push({ kind: 'milestone', label: `Aşama: ${prev.reached} → ${reached}` });
    }

    if (deltas.length) {
      newEvents.push({
        id: `${port.id}-${now}`,
        portId: port.id,
        portName: port.name,
        avatarUrl: port.avatarUrl,
        timestamp: now,
        deltas,
        fps,
        ram,
        vram,
        score,
      });
    }
  });

  writeJsonStorage(SNAPSHOT_KEY, nextSnapshot);
  const merged = [...newEvents, ...existingEvents].slice(0, 24);
  if (newEvents.length) writeJsonStorage(EVENTS_KEY, merged);
  return merged;
}

export const portWatchApi = { getMods, getPorts, getPortsBundle, getSamples, getSamplesBundle, estimateFps, syncPortChangeEvents, assessPortTrust, TRUST_RULES };
