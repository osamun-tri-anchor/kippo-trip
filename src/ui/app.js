import { DIRECTIONS, evaluateTravelDirections, findNearbyOpenDates } from '../core/kyusei.js?v=5';
import {
  COMPASS_STYLE_PRESETS,
  DISTANCE_BAND_PRESETS,
  buildDirectionSectors,
  classifyPointDirection,
  computeDestinationPoint,
} from '../core/geo.js?v=4';
import { resolveLandAnchorsForSector } from '../core/land-anchors.js?v=4';
import {
  DEPARTURE_PRESETS,
  MOOD_TAGS,
  TRANSPORT_MODES,
  CURATED_DESTINATIONS,
} from '../core/destinations.js?v=4';
import {
  PREFECTURES,
  JAPAN_MUNICIPALITIES,
  searchMunicipalities,
  findMunicipalityByPostalAddress,
  findNearestMunicipality,
} from '../data/japan-municipalities.js?v=4';
import { buildGoogleMapsMcpBridgePayload } from '../../mcp/maps-prompt-bridge.js?v=6';
import {
  COMPASS_PRESET_EN,
  DIRECTION_EN,
  MOOD_EN,
  PREFECTURES_EN_BY_PID,
  STAR_PROFILES_EN,
  STATION_EN_BY_ID,
  TRANSPORT_EN,
  UI_COPY,
  formatMunicipalityFullEn,
  formatMunicipalityNameEn,
  kanaToRomaji,
  localizeDirectionEn,
  localizeSpotEn,
} from '../i18n/messages.js?v=6';

const SAVED_ORIGIN_STORAGE_KEY = 'kippo_trip_saved_origin_v1';
const LANG_STORAGE_KEY = 'kippo_trip_lang_v1';

function detectInitialLang() {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'en' || q === 'ja') return q;
  } catch {
    // ignore URL error
  }
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ja') return saved;
  } catch {
    // ignore storage error
  }
  const nav = (navigator.language || 'ja').toLowerCase();
  return nav.startsWith('ja') ? 'ja' : 'en';
}

/** コアデータ由来の装飾絵文字をUI表示時のみ取り除き、編集誌トーンへ統一する */
function stripUiEmoji(text) {
  return String(text || '')
    .replace(/\p{Extended_Pictographic}[\uFE0E\uFE0F]?\s*/gu, '')
    .trim();
}

function getTierMark(tier) {
  if (tier === 'best') return '◆';
  if (tier === 'good') return '◇';
  if (tier === 'neutral') return '●';
  return '▤';
}

/** 次の土曜日のYYYY-MM-DD文字列を算出 */
function getUpcomingSaturdayIso() {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const daysUntilSat = dayOfWeek === 6 ? 7 : (6 - dayOfWeek + 7) % 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSat);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const DEFAULT_ORIGIN = {
  name: '東京都千代田区（東京駅エリア）',
  nameEn: 'Chiyoda Ward, Tokyo (Tokyo Station)',
  lat: 35.681236,
  lng: 139.767125,
  pid: 13,
  muniId: 'muni-13101',
};

const state = {
  lang: detectInitialLang(),
  leafletMap: null,
  leafletLayerGroup: null,
  mapLayers: null,
  mapLayerControl: null,
  currentOrigin: { ...DEFAULT_ORIGIN },
  lastEvaluation: null,
  lastSectorsByKey: {},
  lastLandAnchorsByKey: {},
  highVision: false,
  mapPickMode: false,
  lastDialogArgs: null,
};

function isEn() {
  return state.lang === 'en';
}

function t() {
  return UI_COPY[state.lang] || UI_COPY.ja;
}

function getOriginDisplayName(origin = state.currentOrigin) {
  if (!isEn()) return origin.name;
  if (origin.nameEn) return origin.nameEn;
  if (origin.muniId) {
    const muni = JAPAN_MUNICIPALITIES.find((m) => m.id === origin.muniId);
    if (muni) return formatMunicipalityFullEn(muni);
  }
  const nearest = findNearestMunicipality(origin.lat, origin.lng);
  if (nearest.municipality) return formatMunicipalityFullEn(nearest.municipality);
  return 'Tokyo, Japan';
}

function formatOriginCoords(origin = state.currentOrigin) {
  return isEn()
    ? `(${origin.lat.toFixed(3)}° N / ${origin.lng.toFixed(3)}° E)`
    : `（北緯 ${origin.lat.toFixed(3)}° / 東経 ${origin.lng.toFixed(3)}°）`;
}

function getAnchorDisplayName(anc) {
  if (!isEn()) return anc.shortName;
  const muni = JAPAN_MUNICIPALITIES.find((m) => m.id === anc.id);
  return muni ? formatMunicipalityNameEn(muni) : anc.shortName;
}

function getAnchorFullName(anc) {
  if (!isEn()) return anc.name;
  const muni = JAPAN_MUNICIPALITIES.find((m) => m.id === anc.id);
  return muni ? formatMunicipalityFullEn(muni) : anc.name;
}

function readSavedOrigin() {
  try {
    const raw = window.localStorage.getItem(SAVED_ORIGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return parsed;
    }
  } catch {
    // プライベートブラウズ等で localStorage が無効な場合は無視
  }
  return null;
}

function populatePrefectureSelect(selectedPid) {
  const prefSelect = document.getElementById('pref-select');
  prefSelect.replaceChildren();
  for (const pref of PREFECTURES) {
    const opt = document.createElement('option');
    opt.value = String(pref.pid);
    opt.textContent = isEn() ? PREFECTURES_EN_BY_PID[pref.pid] || pref.name : pref.name;
    prefSelect.appendChild(opt);
  }
  if (selectedPid) {
    prefSelect.value = String(selectedPid);
  }
}

function populateMunicipalitySelect(pid, preferredMuniId = '') {
  const muniSelect = document.getElementById('muni-select');
  muniSelect.replaceChildren();

  const list = JAPAN_MUNICIPALITIES.filter((m) => m.pid === Number(pid));
  for (const m of list) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = isEn() ? formatMunicipalityNameEn(m) : m.city;
    muniSelect.appendChild(opt);
  }

  if (preferredMuniId && list.some((m) => m.id === preferredMuniId)) {
    muniSelect.value = preferredMuniId;
  } else if (list.length > 0) {
    muniSelect.value = list[0].id;
  }
}

function updateSavedOriginUiState() {
  const saveBtn = document.getElementById('save-home-btn');
  const clearBtn = document.getElementById('clear-home-btn');
  const saved = readSavedOrigin();

  const isSameAsSaved =
    saved &&
    Math.abs(saved.lat - state.currentOrigin.lat) < 1e-4 &&
    Math.abs(saved.lng - state.currentOrigin.lng) < 1e-4;

  if (isSameAsSaved) {
    saveBtn.textContent = t().savedHomeBtn;
    clearBtn.hidden = false;
  } else {
    saveBtn.textContent = t().saveHomeBtn;
    clearBtn.hidden = !saved;
  }
}

function setOrigin(nextOrigin, { recenterMap = true, statusMessage = '' } = {}) {
  state.currentOrigin = {
    name: nextOrigin.name,
    nameEn: nextOrigin.nameEn || '',
    lat: Number(Number(nextOrigin.lat).toFixed(5)),
    lng: Number(Number(nextOrigin.lng).toFixed(5)),
    pid: nextOrigin.pid || state.currentOrigin.pid || 13,
    muniId: nextOrigin.muniId || '',
  };

  document.getElementById('current-origin-label').textContent = getOriginDisplayName(
    state.currentOrigin
  );
  document.getElementById('current-origin-coords').textContent = formatOriginCoords(
    state.currentOrigin
  );

  const prefSelect = document.getElementById('pref-select');
  if (state.currentOrigin.pid && Number(prefSelect.value) !== Number(state.currentOrigin.pid)) {
    prefSelect.value = String(state.currentOrigin.pid);
    populateMunicipalitySelect(state.currentOrigin.pid, state.currentOrigin.muniId);
  } else if (state.currentOrigin.muniId) {
    const muniSelect = document.getElementById('muni-select');
    if (Array.from(muniSelect.options).some((o) => o.value === state.currentOrigin.muniId)) {
      muniSelect.value = state.currentOrigin.muniId;
    }
  }

  if (statusMessage !== null) {
    document.getElementById('origin-search-status').textContent = statusMessage;
  }

  updateSavedOriginUiState();
  runPlanner({ recenterMap });
}

function setMapPickMode(enabled) {
  state.mapPickMode = Boolean(enabled);
  const btn = document.getElementById('map-pick-mode-btn');
  const banner = document.getElementById('map-pick-banner');
  const mapEl = document.getElementById('map-canvas');

  btn.setAttribute('aria-pressed', state.mapPickMode ? 'true' : 'false');
  btn.textContent = state.mapPickMode ? t().mapPickActiveBtn : t().mapPickBtn;
  banner.hidden = !state.mapPickMode;
  mapEl.dataset.pickMode = state.mapPickMode ? 'true' : 'false';
}

