/* ────────────────────────────────────────────────────────────────────────────
   VRseBot Console — Glasses Companion (vanilla JS, no deps)

   Architecture
     - 4 screens (NOW · PIPELINE · ACTIVITY · LOG), ArrowLeft/Right cycles.
     - Discovery: poll /api/queue every 5s for activeBuildId.
     - When active build present  → open WS at WS_URL?buildId=<id> (live stream).
     - When no active build       → fetch /api/builds?limit=1, show last build idle.
     - On WS close mid-build      → auto-reconnect every 2s.
     - On build_complete          → keep showing it as "LAST BUILD" until queue picks
                                    up something new.
     - On correction submitted    → new build shares parent_build_id chain with the
                                    one we were following (same threadRootId), so we
                                    APPEND its logs/activity to the existing timeline
                                    instead of resetting. Different root → reset.
                                    Carousel header shows "Module · TN" where N is
                                    the chain length when > 1.

   Contracts (from C:\\VrseBotConsole\\lib\\types.ts and use-build-stream.ts)
     - WS inbound messages: connected, replay, event, stage_update, build_complete,
       stats_update, activity, activity_replay, build_cancelled, queue_position,
       queue_depth_update.
     - 9 stages: preflight, parse-spec, scene-setup, conversion, placement,
       id-harvest, story-json, validation, save.
     - ActivityItem: { id, category, title, detail?, imageData?, ... }
   ──────────────────────────────────────────────────────────────────────────── */

