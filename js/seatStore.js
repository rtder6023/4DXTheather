/**
 * 같은 origin(브라우저) 내 좌석 예약/홀드 관리
 * - localStorage: 확정 예약 + 탭별 임시 홀드 + 방문 통계 로그
 * - BroadcastChannel: 탭 간 실시간 동기화 (자기 탭 메시지는 무시)
 */
const SeatStore = (() => {
  const STORAGE_KEY = "kiosk2_seat_store";
  const CHANNEL_NAME = "kiosk2_seat_sync";
  const TAB_ID_KEY = "kiosk2_tab_id";
  const HOLD_TTL_MS = 2 * 60 * 1000;

  const tabId = (() => {
    let id = sessionStorage.getItem(TAB_ID_KEY);
    if (!id) {
      id = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      sessionStorage.setItem(TAB_ID_KEY, id);
    }
    return id;
  })();

  let channel = null;
  const listeners = new Set();

  function emptyStore() {
    return { reservations: {}, holds: {}, logs: [], banned: [] };
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const data = JSON.parse(raw);
      return {
        reservations: data.reservations || {},
        holds: data.holds || {},
        logs: data.logs || [],
        banned: data.banned || [],
      };
    } catch {
      return emptyStore();
    }
  }

  function writeStore(data, broadcast = true) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (broadcast && channel) {
      channel.postMessage({ type: "sync", tabId });
    }
  }

  function purgeExpiredHolds(store) {
    const now = Date.now();
    Object.keys(store.holds).forEach((sessionKey) => {
      const sessionHolds = store.holds[sessionKey];
      Object.keys(sessionHolds).forEach((holdTabId) => {
        if (sessionHolds[holdTabId].expiresAt <= now) {
          delete sessionHolds[holdTabId];
        }
      });
      if (Object.keys(sessionHolds).length === 0) {
        delete store.holds[sessionKey];
      }
    });
    return store;
  }

  function getReservedSeats(sessionKey) {
    const store = purgeExpiredHolds(readStore());
    return new Set(store.reservations[sessionKey] || []);
  }

  function getHeldSeatsByOthers(sessionKey) {
    const store = purgeExpiredHolds(readStore());
    const held = new Set();
    const sessionHolds = store.holds[sessionKey] || {};
    Object.entries(sessionHolds).forEach(([holdTabId, hold]) => {
      if (holdTabId !== tabId) {
        hold.seats.forEach((s) => held.add(s));
      }
    });
    return held;
  }

  function getMyHold(sessionKey) {
    const store = purgeExpiredHolds(readStore());
    return store.holds[sessionKey]?.[tabId]?.seats || [];
  }

  function setMyHold(sessionKey, seats, broadcast = true) {
    const store = purgeExpiredHolds(readStore());
    if (!store.holds[sessionKey]) store.holds[sessionKey] = {};

    if (seats.length === 0) {
      delete store.holds[sessionKey][tabId];
      if (Object.keys(store.holds[sessionKey]).length === 0) {
        delete store.holds[sessionKey];
      }
    } else {
      store.holds[sessionKey][tabId] = {
        seats: [...seats],
        expiresAt: Date.now() + HOLD_TTL_MS,
      };
    }
    writeStore(store, broadcast);
  }

  function refreshMyHold(sessionKey) {
    const store = purgeExpiredHolds(readStore());
    const hold = store.holds[sessionKey]?.[tabId];
    if (!hold || hold.seats.length === 0) return;
    hold.expiresAt = Date.now() + HOLD_TTL_MS;
    writeStore(store, false);
  }

  function getBannedSeats() {
    const store = purgeExpiredHolds(readStore());
    return new Set(store.banned || []);
  }

  function getAllBannedSeats() {
    return [...getBannedSeats()].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
  }

  function banSeat(seatId) {
    const store = purgeExpiredHolds(readStore());
    if (!store.banned) store.banned = [];
    if (!store.banned.includes(seatId)) {
      store.banned.push(seatId);
      store.banned.sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      );
      writeStore(store);
    }
    return { ok: true };
  }

  function unbanSeat(seatId) {
    const store = purgeExpiredHolds(readStore());
    if (!store.banned) return { ok: false, reason: "not_found" };
    const idx = store.banned.indexOf(seatId);
    if (idx < 0) return { ok: false, reason: "not_found" };
    store.banned.splice(idx, 1);
    writeStore(store);
    return { ok: true };
  }

  function toggleBanSeat(seatId) {
    const banned = getBannedSeats();
    return banned.has(seatId) ? unbanSeat(seatId) : banSeat(seatId);
  }

  function clearAllBans() {
    const store = purgeExpiredHolds(readStore());
    store.banned = [];
    writeStore(store);
    return { ok: true };
  }

  function canSelectSeat(sessionKey, seatId, mySelected) {
    const banned = getBannedSeats();
    if (banned.has(seatId)) return { ok: false, reason: "banned" };

    const reserved = getReservedSeats(sessionKey);
    if (reserved.has(seatId)) return { ok: false, reason: "reserved" };

    const heldByOthers = getHeldSeatsByOthers(sessionKey);
    if (heldByOthers.has(seatId) && !mySelected.includes(seatId)) {
      return { ok: false, reason: "held" };
    }
    return { ok: true };
  }

  function addReservationLog(store, sessionKey, seats, meta = {}) {
    if (!store.logs) store.logs = [];
    store.logs.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sessionKey,
      movieId: meta.movieId,
      movieTitle: meta.movieTitle,
      weekday: meta.weekday,
      time: meta.time,
      visitDate: meta.visitDate || formatDateISO(),
      seats: [...seats],
      count: seats.length,
      reservedAt: new Date().toISOString(),
      cancelled: false,
      cancelledAt: null,
    });
  }

  function confirmReservation(sessionKey, seats, meta = {}) {
    const store = purgeExpiredHolds(readStore());
    const reserved = new Set(store.reservations[sessionKey] || []);

    for (const seat of seats) {
      if (getBannedSeats().has(seat)) {
        return { ok: false, reason: "banned", seat };
      }
      if (reserved.has(seat)) {
        return { ok: false, reason: "already_reserved", seat };
      }
      const heldByOthers = getHeldSeatsByOthers(sessionKey);
      if (heldByOthers.has(seat)) {
        return { ok: false, reason: "held_by_other", seat };
      }
    }

    store.reservations[sessionKey] = [
      ...(store.reservations[sessionKey] || []),
      ...seats,
    ];

    addReservationLog(store, sessionKey, seats, meta);

    if (store.holds[sessionKey]?.[tabId]) {
      delete store.holds[sessionKey][tabId];
    }
    writeStore(store);
    return { ok: true };
  }

  function releaseMyHold(sessionKey) {
    setMyHold(sessionKey, []);
  }

  function getSessionStats(sessionKey) {
    const reserved = getReservedSeats(sessionKey);
    const banned = getBannedSeats();
    const bannedOnly = [...banned].filter((s) => !reserved.has(s)).length;
    const used = reserved.size;
    return {
      total: TOTAL_SEATS,
      used,
      banned: bannedOnly,
      available: TOTAL_SEATS - used - bannedOnly,
    };
  }

  function getAllReservations() {
    const store = purgeExpiredHolds(readStore());
    return Object.entries(store.reservations)
      .filter(([, seats]) => seats.length > 0)
      .map(([sessionKey, seats]) => {
        const info = parseSessionKey(sessionKey);
        return {
          sessionKey,
          ...info,
          seats: [...seats].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
          count: seats.length,
        };
      })
      .sort((a, b) => {
        const dayDiff = WEEKDAYS.indexOf(a.date) - WEEKDAYS.indexOf(b.date);
        if (dayDiff !== 0) return dayDiff;
        return timeToMinutes(a.time) - timeToMinutes(b.time);
      });
  }

  function cancelSeat(sessionKey, seatId) {
    const store = purgeExpiredHolds(readStore());
    const seats = store.reservations[sessionKey];
    if (!seats || !seats.includes(seatId)) {
      return { ok: false, reason: "not_found" };
    }

    store.reservations[sessionKey] = seats.filter((s) => s !== seatId);
    if (store.reservations[sessionKey].length === 0) {
      delete store.reservations[sessionKey];
    }

    const activeLog = [...(store.logs || [])]
      .reverse()
      .find(
        (log) =>
          log.sessionKey === sessionKey &&
          !log.cancelled &&
          log.seats.includes(seatId),
      );
    if (activeLog) {
      activeLog.seats = activeLog.seats.filter((s) => s !== seatId);
      activeLog.count = activeLog.seats.length;
      if (activeLog.seats.length === 0) {
        activeLog.cancelled = true;
        activeLog.cancelledAt = new Date().toISOString();
      }
    }

    writeStore(store);
    return { ok: true };
  }

  function cancelSession(sessionKey) {
    const store = purgeExpiredHolds(readStore());
    const seats = store.reservations[sessionKey];
    if (!seats || seats.length === 0) {
      return { ok: false, reason: "not_found" };
    }

    delete store.reservations[sessionKey];

    (store.logs || []).forEach((log) => {
      if (log.sessionKey === sessionKey && !log.cancelled) {
        log.cancelled = true;
        log.cancelledAt = new Date().toISOString();
        log.seats = [];
        log.count = 0;
      }
    });

    writeStore(store);
    return { ok: true, count: seats.length };
  }

  function getVisitorStats(filterDate = null) {
    const store = purgeExpiredHolds(readStore());
    const logs = (store.logs || []).filter((log) => !log.cancelled);

    const filtered = filterDate
      ? logs.filter((log) => log.visitDate === filterDate)
      : logs;

    const byDate = {};
    const byMovie = {};
    const bySession = {};

    filtered.forEach((log) => {
      byDate[log.visitDate] = (byDate[log.visitDate] || 0) + log.count;
      byMovie[log.movieTitle] = (byMovie[log.movieTitle] || 0) + log.count;
      const sessionLabel = `${log.movieTitle} (${log.weekday} ${log.time})`;
      bySession[sessionLabel] = (bySession[sessionLabel] || 0) + log.count;
    });

    const totalVisitors = filtered.reduce((sum, log) => sum + log.count, 0);
    const totalReservations = filtered.length;

    return {
      totalVisitors,
      totalReservations,
      byDate: Object.entries(byDate).sort((a, b) => b[0].localeCompare(a[0])),
      byMovie: Object.entries(byMovie).sort((a, b) => b[1] - a[1]),
      bySession: Object.entries(bySession).sort((a, b) => b[1] - a[1]),
      recentLogs: [...filtered]
        .sort((a, b) => b.reservedAt.localeCompare(a.reservedAt))
        .slice(0, 50),
    };
  }

  function subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function notify(fromTabId) {
    listeners.forEach((cb) => cb(fromTabId));
  }

  function init() {
    writeStore(purgeExpiredHolds(readStore()), false);

    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (e) => {
        if (e.data?.tabId === tabId) return;
        notify(e.data?.tabId);
      };
    }

    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) notify(null);
    });

    window.addEventListener("beforeunload", () => {
      const store = purgeExpiredHolds(readStore());
      Object.keys(store.holds).forEach((sessionKey) => {
        if (store.holds[sessionKey]?.[tabId]) {
          delete store.holds[sessionKey][tabId];
          if (Object.keys(store.holds[sessionKey]).length === 0) {
            delete store.holds[sessionKey];
          }
        }
      });
      writeStore(store, false);
    });
  }

  return {
    tabId,
    init,
    subscribe,
    getBannedSeats,
    getAllBannedSeats,
    banSeat,
    unbanSeat,
    toggleBanSeat,
    clearAllBans,
    getReservedSeats,
    getHeldSeatsByOthers,
    getMyHold,
    setMyHold,
    refreshMyHold,
    canSelectSeat,
    confirmReservation,
    releaseMyHold,
    getSessionStats,
    getAllReservations,
    cancelSeat,
    cancelSession,
    getVisitorStats,
    purgeExpiredHolds: () => writeStore(purgeExpiredHolds(readStore()), false),
  };
})();