/**
 * 郵便番号（7桁）または地名・かなキーワードから出発地を検索（課金API不使用）
 */
async function handleOriginSearch() {
  const inputEl = document.getElementById('origin-search-input');
  const statusEl = document.getElementById('origin-search-status');
  const resultsEl = document.getElementById('origin-search-results');
  const rawQuery = inputEl.value.trim();

  resultsEl.replaceChildren();
  resultsEl.hidden = true;

  if (!rawQuery) {
    statusEl.textContent = isEn()
      ? 'Enter a 7-digit Japanese postal code or municipality name.'
      : '郵便番号（7桁）または市区町村名を入力してください。';
    return;
  }

  // 1) 7桁の郵便番号パターン（例: 794-0015 / 〒1500001）
  const postalMatch = /^〒?\s*(\d{3})-?(\d{4})$/.exec(rawQuery);
  if (postalMatch) {
    const code7 = `${postalMatch[1]}${postalMatch[2]}`;
    statusEl.textContent = isEn()
      ? `Looking up postal code ${postalMatch[1]}-${postalMatch[2]}...`
      : `郵便番号 〒${postalMatch[1]}-${postalMatch[2]} のエリアを確認しています…`;

    try {
      // 無料・APIキー不要の静的GitHub Pages配信JSONから市区町村名を取得
      const resp = await fetch(`https://jp-postal-code-api.ttskch.com/api/v1/${code7}.json`);
      if (!resp.ok) {
        statusEl.textContent = isEn()
          ? 'No matching postal code found. Please use the prefecture/municipality selector or place search.'
          : '該当する郵便番号が見つかりませんでした。市区町村リストまたは地名検索をお試しください。';
        return;
      }
      const data = await resp.json();
      const firstAddr = data?.addresses?.[0]?.ja;
      if (!firstAddr) {
        statusEl.textContent = isEn()
          ? 'Address data for this postal code could not be found.'
          : '郵便番号の住所情報が見つかりませんでした。';
        return;
      }

      const muni = findMunicipalityByPostalAddress(firstAddr.prefecture, firstAddr.address1);
      if (!muni) {
        statusEl.textContent = isEn()
          ? 'Could not match this postal code to a municipality record.'
          : '該当する市区町村データの照合に失敗しました。';
        return;
      }

      let resolvedLat = muni.lat;
      let resolvedLng = muni.lng;

      // 町域（address2）がある場合、Geolonia オープンデータ（静的JSON・無料・キー不要）で町域代表点があれば補正
      if (firstAddr.address2) {
        try {
          const townUrl = `https://geolonia.github.io/japanese-addresses/api/ja/${encodeURIComponent(
            firstAddr.prefecture
          )}/${encodeURIComponent(firstAddr.address1)}.json`;
          const townResp = await fetch(townUrl);
          if (townResp.ok) {
            const towns = await townResp.json();
            const matchedTown = Array.isArray(towns)
              ? towns.find(
                  (t) =>
                    t.town === firstAddr.address2 ||
                    String(t.town || '').startsWith(firstAddr.address2)
                )
              : null;
            if (
              matchedTown &&
              Number.isFinite(Number(matchedTown.lat)) &&
              Number.isFinite(Number(matchedTown.lng))
            ) {
              resolvedLat = Number(matchedTown.lat);
              resolvedLng = Number(matchedTown.lng);
            }
          }
        } catch {
          // オフラインや未収録時は市区町村代表点をそのまま使用
        }
      }

      const displayArea = `${firstAddr.prefecture}${firstAddr.address1}${
        firstAddr.address2 ? `（${firstAddr.address2}周辺）` : ''
      }`;
      const displayAreaEn = `${formatMunicipalityFullEn(muni)} (Postal ${postalMatch[1]}-${postalMatch[2]})`;
      setOrigin(
        {
          name: displayArea,
          nameEn: displayAreaEn,
          lat: resolvedLat,
          lng: resolvedLng,
          pid: muni.pid,
          muniId: muni.id,
        },
        {
          recenterMap: true,
          statusMessage: isEn()
            ? `Origin set to ${displayAreaEn}.`
            : `✓ 〒${postalMatch[1]}-${postalMatch[2]} から「${displayArea}」に設定しました`,
        }
      );
      return;
    } catch {
      statusEl.textContent = isEn()
        ? 'Offline: postal lookup unavailable. Please use the offline prefecture & municipality lists.'
        : 'オフラインのため郵便番号通信ができませんでした。左の都道府県・市区町村リスト（オフライン対応）からお選びください。';
      return;
    }
  }

  // 2) 地名・ひらがな・駅名・英語ローマ字のローカル検索（通信ゼロ・完全無料）
  const qLower = rawQuery.toLowerCase();
  const stationMatches = DEPARTURE_PRESETS.filter((st) => {
    const en = STATION_EN_BY_ID[st.id];
    return (
      st.name.includes(rawQuery) ||
      (en && (en.name.toLowerCase().includes(qLower) || en.region.toLowerCase().includes(qLower)))
    );
  }).map((st) => {
    const en = STATION_EN_BY_ID[st.id];
    return {
      label: isEn() && en ? `${en.name} (${en.region})` : `${st.name}（${st.region}）`,
      origin: {
        name: st.name,
        nameEn: en ? en.name : st.name,
        lat: st.lat,
        lng: st.lng,
        pid: null,
        muniId: '',
      },
    };
  });

  let muniFound = searchMunicipalities(rawQuery, 12);
  if (muniFound.length === 0 && /^[a-z0-9\s\-']+$/i.test(rawQuery)) {
    muniFound = JAPAN_MUNICIPALITIES.filter((m) => {
      const fullEn = formatMunicipalityFullEn(m).toLowerCase();
      const rawRomaji = kanaToRomaji(m.kana).toLowerCase();
      return fullEn.includes(qLower) || rawRomaji.includes(qLower);
    }).slice(0, 12);
  }

  const muniMatches = muniFound.map((m) => ({
    label: isEn() ? formatMunicipalityFullEn(m) : `${m.pref} ${m.city}`,
    origin: {
      name: `${m.pref}${m.compactCity}`,
      nameEn: formatMunicipalityFullEn(m),
      lat: m.lat,
      lng: m.lng,
      pid: m.pid,
      muniId: m.id,
    },
  }));

  const combined = [...stationMatches, ...muniMatches].slice(0, 12);

  if (combined.length === 0) {
    statusEl.textContent = isEn()
      ? `No matching Japanese municipality or station found for "${rawQuery}".`
      : `「${rawQuery}」に一致する市区町村や駅が見つかりませんでした（ひらがなや都道府県名でも検索できます）。`;
    return;
  }

  if (combined.length === 1) {
    const disp = isEn() ? combined[0].origin.nameEn || combined[0].origin.name : combined[0].origin.name;
    setOrigin(combined[0].origin, {
      recenterMap: true,
      statusMessage: isEn() ? `Origin set to ${disp}.` : `✓ 「${disp}」を出発地に設定しました`,
    });
    return;
  }

  statusEl.textContent = isEn()
    ? `Found ${combined.length} matches — select one below:`
    : `${combined.length}件の候補が見つかりました。タップして選んでください：`;
  for (const item of combined) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'candidate-pill-btn';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      resultsEl.hidden = true;
      const disp = isEn() ? item.origin.nameEn || item.origin.name : item.origin.name;
      setOrigin(item.origin, {
        recenterMap: true,
        statusMessage: isEn() ? `Origin set to ${disp}.` : `✓ 「${disp}」を出発地に設定しました`,
      });
    });
    resultsEl.appendChild(btn);
  }
  resultsEl.hidden = false;
}

function handleUseGeolocation() {
  const statusEl = document.getElementById('origin-search-status');
  if (!('geolocation' in navigator)) {
    statusEl.textContent = isEn()
      ? 'Geolocation is not supported in this browser.'
      : 'お使いのブラウザでは現在地機能がサポートされていません。';
    return;
  }

  statusEl.textContent = isEn()
    ? 'Locating your current position (computed locally, never sent externally)...'
    : '現在地を取得しています（外部サーバーへは送信されません）…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      const nearest = findNearestMunicipality(latitude, longitude);
      const hasNear = nearest.municipality && nearest.approxDistanceKm < 45;
      const areaLabel = hasNear
        ? `現在地（${nearest.municipality.pref}${nearest.municipality.compactCity}付近）`
        : '現在地（GPS指定地点）';
      const areaLabelEn = hasNear
        ? `Current Location (near ${formatMunicipalityFullEn(nearest.municipality)})`
        : `Current Location (${latitude.toFixed(2)}° N, ${longitude.toFixed(2)}° E)`;

      setOrigin(
        {
          name: areaLabel,
          nameEn: areaLabelEn,
          lat: latitude,
          lng: longitude,
          pid: nearest.municipality?.pid || 13,
          muniId: nearest.municipality?.id || '',
        },
        {
          recenterMap: true,
          statusMessage: isEn()
            ? `Origin set to ${areaLabelEn}.`
            : `✓ ${areaLabel} を出発地に設定しました`,
        }
      );
    },
    () => {
      statusEl.textContent = isEn()
        ? 'Could not obtain current location. Please select a prefecture & municipality or search above.'
        : '現在地の取得が許可されなかったか、取得できませんでした。都道府県・市区町村や郵便番号からお選びください。';
    },
    { enableHighAccuracy: false, timeout: 8000 }
  );
}

