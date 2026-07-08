const WEEKDAYS = [
  "일요일",
  "월요일",
  "화요일",
  "수요일",
  "목요일",
  "금요일",
  "토요일",
];

function getMovies() {
  return MovieStore.getMovies();
}

/** 오늘 요일 기준 상영 회차 목록 (시간순) */
function getTodaySessions() {
  const weekday = WEEKDAYS[new Date().getDay()];
  const sessions = [];

  getMovies().forEach((movie) => {
    movie.showtimes.forEach((st) => {
      if (st.date === weekday) {
        sessions.push({
          movieId: movie.id,
          movieTitle: movie.title,
          time: st.time,
          date: st.date,
          sessionKey: `${movie.id}_${st.date}_${st.time}`,
        });
      }
    });
  });

  sessions.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  return sessions.map((s, i) => ({ ...s, round: i + 1 }));
}

/** 특정 요일 상영 회차 */
function getSessionsByWeekday(weekday) {
  const sessions = [];
  getMovies().forEach((movie) => {
    movie.showtimes.forEach((st) => {
      if (st.date === weekday) {
        sessions.push({
          movieId: movie.id,
          movieTitle: movie.title,
          time: st.time,
          date: st.date,
          sessionKey: `${movie.id}_${st.date}_${st.time}`,
        });
      }
    });
  });
  sessions.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  return sessions;
}

function parseSessionKey(sessionKey) {
  const parts = sessionKey.split("_");
  const time = parts.pop();
  const date = parts.pop();
  const movieId = Number(parts.join("_"));
  const movie = MovieStore.getMovieById(movieId);
  return {
    movieId,
    movieTitle: movie?.title || "알 수 없음",
    date,
    time,
    sessionKey,
  };
}

function timeToMinutes(time) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function isPastShowtime(time) {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= timeToMinutes(time);
}

function formatDateKorean(d = new Date()) {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const weekday = WEEKDAYS[d.getDay()];
  return `${y}년 ${m}월 ${day}일 ${weekday}`;
}

function formatDateISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatClock(d = new Date()) {
  return d.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getMovieById(id) {
  return MovieStore.getMovieById(id);
}

/** 좌석 배치: A(12석, 1~4 휠체어) + B~F(각 16석) = 92석 */
const SEAT_LAYOUT = {
  A: { count: 12, wheelchair: [1, 2, 3, 4], aislesAfter: [5, 9] },
  B: { count: 16, wheelchair: [], aislesAfter: [5, 9, 13] },
  C: { count: 16, wheelchair: [], aislesAfter: [5, 9, 13] },
  D: { count: 16, wheelchair: [], aislesAfter: [5, 9, 13] },
  E: { count: 16, wheelchair: [], aislesAfter: [5, 9, 13] },
  F: { count: 16, wheelchair: [], aislesAfter: [5, 9, 13] },
};

const SEAT_ROWS = Object.keys(SEAT_LAYOUT);
const TOTAL_SEATS = SEAT_ROWS.reduce(
  (sum, row) => sum + SEAT_LAYOUT[row].count,
  0,
);

function getAllSeatIds() {
  const ids = [];
  SEAT_ROWS.forEach((row) => {
    for (let n = 1; n <= SEAT_LAYOUT[row].count; n++) {
      ids.push(`${row}-${n}`);
    }
  });
  return ids;
}

function formatSeatSummary(seats) {
  if (!seats.length) return "";
  const sorted = [...seats].sort((a, b) => {
    const [ra, na] = a.split("-");
    const [rb, nb] = b.split("-");
    if (ra !== rb) return ra.localeCompare(rb);
    return Number(na) - Number(nb);
  });
  if (sorted.length === 1) {
    return `${sorted[0]} 좌석`;
  }
  return `${sorted[0]} 외 ${sorted.length - 1} 좌석`;
}
