const STORAGE_KEY = "mundial-2026-quiniela-current";
const LEGACY_STORAGE_KEYS = [
  "mundial-2026-quiniela-v3",
  "mundial-2026-quiniela-v2",
  "mundial-2026-quiniela-v1",
];
const PREDICTION_VERSION = "2026-06-12-richy-interleaved";
const MATCH_ORDER_VERSION = "interleaved-left-right-v1";
const RESULT_VERSION = "manual-results-v2";
let currentPersonId = null;

const emptyState = () => ({
  results: {},
  predictions: structuredClone(PRELOADED_PREDICTIONS),
  predictionVersion: PREDICTION_VERSION,
  matchOrderVersion: MATCH_ORDER_VERSION,
  resultVersion: RESULT_VERSION,
});

let state = loadState();

const $ = (selector) => document.querySelector(selector);

function loadState() {
  const saved = parseStoredState(localStorage.getItem(STORAGE_KEY));

  try {
    const parsed = saved || parseLegacyState();
    if (!parsed) return emptyState();

    const useSavedOrder = parsed.matchOrderVersion === MATCH_ORDER_VERSION;
    const useSavedPredictions = parsed.predictionVersion === PREDICTION_VERSION;
    const useSavedResults = parsed.resultVersion === RESULT_VERSION;
    return {
      ...emptyState(),
      ...parsed,
      results: useSavedResults
        ? useSavedOrder
          ? parsed.results || {}
          : remapResultsFromColumnOrder(parsed.results || {})
        : {},
      predictions: useSavedPredictions
        ? {
            ...structuredClone(PRELOADED_PREDICTIONS),
            ...(parsed.predictions || {}),
          }
        : structuredClone(PRELOADED_PREDICTIONS),
      predictionVersion: PREDICTION_VERSION,
      matchOrderVersion: MATCH_ORDER_VERSION,
      resultVersion: RESULT_VERSION,
    };
  } catch {
    return emptyState();
  }
}

function saveState() {
  state.predictionVersion = PREDICTION_VERSION;
  state.matchOrderVersion = MATCH_ORDER_VERSION;
  state.resultVersion = RESULT_VERSION;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
}

function parseStoredState(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseLegacyState() {
  return LEGACY_STORAGE_KEYS
    .map((key) => parseStoredState(localStorage.getItem(key)))
    .filter(Boolean)
    .pop() || null;
}

function remapResultsFromColumnOrder(results) {
  return Object.fromEntries(
    Object.entries(results).map(([oldId, value]) => {
      const numericId = Number(oldId);
      const newId = numericId <= 36 ? numericId * 2 - 1 : (numericId - 36) * 2;
      return [newId, value];
    })
  );
}

function outcomeFromScore(result) {
  if (!result || result.home === "" || result.away === "") return "";
  const home = Number(result.home);
  const away = Number(result.away);
  if (Number.isNaN(home) || Number.isNaN(away)) return "";
  if (home > away) return "home";
  if (home < away) return "away";
  return "draw";
}

function choiceLabel(choice, match) {
  if (choice === "home") return match.home;
  if (choice === "away") return match.away;
  if (choice === "draw") return "Empate";
  return "Por confirmar";
}

function flagTeam(name) {
  const flag = TEAM_FLAGS[name] || "⚽";
  return `${flag} ${name}`;
}

function formattedDate(match) {
  return `${String(match.day).padStart(2, "0")}/06/26`;
}

function timeValue(time) {
  const [hourPart, minutePart] = time.split(":");
  const minute = Number(minutePart.slice(0, 2));
  let hour = Number(hourPart);
  const isPm = time.includes("p.m.");
  const isAm = time.includes("a.m.");
  if (isPm && hour !== 12) hour += 12;
  if (isAm && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function orderedMatches() {
  return MATCHES;
}

function resultLabel(match) {
  const result = state.results[match.id];
  if (!result || result.home === "" || result.away === "") return "Pendiente";
  return `${match.home} ${result.home} - ${result.away} ${match.away}`;
}

function getStandings() {
  const played = MATCHES.filter((match) => outcomeFromScore(state.results[match.id]));

  return PARTICIPANTS.map((person) => {
    const predictions = state.predictions[person.id] || {};
    const points = played.reduce((sum, match) => {
      return sum + (predictions[match.id] === outcomeFromScore(state.results[match.id]) ? 1 : 0);
    }, 0);
    const captured = Object.values(predictions).filter(Boolean).length;

    return {
      ...person,
      points,
      captured,
      played: played.length,
    };
  }).sort((a, b) => b.points - a.points || b.captured - a.captured || a.name.localeCompare(b.name));
}

function renderTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      switchView(button.dataset.view);
    });
  });
}

