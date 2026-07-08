const state = {
  screen: "home",
  session: null,
  selectedSeats: [],
};

let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2500);
}

function updateDateTime() {
  const dateStr = formatDateKorean();
  const timeStr = formatClock();
  document.querySelectorAll("[data-date], #homeDate").forEach((el) => {
    el.textContent = dateStr;
  });
  document.querySelectorAll("[data-time], #homeTime").forEach((el) => {
    el.textContent = timeStr;
  });
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => {
    s.classList.toggle("screen--active", s.dataset.screen === name);
  });
  state.screen = name;
}

function renderSchedule() {
  const grid = document.getElementById("scheduleGrid");
  const empty = document.getElementById("scheduleEmpty");
  const sessions = getTodaySessions();

  if (sessions.length === 0) {
    grid.innerHTML = "";
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  grid.innerHTML = sessions
    .map((session) => {
      const past = isPastShowtime(session.time);
      return `
        <div class="schedule-item">
          <button
            class="schedule-item__btn${past ? " schedule-item__btn--disabled" : ""}"
            data-session-key="${session.sessionKey}"
            ${past ? "disabled" : ""}
          >
            ${session.round}회
          </button>
          <span class="schedule-item__time${past ? " schedule-item__time--disabled" : ""}">${session.time}</span>
          <span class="schedule-item__movie">${session.movieTitle}</span>
        </div>
      `;
    })
    .join("");

  grid.querySelectorAll(".schedule-item__btn:not(:disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sessionKey;
      const session = sessions.find((s) => s.sessionKey === key);
      if (session) selectSession(session);
    });
  });
}

function selectSession(session) {
  state.session = session;
  state.selectedSeats = [...SeatStore.getMyHold(session.sessionKey)];
  navigateTo("seat");
}

function syncSelectedFromStore() {
  if (!state.session) return;
  state.selectedSeats = [...SeatStore.getMyHold(state.session.sessionKey)];
}

function updateSeatStats() {
  if (!state.session) return;
  const stats = SeatStore.getSessionStats(state.session.sessionKey);
  console.log("log: ", stats);
  console.log("log2: ", state);
  document.getElementById("statTotal").textContent = stats.total;
  document.getElementById("statUsed").textContent = stats.used;
  document.getElementById("statAvail").textContent = stats.available;
}

function renderSessionInfo() {
  const el = document.getElementById("sessionInfo");
  if (!state.session) return;
  el.innerHTML = `
    <strong>${state.session.movieTitle}</strong>
    ${state.session.round}회 · ${state.session.time}<br>
    ${formatDateKorean()}
  `;
}

function renderSeatMap() {
  if (!state.session) return;

  const sessionKey = state.session.sessionKey;
  const reserved = SeatStore.getReservedSeats(sessionKey);
  const banned = SeatStore.getBannedSeats();
  const heldByOthers = SeatStore.getHeldSeatsByOthers(sessionKey);
  const selected = new Set(state.selectedSeats);

  const map = document.getElementById("seatMap");
  map.innerHTML = SEAT_ROWS.map((row) => {
    const layout = SEAT_LAYOUT[row];
    let seatsHtml = "";

    for (let n = 1; n <= layout.count; n++) {
      if (layout.aislesAfter.includes(n)) {
        seatsHtml += '<div class="seat-row__aisle"></div>';
      }

      // if (layout.wheelchair.includes(n)) {
      //   seatsHtml += "<div></div>";
      // }

      const id = `${row}-${n}`;
      const isWheelchair = layout.wheelchair.includes(n);
      let cls = "seat-btn";
      let disabled = false;

      if (banned.has(id)) {
        cls += " seat-btn--unavailable";
        disabled = true;
      } else if (reserved.has(id)) {
        cls += " seat-btn--reserved";
        disabled = true;
      } else if (heldByOthers.has(id) && !selected.has(id)) {
        cls += " seat-btn--held";
        disabled = true;
      } else if (selected.has(id)) {
        cls += " seat-btn--selected";
      }

      if (isWheelchair) cls += " seat-btn--wheelchair";

      seatsHtml += `<button class="${cls}" style="${isWheelchair ? "width: 80px; margin-bottom: 28px" : "width: 70px; margin-bottom: 28px"}" data-seat="${id}" ${disabled ? "disabled" : ""} aria-label="${id}">${isWheelchair ? `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-accessibility-icon lucide-accessibility"><circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/></svg> ${id}` : id}</button>`;
    }

    return `
      <div class="seat-row">
        <span class="seat-row__label">${row}</span>
        <div class="seat-row__seats">${seatsHtml}</div>
      </div>
    `;
  }).join("");

  map.querySelectorAll(".seat-btn:not([disabled])").forEach((btn) => {
    btn.addEventListener("click", () => toggleSeat(btn.dataset.seat));
  });

  document.getElementById("btnPrint").disabled =
    state.selectedSeats.length === 0;
  updateSeatStats();
}

