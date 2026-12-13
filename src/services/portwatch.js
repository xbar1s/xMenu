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

function extractRepoSlug(value) {
  if (!value) return '';
  return String(value)
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
}

function repositoryUrl(value) {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `https://github.com/${value.replace(/^github\.com\//i, '')}`;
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

export async function getSamples() {
  const raw = await request('/api/lab/samples');
  const gpus = Array.isArray(raw.gpus) ? raw.gpus : [];
  const cpus = Array.isArray(raw.cpus) ? raw.cpus : [];
  const builds = Array.isArray(raw.builds) ? raw.builds : [];
  const samples = [];

  builds.forEach((build) => {
    ['off', 'on'].forEach((mode) => {
      (build.modes?.[mode] ?? []).forEach((row, index) => {
        const [gpuIndex, cpuIndex, ram, os, reached, fps, low, flags] = row;
        const gpu = gpus[gpuIndex];
        const cpu = cpus[cpuIndex];
        if (!gpu || !cpu || Number(reached) < 4 || Number(fps) <= 0) return;
        samples.push({
          id: `${build.id}-${mode}-${index}`,
          port: build.name ?? build.id,
          gpu,
          cpu,
          ram: Number(ram),
          os: os === 1 ? 'Windows' : os === 2 ? 'Linux' : '',
          rayTracing: mode === 'on',
          fps: Number(fps),
          low: Number(low) > 0 ? Number(low) : null,
          reached: Number(reached),
          proof: Number(flags) & 3,
        });
      });
    });
  });

  return samples;
}

function sampleValue(sample, keys) {
  return keys.map((key) => sample[key]).find(Boolean);
}

function similarityScore(sample, selection) {
  let score = 0;
  if (sampleValue(sample, ['gpu', 'gpuName']) === selection.gpu) score += 5;
  if (sampleValue(sample, ['cpu', 'cpuName']) === selection.cpu) score += 3;
  if (Number(sample.ram) === Number(selection.ram)) score += 2;
  if (sampleValue(sample, ['os', 'platform']) === selection.os) score += 1;
  if (Boolean(sample.rayTracing ?? sample.ray_tracing) === Boolean(selection.rayTracing)) score += 1;
  return score;
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  const index = (values.length - 1) * ratio;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return values[lower];
  return values[lower] + (values[upper] - values[lower]) * (index - lower);
}

export function estimateFps(samples, selection) {
  const reports = samples
    .map((sample) => ({ sample, score: similarityScore(sample, selection), fps: Number(sample.fps) }))
    .filter((item) => Number.isFinite(item.fps) && item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 80);
  const byPort = new Map();
  reports.forEach(({ sample, fps }) => {
    const key = sample.port ?? sample.portName ?? sample.name;
    if (!key) return;
    if (!byPort.has(key)) byPort.set(key, []);
    byPort.get(key).push({ fps, low: Number(sample.low) > 0 ? Number(sample.low) : null });
  });
  return [...byPort.entries()].map(([name, values]) => {
    const fpsValues = values.map((item) => item.fps).sort((a, b) => a - b);
    const lowValues = values.map((item) => item.low).filter(Number.isFinite).sort((a, b) => a - b);
    return {
      name,
      fps: Math.round(percentile(fpsValues, .5)),
      low: Math.round(percentile(fpsValues, .1)),
      high: Math.round(percentile(fpsValues, .9)),
      onePercentLow: Math.round(lowValues.length ? percentile(lowValues, .5) : percentile(fpsValues, .01)),
      reports: values.length,
    };
  }).sort((a, b) => b.fps - a.fps);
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

export const portWatchApi = { getMods, getPorts, getPortsBundle, getSamples, estimateFps, syncPortChangeEvents };