function applyMapPickedCoordinates(lat, lng, sourceLabel = '地図指定') {
  const nearest = findNearestMunicipality(lat, lng);
  const hasNear = nearest.municipality && nearest.approxDistanceKm < 45;
  const name = hasNear
    ? `${sourceLabel}（${nearest.municipality.pref}${nearest.municipality.compactCity}付近）`
    : `${sourceLabel}（北緯${lat.toFixed(2)}°・東経${lng.toFixed(2)}°）`;
  const sourceEn = sourceLabel === 'ピン移動指定' ? 'Pinned Origin' : 'Map Point';
  const nameEn = hasNear
    ? `${sourceEn} (near ${formatMunicipalityFullEn(nearest.municipality)})`
    : `${sourceEn} (${lat.toFixed(2)}° N, ${lng.toFixed(2)}° E)`;

  setMapPickMode(false);
  setOrigin(
    {
      name,
      nameEn,
      lat,
      lng,
      pid: nearest.municipality?.pid || state.currentOrigin.pid,
      muniId: nearest.municipality?.id || '',
    },
    {
      recenterMap: false,
      statusMessage: isEn() ? `Origin adjusted to ${nameEn}.` : `✓ ${name} に起点を合わせました`,
    }
  );
}

function renderStationChips() {
  const stationContainer = document.getElementById('station-chips-container');
  stationContainer.replaceChildren();
  for (const st of DEPARTURE_PRESETS) {
    const en = STATION_EN_BY_ID[st.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'candidate-pill-btn';
    btn.textContent = isEn() && en ? en.name : st.name;
    btn.addEventListener('click', () => {
      const nearest = findNearestMunicipality(st.lat, st.lng);
      const disp = isEn() && en ? en.name : st.name;
      setOrigin(
        {
          name: st.name,
          nameEn: en ? en.name : st.name,
          lat: st.lat,
          lng: st.lng,
          pid: nearest.municipality?.pid || 13,
          muniId: nearest.municipality?.id || '',
        },
        {
          recenterMap: true,
          statusMessage: isEn() ? `Origin set to ${disp}.` : `✓ 「${st.name}」を出発地に設定しました`,
        }
      );
    });
    stationContainer.appendChild(btn);
  }
}

function initOriginControls() {
  const prefSelect = document.getElementById('pref-select');

  const saved = readSavedOrigin();
  const initialOrigin = saved || DEFAULT_ORIGIN;
  state.currentOrigin = { ...initialOrigin };

  populatePrefectureSelect(initialOrigin.pid || 13);
  populateMunicipalitySelect(initialOrigin.pid || 13, initialOrigin.muniId || 'muni-13101');

  prefSelect.addEventListener('change', () => {
    const pid = Number(prefSelect.value);
    populateMunicipalitySelect(pid);
    const muniSelect = document.getElementById('muni-select');
    const chosen = JAPAN_MUNICIPALITIES.find((m) => m.id === muniSelect.value);
    if (chosen) {
      setOrigin(
        {
          name: `${chosen.pref}${chosen.compactCity}`,
          nameEn: formatMunicipalityFullEn(chosen),
          lat: chosen.lat,
          lng: chosen.lng,
          pid: chosen.pid,
          muniId: chosen.id,
        },
        { recenterMap: true, statusMessage: '' }
      );
    }
  });

  document.getElementById('muni-select').addEventListener('change', (e) => {
    const chosen = JAPAN_MUNICIPALITIES.find((m) => m.id === e.target.value);
    if (chosen) {
      setOrigin(
        {
          name: `${chosen.pref}${chosen.compactCity}`,
          nameEn: formatMunicipalityFullEn(chosen),
          lat: chosen.lat,
          lng: chosen.lng,
          pid: chosen.pid,
          muniId: chosen.id,
        },
        { recenterMap: true, statusMessage: '' }
      );
    }
  });

  document.getElementById('origin-search-btn').addEventListener('click', () => {
    handleOriginSearch();
  });

  document.getElementById('origin-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleOriginSearch();
    }
  });

  document.getElementById('use-geolocation-btn').addEventListener('click', () => {
    handleUseGeolocation();
  });

  const mapPickBtn = document.getElementById('map-pick-mode-btn');
  if (typeof window.L === 'undefined') {
    mapPickBtn.hidden = true;
  } else {
    mapPickBtn.addEventListener('click', () => {
      const next = !state.mapPickMode;
      setMapPickMode(next);
      if (next) {
        document.getElementById('map-canvas').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  renderStationChips();

  // いつもの出発地の端末内保存・解除
  document.getElementById('save-home-btn').addEventListener('click', () => {
    try {
      window.localStorage.setItem(
        SAVED_ORIGIN_STORAGE_KEY,
        JSON.stringify(state.currentOrigin)
      );
      updateSavedOriginUiState();
      document.getElementById('origin-search-status').textContent = isEn()
        ? 'Saved as your home origin in this browser (never sent externally).'
        : 'このブラウザ内に「いつもの出発地」として保存しました（外部送信されません）';
    } catch {
      document.getElementById('origin-search-status').textContent = isEn()
        ? 'Could not save to browser storage.'
        : 'ブラウザの設定により保存できませんでした。';
    }
  });

  document.getElementById('clear-home-btn').addEventListener('click', () => {
    try {
      window.localStorage.removeItem(SAVED_ORIGIN_STORAGE_KEY);
    } catch {
      // ignore
    }
    updateSavedOriginUiState();
    document.getElementById('origin-search-status').textContent = isEn()
      ? 'Cleared saved home origin.'
      : '保存済みの出発地を解除しました。';
  });

  document.getElementById('current-origin-label').textContent = getOriginDisplayName(
    state.currentOrigin
  );
  document.getElementById('current-origin-coords').textContent = formatOriginCoords(
    state.currentOrigin
  );
  updateSavedOriginUiState();
}

function renderChoiceGroups() {
  const currentTransport =
    document.querySelector('input[name="transportMode"]:checked')?.value || 'car';
  const currentMoods = Array.from(document.querySelectorAll('input[name="moodTags"]:checked')).map(
    (el) => el.value
  );
  const effectiveMoods =
    document.querySelectorAll('input[name="moodTags"]').length > 0
      ? currentMoods
      : ['shrine', 'cafe', 'onsen'];
  const currentPreset =
    document.querySelector('input[name="compassPreset"]:checked')?.value || 'traditional';

  const transportContainer = document.getElementById('transport-mode-container');
  transportContainer.replaceChildren();
  for (const mode of Object.values(TRANSPORT_MODES)) {
    const label = document.createElement('label');
    label.className = 'choice-card';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'transportMode';
    radio.value = mode.id;
    if (mode.id === currentTransport) {
      radio.checked = true;
    }

    const content = document.createElement('span');
    content.className = 'choice-content';

    const title = document.createElement('span');
    title.className = 'choice-title';
    title.textContent = isEn() ? TRANSPORT_EN[mode.id].label : stripUiEmoji(mode.label);

    const desc = document.createElement('span');
    desc.className = 'choice-desc';
    desc.textContent = isEn() ? TRANSPORT_EN[mode.id].desc : mode.desc;

    content.append(title, desc);
    label.append(radio, content);
    transportContainer.appendChild(label);
  }

  const moodContainer = document.getElementById('mood-tags-container');
  moodContainer.replaceChildren();
  for (const mood of MOOD_TAGS) {
    const label = document.createElement('label');
    label.className = 'mood-chip';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'moodTags';
    checkbox.value = mood.id;
    if (effectiveMoods.includes(mood.id)) {
      checkbox.checked = true;
    }

    const span = document.createElement('span');
    span.textContent = isEn() ? MOOD_EN[mood.id].label : stripUiEmoji(mood.label);

    label.append(checkbox, span);
    moodContainer.appendChild(label);
  }

  const presetContainer = document.getElementById('compass-preset-container');
  presetContainer.replaceChildren();
  for (const preset of Object.values(COMPASS_STYLE_PRESETS)) {
    const label = document.createElement('label');
    label.className = 'preset-card';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'compassPreset';
    radio.value = preset.id;
    if (preset.id === currentPreset) {
      radio.checked = true;
    }

    const content = document.createElement('span');
    content.className = 'choice-content';

    const title = document.createElement('span');
    title.className = 'choice-title';
    title.textContent = isEn() ? COMPASS_PRESET_EN[preset.id].title : stripUiEmoji(preset.title);

    const desc = document.createElement('span');
    desc.className = 'choice-desc';
    desc.textContent = isEn() ? COMPASS_PRESET_EN[preset.id].description : preset.description;

    content.append(title, desc);
    label.append(radio, content);
    presetContainer.appendChild(label);

    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      document.getElementById('north-ref').value = preset.northReference;
      document.getElementById('sector-split').value = preset.sectorSplit;
      document.getElementById('line-type').value = preset.lineType;
      runPlanner({ recenterMap: false });
    });
  }
}

function initFormControls() {
  initOriginControls();

  const birthDateInput = document.getElementById('birth-date');
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  birthDateInput.max = todayIso;

  const travelDateInput = document.getElementById('travel-date');
  travelDateInput.value = getUpcomingSaturdayIso();

  renderChoiceGroups();

  const syncPresetRadiosFromSelects = () => {
    const nRef = document.getElementById('north-ref').value;
    const sSplit = document.getElementById('sector-split').value;
    const lType = document.getElementById('line-type').value;
    for (const radio of document.querySelectorAll('input[name="compassPreset"]')) {
      const preset = COMPASS_STYLE_PRESETS[radio.value];
      radio.checked = Boolean(
        preset &&
          preset.northReference === nRef &&
          preset.sectorSplit === sSplit &&
          preset.lineType === lType
      );
    }
  };

  for (const id of ['north-ref', 'sector-split', 'line-type']) {
    document.getElementById(id).addEventListener('change', () => {
      syncPresetRadiosFromSelects();
      runPlanner({ recenterMap: false });
    });
  }

  for (const id of ['birth-date', 'travel-date', 'distance-band']) {
    document.getElementById(id).addEventListener('change', (e) => {
      runPlanner({ recenterMap: e.target.id === 'distance-band' });
    });
  }

  document.getElementById('trip-form').addEventListener('change', (e) => {
    if (e.target.name === 'transportMode') {
      const distSelect = document.getElementById('distance-band');
      let shouldRecenter = false;
      if (e.target.value === 'flight' && distSelect.value !== 'flight_long') {
        distSelect.value = 'flight_long';
        shouldRecenter = true;
      } else if (
        (e.target.value === 'car' || e.target.value === 'transit') &&
        distSelect.value === 'flight_long'
      ) {
        distSelect.value = 'medium';
        shouldRecenter = true;
      }
      runPlanner({ recenterMap: shouldRecenter });
      return;
    }
    if (e.target.name === 'tripStyle' || e.target.name === 'moodTags') {
      runPlanner({ recenterMap: false });
    }
  });

  document.getElementById('trip-form').addEventListener('submit', (e) => {
    e.preventDefault();
    runPlanner({ recenterMap: true });
    document.getElementById('result-overview').scrollIntoView({ behavior: 'smooth' });
  });

  const highVisionToggle = document.getElementById('high-vision-toggle');
  if (highVisionToggle) {
    highVisionToggle.addEventListener('change', () => {
      state.highVision = highVisionToggle.checked;
      document.documentElement.dataset.highVision = state.highVision ? 'true' : 'false';
      runPlanner({ recenterMap: false });
    });
  }
}

function getSelectedFormValues() {
  const birthDate = document.getElementById('birth-date').value;
  const travelDate = document.getElementById('travel-date').value;
  const distanceBandId = document.getElementById('distance-band').value;
  const tripStyle =
    document.querySelector('input[name="tripStyle"]:checked')?.value || 'daytrip';
  const transportMode =
    document.querySelector('input[name="transportMode"]:checked')?.value || 'car';
  const selectedMoodIds = Array.from(
    document.querySelectorAll('input[name="moodTags"]:checked')
  ).map((el) => el.value);

  const northReference = document.getElementById('north-ref').value;
  const sectorSplit = document.getElementById('sector-split').value;
  const lineType = document.getElementById('line-type').value;

  const distanceBand =
    DISTANCE_BAND_PRESETS[distanceBandId] || DISTANCE_BAND_PRESETS.medium;

  return {
    birthDate,
    origin: state.currentOrigin,
    travelDate,
    distanceBand,
    tripStyle,
    transportMode,
    selectedMoodIds,
    geoOptions: {
      northReference,
      sectorSplit,
      lineType,
      radiusKm: distanceBand.mapRadiusKm,
      sampleDistancesKm: distanceBand.sampleKm,
    },
  };
}

function renderPersonBanner(evaluation, origin, transportMode) {
  const container = document.getElementById('person-banner');
  container.replaceChildren();

  const originDisp = getOriginDisplayName(origin);
  const transportLabel = isEn()
    ? (TRANSPORT_EN[transportMode] || TRANSPORT_EN.car).label
    : stripUiEmoji((TRANSPORT_MODES[transportMode] || TRANSPORT_MODES.car).label);
  const starEn = isEn()
    ? STAR_PROFILES_EN[evaluation.person.honmeisei] || STAR_PROFILES_EN[1]
    : null;

  const badge = document.createElement('p');
  badge.className = 'person-type-badge';
  badge.textContent = isEn()
    ? `YOUR TRAVEL PERSONA · From ${originDisp} · ${evaluation.travelDate} · ${transportLabel}`
    : `あなたの旅タイプ（${origin.name}発 ・ ${evaluation.travelDate} ・ ${transportLabel}）`;

  const title = document.createElement('p');
  title.className = 'person-type-title';
  title.textContent = isEn()
    ? starEn.travelTypeTitle
    : `「${evaluation.person.travelTypeTitle}」`;

  const sub = document.createElement('p');
  sub.className = 'person-type-sub';
  sub.textContent = isEn() ? starEn.travelTypeSubtitle : evaluation.person.travelTypeSubtitle;

  const motifsWrap = document.createElement('div');
  motifsWrap.className = 'motif-pills';
  const motifs = isEn() ? starEn.luckyMotifs : evaluation.person.luckyMotifs;
  for (const motif of motifs) {
    const pill = document.createElement('span');
    pill.className = 'motif-pill';
    pill.textContent = isEn() ? `✦ Lucky Motif: ${motif}` : `✦ ラッキーモチーフ：${motif}`;
    motifsWrap.appendChild(pill);
  }

  container.append(badge, title, sub, motifsWrap);
}

const DIRECTION_LABEL_JA = Object.fromEntries(DIRECTIONS.map((d) => [d.key, d.label]));

function formatShortDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const wdJa = ['日', '月', '火', '水', '木', '金', '土'][weekday];
  const wdEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday];
  return isEn() ? `${wdEn}, ${m}/${d}` : `${m}月${d}日（${wdJa}）`;
}