function toggleSeat(seatId) {
  const sessionKey = state.session.sessionKey;
  const idx = state.selectedSeats.indexOf(seatId);

  if (idx >= 0) {
    state.selectedSeats.splice(idx, 1);
  } else {
    const check = SeatStore.canSelectSeat(
      sessionKey,
      seatId,
      state.selectedSeats,
    );
    if (!check.ok) {
      if (check.reason === "reserved") {
        showToast("이미 예약된 좌석입니다.");
      } else if (check.reason === "banned") {
        showToast("선택할 수 없는 좌석입니다.");
      } else if (check.reason === "held") {
        showToast("다른 창에서 선택 중인 좌석입니다.");
      }
      renderSeatMap();
      return;
    }
    state.selectedSeats.push(seatId);
    state.selectedSeats.sort((a, b) => {
      const [ra, na] = a.split("-");
      const [rb, nb] = b.split("-");
      if (ra !== rb) return ra.localeCompare(rb);
      return Number(na) - Number(nb);
    });
  }

  SeatStore.setMyHold(sessionKey, state.selectedSeats);
  renderSeatMap();
}

function openConfirmModal() {
  if (state.selectedSeats.length === 0) return;
  document.getElementById("modalTitle").textContent = formatSeatSummary(
    state.selectedSeats,
  );
  document.getElementById("confirmModal").hidden = false;
}

function closeConfirmModal() {
  document.getElementById("confirmModal").hidden = true;
}

function confirmReservation() {
  const sessionKey = state.session.sessionKey;
  const result = SeatStore.confirmReservation(sessionKey, state.selectedSeats, {
    movieId: state.session.movieId,
    movieTitle: state.session.movieTitle,
    weekday: state.session.date,
    time: state.session.time,
    visitDate: formatDateISO(),
  });

  if (!result.ok) {
    closeConfirmModal();
    if (
      result.reason === "already_reserved" ||
      result.reason === "held_by_other" ||
      result.reason === "banned"
    ) {
      showToast(
        result.reason === "banned"
          ? `${result.seat} 좌석은 선택할 수 없습니다.`
          : `${result.seat} 좌석은 이미 예약되었습니다. 다시 선택해 주세요.`,
      );
      state.selectedSeats = state.selectedSeats.filter(
        (s) => s !== result.seat,
      );
      SeatStore.setMyHold(sessionKey, state.selectedSeats);
      renderSeatMap();
    }
    return;
  }

  closeConfirmModal();

  const movie = getMovieById(state.session.movieId);
  document.getElementById("completeDesc").innerHTML = `
    <strong>${movie.title}</strong><br>
    ${state.session.round}회 · ${state.session.time}<br>
    ${formatSeatSummary(state.selectedSeats)}<br>
    ${state.selectedSeats.join(", ")}
  `;

  state.selectedSeats = [];
  navigateTo("complete");
}

function onSeatStoreSync(fromTabId) {
  if (state.screen !== "seat" || !state.session) return;
  if (fromTabId === SeatStore.tabId) return;

  const sessionKey = state.session.sessionKey;
  const myHold = SeatStore.getMyHold(sessionKey);
  const reserved = SeatStore.getReservedSeats(sessionKey);
  const banned = SeatStore.getBannedSeats();
  const heldByOthers = SeatStore.getHeldSeatsByOthers(sessionKey);

  const removed = state.selectedSeats.filter(
    (s) => reserved.has(s) || heldByOthers.has(s) || banned.has(s),
  );
  if (removed.length > 0) {
    showToast("좌석 상태가 변경되었습니다.");
  }

  state.selectedSeats = myHold.filter(
    (s) => !reserved.has(s) && !banned.has(s),
  );
  renderSeatMap();
}

function navigateTo(name) {
  if (name === "schedule") {
    if (state.session) {
      SeatStore.releaseMyHold(state.session.sessionKey);
    }
    state.session = null;
    state.selectedSeats = [];
    renderSchedule();
  }

  if (name === "seat") {
    syncSelectedFromStore();
    renderSessionInfo();
    renderSeatMap();
  }

  if (name === "home") {
    if (state.session) {
      SeatStore.releaseMyHold(state.session.sessionKey);
    }
    state.session = null;
    state.selectedSeats = [];
    closeConfirmModal();
  }

  showScreen(name);
}

document.querySelectorAll("[data-go]").forEach((el) => {
  el.addEventListener("click", () => navigateTo(el.dataset.go));
});

document.getElementById("btnPrint").addEventListener("click", openConfirmModal);
document
  .getElementById("modalClose")
  .addEventListener("click", closeConfirmModal);
document
  .getElementById("modalCancel")
  .addEventListener("click", closeConfirmModal);
document
  .getElementById("modalConfirm")
  .addEventListener("click", confirmReservation);

SeatStore.init();
SeatStore.subscribe(onSeatStoreSync);

updateDateTime();
setInterval(updateDateTime, 10000);
setInterval(() => {
  SeatStore.purgeExpiredHolds();
  if (state.screen === "seat" && state.session) {
    SeatStore.refreshMyHold(state.session.sessionKey);
  }
  if (state.screen === "schedule") renderSchedule();
}, 30000);
