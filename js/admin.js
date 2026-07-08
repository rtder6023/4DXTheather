const TITLES = {
  schedule: "스케줄 관리",
  stats: "방문인원 통계",
  reservations: "예약 취소",
  seatList: "좌석 금지",
};

let toastTimer = null;
let statsFilterDate = null;

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2500);
}

function switchTab(tab) {
  document.querySelectorAll(".admin-nav__item").forEach((el) => {
    el.classList.toggle("admin-nav__item--active", el.dataset.tab === tab);
  });
  document.querySelectorAll(".admin-panel").forEach((el) => {
    el.classList.toggle("admin-panel--active", el.dataset.panel === tab);
  });
  document.getElementById("pageTitle").textContent = TITLES[tab];

  if (tab === "schedule") renderSchedule();
  if (tab === "stats") renderStats();
  if (tab === "reservations") renderReservations();
  if (tab === "seatList") renderSeatList();
}

function renderSchedule() {
  const list = document.getElementById("scheduleList");
  const movies = MovieStore.getMovies();

  list.innerHTML = movies
    .map(
      (movie) => `
    <article class="movie-card" data-movie-id="${movie.id}">
      <div class="movie-card__header">
        <span class="movie-card__title">${movie.title}</span>
        <span class="movie-card__count">${movie.showtimes.length}회 상영</span>
      </div>
      <table class="showtime-table">
        <thead>
          <tr>
            <th>요일</th>
            <th>시간</th>
            <th style="width:140px">관리</th>
          </tr>
        </thead>
        <tbody>
          ${movie.showtimes
            .map(
              (st, idx) => `
            <tr data-index="${idx}">
              <td>
                <select class="st-date" data-movie-id="${movie.id}" data-index="${idx}">
                  ${WEEKDAYS.map(
                    (d) =>
                      `<option value="${d}"${d === st.date ? " selected" : ""}>${d}</option>`,
                  ).join("")}
                </select>
              </td>
              <td>
                <input type="time" class="st-time" data-movie-id="${movie.id}" data-index="${idx}" value="${st.time}">
              </td>
              <td>
                <button class="btn btn--danger btn--sm btn-remove-st" data-movie-id="${movie.id}" data-index="${idx}">삭제</button>
              </td>
            </tr>
          `,
            )
            .join("")}
        </tbody>
      </table>
      <div class="add-showtime">
        <select class="add-st-date" data-movie-id="${movie.id}">
          ${WEEKDAYS.map((d) => `<option value="${d}">${d}</option>`).join("")}
        </select>
        <input type="time" class="add-st-time" step="1800" data-movie-id="${movie.id}"
         value="10:00">
        <button class="btn btn--primary btn--sm btn-add-st" data-movie-id="${movie.id}">상영 추가</button>
      </div>
    </article>
  `,
    )
    .join("");

  list.querySelectorAll(".st-date, .st-time").forEach((el) => {
    el.addEventListener("change", () => {
      const movieId = Number(el.dataset.movieId);
      const index = Number(el.dataset.index);
      const row = el.closest("tr");
      const date = row.querySelector(".st-date").value;
      const time = row.querySelector(".st-time").value;
      const ok = MovieStore.updateShowtime(movieId, index, { date, time });
      if (!ok) {
        showToast("동일한 요일·시간이 이미 있습니다.");
        renderSchedule();
      } else {
        showToast("스케줄이 수정되었습니다.");
      }
    });
  });

  list.querySelectorAll(".btn-remove-st").forEach((btn) => {
    btn.addEventListener("click", () => {
      const movieId = Number(btn.dataset.movieId);
      const index = Number(btn.dataset.index);
      if (confirm("이 상영 스케줄을 삭제하시겠습니까?")) {
        MovieStore.removeShowtime(movieId, index);
        showToast("스케줄이 삭제되었습니다.");
        renderSchedule();
      }
    });
  });

  list.querySelectorAll(".btn-add-st").forEach((btn) => {
    btn.addEventListener("click", () => {
      const movieId = Number(btn.dataset.movieId);
      const card = btn.closest(".movie-card");
      const date = card.querySelector(".add-st-date").value;
      const time = card.querySelector(".add-st-time").value;
      const ok = MovieStore.addShowtime(movieId, { date, time });
      if (!ok) {
        showToast("동일한 요일·시간이 이미 있습니다.");
      } else {
        showToast("상영 스케줄이 추가되었습니다.");
        renderSchedule();
      }
    });
  });
}