/** 全方位がお休みになった日に、理由のやさしい説明と近い日付の候補を出す */
function renderAllRestNotice(evaluation, formValues) {
  const box = document.getElementById('all-rest-notice');
  box.replaceChildren();
  if (!evaluation.allResting) {
    box.hidden = true;
    return;
  }

  const candidates = findNearbyOpenDates({
    birthDate: formValues.birthDate,
    travelDate: formValues.travelDate,
    tripStyle: formValues.tripStyle,
  });

  const title = document.createElement('p');
  title.className = 'all-rest-title';
  title.textContent = isEn()
    ? 'Every direction is resting on this date'
    : 'この日はどの方角もお休みモードです';

  const body = document.createElement('p');
  body.className = 'all-rest-body';
  if (candidates.length > 0) {
    body.textContent = isEn()
      ? 'The day-to-day flow and the monthly flow overlap so that no direction gets a tailwind. Shifting your start date slightly usually opens things up — try one of these nearby dates:'
      : 'この日は「その日の流れ」と「月の流れ」が重なって、どの方角にも追い風が吹きにくい日です。出発日を少しずらすと、おすすめの方角が出てきます。近い日付の候補はこちら：';
  } else {
    body.textContent = isEn()
      ? 'This stretch of days is quiet in every direction. Try a date in another month, or keep it light with a trip close to home.'
      : 'この前後はどの方角も落ち着いている時期です。別の月の日付を試すか、今回はご近所でのんびり過ごすのがおすすめです。';
  }

  box.append(title, body);

  if (candidates.length > 0) {
    const dates = document.createElement('div');
    dates.className = 'all-rest-dates';
    for (const c of candidates) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary-btn';
      const dirNames = c.topDirectionKeys
        .map((k) => (isEn() ? DIRECTION_EN[k]?.label || k : DIRECTION_LABEL_JA[k] || k))
        .join(isEn() ? ' & ' : '・');
      btn.textContent = isEn()
        ? `${formatShortDate(c.date)} — ${dirNames}`
        : `${formatShortDate(c.date)} ・ ${dirNames}`;
      btn.addEventListener('click', () => {
        document.getElementById('travel-date').value = c.date;
        runPlanner({ recenterMap: false });
      });
      dates.appendChild(btn);
    }
    box.appendChild(dates);
  }

  box.hidden = false;
}