(() => {
  'use strict';

  // ─── Config ────────────────────────────────────────────────────────────────
  // WS URL can be overridden via ?ws=wss://… (used when serving over a tunnel
  // that proxies HTTP but not WS — pass the tunneled WS URL via query string).
  const params = new URLSearchParams(location.search);
  const WS_URL = params.get('ws') || `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.hostname}:3001`;
  const API_BASE = params.get('api') || `${location.protocol}//${location.host}/api`;

  const QUEUE_POLL_MS  = 5000;
  const RECONNECT_MS   = 2000;
  const ELAPSED_TICK_MS = 1000;

  // Auto-tail threshold — matches components/live-log.tsx + visual-activity-feed.tsx.
  // If user is within this many px of bottom, new items auto-scroll. Otherwise we
  // preserve their scroll position so they can read history undisturbed.
  const AUTOSCROLL_PX = 120;

  // ─── Stage metadata — mirrors components/pipeline-progress.tsx STAGE_META ───
  // Icons are Material Symbols Outlined names (loaded via Google Fonts in index.html)
  const STAGES = [
    { key: 'preflight',   label: 'Pre-flight',           num: 1, icon: 'search'       },
    { key: 'parse-spec',  label: 'Parse Storyboard',     num: 2, icon: 'description'  },
    { key: 'scene-setup', label: 'Scene Objects',        num: 3, icon: 'view_in_ar'   },
    { key: 'conversion',  label: 'VRse Conversion',      num: 4, icon: 'settings'     },
    { key: 'placement',   label: 'Hierarchy Placement',  num: 5, icon: 'account_tree' },
    { key: 'id-harvest',  label: 'ID Harvest',           num: 6, icon: 'fingerprint'  },
    { key: 'story-json',  label: 'Story JSON',           num: 7, icon: 'data_object'  },
    { key: 'validation',  label: 'Validation',           num: 8, icon: 'fact_check'   },
    { key: 'save',        label: 'Save Scene',           num: 9, icon: 'cloud_upload' },
  ];

  // ─── Activity category icons — Material Symbols Outlined ───────────────────
  const CAT_ICON = {
    'screenshot': 'screenshot_monitor',
    'object-op':  'category',
    'file-op':    'description',
    'stage':      'flag',
    'stats':      'analytics',
    'search':     'search',
    'error':      'error',
  };

  // ─── State ─────────────────────────────────────────────────────────────────
  const state = {
    currentScreen: 0,             // 0..3
    mode: 'loading',              // 'loading' | 'active' | 'idle' | 'empty'
    buildId: null,                // latest (live) build in the current thread
    threadRootId: null,           // root build id of the current thread — used to
                                  // decide if a new activeBuildId is a correction
                                  // in our thread (same root → append) or a brand
                                  // new build (different root → reset).
    chainLength: 1,               // number of builds in the current thread
    moduleName: '—',
    status: 'connecting',         // 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'connecting' | 'disconnected'
    kind: 'full',                 // 'full' | 'prime' | 'continuation' — drives the NOW label
    stages: {},                   // { key: 'pending' | 'active' | 'done' | 'error' }
    events: [],                   // ClaudeEvent[]
    activityItems: [],            // ActivityItem[]
    stats: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, numTurns: 0 },
    startedAt: null,              // ms epoch — for elapsed clock (root build's start)
    completedAt: null,
    durationMs: null,             // final duration for terminal builds
  };

  // Dedup sets so DB-replay items don't double-add when the WS later resends
  // them (or when multiple corrections in the same thread each replay).
  const seenEventKeys = new Set();
  const seenActivityIds = new Set();

  // ─── DOM refs ──────────────────────────────────────────────────────────────
  const el = {
    breadcrumb:  document.querySelectorAll('#breadcrumb .dot'),
    moduleName:  document.getElementById('module-name'),
    modeTag:     document.getElementById('mode-tag'),
    screenLabel: document.getElementById('screen-label'),
    connDot:     document.getElementById('conn-dot'),

    screens:     document.querySelectorAll('.screen'),

    nowStageNum:  document.getElementById('now-stage-num'),
    nowStageName: document.getElementById('now-stage-name'),
    nowStatus:    document.getElementById('now-status'),
    nowElapsed:   document.getElementById('now-elapsed'),
    tokIn:        document.getElementById('tok-in'),
    tokOut:       document.getElementById('tok-out'),
    tokTurns:     document.getElementById('tok-turns'),

    pipelineList:   document.getElementById('pipeline-list'),
    activityList:   document.getElementById('activity-list'),
    activityCount:  document.getElementById('activity-count'),
    activityLive:   document.getElementById('activity-live'),
    logList:        document.getElementById('log-list'),
    logCount:       document.getElementById('log-count'),
    logStreaming:   document.getElementById('log-streaming'),
  };

  // ─── Carousel ──────────────────────────────────────────────────────────────
  function setScreen(i) {
    state.currentScreen = ((i % 4) + 4) % 4;
    el.screens.forEach((s) => s.classList.remove('active'));
    el.screens[state.currentScreen].classList.add('active');
    el.breadcrumb.forEach((d, idx) => d.classList.toggle('active', idx === state.currentScreen));
    const name = el.screens[state.currentScreen].dataset.name;
    el.screenLabel.textContent = name;
  }

  function nextScreen() { setScreen(state.currentScreen + 1); }
  function prevScreen() { setScreen(state.currentScreen - 1); }

  function scrollActive(delta) {
    const screen = el.screens[state.currentScreen];
    const pane = screen.querySelector('.scroll-pane');
    if (pane) pane.scrollBy({ top: delta, behavior: 'smooth' });
  }

  window.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowRight': e.preventDefault(); nextScreen(); break;
      case 'ArrowLeft':  e.preventDefault(); prevScreen(); break;
      case 'ArrowDown':  e.preventDefault(); scrollActive(60); break;
      case 'ArrowUp':    e.preventDefault(); scrollActive(-60); break;
      case 'Escape':     e.preventDefault(); setScreen(0); break;
    }
  });

  // ─── Renderers ─────────────────────────────────────────────────────────────
  function formatElapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function formatNumber(n) {
    if (n == null) return '0';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 10_000)    return (n / 1000).toFixed(0) + 'k';
    if (n >= 1_000)     return (n / 1000).toFixed(1) + 'k';
    return String(n);
  }

  function activeStageInfo() {
    // Returns { num, label } for the currently-active stage, or first error,
    // or first pending, or 9/9 if all done.
    for (let i = 0; i < STAGES.length; i++) {
      if (state.stages[STAGES[i].key] === 'active') return { num: i + 1, label: STAGES[i].label };
    }
    for (let i = 0; i < STAGES.length; i++) {
      if (state.stages[STAGES[i].key] === 'error') return { num: i + 1, label: STAGES[i].label + ' — failed' };
    }
    // No active stage: count how many are done
    const doneCount = STAGES.filter(s => state.stages[s.key] === 'done').length;
    if (doneCount === STAGES.length) return { num: 9, label: 'Complete' };
    if (doneCount === 0) return { num: 0, label: 'Awaiting build' };
    return { num: doneCount, label: STAGES[doneCount - 1].label };
  }

  function renderNow() {
    const name = state.moduleName || '—';
    el.moduleName.textContent = state.chainLength > 1
      ? `${name} · T${state.chainLength}`
      : name;

    // Prime builds don't have 9 pipeline stages — show a different label.
    if (state.kind === 'prime') {
      el.nowStageNum.textContent = '—';
      el.nowStageName.textContent = state.status === 'completed'
        ? 'Project ready'
        : state.status === 'failed' || state.status === 'cancelled'
        ? 'Prime failed'
        : 'Loading project…';
    } else {
      const info = activeStageInfo();
      el.nowStageNum.textContent = `${info.num}/9`;
      el.nowStageName.textContent = info.label;
    }

    // Status pill
    const pill = el.nowStatus;
    pill.className = 'now-status-pill ' + (state.status || 'connecting');
    pill.textContent = state.status === 'connecting' ? 'connecting' : state.status;

    // Elapsed
    let elapsedMs;
    if (state.status === 'running' && state.startedAt) {
      elapsedMs = Date.now() - state.startedAt;
    } else if (state.durationMs != null) {
      elapsedMs = state.durationMs;
    } else if (state.startedAt && state.completedAt) {
      elapsedMs = state.completedAt - state.startedAt;
    } else {
      elapsedMs = 0;
    }
    el.nowElapsed.textContent = formatElapsed(elapsedMs);

    // Tokens
    el.tokIn.textContent     = formatNumber(state.stats.inputTokens);
    el.tokOut.textContent    = formatNumber(state.stats.outputTokens);
    el.tokTurns.textContent  = formatNumber(state.stats.numTurns);

    // Mode tag (LAST BUILD)
    el.modeTag.hidden = (state.mode !== 'idle');
  }

  function renderPipeline() {
    const html = STAGES.map((s) => {
      const stateName = state.stages[s.key] || 'pending';
      // Done = filled check_circle, error = cancel, otherwise the stage's own icon
      let iconName, iconClass = 'material-symbols-outlined';
      if (stateName === 'done') {
        iconName = 'check_circle';
        iconClass += ' filled';
      } else if (stateName === 'error') {
        iconName = 'cancel';
      } else {
        iconName = s.icon;
      }
      const substatus = stateName === 'active'
        ? '<span class="stage-substatus">Processing…</span>'
        : stateName === 'error'
        ? '<span class="stage-substatus">Error</span>'
        : '';
      return `
        <li class="stage-row" data-state="${stateName}">
          <span class="stage-dot"><span class="${iconClass}">${iconName}</span></span>
          <div class="stage-text">
            <span class="stage-name">${escapeHtml(s.label)}</span>
            ${substatus}
          </div>
        </li>`;
    }).join('');
    el.pipelineList.innerHTML = html;
  }

  function imageDataUrl(base64) {
    // Detect format from first few chars of base64 (PNG vs JPEG).
    // PNG base64 begins with 'iVBOR'; JPEG begins with '/9j/'.
    const mime = base64.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${base64}`;
  }

  /** True if the user is within AUTOSCROLL_PX of the bottom of `el`. */
  function isNearBottom(scrollEl) {
    if (!scrollEl) return true;
    return scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < AUTOSCROLL_PX;
  }

  function renderActivity() {
    // Match webapp behavior (components/visual-activity-feed.tsx):
    //   - render all items chronologically (oldest top → newest bottom)
    //   - auto-tail to bottom only if user is already near bottom
    //   - preserve scroll position if user has scrolled up to read history

    // Update header item count
    if (el.activityCount) {
      el.activityCount.textContent = state.activityItems.length > 0
        ? `· ${state.activityItems.length}`
        : '';
    }

    // Decide whether to auto-tail BEFORE we mutate the DOM
    const shouldAutoTail = isNearBottom(el.activityList);

    if (state.activityItems.length === 0) {
      el.activityList.innerHTML = '<li class="empty-row">Waiting for activity…</li>';
      return;
    }

    // Chronological order — newest at the BOTTOM (no reverse)
    el.activityList.innerHTML = state.activityItems.map((item) => {
      const iconName = CAT_ICON[item.category] || 'circle';
      const title = escapeHtml(item.title || '');
      const detail = item.detail ? `<div class="activity-detail">${escapeHtml(truncate(item.detail, 60))}</div>` : '';

      // Inline screenshot rendering — when imageData (base64 PNG/JPEG) is present
      // on the ActivityItem (see lib/types.ts). Server strips imageData on replay,
      // so this only fires for live events during an active build.
      const hasImage = !!item.imageData;
      const imageHtml = hasImage
        ? `<div class="activity-image"><img src="${imageDataUrl(item.imageData)}" alt=""></div>`
        : '';
      const rowClass = `activity-row${hasImage ? ' has-image' : ''}`;

      return `
        <li class="${rowClass}" data-cat="${item.category}">
          <div class="activity-header">
            <span class="activity-icon"><span class="material-symbols-outlined">${iconName}</span></span>
            <div class="activity-text">
              <div class="activity-title">${title}</div>
              ${detail}
            </div>
          </div>
          ${imageHtml}
        </li>`;
    }).join('');

    if (shouldAutoTail) {
      el.activityList.scrollTop = el.activityList.scrollHeight;
    }
  }

  function renderLog() {
    // Match webapp behavior (components/live-log.tsx):
    //   - render ALL events chronologically (no slice cap)
    //   - auto-tail to bottom only if user is already near bottom
    //   - preserve scroll position when user is reading history

    // Update count badge in log-chrome header
    if (el.logCount) {
      el.logCount.textContent = state.events.length > 0
        ? `· ${state.events.length}`
        : '';
    }

    const shouldAutoTail = isNearBottom(el.logList);

    if (state.events.length === 0) {
      el.logList.innerHTML = '<li class="empty-row">No log entries.</li>';
      return;
    }

    el.logList.innerHTML = state.events.map((ev) => {
      const time = formatTime(ev.timestamp);
      const type = ev.type;
      let body = '';
      if (type === 'tool_call') {
        const inputStr = ev.toolInput ? truncate(JSON.stringify(ev.toolInput), 60) : '';
        body = `${escapeHtml(ev.toolName || '')}${inputStr ? '(' + escapeHtml(inputStr) + ')' : ''}`;
      } else if (type === 'tool_result') {
        body = escapeHtml(truncate(ev.content || '', 80));
      } else if (type === 'stage_change') {
        body = escapeHtml(ev.content || ('Stage: ' + ev.stage));
      } else if (type === 'error') {
        body = escapeHtml(truncate(ev.content || '', 80));
      } else if (type === 'done') {
        body = escapeHtml(ev.content || 'Build complete.');
      } else { // text
        body = escapeHtml(truncate((ev.content || '').trim(), 80));
        if (!body) return '';
      }
      const tagText = type.toUpperCase();
      return `
        <li class="log-row">
          <span class="log-time">${time}</span>
          <span class="log-tag ${type}">[${tagText}]</span>
          <span class="log-body">${body}</span>
        </li>`;
    }).filter(Boolean).join('');

    if (shouldAutoTail) {
      el.logList.scrollTop = el.logList.scrollHeight;
    }
  }

  function renderLogChrome() {
    // Show pulsing "Streaming" indicator only while build is actively running.
    // Parallel "Live" indicator on ACTIVITY header — same status-driven toggle.
    const isLive = state.status === 'running' || state.status === 'connecting';
    if (el.logStreaming)  el.logStreaming.hidden = !isLive;
    if (el.activityLive)  el.activityLive.hidden = !isLive;
  }

  function renderAll() {
    renderNow();
    renderPipeline();
    renderActivity();
    renderLog();
    renderLogChrome();
  }

  // ─── Utilities ─────────────────────────────────────────────────────────────
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function truncate(s, n) {
    if (!s) return '';
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function setConnState(s) {
    el.connDot.className = 'conn-' + s;
  }

  // Tick the elapsed clock once per second when running
  setInterval(() => {
    if (state.status === 'running') renderNow();
  }, ELAPSED_TICK_MS);

  // ─── Dedup append helpers ──────────────────────────────────────────────────
  // Same idea as use-build-thread.ts: events keyed by (timestamp|type|content),
  // activity items keyed by their UUID. Returns true if the item was appended
  // (i.e. wasn't a duplicate), so callers can skip rerendering when nothing
  // actually changed.
  function eventKey(e) {
    return `${e.timestamp}|${e.type}|${e.content || ''}`;
  }

  function appendEventDedupe(e) {
    const k = eventKey(e);
    if (seenEventKeys.has(k)) return false;
    seenEventKeys.add(k);
    state.events.push(e);
    if (state.events.length > 2000) {
      const removed = state.events.shift();
      if (removed) seenEventKeys.delete(eventKey(removed));
    }
    return true;
  }

  function appendActivityDedupe(item) {
    if (!item || !item.id) return false;
    if (seenActivityIds.has(item.id)) return false;
    seenActivityIds.add(item.id);
    state.activityItems.push(item);
    if (state.activityItems.length > 200) {
      const removed = state.activityItems.shift();
      if (removed) seenActivityIds.delete(removed.id);
    }
    return true;
  }

  function resetThreadState() {
    state.events = [];
    state.activityItems = [];
    seenEventKeys.clear();
    seenActivityIds.clear();
    state.threadRootId = null;
    state.chainLength = 1;
    state.kind = 'full';
  }

  // ─── WebSocket client ──────────────────────────────────────────────────────
  let ws = null;
  let reconnectTimer = null;

  function closeWs() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (ws) {
      try { ws.onclose = null; ws.close(); } catch (_) { /* ignore */ }
      ws = null;
    }
  }

  function openWs(buildId) {
    closeWs();
    setConnState('connecting');
    state.status = 'connecting';
    renderNow();

    const url = `${WS_URL}?buildId=${encodeURIComponent(buildId)}`;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      console.error('[glasses] WS construct failed:', err);
      setConnState('disconnected');
      scheduleReconnect(buildId);
      return;
    }

    ws.onopen = () => {
      setConnState('open');
    };

    ws.onmessage = (evt) => {
      let msg;
      try { msg = JSON.parse(evt.data); } catch { return; }
      handleWsMessage(msg);
    };

    ws.onerror = () => {
      setConnState('disconnected');
    };

    ws.onclose = () => {
      setConnState('disconnected');
      ws = null;
      // Don't auto-reconnect if build is terminal — discovery loop will pick up new ones
      if (state.status === 'completed' || state.status === 'failed' || state.status === 'cancelled') {
        return;
      }
      scheduleReconnect(buildId);
    };
  }

  function scheduleReconnect(buildId) {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => openWs(buildId), RECONNECT_MS);
  }

  function handleWsMessage(msg) {
    switch (msg.type) {
      case 'connected':
        // Build-scoped connect; nothing else to do (replay follows).
        break;

      case 'replay': {
        // Append-dedup mode: thread state may already be seeded by
        // loadThreadSnapshot() and/or earlier builds in the chain. We never
        // clobber it — the dedup set guarantees idempotency even if the
        // server's merged replay overlaps with what we already have.
        state.status = msg.status;
        state.stages = msg.stages || {};
        for (const e of (msg.events || [])) appendEventDedupe(e);
        if (state.status === 'running' && !state.startedAt && state.events.length > 0) {
          state.startedAt = state.events[0].timestamp;
        }
        renderAll();
        break;
      }

      case 'event': {
        const added = appendEventDedupe(msg.event);
        if (added) {
          if (!state.startedAt) state.startedAt = msg.event.timestamp;
          if (state.currentScreen === 3) renderLog();
        }
        break;
      }

      case 'stage_update': {
        state.stages = msg.stages || {};
        // First stage transitions to active = build effectively started
        if (!state.startedAt && Object.values(state.stages).some(v => v === 'active' || v === 'done')) {
          state.startedAt = Date.now();
        }
        if (state.currentScreen === 0) renderNow();
        if (state.currentScreen === 1) renderPipeline();
        break;
      }

      case 'stats_update': {
        state.stats = {
          inputTokens:     msg.inputTokens ?? 0,
          outputTokens:    msg.outputTokens ?? 0,
          cacheReadTokens: msg.cacheReadTokens ?? 0,
          numTurns:        msg.numTurns ?? 0,
        };
        if (state.currentScreen === 0) renderNow();
        break;
      }

      case 'build_complete': {
        state.status = msg.status;
        state.completedAt = Date.now();
        if (msg.duration != null) state.durationMs = msg.duration;
        if (msg.stages) state.stages = msg.stages;
        if (msg.inputTokens != null) {
          state.stats = {
            inputTokens:     msg.inputTokens ?? 0,
            outputTokens:    msg.outputTokens ?? 0,
            cacheReadTokens: msg.cacheReadTokens ?? 0,
            numTurns:        msg.numTurns ?? 0,
          };
        }
        // Mark as the "last build" — keep on screen until queue picks up new one
        state.mode = 'idle';
        renderAll();
        break;
      }

      case 'build_cancelled': {
        state.status = 'cancelled';
        state.completedAt = Date.now();
        state.mode = 'idle';
        renderNow();
        renderLogChrome();  // hide streaming indicator
        break;
      }

      case 'activity': {
        const added = appendActivityDedupe(msg.item);
        if (added && state.currentScreen === 2) renderActivity();
        break;
      }

      case 'activity_replay': {
        // Append-dedup so the cumulative thread timeline is preserved across
        // WS handoffs between turns in the same correction thread.
        let added = false;
        for (const item of (msg.items || [])) {
          if (appendActivityDedupe(item)) added = true;
        }
        if (added && state.currentScreen === 2) renderActivity();
        break;
      }

      case 'queue_position':
      case 'queue_depth_update':
        // Glasses view ignores queue mechanics — single-build focus.
        break;

      default:
        break;
    }
  }

  // ─── Build discovery (HTTP) ────────────────────────────────────────────────
  // Hits /api/queue every 5s. When activeBuildId appears, switch to live WS.
  // When no active build, fall back to /api/builds?limit=1 for the last completed.

  async function fetchJson(url) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.error('[glasses] fetch failed:', url, err);
      return null;
    }
  }

  function logRowToEvent(row) {
    return {
      type:      row.type,
      stage:     row.stage,
      toolName:  row.tool_name,
      content:   row.content,
      timestamp: row.timestamp,
    };
  }

  /**
   * Hard reset the thread state from a single build's parent chain. Used when
   * we switch to a brand-new thread (no shared root with current) or on
   * first load. Returns the rootId of the loaded thread, or null on failure.
   */
  async function loadThreadSnapshot(buildId) {
    const data = await fetchJson(`${API_BASE}/builds/${encodeURIComponent(buildId)}/thread`);
    if (!data || !Array.isArray(data.chain) || data.chain.length === 0) return null;

    resetThreadState();
    state.threadRootId = data.rootId;
    state.chainLength = data.chain.length;

    // Flatten the whole chain into one continuous timeline (dedup is a no-op
    // on the first pass; it's there for safety on later WS overlap).
    for (const node of data.chain) {
      for (const log of (node.logs || [])) appendEventDedupe(logRowToEvent(log));
      for (const item of (node.activity || [])) appendActivityDedupe(item);
    }

    // The LATEST build drives status / stages / stats / completedAt.
    // The ROOT build drives moduleName + startedAt (the thread began with it).
    const root   = data.chain[0].build;
    const latest = data.chain[data.chain.length - 1].build;

    state.buildId = latest.id;
    state.status = latest.status;
    state.stages = latest.stages || {};
    state.kind = latest.kind || 'full';
    // For primes, fall back to the art_scene basename as module name since
    // they don't have a storyboard_name.
    let displayName = root.storyboard_name;
    if (!displayName && root.project_paths) {
      try {
        const pp = typeof root.project_paths === 'string'
          ? JSON.parse(root.project_paths)
          : root.project_paths;
        if (pp && pp.artScene) {
          const parts = String(pp.artScene).split(/[\\/]/);
          displayName = (parts[parts.length - 1] || pp.artScene).replace(/\.unity$/i, '');
        }
      } catch { /* */ }
    }
    if (!displayName) displayName = root.prompt ? truncate(root.prompt, 24) : '—';
    state.moduleName = displayName;
    state.startedAt = root.created_at || null;
    state.completedAt = latest.completed_at || null;
    state.durationMs = latest.duration ? latest.duration * 1000 : null;
    state.stats = {
      inputTokens:     latest.input_tokens     ?? 0,
      outputTokens:    latest.output_tokens    ?? 0,
      cacheReadTokens: latest.cache_read_tokens ?? 0,
      numTurns:        latest.num_turns         ?? 0,
    };
    return data.rootId;
  }

  /**
   * Append a new turn (correction) to the currently-displayed thread. Pulls
   * just the new build's logs/activity from /builds/:id and appends them
   * (dedup-safe). Does NOT clear any existing state.
   */
  async function continueThread(buildId) {
    const data = await fetchJson(`${API_BASE}/builds/${encodeURIComponent(buildId)}`);
    if (!data) return false;

    for (const log of (Array.isArray(data.logs) ? data.logs : [])) {
      appendEventDedupe(logRowToEvent(log));
    }
    for (const item of (Array.isArray(data.activity) ? data.activity : [])) {
      appendActivityDedupe(item);
    }

    // Update the live driver — but keep moduleName + startedAt anchored to root.
    state.buildId = data.id;
    state.status = data.status;
    state.stages = data.stages || {};
    state.kind = data.kind || 'continuation';
    state.completedAt = data.completed_at || null;
    state.durationMs = data.duration ? data.duration * 1000 : null;
    state.stats = {
      inputTokens:     data.input_tokens     ?? 0,
      outputTokens:    data.output_tokens    ?? 0,
      cacheReadTokens: data.cache_read_tokens ?? 0,
      numTurns:        data.num_turns         ?? 0,
    };
    state.chainLength = (state.chainLength || 1) + 1;
    return true;
  }

  // Back-compat alias for any future caller that wants single-build semantics.
  async function loadBuildSnapshot(buildId) {
    return (await loadThreadSnapshot(buildId)) !== null;
  }

  async function showLastBuildIdle() {
    const data = await fetchJson(`${API_BASE}/builds?limit=1`);
    if (data && Array.isArray(data.builds) && data.builds.length > 0) {
      // Use thread loader so the last build's whole correction chain
      // (if any) shows up in idle mode, not just the final turn.
      const root = await loadThreadSnapshot(data.builds[0].id);
      if (root !== null) {
        state.mode = 'idle';
        renderAll();
        return;
      }
    }
    // No builds at all
    resetThreadState();
    state.mode = 'empty';
    state.buildId = null;
    state.status = 'connecting';
    state.moduleName = 'No builds yet';
    state.stages = {};
    state.startedAt = null;
    state.completedAt = null;
    state.durationMs = null;
    state.stats = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, numTurns: 0 };
    renderAll();
  }

  async function pollQueue() {
    const data = await fetchJson(`${API_BASE}/queue`);
    if (!data) return;

    const activeId = data.activeBuildId;

    if (activeId && activeId !== state.buildId) {
      // Active build changed. Two possibilities:
      //   (a) Correction submitted on the build we're already showing →
      //       new build's parent chain shares our current threadRootId →
      //       APPEND (preserve activity/log timeline).
      //   (b) A completely separate build started →
      //       different (or unknown) root → RESET to that thread.
      // We resolve which via /api/builds/:id/thread so the rootId is
      // authoritative even if the new build is several hops deep.
      const threadData = await fetchJson(`${API_BASE}/builds/${encodeURIComponent(activeId)}/thread`);
      const newRoot = threadData && threadData.rootId;

      state.mode = 'active';
      state.completedAt = null;
      state.durationMs = null;

      if (newRoot && state.threadRootId && newRoot === state.threadRootId) {
        // Same thread — correction continuing the current session.
        await continueThread(activeId);
      } else {
        // Different thread (or first build we've seen) — full reset.
        await loadThreadSnapshot(activeId);
      }
      renderAll();
      openWs(activeId);
    } else if (!activeId && state.mode !== 'idle' && state.mode !== 'empty') {
      // Active build just finished → close WS, show last build idle
      closeWs();
      await showLastBuildIdle();
    } else if (!activeId && state.mode === 'loading') {
      // First poll, nothing active → load last build
      await showLastBuildIdle();
    }
  }

  // ─── Bootstrap ─────────────────────────────────────────────────────────────
  function init() {
    setScreen(0);
    renderAll();
    pollQueue();
    setInterval(pollQueue, QUEUE_POLL_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