function renderTable(containerId, rows, emptyMsg) {
  const el = document.getElementById(containerId);
  if (!rows.length) {
    el.innerHTML = `<p class="empty-msg">${emptyMsg}</p>`;
    return;
  }
  el.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>${containerId === "statsByDate" ? "날짜" : containerId === "statsByMovie" ? "영화" : "항목"}</th>
          <th>방문인원</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(([label, count]) => `<tr><td>${label}</td><td><strong>${count}명</strong></td></tr>`).join("")}
      </tbody>
    </table>
  `;
}

function renderStats() {
  const stats = SeatStore.getVisitorStats(statsFilterDate);

  document.getElementById("statCards").innerHTML = `
    <div class="stat-card">
      <div class="stat-card__label">${statsFilterDate ? statsFilterDate + " 방문인원" : "총 방문인원"}</div>
      <div class="stat-card__value">${stats.totalVisitors}</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__label">예약 건수</div>
      <div class="stat-card__value">${stats.totalReservations}</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__label">현재 예약 좌석</div>
      <div class="stat-card__value">${SeatStore.getAllReservations().reduce((s, r) => s + r.count, 0)}</div>
    </div>
  `;

  renderTable("statsByDate", stats.byDate, "통계 데이터가 없습니다.");
  renderTable("statsByMovie", stats.byMovie, "통계 데이터가 없습니다.");

  const logsEl = document.getElementById("recentLogs");
  if (!stats.recentLogs.length) {
    logsEl.innerHTML = `<p class="empty-msg">예약 내역이 없습니다.</p>`;
    return;
  }

  logsEl.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>예약일시</th>
          <th>영화</th>
          <th>회차</th>
          <th>좌석</th>
          <th>인원</th>
        </tr>
      </thead>
      <tbody>
        ${stats.recentLogs
          .map(
            (log) => `
          <tr>
            <td>${new Date(log.reservedAt).toLocaleString("ko-KR")}</td>
            <td>${log.movieTitle}</td>
            <td>${log.weekday} ${log.time}</td>
            <td>${log.seats.join(", ")}</td>
            <td><strong>${log.count}명</strong></td>
          </tr>
        `,
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function renderSeatList() {
  const banned = SeatStore.getBannedSeats();
  const allReserved = new Set();
  SeatStore.getAllReservations().forEach((r) => {
    r.seats.forEach((s) => allReserved.add(s));
  });

  const map = document.getElementById("adminSeatMap");
  map.innerHTML = SEAT_ROWS.map((row) => {
    const layout = SEAT_LAYOUT[row];
    let seatsHtml = "";

    for (let n = 1; n <= layout.count; n++) {
      if (layout.aislesAfter.includes(n)) {
        seatsHtml += '<div class="admin-seat-aisle"></div>';
      }

      const id = `${row}-${n}`;
      const isWheelchair = layout.wheelchair.includes(n);
      let cls = "admin-seat-btn";

      if (banned.has(id)) {
        cls += " admin-seat-btn--banned";
      } else if (allReserved.has(id)) {
        cls += " admin-seat-btn--reserved";
      }

      if (isWheelchair) cls += " admin-seat-btn--wheelchair";

      seatsHtml += `<button class="${cls}" data-seat="${id}" aria-label="${id}">${isWheelchair ? `♿ ${id}` : id}</button>`;
    }

    return `
      <div class="admin-seat-row">
        <span class="admin-seat-row__label">${row}</span>
        <div class="admin-seat-row__seats">${seatsHtml}</div>
      </div>
    `;
  }).join("");

  map.querySelectorAll(".admin-seat-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const seatId = btn.dataset.seat;
      const wasBanned = SeatStore.getBannedSeats().has(seatId);
      SeatStore.toggleBanSeat(seatId);
      showToast(wasBanned ? `${seatId} 금지 해제` : `${seatId} 좌석 금지`);
      renderSeatList();
    });
  });

  const bannedList = SeatStore.getAllBannedSeats();
  document.getElementById("banCount").textContent = bannedList.length;

  const listEl = document.getElementById("bannedList");
  const emptyEl = document.getElementById("bannedEmpty");

  if (!bannedList.length) {
    listEl.innerHTML = "";
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  listEl.innerHTML = bannedList
    .map(
      (seat) => `
    <span class="seat-tag seat-tag--banned">
      ${seat}
      <button class="seat-tag__cancel btn-unban" data-seat="${seat}" aria-label="${seat} 금지 해제">✕</button>
    </span>
  `,
    )
    .join("");

  listEl.querySelectorAll(".btn-unban").forEach((btn) => {
    btn.addEventListener("click", () => {
      SeatStore.unbanSeat(btn.dataset.seat);
      showToast(`${btn.dataset.seat} 금지 해제`);
      renderSeatList();
    });
  });
}

function renderReservations() {
  const list = document.getElementById("reservationList");
  const empty = document.getElementById("reservationEmpty");
  const reservations = SeatStore.getAllReservations();

  if (!reservations.length) {
    list.innerHTML = "";
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  list.innerHTML = reservations
    .map(
      (r) => `
    <article class="reservation-card" data-session-key="${r.sessionKey}">
      <div class="reservation-card__header">
        <div>
          <div class="reservation-card__title">${r.movieTitle}</div>
          <div class="reservation-card__meta">${r.date} ${r.time}</div>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <span class="reservation-card__count">${r.count}석 예약</span>
          <button class="btn btn--danger btn--sm btn-cancel-all" data-session-key="${r.sessionKey}">전체 취소</button>
        </div>
      </div>
      <div class="seat-tags">
        ${r.seats
          .map(
            (seat) => `
          <span class="seat-tag">
            ${seat}
            <button class="seat-tag__cancel btn-cancel-seat" data-session-key="${r.sessionKey}" data-seat="${seat}" aria-label="${seat} 취소">✕</button>
          </span>
        `,
          )
          .join("")}
      </div>
    </article>
  `,
    )
    .join("");

  list.querySelectorAll(".btn-cancel-seat").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sessionKey = btn.dataset.sessionKey;
      const seat = btn.dataset.seat;
      if (confirm(`${seat} 좌석 예약을 취소하시겠습니까?`)) {
        const result = SeatStore.cancelSeat(sessionKey, seat);
        if (result.ok) {
          showToast(`${seat} 좌석이 취소되었습니다.`);
          renderReservations();
        } else {
          showToast("취소에 실패했습니다.");
        }
      }
    });
  });

  list.querySelectorAll(".btn-cancel-all").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sessionKey = btn.dataset.sessionKey;
      const info = parseSessionKey(sessionKey);
      if (
        confirm(
          `${info.movieTitle} (${info.date} ${info.time}) 회차의 모든 예약을 취소하시겠습니까?`,
        )
      ) {
        const result = SeatStore.cancelSession(sessionKey);
        if (result.ok) {
          showToast(`${result.count}석이 모두 취소되었습니다.`);
          renderReservations();
        } else {
          showToast("취소에 실패했습니다.");
        }
      }
    });
  });
}

document.querySelectorAll(".admin-nav__item").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("btnResetMovies").addEventListener("click", () => {
  if (confirm("스케줄을 기본값으로 복원하시겠습니까?")) {
    MovieStore.resetToDefault();
    showToast("기본 스케줄로 복원되었습니다.");
    renderSchedule();
  }
});

document.getElementById("statsDateFilter").addEventListener("change", (e) => {
  statsFilterDate = e.target.value || null;
  renderStats();
});

document.getElementById("btnStatsAll").addEventListener("click", () => {
  statsFilterDate = null;
  document.getElementById("statsDateFilter").value = "";
  renderStats();
});

document
  .getElementById("btnRefreshReservations")
  .addEventListener("click", () => {
    renderReservations();
    showToast("새로고침되었습니다.");
  });

SeatStore.init();
SeatStore.subscribe(() => {
  const activePanel = document.querySelector(".admin-panel--active");
  if (!activePanel) return;
  if (activePanel.dataset.panel === "stats") renderStats();
  if (activePanel.dataset.panel === "reservations") renderReservations();
  if (activePanel.dataset.panel === "seatList") renderSeatList();
});

document.getElementById("btnClearBans").addEventListener("click", () => {
  if (confirm("금지된 모든 좌석을 해제하시겠습니까?")) {
    SeatStore.clearAllBans();
    showToast("모든 좌석 금지가 해제되었습니다.");
    renderSeatList();
  }
});

document.getElementById("adminDate").textContent = formatDateKorean();
document.getElementById("statsDateFilter").value = formatDateISO();

renderSchedule();