function ensureSvgPatterns(svgEl) {
  if (!svgEl || svgEl.querySelector('#kippo-svg-defs')) return;
  const ns = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(ns, 'defs');
  defs.setAttribute('id', 'kippo-svg-defs');

  const restPat = document.createElementNS(ns, 'pattern');
  restPat.setAttribute('id', 'kippo-rest-hatch');
  restPat.setAttribute('width', '10');
  restPat.setAttribute('height', '10');
  restPat.setAttribute('patternTransform', 'rotate(45 0 0)');
  restPat.setAttribute('patternUnits', 'userSpaceOnUse');

  const restBg = document.createElementNS(ns, 'rect');
  restBg.setAttribute('width', '10');
  restBg.setAttribute('height', '10');
  restBg.setAttribute('fill', '#697586');
  restBg.setAttribute('fill-opacity', '0.22');

  const restLine = document.createElementNS(ns, 'line');
  restLine.setAttribute('x1', '0');
  restLine.setAttribute('y1', '0');
  restLine.setAttribute('x2', '0');
  restLine.setAttribute('y2', '10');
  restLine.setAttribute('stroke', '#424c5c');
  restLine.setAttribute('stroke-width', '2.4');
  restLine.setAttribute('stroke-opacity', '0.48');
  restPat.append(restBg, restLine);

  const restStrongPat = document.createElementNS(ns, 'pattern');
  restStrongPat.setAttribute('id', 'kippo-rest-hatch-strong');
  restStrongPat.setAttribute('width', '10');
  restStrongPat.setAttribute('height', '10');
  restStrongPat.setAttribute('patternTransform', 'rotate(45 0 0)');
  restStrongPat.setAttribute('patternUnits', 'userSpaceOnUse');

  const restStrongBg = document.createElementNS(ns, 'rect');
  restStrongBg.setAttribute('width', '10');
  restStrongBg.setAttribute('height', '10');
  restStrongBg.setAttribute('fill', '#556070');
  restStrongBg.setAttribute('fill-opacity', '0.34');

  const restStrongLine = document.createElementNS(ns, 'line');
  restStrongLine.setAttribute('x1', '0');
  restStrongLine.setAttribute('y1', '0');
  restStrongLine.setAttribute('x2', '0');
  restStrongLine.setAttribute('y2', '10');
  restStrongLine.setAttribute('stroke', '#2b3340');
  restStrongLine.setAttribute('stroke-width', '3.2');
  restStrongLine.setAttribute('stroke-opacity', '0.72');
  restStrongPat.append(restStrongBg, restStrongLine);

  const goodDotsPat = document.createElementNS(ns, 'pattern');
  goodDotsPat.setAttribute('id', 'kippo-good-dots');
  goodDotsPat.setAttribute('width', '12');
  goodDotsPat.setAttribute('height', '12');
  goodDotsPat.setAttribute('patternUnits', 'userSpaceOnUse');

  const goodBg = document.createElementNS(ns, 'rect');
  goodBg.setAttribute('width', '12');
  goodBg.setAttribute('height', '12');
  goodBg.setAttribute('fill', '#1d7a8f');
  goodBg.setAttribute('fill-opacity', '0.34');

  const goodDot = document.createElementNS(ns, 'circle');
  goodDot.setAttribute('cx', '6');
  goodDot.setAttribute('cy', '6');
  goodDot.setAttribute('r', '2');
  goodDot.setAttribute('fill', '#0f4754');
  goodDot.setAttribute('fill-opacity', '0.55');
  goodDotsPat.append(goodBg, goodDot);

  defs.append(restPat, restStrongPat, goodDotsPat);
  svgEl.prepend(defs);
}

function getTierColors(tier, highVision = false) {
  if (tier === 'best') {
    return {
      stroke: '#7f253b',
      fill: '#a63a53',
      fillOpacity: highVision ? 0.44 : 0.32,
      weight: highVision ? 3.8 : 2.8,
      dashArray: null,
      icon: '◆',
    };
  }
  if (tier === 'good') {
    return {
      stroke: '#175d6e',
      fill: highVision ? 'url(#kippo-good-dots)' : '#1d7a8f',
      fillOpacity: highVision ? 1 : 0.28,
      weight: highVision ? 3.2 : 2.4,
      dashArray: null,
      icon: '◇',
    };
  }
  if (tier === 'neutral') {
    return {
      stroke: '#7a5310',
      fill: '#d4a64a',
      fillOpacity: highVision ? 0.34 : 0.22,
      weight: highVision ? 2.6 : 2.0,
      dashArray: '8 5',
      icon: '●',
    };
  }
  return {
    stroke: '#4f5968',
    fill: highVision ? 'url(#kippo-rest-hatch-strong)' : 'url(#kippo-rest-hatch)',
    fillOpacity: 1,
    weight: highVision ? 2.6 : 1.9,
    dashArray: '3 5',
    icon: '▤',
  };
}

function createPopupElement(titleText, subText = '') {
  const wrap = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = titleText;
  wrap.appendChild(strong);
  if (subText) {
    wrap.appendChild(document.createElement('br'));
    const span = document.createElement('span');
    span.textContent = subText;
    wrap.appendChild(span);
  }
  return wrap;
}

function syncMapBaseLayerForLang() {
  if (!state.leafletMap || !state.mapLayers) return;
  const { gsiPale, gsiEnglish, osm } = state.mapLayers;

  if (state.mapLayerControl) {
    state.mapLayerControl.remove();
  }

  for (const layer of [gsiPale, gsiEnglish, osm]) {
    if (state.leafletMap.hasLayer(layer)) {
      state.leafletMap.removeLayer(layer);
    }
  }

  const defaultLayer = isEn() ? gsiEnglish : gsiPale;
  defaultLayer.addTo(state.leafletMap);

  const baseMaps = isEn()
    ? {
        'GSI Japan (English)': gsiEnglish,
        'GSI Japan Pale (Japanese)': gsiPale,
        OpenStreetMap: osm,
      }
    : {
        '淡色マップ（国土地理院）': gsiPale,
        '英語マップ（国土地理院）': gsiEnglish,
        '標準マップ（OpenStreetMap）': osm,
      };

  state.mapLayerControl = window.L.control
    .layers(baseMaps, null, { position: 'topright' })
    .addTo(state.leafletMap);
}

