const DEFAULT_MOVIES = [
  {
    id: 1,
    title: "한글을 지켜라!",
    showtimes: [
      { time: "10:00", date: "화요일" },
      { time: "10:00", date: "수요일" },
      { time: "11:00", date: "화요일" },
      { time: "11:00", date: "수요일" },
    ],
  },
  {
    id: 2,
    title: "우리땅 산호초",
    showtimes: [
      { time: "13:30", date: "화요일" },
      { time: "14:30", date: "화요일" },
      { time: "13:30", date: "수요일" },
      { time: "14:30", date: "수요일" },
      { time: "16:00", date: "일요일" },
      { time: "17:00", date: "일요일" },
    ],
  },
  {
    id: 3,
    title: "코리아 익스프레스",
    showtimes: [
      { time: "16:00", date: "화요일" },
      { time: "17:00", date: "화요일" },
      { time: "16:00", date: "수요일" },
      { time: "17:00", date: "수요일" },
    ],
  },
  {
    id: 4,
    title: "꿈을 찾아서",
    showtimes: [
      { time: "10:00", date: "목요일" },
      { time: "11:00", date: "목요일" },
      { time: "10:00", date: "금요일" },
      { time: "11:00", date: "금요일" },
      { time: "13:30", date: "토요일" },
      { time: "14:30", date: "토요일" },
    ],
  },
  {
    id: 5,
    title: "코리아 랠리",
    showtimes: [
      { time: "13:30", date: "목요일" },
      { time: "14:30", date: "목요일" },
      { time: "13:30", date: "금요일" },
      { time: "14:30", date: "금요일" },
    ],
  },
  {
    id: 7,
    title: "도토리 훈장",
    showtimes: [
      { time: "16:00", date: "목요일" },
      { time: "17:00", date: "목요일" },
      { time: "16:00", date: "금요일" },
      { time: "17:00", date: "금요일" },
      { time: "10:00", date: "토요일" },
      { time: "11:00", date: "토요일" },
    ],
  },
  {
    id: 8,
    title: "둘기의 비행",
    showtimes: [
      { time: "16:00", date: "토요일" },
      { time: "17:00", date: "토요일" },
    ],
  },
  {
    id: 9,
    title: "2월 28일",
    showtimes: [
      { time: "10:00", date: "일요일" },
      { time: "11:00", date: "일요일" },
    ],
  },
  {
    id: 10,
    title: "프로젝트 K",
    showtimes: [
      { time: "13:30", date: "일요일" },
      { time: "14:30", date: "일요일" },
    ],
  },
];

const MovieStore = (() => {
  const STORAGE_KEY = "kiosk2_movies";
  const listeners = new Set();

  function read() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* ignore */
    }
    return structuredClone(DEFAULT_MOVIES);
  }

  function write(movies) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(movies));
    listeners.forEach((cb) => cb());
  }

  function getMovies() {
    return read();
  }

  function getMovieById(id) {
    return read().find((m) => m.id === id);
  }

  function saveMovies(movies) {
    write(movies);
  }

  function resetToDefault() {
    write(structuredClone(DEFAULT_MOVIES));
  }

  function addShowtime(movieId, showtime) {
    const movies = read();
    const movie = movies.find((m) => m.id === movieId);
    if (!movie) return false;
    const exists = movie.showtimes.some(
      (st) => st.date === showtime.date && st.time === showtime.time,
    );
    if (exists) return false;
    movie.showtimes.push({ ...showtime });
    movie.showtimes.sort(
      (a, b) =>
        WEEKDAYS.indexOf(a.date) - WEEKDAYS.indexOf(b.date) ||
        timeToMinutes(a.time) - timeToMinutes(b.time),
    );
    write(movies);
    return true;
  }

  function removeShowtime(movieId, index) {
    const movies = read();
    const movie = movies.find((m) => m.id === movieId);
    if (!movie || !movie.showtimes[index]) return false;
    movie.showtimes.splice(index, 1);
    write(movies);
    return true;
  }

  function updateShowtime(movieId, index, showtime) {
    const movies = read();
    const movie = movies.find((m) => m.id === movieId);
    if (!movie || !movie.showtimes[index]) return false;
    const duplicate = movie.showtimes.some(
      (st, i) =>
        i !== index && st.date === showtime.date && st.time === showtime.time,
    );
    if (duplicate) return false;
    movie.showtimes[index] = { ...showtime };
    write(movies);
    return true;
  }

  function subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  return {
    getMovies,
    getMovieById,
    saveMovies,
    resetToDefault,
    addShowtime,
    removeShowtime,
    updateShowtime,
    subscribe,
  };
})();