function switchView(viewId, options = {}) {
  const { push = true } = options;
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("is-active"));
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.view === viewId);
  });
  $(`#${viewId}`).classList.add("is-active");

  if (push) {
    history.pushState({ viewId, personId: currentPersonId }, "", routeForView(viewId));
  }
}

function routeForView(viewId) {
  if (viewId === "dashboard") return "#tabla";
  if (viewId === "results") return "#resultados";
  if (viewId === "backup") return "#respaldo";
  if (viewId === "person" && currentPersonId) return `#persona-${currentPersonId}`;
  return "#tabla";
}

function showRouteFromLocation() {
  const hash = window.location.hash || "#tabla";
  if (hash === "#resultados") {
    switchView("results", { push: false });
    return;
  }
  if (hash === "#respaldo") {
    switchView("backup", { push: false });
    return;
  }
  if (hash.startsWith("#persona-")) {
    const personId = hash.replace("#persona-", "");
    if (PARTICIPANTS.some((person) => person.id === personId)) {
      showPersonDetail(personId, { push: false });
      return;
    }
  }
  currentPersonId = null;
  switchView("dashboard", { push: false });
}

function renderDashboard() {
  const standings = getStandings();
  const playedCount = MATCHES.filter((match) => outcomeFromScore(state.results[match.id])).length;

  $("#playedCount").textContent = `${playedCount}/${MATCHES.length}`;
  $("#leaderName").textContent = playedCount ? leaderLabel(standings) : "Sin resultados";
  $("#predictionCount").textContent = `${PARTICIPANTS.length} quinielas`;

  $("#standings").innerHTML = standings.map((person, index) => `
    <button class="standing-row" type="button" data-person="${person.id}">
        <span class="rank">${index + 1}</span>
        <span>
          <span class="person-name">${person.name}</span>
        </span>
        <span class="points">${person.points} pts</span>
        <span class="status-text">${person.played} partidos jugados</span>
    </button>
  `).join("");

  document.querySelectorAll(".standing-row").forEach((row) => {
    row.addEventListener("click", () => showPersonDetail(row.dataset.person));
  });
}

function leaderLabel(standings) {
  const topScore = standings[0]?.points ?? 0;
  return standings
    .filter((person) => person.points === topScore)
    .map((person) => person.name)
    .join(", ");
}

function showPersonDetail(personId, options = {}) {
  const person = PARTICIPANTS.find((item) => item.id === personId);
  const predictions = state.predictions[personId] || {};

  currentPersonId = personId;
  switchView("person", options);
  $("#detailTitle").textContent = `Detalle de ${person.name}`;
  $("#detailRows").innerHTML = orderedMatches().map((match) => {
    const realOutcome = outcomeFromScore(state.results[match.id]);
    const prediction = predictions[match.id] || "";
    const isPending = !realOutcome;
    const isCorrect = realOutcome && prediction === realOutcome;
    const badgeClass = isPending ? "pending" : isCorrect ? "ok" : "bad";
    const badgeText = isPending ? "Pendiente" : isCorrect ? "Acierto" : "Fallo";

    return `
      <article class="detail-row">
        <div class="match-meta">#${match.id} · ${formattedDate(match)}<br>${match.time}</div>
        <div>
          <div class="teams">${flagTeam(match.home)} vs ${flagTeam(match.away)}</div>
          <div class="status-text">Pronóstico: ${choiceLabel(prediction, match)} · Resultado: ${resultLabel(match)}</div>
          <select class="prediction-edit" data-person="${personId}" data-match="${match.id}" aria-label="Editar pronóstico de ${person.name} para ${match.home} contra ${match.away}">
            <option value="" ${prediction === "" ? "selected" : ""}>En blanco</option>
            <option value="home" ${prediction === "home" ? "selected" : ""}>${match.home}</option>
            <option value="draw" ${prediction === "draw" ? "selected" : ""}>Empate</option>
            <option value="away" ${prediction === "away" ? "selected" : ""}>${match.away}</option>
          </select>
        </div>
        <span class="badge ${badgeClass}">${badgeText}</span>
      </article>
    `;
  }).join("") + `
    <article class="quiniela-reference">
      <div class="panel-heading">
        <div>
          <h2>Hoja original</h2>
          <p>Referencia visual de la quiniela de ${person.name}.</p>
        </div>
      </div>
      <img src="${person.image}" alt="Quiniela original de ${person.name}" />
    </article>
  `;

  document.querySelectorAll(".prediction-edit").forEach((select) => {
    select.addEventListener("change", () => {
      const personKey = select.dataset.person;
      const matchKey = select.dataset.match;
      state.predictions[personKey] = state.predictions[personKey] || {};
      state.predictions[personKey][matchKey] = select.value;
      saveState();
      renderDashboard();
      showPersonDetail(personKey);
    });
  });
}