function renderMap(
  origin,
  evaluation,
  sectors,
  matchedSpots,
  distanceBand,
  geoOptions,
  recenterMap = true
) {
  const mapEl = document.getElementById('map-canvas');
  const captionEl = document.getElementById('map-caption');

  const originDisp = getOriginDisplayName(origin);
  const styleLabel = isEn()
    ? geoOptions.northReference === 'magnetic'
      ? `Magnetic North (${Math.abs(sectors[0].declinationOffset)}° W declination)`
      : 'True North'
    : geoOptions.northReference === 'magnetic'
      ? `コンパス基準（西偏 ${Math.abs(sectors[0].declinationOffset)}° 補正）`
      : '地図の真北基準';
  const splitLabel = isEn()
    ? geoOptions.sectorSplit === '30_60'
      ? '30° / 60° Traditional'
      : '45° Equal 8-Way'
    : geoOptions.sectorSplit === '30_60'
      ? '東西南北30°・ななめ60°'
      : '8方位45°均等';
  captionEl.textContent = isEn()
    ? `Origin: ${originDisp} · Style: ${styleLabel} / ${splitLabel} (drag the ◎ pin to fine-tune)`
    : `起点：${origin.name} ／ 表示スタイル：${styleLabel}・${splitLabel}（中央の ◎ ピンをドラッグして起点を微調整できます）`;

  if (typeof window.L !== 'undefined') {
    if (!state.leafletMap) {
      mapEl.replaceChildren();
      const gsiPaleLayer = window.L.tileLayer(
        'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
        {
          attribution:
            '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">国土地理院（淡色地図）</a>',
          maxZoom: 18,
        }
      );
      const gsiEnglishLayer = window.L.tileLayer(
        'https://cyberjapandata.gsi.go.jp/xyz/english/{z}/{x}/{y}.png',
        {
          attribution:
            '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">GSI Japan (English)</a>',
          minZoom: 5,
          maxNativeZoom: 11,
          maxZoom: 18,
        }
      );
      const osmLayer = window.L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }
      );

      state.leafletMap = window.L.map(mapEl, {
        scrollWheelZoom: false,
      });
      state.mapLayers = {
        gsiPale: gsiPaleLayer,
        gsiEnglish: gsiEnglishLayer,
        osm: osmLayer,
      };
      syncMapBaseLayerForLang();
      state.leafletLayerGroup = window.L.layerGroup().addTo(state.leafletMap);

      // 「地図をタップして微調整」モード時のクリックイベント
      state.leafletMap.on('click', (evt) => {
        if (!state.mapPickMode) return;
        applyMapPickedCoordinates(evt.latlng.lat, evt.latlng.lng, '地図タップ指定');
      });
    }

    state.leafletLayerGroup.clearLayers();
    const dirMap = Object.fromEntries(evaluation.directions.map((d) => [d.key, d]));

    for (const sec of sectors) {
      const dInfo = dirMap[sec.key];
      const style = getTierColors(dInfo.tier, state.highVision);
      const poly = window.L.polygon(sec.polygonLatLngs, {
        color: style.stroke,
        weight: style.weight,
        dashArray: style.dashArray,
        fillColor: style.fill,
        fillOpacity: style.fillOpacity,
      });
      poly.on('click', (evt) => {
        if (state.mapPickMode) {
          window.L.DomEvent.stopPropagation(evt);
          applyMapPickedCoordinates(evt.latlng.lat, evt.latlng.lng, '地図タップ指定');
        }
      });
      const dEn = isEn() ? localizeDirectionEn(dInfo) : null;
      poly.bindPopup(
        createPopupElement(
          isEn()
            ? `${dEn.label}: ${getTierMark(dInfo.tier)} ${dEn.badge}`
            : `${dInfo.label}：${getTierMark(dInfo.tier)} ${stripUiEmoji(dInfo.badge)}`,
          isEn() ? dEn.headline : dInfo.headline
        )
      );
      poly.addTo(state.leafletLayerGroup);

      const isCardinal =
        sec.key === 'N' || sec.key === 'E' || sec.key === 'S' || sec.key === 'W';
      const labelRatio =
        distanceBand.id === 'flight_long'
          ? isCardinal
            ? 0.34
            : 0.24
          : isCardinal
            ? 0.5
            : 0.36;
      const labelCoord = computeDestinationPoint(
        origin.lat,
        origin.lng,
        sec.centerAzimuth,
        distanceBand.mapRadiusKm * labelRatio,
        geoOptions.lineType
      );

      const pillEl = document.createElement('span');
      pillEl.className = 'map-sector-pill';
      pillEl.dataset.tier = dInfo.tier;
      const statusShort = isEn()
        ? dEn.statusShort
        : dInfo.tier === 'best'
          ? 'いちおし'
          : dInfo.tier === 'good'
            ? '追い風'
            : dInfo.tier === 'neutral'
              ? 'ふだん'
              : 'お休み';
      pillEl.textContent = isEn()
        ? `${style.icon} ${dEn.shortLabel} · ${statusShort}`
        : `${style.icon} ${dInfo.label}・${statusShort}`;

      const labelMarker = window.L.marker([labelCoord.lat, labelCoord.lng], {
        icon: window.L.divIcon({
          className: 'leaflet-sector-label-icon',
          html: pillEl,
          iconSize: [0, 0],
        }),
        keyboard: false,
      });
      labelMarker.bindPopup(
        createPopupElement(
          isEn()
            ? `${dEn.label}: ${getTierMark(dInfo.tier)} ${dEn.badge}`
            : `${dInfo.label}：${getTierMark(dInfo.tier)} ${stripUiEmoji(dInfo.badge)}`,
          isEn() ? dEn.headline : dInfo.headline
        )
      );
      labelMarker.addTo(state.leafletLayerGroup);
    }

    const overlaySvg = state.leafletMap.getPane('overlayPane')?.querySelector('svg');
    ensureSvgPatterns(overlaySvg);

    // ドラッグ可能な出発地（自宅／起点）ピン
    const homePinEl = document.createElement('span');
    homePinEl.className = 'home-origin-pin';
    homePinEl.textContent = '◎';

    const originMarker = window.L.marker([origin.lat, origin.lng], {
      draggable: true,
      icon: window.L.divIcon({
        className: 'leaflet-sector-label-icon',
        html: homePinEl,
        iconSize: [0, 0],
      }),
    });
    originMarker.bindPopup(
      createPopupElement(
        isEn() ? `Origin: ${originDisp}` : `出発地：${origin.name}`,
        isEn()
          ? 'Drag this pin to fine-tune your exact starting point'
          : 'このピンをドラッグして自宅や最寄りIC・港に微調整できます'
      )
    );
    originMarker.on('dragend', () => {
      const pos = originMarker.getLatLng();
      applyMapPickedCoordinates(pos.lat, pos.lng, 'ピン移動指定');
    });
    originMarker.addTo(state.leafletLayerGroup);

    // おすすめスポットピン
    for (const item of matchedSpots) {
      const markerColor = item.direction.tier === 'best' ? '#7f253b' : '#175d6e';
      const spotMarker = window.L.circleMarker([item.spot.lat, item.spot.lng], {
        radius: item.direction.tier === 'best' ? 8 : 6.5,
        color: '#ffffff',
        weight: 2.5,
        fillColor: markerColor,
        fillOpacity: 0.98,
      });
      const spotEn = isEn() ? localizeSpotEn(item.spot) : null;
      const dirLabelSpot = isEn()
        ? (DIRECTION_EN[item.direction.key]?.label || item.direction.key)
        : item.direction.label;
      spotMarker.bindPopup(
        createPopupElement(
          isEn()
            ? `${spotEn.name} (${dirLabelSpot} · ~${Math.round(item.distanceKm)} km)`
            : `${item.spot.name}（${item.direction.label}・約${Math.round(item.distanceKm)}km）`,
          isEn() ? spotEn.catchphrase : item.spot.catchphrase
        )
      );
      spotMarker.addTo(state.leafletLayerGroup);
    }

    if (recenterMap) {
      const zoomByBand =
        distanceBand.id === 'short'
          ? 9
          : distanceBand.id === 'medium'
            ? 8
            : distanceBand.id === 'long'
              ? 6
              : 5;
      state.leafletMap.setView([origin.lat, origin.lng], zoomByBand);
    }
    return;
  }

  renderSvgFallbackCompass(mapEl, origin, evaluation, sectors);
}

function renderSvgFallbackCompass(container, origin, evaluation, sectors) {
  container.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 400 400');
  svg.setAttribute('class', 'svg-compass-fallback');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    isEn()
      ? `Eight-direction compass centered on ${getOriginDisplayName(origin)}`
      : `${origin.name}を中心にした8方位ガイド図`
  );

  const cx = 200;
  const cy = 200;
  const radius = 160;
  const dirMap = Object.fromEntries(evaluation.directions.map((d) => [d.key, d]));
  ensureSvgPatterns(svg);

  for (const sec of sectors) {
    const dInfo = dirMap[sec.key];
    const style = getTierColors(dInfo.tier, state.highVision);
    const startRad = ((sec.startAzimuth - 90) * Math.PI) / 180;
    const endRad = ((sec.endAzimuth - 90) * Math.PI) / 180;
    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy + radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy + radius * Math.sin(endRad);

    const path = document.createElementNS(ns, 'path');
    const dAttr = `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
    path.setAttribute('d', dAttr);
    path.setAttribute('fill', style.fill);
    path.setAttribute('fill-opacity', String(style.fillOpacity));
    path.setAttribute('stroke', style.stroke);
    path.setAttribute('stroke-width', String(style.weight));
    if (style.dashArray) {
      path.setAttribute('stroke-dasharray', style.dashArray);
    }
    svg.appendChild(path);

    const midRad = ((sec.centerAzimuth - 90) * Math.PI) / 180;
    const tx = cx + radius * 0.65 * Math.cos(midRad);
    const ty = cy + radius * 0.65 * Math.sin(midRad);
    const text = document.createElementNS(ns, 'text');
    text.setAttribute('x', tx.toFixed(1));
    text.setAttribute('y', ty.toFixed(1));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('font-size', '11.5');
    text.setAttribute('font-weight', '700');
    text.setAttribute('fill', '#181d29');
    text.textContent = isEn()
      ? `${style.icon}${DIRECTION_EN[dInfo.key]?.short || dInfo.key}`
      : `${style.icon}${dInfo.label}`;
    svg.appendChild(text);
  }

  const centerDot = document.createElementNS(ns, 'circle');
  centerDot.setAttribute('cx', String(cx));
  centerDot.setAttribute('cy', String(cy));
  centerDot.setAttribute('r', '6');
  centerDot.setAttribute('fill', '#181d29');
  svg.appendChild(centerDot);

  container.appendChild(svg);
}

function renderDirectionList(evaluation, formValues) {
  const listEl = document.getElementById('direction-cards');
  listEl.replaceChildren();

  const ordered = [...evaluation.directions].sort((a, b) => b.score - a.score);

  for (const dir of ordered) {
    const dEn = isEn() ? localizeDirectionEn(dir) : null;
    const card = document.createElement('article');
    card.className = 'direction-card';
    card.dataset.tier = dir.tier;

    const top = document.createElement('div');
    top.className = 'direction-card-top';

    const name = document.createElement('span');
    name.className = 'direction-name';
    name.textContent = isEn() ? `${dEn.label} Sector` : `${dir.label}エリア`;

    const badge = document.createElement('span');
    badge.className = 'direction-badge';
    badge.textContent = isEn()
      ? `${getTierMark(dir.tier)} ${dEn.badge}`
      : `${getTierMark(dir.tier)} ${stripUiEmoji(dir.badge)}`;

    top.append(name, badge);

    const story = document.createElement('p');
    story.className = 'direction-story';
    story.textContent = isEn() ? dEn.story : dir.story;

    card.append(top, story);

    if (dir.tier === 'best' || dir.tier === 'good') {
      const anchorResult = state.lastLandAnchorsByKey[dir.key];
      if (anchorResult) {
        const anchorNote = document.createElement('p');
        anchorNote.className = 'direction-anchors-note';
        if (anchorResult.hasLandAnchors) {
          const names = anchorResult.anchors
            .map((a) =>
              isEn()
                ? `${getAnchorDisplayName(a)} (~${Math.round(a.distanceKm)} km)`
                : `${a.shortName}（約${Math.round(a.distanceKm)}km）`
            )
            .join(isEn() ? ' · ' : '・');
          anchorNote.textContent = isEn()
            ? `Real towns in this sector: ${names}`
            : `この方角の街・島目安：${names}`;
        } else {
          anchorNote.textContent = isEn()
            ? 'This distance band falls mainly over open ocean — try adjusting distance or ferry/flight mode.'
            : anchorResult.seaOnlyNotice;
        }
        card.appendChild(anchorNote);
      }

      const footer = document.createElement('div');
      footer.className = 'direction-card-footer';

      const aiBtn = document.createElement('button');
      aiBtn.type = 'button';
      aiBtn.className = 'secondary-btn';
      aiBtn.textContent = isEn()
        ? `Create AI Brief for ${dEn.label}`
        : `${dir.label}で AI 旅プランを作る`;
      aiBtn.addEventListener('click', () => {
        openItineraryDialog(dir, formValues, '');
      });

      footer.appendChild(aiBtn);
      card.appendChild(footer);
    }

    listEl.appendChild(card);
  }
}

/**
 * 雑誌風スポット辞書と、全国1,916自治体の陸上・離島アンカーを組み合わせておすすめ旅先を抽出
 * （地方・離島在住でも必ず開運方角にある実在の街カードが提示される設計）
 */
function matchDestinationsWithRegionalFallback(evaluation, formValues) {
  const { origin, distanceBand, selectedMoodIds, transportMode, geoOptions } = formValues;
  const dirMap = Object.fromEntries(evaluation.directions.map((d) => [d.key, d]));

  const candidates = [];
  for (const spot of CURATED_DESTINATIONS) {
    const classified = classifyPointDirection(
      origin.lat,
      origin.lng,
      spot.lat,
      spot.lng,
      geoOptions
    );
    if (classified.distanceKm < 10) continue;

    const dirInfo = dirMap[classified.directionKey];
    if (!dirInfo || (dirInfo.tier !== 'best' && dirInfo.tier !== 'good')) {
      continue;
    }

    const inBand =
      classified.distanceKm >= distanceBand.minKm * 0.6 &&
      classified.distanceKm <= distanceBand.maxKm * 1.4;

    // 距離帯からあまりに遠いスポット（例: 気軽におでかけ選択時に600km先）は除外
    if (classified.distanceKm > distanceBand.maxKm * 1.85) {
      continue;
    }

    const matchedTagCount =
      selectedMoodIds.length === 0
        ? 1
        : spot.tags.filter((t) => selectedMoodIds.includes(t)).length;

    if (selectedMoodIds.length > 0 && matchedTagCount === 0) {
      continue;
    }

    const ferryBonus = transportMode === 'ferry' && spot.ferryFriendly ? 18 : 0;
    const flightBonus = transportMode === 'flight' && spot.airportFriendly ? 24 : 0;
    const rankScore =
      dirInfo.score + (inBand ? 35 : 0) + matchedTagCount * 8 + ferryBonus + flightBonus;

    candidates.push({
      spot,
      direction: dirInfo,
      distanceKm: classified.distanceKm,
      azimuthDeg: classified.azimuthDeg,
      inBand,
      rankScore,
      isAutoTownAnchor: false,
    });
  }

  const sortedCurated = candidates.sort((a, b) => b.rankScore - a.rankScore).slice(0, 8);

  // 地方・離島起点などで近隣に収録スポットが少ない場合、実在の街・島アンカーからカードを補完
  if (sortedCurated.length < 4) {
    const moodHintText =
      selectedMoodIds
        .map((id) => MOOD_TAGS.find((m) => m.id === id)?.queryHint.split(' ')[0])
        .filter(Boolean)
        .join('・') || '神社・温泉・カフェ';

    for (const dir of evaluation.topDirections) {
      const anchorRes = state.lastLandAnchorsByKey[dir.key];
      if (!anchorRes || !anchorRes.hasLandAnchors) continue;

      for (const anc of anchorRes.anchors) {
        if (sortedCurated.length >= 6) break;
        const alreadyNear = sortedCurated.some(
          (item) =>
            Math.abs(item.spot.lat - anc.lat) < 0.14 &&
            Math.abs(item.spot.lng - anc.lng) < 0.14
        );
        if (alreadyNear) continue;

        const ancMuni = JAPAN_MUNICIPALITIES.find((m) => m.id === anc.id);
        sortedCurated.push({
          spot: {
            id: `town-${anc.id}`,
            name: `${anc.shortName}エリア`,
            kana: ancMuni ? ancMuni.kana : '',
            pref: anc.pref,
            lat: anc.lat,
            lng: anc.lng,
            catchphrase: `${origin.name}から${dir.label}方面へ約${Math.round(
              anc.distanceKm
            )}kmにあるおでかけ拠点エリア`,
            highlights: `${anc.shortName}周辺の${moodHintText}・道の駅・地元グルメ散策`,
            searchQueryOverride: `${anc.name} ${moodHintText}`,
          },
          direction: dir,
          distanceKm: anc.distanceKm,
          azimuthDeg: anc.azimuthDeg,
          inBand: true,
          rankScore: dir.score,
          isAutoTownAnchor: true,
        });
      }
    }
  }

  return sortedCurated;
}

function renderSpotCards(matchedSpots, evaluation, formValues) {
  const grid = document.getElementById('spots-grid');
  const lead = document.getElementById('spots-lead');
  grid.replaceChildren();

  if (evaluation.topDirections.length === 0) {
    if (evaluation.allResting) {
      lead.textContent = isEn()
        ? 'Every direction is resting on this date. Pick one of the nearby dates suggested above to see recommended destinations.'
        : 'この日はどの方角もお休みのため、おでかけ先の提案は控えています。上に出ている近い日付の候補を選ぶと、おすすめのおでかけ先が表示されます。';
      return;
    }
    lead.textContent = isEn()
      ? 'Today favors staying close to home — enjoy a quiet neighborhood café or home spa, or try another weekend date.'
      : 'この日は遠出を控えめにし、ご近所のカフェや自宅スパでゆっくり羽を伸ばすのがおすすめの日です。別の日付も試してみてくださいね。';
    return;
  }

  const originDisp = getOriginDisplayName(formValues.origin);
  const topNames = evaluation.topDirections
    .map((d) => (isEn() ? DIRECTION_EN[d.key]?.label || d.key : d.label))
    .join(isEn() ? ' & ' : '・');
  lead.textContent = isEn()
    ? `Curated towns and retreats along your auspicious ${topNames} directions from ${originDisp} (straight-line distance).`
    : `「${formValues.origin.name}」から見て追い風が吹く「${topNames}」方面から、条件に合うおでかけ先・街をピックアップしました（直線距離目安）。`;

  if (matchedSpots.length === 0) {
    const emptyBox = document.createElement('div');
    emptyBox.className = 'empty-spots-box';

    const msg = document.createElement('p');
    msg.textContent = isEn()
      ? 'This distance range falls mainly over open ocean. Try another distance band or generate a coastal/ferry AI itinerary below.'
      : 'この方角の指定距離内は海域が中心となっています。距離感の目安を変えるか、下のボタンから海沿いドライブ・船旅プランをAIで作ってみましょう！';

    const btnWrap = document.createElement('div');
    btnWrap.className = 'mood-chips';
    for (const dir of evaluation.topDirections) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary-btn';
      btn.textContent = isEn()
        ? `Create AI Itinerary for ${DIRECTION_EN[dir.key]?.label || dir.key}`
        : `${dir.label}エリアの旅のしおりを AI で作る`;
      btn.addEventListener('click', () => openItineraryDialog(dir, formValues, ''));
      btnWrap.appendChild(btn);
    }

    emptyBox.append(msg, btnWrap);
    grid.appendChild(emptyBox);
    return;
  }

  for (const item of matchedSpots) {
    const spotEn = localizeSpotEn(item.spot);
    const dirLabel = isEn()
      ? DIRECTION_EN[item.direction.key]?.label || item.direction.key
      : item.direction.label;
    const spotName = isEn() ? spotEn.name : item.spot.name;
    const spotPref = isEn() ? spotEn.pref : item.spot.pref;

    const article = document.createElement('article');
    article.className = 'spot-card';

    const header = document.createElement('header');
    const metaRow = document.createElement('div');
    metaRow.className = 'spot-meta-row';

    const pill = document.createElement('span');
    pill.className = 'spot-dir-pill';
    pill.dataset.tier = item.direction.tier;
    pill.textContent = `${getTierMark(item.direction.tier)} ${dirLabel}`;

    const dist = document.createElement('span');
    dist.className = 'spot-distance';
    dist.textContent = isEn()
      ? `${spotPref} · ~${Math.round(item.distanceKm)} km`
      : `${item.spot.pref} ・ 直線約${Math.round(item.distanceKm)}km`;

    metaRow.append(pill, dist);

    const h3 = document.createElement('h3');
    h3.textContent = spotName;

    header.append(metaRow, h3);

    const bodyGroup = document.createElement('div');
    bodyGroup.className = 'choice-content';

    const catchP = document.createElement('p');
    catchP.className = 'spot-catch';
    catchP.textContent = isEn() ? spotEn.catchphrase : item.spot.catchphrase;

    const highlightsP = document.createElement('p');
    highlightsP.className = 'spot-highlights';
    highlightsP.textContent = isEn()
      ? `Highlights: ${spotEn.highlights}`
      : `見どころ：${item.spot.highlights}`;

    bodyGroup.append(catchP, highlightsP);

    const footer = document.createElement('footer');

    const queryText = isEn()
      ? `${spotName} ${spotPref} Japan`
      : item.spot.searchQueryOverride || `${item.spot.name} ${item.spot.pref}`;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      queryText
    )}`;
    const mapsLink = document.createElement('a');
    mapsLink.href = mapsUrl;
    mapsLink.target = '_blank';
    mapsLink.rel = 'noopener noreferrer';
    mapsLink.className = 'secondary-btn';
    mapsLink.textContent = isEn() ? 'Open in Google Maps ↗' : 'Google マップで見る ↗';
    const mapsSrSpan = document.createElement('span');
    mapsSrSpan.className = 'visually-hidden';
    mapsSrSpan.textContent = ` (${spotName})`;
    mapsLink.appendChild(mapsSrSpan);

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = 'secondary-btn';
    aiBtn.textContent = isEn() ? 'Create AI Brief' : 'AI 旅のしおり作成';
    const aiSrSpan = document.createElement('span');
    aiSrSpan.className = 'visually-hidden';
    aiSrSpan.textContent = ` (${spotName})`;
    aiBtn.appendChild(aiSrSpan);

    aiBtn.addEventListener('click', () => {
      openItineraryDialog(item.direction, formValues, {
        ja: `${item.spot.pref} ${item.spot.name}`,
        en: `${spotEn.name}, ${spotEn.pref}`,
      });
    });

    footer.append(mapsLink, aiBtn);
    article.append(header, bodyGroup, footer);
    grid.appendChild(article);
  }
}