function renderResults() {
  $("#resultsList").innerHTML = orderedMatches().map((match) => {
    const result = state.results[match.id] || { home: "", away: "" };
    return `
      <article class="match-row">
        <div class="match-meta">#${match.id}<br>${formattedDate(match)} · ${match.time}</div>
        <div>
          <div class="teams">${flagTeam(match.home)} vs ${flagTeam(match.away)}</div>
          <div class="status-text" data-result-status="${match.id}">Resultado: ${resultLabel(match)}</div>
        </div>
        <div class="score-inputs" aria-label="Marcador">
          <input type="number" min="0" inputmode="numeric" data-result="${match.id}" data-side="home" value="${result.home}" aria-label="Goles de ${match.home}" />
          <span>-</span>
          <input type="number" min="0" inputmode="numeric" data-result="${match.id}" data-side="away" value="${result.away}" aria-label="Goles de ${match.away}" />
          <button class="icon-button clear-result" type="button" data-clear-result="${match.id}" aria-label="Limpiar resultado de ${match.home} contra ${match.away}">×</button>
        </div>
      </article>
    `;
  }).join("");

  document.querySelectorAll("[data-result]").forEach((input) => {
    input.addEventListener("input", () => {
      const id = input.dataset.result;
      state.results[id] = state.results[id] || { home: "", away: "" };
      state.results[id][input.dataset.side] = input.value;
      saveState();
      const match = MATCHES.find((item) => String(item.id) === id);
      const status = document.querySelector(`[data-result-status="${id}"]`);
      if (status) status.textContent = `Resultado: ${resultLabel(match)}`;
      renderDashboard();
    });
  });

  document.querySelectorAll("[data-clear-result]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.clearResult;
      delete state.results[id];
      saveState();
      renderDashboard();
      renderResults();
      if (currentPersonId) showPersonDetail(currentPersonId, { push: false });
    });
  });
}

function renderBackup() {
  $("#exportData").addEventListener("click", () => {
    $("#backupText").value = JSON.stringify(state, null, 2);
  });

  $("#importData").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const imported = JSON.parse(await file.text());
      state = {
        ...emptyState(),
        ...imported,
      };
      saveState();
      renderAll();
      $("#backupText").value = JSON.stringify(state, null, 2);
    } catch {
      alert("No pude leer ese JSON.");
    }
  });

  $("#resetData").addEventListener("click", () => {
    const confirmed = confirm("¿Borrar resultados y cambios editados?");
    if (!confirmed) return;
    state = emptyState();
    saveState();
    renderAll();
  });

  $("#clearAllResults").addEventListener("click", () => {
    const confirmed = confirm("¿Reiniciar todos los resultados reales y dejarlos como pendientes?");
    if (!confirmed) return;
    state.results = {};
    saveState();
    renderDashboard();
    renderResults();
    if (currentPersonId) showPersonDetail(currentPersonId, { push: false });
  });

  $("#closeDetail").addEventListener("click", () => {
    currentPersonId = null;
    switchView("dashboard");
  });
}

function renderAll() {
  renderDashboard();
  renderResults();
}

renderTabs();
renderBackup();
renderAll();
history.replaceState({ viewId: "dashboard", personId: null }, "", window.location.hash || "#tabla");
showRouteFromLocation();
window.addEventListener("popstate", showRouteFromLocation);