function openItineraryDialog(direction, formValues, targetSpot = '') {
  const sectorGeo = state.lastSectorsByKey[direction.key];
  if (!sectorGeo) return;

  state.lastDialogArgs = { direction, formValues, targetSpot };
  const resolvedTargetName =
    typeof targetSpot === 'object' && targetSpot !== null
      ? isEn()
        ? targetSpot.en || ''
        : targetSpot.ja || ''
      : targetSpot || '';
  const anchorRes = state.lastLandAnchorsByKey[direction.key];
  const enrichedAnchors = (anchorRes?.anchors || []).map((a) => ({
    ...a,
    nameEn: getAnchorFullName(a),
  }));

  const { prompt, mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: {
      ...formValues.origin,
      nameEn: getOriginDisplayName(formValues.origin),
    },
    travelDate: formValues.travelDate,
    tripStyle: formValues.tripStyle,
    transportMode: formValues.transportMode,
    selectedMoodIds: formValues.selectedMoodIds,
    direction,
    sectorGeo,
    landAnchors: enrichedAnchors,
    targetSpotName: resolvedTargetName,
    lang: state.lang,
  });

  const promptEl = document.getElementById('generated-prompt');
  promptEl.value = prompt;

  const jsonCodeEl = document.querySelector('#generated-mcp-json code');
  jsonCodeEl.textContent = JSON.stringify(mcpStructuredPayload, null, 2);

  const feedbackEl = document.getElementById('copy-feedback');
  feedbackEl.textContent = '';

  const dialog = document.getElementById('itinerary-dialog');
  if (!dialog.open) {
    dialog.showModal();
  }
}

function initDialogCopyButton() {
  const copyBtn = document.getElementById('copy-prompt-btn');
  const feedbackEl = document.getElementById('copy-feedback');
  const promptEl = document.getElementById('generated-prompt');
  const dialog = document.getElementById('itinerary-dialog');

  if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
  }

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(promptEl.value);
      feedbackEl.textContent = t().copySuccess;
    } catch {
      promptEl.select();
      feedbackEl.textContent = t().copyFallback;
    }
  });
}

function applyStaticTranslations() {
  const copy = t();
  document.documentElement.lang = state.lang;
  document.title = copy.pageTitle;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', copy.metaDescription);

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (typeof copy[key] === 'string') {
      el.textContent = copy[key];
    }
  }

  const searchInput = document.getElementById('origin-search-input');
  if (searchInput) searchInput.placeholder = copy.searchPlaceholder;

  const closeBtn = document.getElementById('dialog-close-btn');
  if (closeBtn) closeBtn.setAttribute('aria-label', copy.dialogCloseAria);

  const legendEl = document.querySelector('.map-legend');
  if (legendEl) {
    legendEl.setAttribute(
      'aria-label',
      isEn() ? 'Map color and pattern legend' : '地図のカラーと模様ガイド'
    );
  }
  const mapEl = document.getElementById('map-canvas');
  if (mapEl) {
    mapEl.setAttribute(
      'aria-label',
      isEn() ? 'Auspicious travel direction map' : '開運おでかけエリアマップ'
    );
  }

  const sisterHref = isEn()
    ? 'https://osamun-tri-anchor.github.io/kippo-days/?lang=en'
    : 'https://osamun-tri-anchor.github.io/kippo-days/';
  for (const id of ['sister-days-top-link', 'sister-days-footer-link']) {
    const link = document.getElementById(id);
    if (link) link.href = sisterHref;
  }

  for (const btn of document.querySelectorAll('.lang-btn')) {
    btn.setAttribute('aria-pressed', btn.dataset.lang === state.lang ? 'true' : 'false');
  }

  populatePrefectureSelect(state.currentOrigin.pid || 13);
  populateMunicipalitySelect(state.currentOrigin.pid || 13, state.currentOrigin.muniId || '');
  renderStationChips();
  renderChoiceGroups();
  document.getElementById('current-origin-label').textContent = getOriginDisplayName(
    state.currentOrigin
  );
  document.getElementById('current-origin-coords').textContent = formatOriginCoords(
    state.currentOrigin
  );
  updateSavedOriginUiState();
  setMapPickMode(state.mapPickMode);
}

function setLanguage(newLang) {
  if (newLang !== 'ja' && newLang !== 'en') return;
  if (state.lang === newLang) return;
  state.lang = newLang;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, newLang);
  } catch {
    // ignore storage errors
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('lang', newLang);
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore history errors
  }
  document.getElementById('origin-search-status').textContent = '';
  document.getElementById('origin-search-results').hidden = true;
  applyStaticTranslations();
  syncMapBaseLayerForLang();
  runPlanner({ recenterMap: false });
  if (state.lastDialogArgs && document.getElementById('itinerary-dialog').open) {
    openItineraryDialog(
      state.lastDialogArgs.direction,
      getSelectedFormValues(),
      state.lastDialogArgs.targetSpot
    );
  }
}

function initLanguageSwitch() {
  for (const btn of document.querySelectorAll('.lang-btn')) {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
  }
}

function runPlanner({ recenterMap = true } = {}) {
  const formValues = getSelectedFormValues();
  if (!formValues.birthDate || !formValues.travelDate) return;

  const evaluation = evaluateTravelDirections({
    birthDate: formValues.birthDate,
    travelDate: formValues.travelDate,
    tripStyle: formValues.tripStyle,
  });

  const sectors = buildDirectionSectors(
    formValues.origin.lat,
    formValues.origin.lng,
    formValues.geoOptions
  );

  const landAnchorsByKey = {};
  for (const sec of sectors) {
    landAnchorsByKey[sec.key] = resolveLandAnchorsForSector(
      formValues.origin.lat,
      formValues.origin.lng,
      sec,
      formValues.distanceBand,
      formValues.geoOptions.lineType
    );
  }

  state.lastEvaluation = evaluation;
  state.lastSectorsByKey = Object.fromEntries(sectors.map((s) => [s.key, s]));
  state.lastLandAnchorsByKey = landAnchorsByKey;

  const matchedSpots = matchDestinationsWithRegionalFallback(evaluation, formValues);

  renderPersonBanner(evaluation, formValues.origin, formValues.transportMode);
  renderAllRestNotice(evaluation, formValues);
  renderMap(
    formValues.origin,
    evaluation,
    sectors,
    matchedSpots,
    formValues.distanceBand,
    formValues.geoOptions,
    recenterMap
  );
  renderDirectionList(evaluation, formValues);
  renderSpotCards(matchedSpots, evaluation, formValues);
}

initFormControls();
initDialogCopyButton();
initLanguageSwitch();
applyStaticTranslations();
runPlanner({ recenterMap: true });
