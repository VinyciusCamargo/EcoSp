const API_URL = String(window.ECOSP_API_URL || "../api").replace(/\/+$/, "");
const FALLBACK = window.ECOSP_FALLBACK || { categories: [], ecopoints: [] };

const KEY_THEME = "ecopoints_theme";
const KEY_EMAIL = "ecopoints_email";
const KEY_REDEEMS = "ecopoints_redeems";
const KEY_NEWS_LIST = "ecopoints_newsletter";
const KEY_NEWS_DONE = "ecopoints_newsletter_ok";

const NEWSLETTER_DELAY = 20000;
const REQUEST_TIMEOUT = 8000;
const MAX_REDEEMS = 200;
const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const categoryLook = {
  plasticos: { short: "Plásticos", css: "b-plastico" },
  papeis: { short: "Papéis", css: "b-papel" },
  metais: { short: "Metais", css: "b-metal" },
  vidros: { short: "Vidro", css: "b-vidro" },
  eletronicos: { short: "Eletrônicos", css: "b-eletronico" }
};

const iconByName = { plastic: "plastic", box: "paper", can: "can", metal: "can", glass: "glass", chip: "chip", cpu: "chip", oil: "droplet" };

// Ícones PNG (pasta icons/). O nome é o arquivo sem a extensão.
function iconImg(name, extraClass) {
  return '<img class="ico' + (extraClass ? " " + extraClass : "") + '" src="icons/' + escapeHtml(name) + '.png" alt="" aria-hidden="true">';
}

const rewards = [
  { id: 1, name: "Desconto no IPTU Verde", category: "Impostos", icon: "landmark", desc: "Abatimento no IPTU do seu imóvel por práticas sustentáveis.", cost: 500 },
  { id: 2, name: "Créditos no Bilhete Único", category: "Transporte", icon: "bus", desc: "Crédito de R$ 20,00 para usar em ônibus, metrô e trem.", cost: 300 },
  { id: 3, name: "Voucher Feira Orgânica", category: "Alimentação", icon: "basket", desc: "Vale de R$ 30,00 em feiras orgânicas da cidade.", cost: 150 },
  { id: 4, name: "Muda de Árvore Nativa", category: "Meio ambiente", icon: "tree", desc: "Receba uma muda de árvore nativa da Mata Atlântica.", cost: 120 },
  { id: 5, name: "Kit Composteira Doméstica", category: "Casa", icon: "sprout", desc: "Kit completo para compostar resíduos orgânicos em casa.", cost: 400 },
  { id: 6, name: "Ecobag Ecológica", category: "Brindes", icon: "bag", desc: "Sacola reutilizável feita de material reciclado.", cost: 80 }
];

const screenTitles = {
  inicio: "Início",
  ecopontos: "Ecopontos",
  agendar: "Agendar",
  extrato: "Extrato",
  recompensas: "Recompensas"
};

const fieldSuffix = {
  citizen_name: "name",
  citizen_email: "email",
  ecopoint_id: "ecopoint",
  category_id: "category",
  weight_kg: "weight",
  scheduled_date: "date"
};

const goalKg = 40;
const impactRates = { co2: 2.1, water: 12, energy: 3.5, trees: 0.02 };

let storageOk = checkStorage();
let categories = [];
let ecopoints = [];
let usingFallback = false;
let dataLoaded = false;
let dataPromise = null;
let citizen = emptyCitizen();
let citizenEmail = readEmail();
let citizenError = false;
let redeems = loadRedeems();
let currentFilter = "todos";
let currentScreen = "inicio";
let lastFocus = null;
let closeTimer = null;
let newsTimer = null;
let newsScheduled = false;
let newsShown = false;
let scheduling = false;
let uploading = false;

function $(id) {
  return document.getElementById(id);
}

function checkStorage() {
  try {
    const probe = "ecopoints_probe";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return true;
  } catch (e) {
    return false;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isRealDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const y = Number(text.slice(0, 4));
  const m = Number(text.slice(5, 7));
  const d = Number(text.slice(8, 10));
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function cleanText(value, max) {
  return String(value === undefined || value === null ? "" : value).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}

function formatDate(iso) {
  const p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
}

function todayLocal() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

function formatNumber(n, digits) {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
}

function normalizeEmail(value) {
  return String(value).trim().toLowerCase();
}

function isValidEmail(value) {
  if (value.length > 254 || value.indexOf("..") !== -1) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value);
}

function emptyCitizen() {
  return { email: "", name: "", total: 0, kg: 0, count: 0, history: [], loaded: false };
}

function apiRequest(path, options) {
  const opts = options || {};
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT) : null;
  const init = { method: opts.method || "GET", headers: { Accept: "application/json" } };

  if (opts.json) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.json);
  }
  if (opts.form) init.body = opts.form;
  if (controller) init.signal = controller.signal;

  return fetch(API_URL + path, init)
    .then(function (res) {
      return res.text().then(function (text) {
        let data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (e) {
          data = null;
        }
        if (!res.ok) {
          const err = new Error("http");
          err.status = res.status;
          err.data = data;
          throw err;
        }
        if (data === null) {
          const err = new Error("json");
          err.status = 0;
          throw err;
        }
        return data;
      });
    })
    .catch(function (e) {
      if (!e || e.status === undefined) {
        const err = new Error("network");
        err.status = 0;
        throw err;
      }
      throw e;
    })
    .finally(function () {
      if (timer) clearTimeout(timer);
    });
}

function cleanCategory(c) {
  if (!c || typeof c !== "object") return null;
  const id = Number(c.id);
  const ppk = Number(c.points_per_kg);
  if (!Number.isInteger(id) || id < 1 || typeof c.slug !== "string" || typeof c.name !== "string" || !Number.isFinite(ppk)) return null;
  return { id: id, name: cleanText(c.name, 80), slug: cleanText(c.slug, 40), points_per_kg: ppk, icon_name: cleanText(c.icon_name, 30) };
}

function cleanEcopoint(e) {
  if (!e || typeof e !== "object") return null;
  const id = Number(e.id);
  const days = Array.isArray(e.open_days) ? e.open_days.map(Number) : [];
  const open = Number(e.open_hour);
  const close = Number(e.close_hour);
  if (!Number.isInteger(id) || id < 1 || days.length !== 2) return null;
  if (days.some(function (d) { return !Number.isInteger(d) || d < 0 || d > 6; })) return null;
  if (!Number.isFinite(open) || !Number.isFinite(close)) return null;
  const accepted = (Array.isArray(e.accepted_categories) ? e.accepted_categories : []).map(cleanCategory).filter(Boolean);
  return {
    id: id,
    name: cleanText(e.name, 100),
    zone: cleanText(e.zone, 40),
    neighborhood: cleanText(e.neighborhood, 80),
    address: cleanText(e.address, 160),
    days: days,
    from: open,
    to: close,
    accepted: accepted
  };
}

function useFallback() {
  categories = FALLBACK.categories.map(cleanCategory).filter(Boolean);
  ecopoints = FALLBACK.ecopoints.map(cleanEcopoint).filter(Boolean);
  usingFallback = true;
}

function loadData() {
  if (dataPromise) return dataPromise;
  dataPromise = Promise.all([apiRequest("/categories"), apiRequest("/ecopoints")])
    .then(function (r) {
      if (!Array.isArray(r[0]) || !Array.isArray(r[1])) throw new Error("formato");
      categories = r[0].map(cleanCategory).filter(Boolean);
      ecopoints = r[1].map(cleanEcopoint).filter(Boolean);
      usingFallback = false;
    })
    .catch(function () {
      useFallback();
    })
    .then(function () {
      dataLoaded = true;
      $("api-warning").hidden = !usingFallback;
    });
  return dataPromise;
}

function categoryShort(c) {
  const look = categoryLook[c.slug];
  return look ? look.short : c.name;
}

function categoryCss(c) {
  const look = categoryLook[c.slug];
  return look ? look.css : "b-metal";
}

function categoryIcon(c) {
  return iconByName[c.icon_name] || "trash";
}

function parseCitizen(data, email) {
  const history = (Array.isArray(data.history) ? data.history : []).map(function (h) {
    if (!h || typeof h !== "object" || !isRealDate(h.scheduled_date)) return null;
    const kg = Number(h.weight_kg);
    const points = Math.round(Number(h.ecopoints_earned));
    if (!Number.isFinite(kg) || !Number.isFinite(points) || kg < 0 || points < 0) return null;
    const photo = typeof h.photo_path === "string" && /^uploads\/[\p{L}\p{N}._ -]+$/u.test(h.photo_path) && h.photo_path.indexOf("..") === -1 ? h.photo_path : "";
    return {
      date: h.scheduled_date,
      place: cleanText(h.ecopoint_name, 120),
      material: cleanText(h.category_name, 120),
      kg: kg,
      points: points,
      status: cleanText(h.status, 20),
      protocol: cleanText(h.protocol, 20),
      photo: photo,
      code: ""
    };
  }).filter(Boolean);

  const total = Math.round(Number(data.total_ecopoints));
  const kg = Number(data.total_weight_recycled_kg);
  return {
    email: email,
    name: cleanText(data.citizen_name, 120),
    total: Number.isFinite(total) && total >= 0 ? total : 0,
    kg: Number.isFinite(kg) && kg >= 0 ? kg : 0,
    count: history.length,
    history: history,
    loaded: true
  };
}

function loadCitizen(email) {
  return apiRequest("/schedules/citizen/" + encodeURIComponent(email))
    .then(function (data) {
      citizen = parseCitizen(data, email);
      citizenError = false;
      return "ok";
    })
    .catch(function (e) {
      if (e.status === 404) {
        citizen = emptyCitizen();
        citizen.email = email;
        citizen.loaded = true;
        citizenError = false;
        return "empty";
      }
      citizenError = true;
      throw e;
    });
}

function readEmail() {
  try {
    const value = normalizeEmail(localStorage.getItem(KEY_EMAIL) || "");
    return isValidEmail(value) ? value : "";
  } catch (e) {
    return "";
  }
}

function setCitizenEmail(email) {
  citizenEmail = email;
  try {
    localStorage.setItem(KEY_EMAIL, email);
  } catch (e) {
    storageOk = false;
    showStorageWarning();
  }
}

function cleanRedeem(item) {
  if (!item || typeof item !== "object" || !isRealDate(item.date)) return null;
  const cost = Math.round(Number(item.cost));
  const code = typeof item.code === "string" ? item.code.toUpperCase() : "";
  if (!Number.isFinite(cost) || cost < 1 || cost > 1000000) return null;
  if (!/^VCH-[A-Z0-9]{6,}$/.test(code)) return null;
  return { date: item.date, name: cleanText(item.name, 120), cost: cost, code: code };
}

function loadRedeems() {
  if (!storageOk) return {};
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY_REDEEMS));
  } catch (e) {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const seen = {};
  const out = {};
  Object.keys(raw).slice(0, 50).forEach(function (email) {
    if (!isValidEmail(email) || !Array.isArray(raw[email])) return;
    const list = [];
    raw[email].slice(0, MAX_REDEEMS).forEach(function (item) {
      const clean = cleanRedeem(item);
      if (!clean || seen[clean.code]) return;
      seen[clean.code] = true;
      list.push(clean);
    });
    out[email] = list;
  });
  return out;
}

function saveRedeems() {
  if (!storageOk) return false;
  try {
    localStorage.setItem(KEY_REDEEMS, JSON.stringify(redeems));
    return true;
  } catch (e) {
    storageOk = false;
    showStorageWarning();
    return false;
  }
}

function redeemsOf(email) {
  return redeems[email] || [];
}

function redeemedTotal() {
  return redeemsOf(citizenEmail).reduce(function (sum, r) {
    return sum + r.cost;
  }, 0);
}

function getBalance() {
  if (!citizenEmail) return 0;
  return Math.max(0, citizen.total - redeemedTotal());
}

function getLevel() {
  const earned = citizen.total;
  if (earned >= 800) return "Cidadão Sustentável • Nível Ouro";
  if (earned >= 300) return "Cidadão Sustentável • Nível Prata";
  return "Cidadão Sustentável • Nível Bronze";
}

function showStorageWarning() {
  $("storage-warning").hidden = storageOk;
}

function hoursText(item) {
  return dayNames[item.days[0]] + " a " + dayNames[item.days[1]] + ", " + item.from + "h às " + item.to + "h";
}

function saoPauloNow() {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const map = {};
    parts.forEach(function (p) {
      map[p.type] = p.value;
    });
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
    if (day === -1) throw new Error("dia");
    return { day: day, minutes: Number(map.hour) * 60 + Number(map.minute) };
  } catch (e) {
    const d = new Date();
    return { day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() };
  }
}

function isOpenNow(item) {
  const now = saoPauloNow();
  const d0 = item.days[0];
  const d1 = item.days[1];
  const dayOk = d0 <= d1 ? now.day >= d0 && now.day <= d1 : now.day >= d0 || now.day <= d1;
  return dayOk && now.minutes >= item.from * 60 && now.minutes < item.to * 60;
}

function badgesHtml(list) {
  return list.map(function (c) {
    return '<span class="badge ' + categoryCss(c) + '">' + iconImg(categoryIcon(c), "ico-inline") + " " + escapeHtml(categoryShort(c)) + "</span>";
  }).join("");
}

function ecopointCard(item, index) {
  const open = isOpenNow(item);
  return (
    '<article class="card hoverable" style="--i:' + (index % 9) + '">' +
      "<h4>" + iconImg("pin", "ico-inline") + " " + escapeHtml(item.name) + "</h4>" +
      '<span class="zone">' + escapeHtml(item.zone) + "</span>" +
      '<p class="info">' + escapeHtml(item.address) + "</p>" +
      '<p class="info">' + iconImg("clock", "ico-inline") + " " + escapeHtml(hoursText(item)) + "</p>" +
      '<span class="status ' + (open ? "open" : "closed") + '">' + (open ? "Aberto agora" : "Fechado agora") + "</span>" +
      '<div class="badges" aria-label="Materiais aceitos">' + badgesHtml(item.accepted) + "</div>" +
    "</article>"
  );
}

function impactCards(items) {
  return items.map(function (m, i) {
    return (
      '<article class="card impact-card" style="--i:' + i + '">' +
        '<div class="impact-icon" aria-hidden="true">' + iconImg(m.icon) + "</div>" +
        '<div class="impact-value">' + escapeHtml(m.value) + "</div>" +
        '<div class="impact-label">' + escapeHtml(m.label) + "</div>" +
      "</article>"
    );
  }).join("");
}

function renderBalance() {
  const text = citizenEmail ? formatNumber(getBalance()) : "—";
  $("chip-balance").textContent = text;
  $("rec-balance").textContent = text;
  $("ext-balance").textContent = formatNumber(getBalance());
}

function renderHome() {
  renderBalance();
  $("home-hint").textContent = citizenEmail
    ? "Dados de " + citizenEmail + (citizenError ? " (não foi possível atualizar agora)." : ".")
    : "Informe seu e-mail na tela Extrato ou faça um agendamento para ver seus pontos.";

  $("home-summary").innerHTML = impactCards([
    { icon: "star", value: formatNumber(getBalance()), label: "EcoPoints disponíveis" },
    { icon: "scale", value: formatNumber(citizen.kg, 1) + " kg", label: "Reciclados até agora" },
    { icon: "leaf", value: formatNumber(citizen.kg * impactRates.co2, 1) + " kg", label: "De CO₂ evitado" }
  ]);

  if (!dataLoaded) {
    $("home-featured").innerHTML = '<p class="empty">Carregando ecopontos...</p>';
    return;
  }
  $("home-featured").innerHTML = ecopoints.slice(0, 3).map(ecopointCard).join("");
}

function renderFilters() {
  const options = [{ key: "todos", label: "Todos" }].concat(
    categories.map(function (c) {
      return { key: c.slug, label: categoryShort(c) };
    })
  );
  $("filters").innerHTML = options.map(function (o) {
    const active = o.key === currentFilter;
    return (
      '<button class="filter-btn' + (active ? " active" : "") + '" data-filter="' + escapeHtml(o.key) + '" aria-pressed="' + active + '" aria-controls="eco-list">' +
      escapeHtml(o.label) + "</button>"
    );
  }).join("");
}

function renderEcopoints() {
  if (!dataLoaded) {
    $("eco-list").innerHTML = '<p class="empty">Carregando ecopontos...</p>';
    $("eco-count").textContent = "";
    $("eco-empty").hidden = true;
    return;
  }
  const list = ecopoints.filter(function (e) {
    return currentFilter === "todos" || e.accepted.some(function (c) {
      return c.slug === currentFilter;
    });
  });
  $("eco-list").innerHTML = list.map(ecopointCard).join("");
  $("eco-empty").hidden = list.length > 0;
  $("eco-count").textContent = "Mostrando " + list.length + " de " + ecopoints.length + " ecopontos";
}

function photoUrl(path) {
  return API_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}

function historyRows() {
  const rows = citizen.history.slice();
  redeemsOf(citizenEmail).forEach(function (r) {
    rows.push({
      date: r.date,
      place: "Resgate: " + r.name,
      material: "Voucher " + r.code,
      kg: 0,
      points: -r.cost,
      status: "Resgatado",
      photo: "",
      protocol: "",
      code: r.code
    });
  });
  rows.sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
  return rows;
}

function renderExtrato() {
  renderBalance();
  $("citizen-email").value = citizenEmail;
  const levelEl = $("ext-level");
  levelEl.textContent = "";
  if (citizenEmail) {
    levelEl.insertAdjacentHTML("afterbegin", iconImg("award", "ico-inline") + " ");
    levelEl.appendChild(document.createTextNode(getLevel()));
  }

  if (!citizenEmail) {
    $("citizen-info").textContent = "Informe o e-mail usado nos agendamentos para carregar seu extrato.";
  } else if (citizenError) {
    $("citizen-info").textContent = "Não foi possível carregar o extrato agora. Verifique a conexão com a API e tente de novo.";
  } else if (citizen.loaded && citizen.count === 0) {
    $("citizen-info").textContent = "Nenhum agendamento encontrado para este e-mail. Faça um agendamento na tela Agendar.";
  } else if (citizen.loaded) {
    $("citizen-info").textContent = "Exibindo dados de " + (citizen.name || citizenEmail) + " • " + citizen.count + " agendamento(s).";
  } else {
    $("citizen-info").textContent = "Carregando...";
  }

  const kg = citizen.kg;
  const percent = Math.min(100, Math.round((kg / goalKg) * 100));
  $("ext-goal-text").textContent = formatNumber(kg, 1) + " de " + goalKg + " kg (" + percent + "%)";
  $("ext-goal-fill").style.width = percent + "%";
  $("ext-goal-bar").setAttribute("aria-valuenow", percent);
  $("ext-goal-bar").setAttribute("aria-valuetext", formatNumber(kg, 1) + " de " + goalKg + " quilos");

  $("ext-impact").innerHTML = impactCards([
    { icon: "cloud", value: formatNumber(kg * impactRates.co2, 1), label: "kg de CO₂ evitado" },
    { icon: "droplet", value: formatNumber(kg * impactRates.water, 0), label: "litros de água poupada" },
    { icon: "bolt", value: formatNumber(kg * impactRates.energy, 1), label: "kWh de energia economizada" },
    { icon: "tree", value: formatNumber(kg * impactRates.trees, 1), label: "árvores salvas" }
  ]);

  const rows = historyRows();
  if (rows.length === 0) {
    $("ext-table").innerHTML = '<tr><td colspan="6">Nenhum registro para exibir.</td></tr>';
    return;
  }

  $("ext-table").innerHTML = rows.map(function (h) {
    const plus = h.points >= 0;
    const pts = (plus ? "+" : "") + h.points;
    const weight = h.kg ? formatNumber(h.kg, 1) : "—";
    const link = h.photo
      ? ' <a class="photo-link" href="' + escapeHtml(photoUrl(h.photo)) + '" target="_blank" rel="noopener noreferrer" aria-label="Ver foto do resíduo do protocolo ' + escapeHtml(h.protocol) + '">' + iconImg("camera", "ico-inline") + "</a>"
      : "";
    return (
      "<tr>" +
        "<td>" + escapeHtml(formatDate(h.date)) + "</td>" +
        "<td>" + escapeHtml(h.place) + "</td>" +
        "<td>" + escapeHtml(h.material) + "</td>" +
        "<td>" + escapeHtml(weight) + "</td>" +
        '<td class="' + (plus ? "pts-plus" : "pts-minus") + '">' + escapeHtml(pts) + "</td>" +
        "<td>" + escapeHtml(h.status) + link + "</td>" +
      "</tr>"
    );
  }).join("");
}

function renderRewards() {
  renderBalance();
  $("rec-list").innerHTML = rewards.map(function (r, i) {
    return (
      '<article class="card hoverable" style="--i:' + i + '">' +
        '<span class="badge b-metal">' + escapeHtml(r.category) + "</span>" +
        '<div class="reward-icon" aria-hidden="true">' + iconImg(r.icon) + "</div>" +
        "<h4>" + escapeHtml(r.name) + "</h4>" +
        '<p class="info">' + escapeHtml(r.desc) + "</p>" +
        '<p class="reward-cost">' + iconImg("star", "ico-inline") + " " + formatNumber(r.cost) + " pts</p>" +
        '<button class="btn btn-primary btn-full" data-reward="' + r.id + '" aria-label="Resgatar ' + escapeHtml(r.name) + " por " + r.cost + ' pontos">Resgatar</button>' +
      "</article>"
    );
  }).join("");
}

function refresh() {
  renderBalance();
  if (currentScreen === "inicio") renderHome();
  if (currentScreen === "extrato") renderExtrato();
}

function showBox(id, type, text, icon) {
  const box = $(id);
  box.className = "msg " + type;
  box.textContent = "";
  if (icon) box.insertAdjacentHTML("afterbegin", iconImg(icon, "ico-inline") + " ");
  box.appendChild(document.createTextNode(text));
  box.hidden = false;
}

function showMessage(type, text, icon) {
  showBox("reward-msg", type, text, icon);
}

function allRedeemCodes() {
  const codes = [];
  Object.keys(redeems).forEach(function (email) {
    redeems[email].forEach(function (r) {
      codes.push(r.code);
    });
  });
  return codes;
}

function generateUniqueCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = allRedeemCodes();
  let length = 6;
  let attempts = 0;
  while (true) {
    let code = "";
    for (let i = 0; i < length; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    code = "VCH-" + code;
    if (used.indexOf(code) === -1) return code;
    attempts++;
    if (attempts > 50) {
      length++;
      attempts = 0;
    }
  }
}

function redeem(id) {
  const reward = rewards.find(function (r) {
    return r.id === id;
  });
  if (!reward) return;

  if (!citizenEmail || !citizen.loaded) {
    showMessage("warn", "Informe seu e-mail na tela Extrato para carregar seu saldo antes de resgatar.");
    return;
  }

  if (storageOk) redeems = loadRedeems();
  const balance = getBalance();
  if (balance < reward.cost) {
    refresh();
    showMessage("warn", "Faltam " + formatNumber(reward.cost - balance) + " pontos para resgatar \"" + reward.name + "\". Continue reciclando!");
    return;
  }

  const code = generateUniqueCode();
  const previous = redeemsOf(citizenEmail);
  redeems[citizenEmail] = [{ date: todayLocal(), name: reward.name, cost: reward.cost, code: code }].concat(previous).slice(0, MAX_REDEEMS);

  if (storageOk && !saveRedeems()) {
    redeems[citizenEmail] = previous;
    refresh();
    showMessage("warn", "Não foi possível salvar o resgate neste navegador. Seus pontos não foram debitados.");
    return;
  }

  refresh();
  renderBalance();
  showMessage("ok", "Resgate feito! Seu código de voucher é " + code + " (" + reward.name + ").", "award");
}

function makeOption(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function fillEcopointSelect() {
  const select = $("f-ecopoint");
  const current = select.value;
  select.innerHTML = "";
  select.appendChild(makeOption("", "Selecione um ecoponto"));
  ecopoints.forEach(function (e) {
    select.appendChild(makeOption(String(e.id), e.name + " - " + e.neighborhood));
  });
  select.value = current;
  fillCategorySelect();
}

function fillCategorySelect() {
  const select = $("f-category");
  const current = select.value;
  const ecopoint = ecopoints.find(function (e) {
    return String(e.id) === $("f-ecopoint").value;
  });
  select.innerHTML = "";
  if (!ecopoint) {
    select.appendChild(makeOption("", "Selecione primeiro o ecoponto"));
    select.disabled = true;
    updatePreview();
    return;
  }
  select.disabled = false;
  select.appendChild(makeOption("", "Selecione o tipo de resíduo"));
  ecopoint.accepted.forEach(function (c) {
    select.appendChild(makeOption(String(c.id), c.name + " (" + c.points_per_kg + " pts/kg)"));
  });
  select.value = current;
  updatePreview();
}

function updatePreview() {
  const weight = Number($("f-weight").value);
  const category = categories.find(function (c) {
    return String(c.id) === $("f-category").value;
  });
  if (!category || !Number.isFinite(weight) || weight <= 0) {
    $("points-preview").textContent = "";
    return;
  }
  $("points-preview").textContent = "Estimativa: " + formatNumber(Math.round(weight * category.points_per_kg)) + " EcoPoints";
}

function renderAgendar() {
  $("f-date").min = todayLocal();
  if (!dataLoaded) return;
  fillEcopointSelect();
  if (!$("f-email").value && citizenEmail) $("f-email").value = citizenEmail;
}

function clearErrors(prefix, fields) {
  fields.forEach(function (suffix) {
    const input = $(prefix + suffix);
    const error = $("e-" + suffix);
    if (input) {
      input.classList.remove("invalid");
      input.removeAttribute("aria-invalid");
    }
    if (error) {
      error.textContent = "";
      error.hidden = true;
    }
  });
}

function setFieldError(inputId, errorId, text) {
  const input = $(inputId);
  const error = $(errorId);
  input.classList.add("invalid");
  input.setAttribute("aria-invalid", "true");
  error.textContent = text;
  error.hidden = false;
}

function clearScheduleErrors() {
  clearErrors("f-", ["name", "email", "ecopoint", "category", "weight", "date"]);
}

function showScheduleErrors(errors) {
  let first = null;
  Object.keys(errors).forEach(function (field) {
    const suffix = fieldSuffix[field];
    if (!suffix) return;
    setFieldError("f-" + suffix, "e-" + suffix, String(errors[field]));
    if (!first) first = $("f-" + suffix);
  });
  if (first) first.focus();
}

function validateSchedule(values) {
  const errors = {};
  if (values.name.length < 3) errors.citizen_name = "Informe seu nome completo.";
  if (!isValidEmail(values.email)) errors.citizen_email = "Informe um e-mail válido, como nome@email.com.";
  if (!values.ecopoint) errors.ecopoint_id = "Selecione um ecoponto.";
  if (!values.category) errors.category_id = "Selecione o tipo de resíduo.";
  if (!Number.isFinite(values.weight) || values.weight <= 0) errors.weight_kg = "O peso deve ser maior que zero.";
  if (!isRealDate(values.date)) {
    errors.scheduled_date = "Informe uma data válida.";
  } else if (values.date < todayLocal()) {
    errors.scheduled_date = "A data de entrega não pode ser anterior a hoje.";
  }
  return errors;
}

function setBusy(buttonId, busy, idleText, busyText) {
  const button = $(buttonId);
  button.disabled = busy;
  button.textContent = busy ? busyText : idleText;
}

function apiErrorText(err, fallbackText) {
  if (err.status === 0) return "Não foi possível conectar à API. Verifique a conexão e tente novamente.";
  if (err.data && typeof err.data.message === "string") return err.data.message;
  return fallbackText;
}

function submitSchedule(event) {
  event.preventDefault();
  if (scheduling) return;
  clearScheduleErrors();
  $("schedule-msg").hidden = true;

  const values = {
    name: $("f-name").value.trim(),
    email: normalizeEmail($("f-email").value),
    ecopoint: $("f-ecopoint").value,
    category: $("f-category").value,
    weight: Number($("f-weight").value),
    date: $("f-date").value
  };

  const errors = validateSchedule(values);
  if (Object.keys(errors).length > 0) {
    showScheduleErrors(errors);
    return;
  }

  scheduling = true;
  setBusy("schedule-submit", true, "Agendar descarte", "Enviando...");

  apiRequest("/schedules", {
    method: "POST",
    json: {
      citizen_name: values.name,
      citizen_email: values.email,
      ecopoint_id: Number(values.ecopoint),
      category_id: Number(values.category),
      weight_kg: values.weight,
      scheduled_date: values.date
    }
  })
    .then(function (data) {
      const protocol = cleanText(data.protocol, 20);
      const earned = Math.round(Number(data.ecopoints_earned)) || 0;
      showBox("schedule-msg", "ok", "Agendamento criado! Protocolo " + protocol + " • " + formatNumber(earned) + " EcoPoints • entrega em " + formatDate(values.date) + ".", "check");
      $("schedule-msg").focus();
      $("p-protocol").value = protocol;
      $("schedule-form").reset();
      $("f-email").value = values.email;
      fillCategorySelect();
      setCitizenEmail(values.email);
      citizen = emptyCitizen();
      return loadCitizen(values.email).then(refresh, refresh);
    })
    .catch(function (err) {
      if (err.status === 422 && err.data && err.data.errors) {
        showScheduleErrors(err.data.errors);
      }
      showBox("schedule-msg", "warn", apiErrorText(err, "Não foi possível criar o agendamento."));
      $("schedule-msg").focus();
    })
    .finally(function () {
      scheduling = false;
      setBusy("schedule-submit", false, "Agendar descarte", "Enviando...");
    });
}

function submitPhoto(event) {
  event.preventDefault();
  if (uploading) return;
  clearErrors("p-", ["protocol", "photo"]);
  $("photo-msg").hidden = true;

  const protocol = $("p-protocol").value.trim().toUpperCase();
  const file = $("p-photo").files[0];
  const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  let invalid = false;

  if (!/^ECO-\d{4}-[A-Z0-9]{4,10}$/.test(protocol)) {
    setFieldError("p-protocol", "e-protocol", "Informe um protocolo válido, como ECO-2026-XXXXX.");
    invalid = true;
  }
  if (!file) {
    setFieldError("p-photo", "e-photo", "Selecione uma foto.");
    invalid = true;
  } else if (allowed.indexOf(file.type) === -1) {
    setFieldError("p-photo", "e-photo", "Use uma imagem JPG, PNG, GIF ou WEBP.");
    invalid = true;
  }
  if (invalid) {
    const firstBad = document.querySelector("#photo-form .invalid");
    if (firstBad) firstBad.focus();
    return;
  }

  const form = new FormData();
  form.append("protocol", protocol);
  form.append("photo", file);

  uploading = true;
  setBusy("photo-submit", true, "Enviar foto", "Enviando...");

  apiRequest("/schedules/upload-photo", { method: "POST", form: form })
    .then(function (data) {
      showBox("photo-msg", "ok", cleanText(data.message, 200) + " (" + protocol + ")", "check");
      $("photo-msg").focus();
      $("photo-form").reset();
      $("p-protocol").value = protocol;
      if (citizenEmail) return loadCitizen(citizenEmail).then(refresh, refresh);
      return null;
    })
    .catch(function (err) {
      if (err.status === 404) {
        setFieldError("p-protocol", "e-protocol", "Protocolo não encontrado.");
      } else if (err.status === 422 && err.data && err.data.errors && err.data.errors.photo) {
        setFieldError("p-photo", "e-photo", String(err.data.errors.photo));
      }
      showBox("photo-msg", "warn", apiErrorText(err, "Não foi possível enviar a foto."));
      $("photo-msg").focus();
    })
    .finally(function () {
      uploading = false;
      setBusy("photo-submit", false, "Enviar foto", "Enviando...");
    });
}

function submitCitizen(event) {
  event.preventDefault();
  const input = $("citizen-email");
  const email = normalizeEmail(input.value);
  $("e-citizen").hidden = true;
  input.classList.remove("invalid");
  input.removeAttribute("aria-invalid");

  if (!isValidEmail(email)) {
    input.classList.add("invalid");
    input.setAttribute("aria-invalid", "true");
    $("e-citizen").textContent = "Digite um e-mail válido, como nome@email.com.";
    $("e-citizen").hidden = false;
    input.focus();
    return;
  }

  setCitizenEmail(email);
  citizen = emptyCitizen();
  citizenError = false;
  $("citizen-info").textContent = "Carregando...";
  setBusy("citizen-submit", true, "Ver extrato", "Carregando...");

  loadCitizen(email)
    .catch(function () {
      return null;
    })
    .then(function () {
      setBusy("citizen-submit", false, "Ver extrato", "Carregando...");
      refresh();
    });
}

function go(name) {
  if (!screenTitles[name]) return;
  currentScreen = name;

  document.querySelectorAll(".screen").forEach(function (s) {
    s.hidden = s.id !== name;
  });

  document.querySelectorAll(".menu-btn").forEach(function (b) {
    const active = b.dataset.screen === name;
    b.classList.toggle("active", active);
    if (active) {
      b.setAttribute("aria-current", "page");
    } else {
      b.removeAttribute("aria-current");
    }
  });

  $("page-title").textContent = screenTitles[name];
  $("reward-msg").hidden = true;
  renderBalance();

  if (name === "inicio") renderHome();
  if (name === "ecopontos") renderEcopoints();
  if (name === "agendar") renderAgendar();
  if (name === "extrato") renderExtrato();
  if (name === "recompensas") renderRewards();

  if (!dataLoaded && (name === "inicio" || name === "ecopontos" || name === "agendar")) {
    loadData().then(function () {
      renderFilters();
      if (currentScreen === "inicio") renderHome();
      if (currentScreen === "ecopontos") renderEcopoints();
      if (currentScreen === "agendar") renderAgendar();
    });
  }

  window.scrollTo({ top: 0 });
}

function retryData() {
  dataPromise = null;
  dataLoaded = false;
  loadData().then(function () {
    renderFilters();
    go(currentScreen);
  });
}

function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  $("theme-icon").src = dark ? "icons/sun.png" : "icons/moon.png";
  $("theme-btn").setAttribute("aria-pressed", String(dark));
}

function loadTheme() {
  let theme = "light";
  try {
    theme = localStorage.getItem(KEY_THEME) === "dark" ? "dark" : "light";
  } catch (e) {
    theme = "light";
  }
  applyTheme(theme);
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(KEY_THEME, next);
  } catch (e) {
    storageOk = false;
    showStorageWarning();
  }
}

function startSplash() {
  const duration = 3000;
  const fill = $("splash-fill");
  const percentEl = $("splash-percent");
  const bar = $("splash-bar");
  const start = performance.now();

  function tick(now) {
    const progress = Math.min(1, (now - start) / duration);
    const percent = Math.round(progress * 100);
    fill.style.width = progress * 100 + "%";
    percentEl.textContent = percent + "%";
    bar.setAttribute("aria-valuenow", percent);
    bar.setAttribute("aria-valuetext", percent + " por cento");

    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      endSplash();
    }
  }

  requestAnimationFrame(tick);
}

function endSplash() {
  const splash = $("splash");
  splash.classList.add("hide");
  setTimeout(function () {
    splash.hidden = true;
    splash.style.display = "none";
  }, 650);
  scheduleNewsletter();
}

function newsletterDone() {
  try {
    return localStorage.getItem(KEY_NEWS_DONE) === "1";
  } catch (e) {
    return false;
  }
}

function scheduleNewsletter() {
  if (newsScheduled || newsShown || newsletterDone()) return;
  newsScheduled = true;
  clearTimeout(newsTimer);
  newsTimer = setTimeout(function () {
    newsTimer = null;
    openModal();
  }, NEWSLETTER_DELAY);
}

function cancelNewsletterTimer() {
  clearTimeout(newsTimer);
  newsTimer = null;
}

function getModalFocusables() {
  const modal = document.querySelector("#modal .modal");
  return Array.prototype.filter.call(
    modal.querySelectorAll("button, input, a[href], [tabindex]:not([tabindex='-1'])"),
    function (el) {
      return !el.disabled && el.offsetParent !== null;
    }
  );
}

function openModal() {
  if (newsShown || newsletterDone()) return;
  const overlay = $("modal");
  if (!overlay.hidden) return;
  newsShown = true;
  cancelNewsletterTimer();
  clearTimeout(closeTimer);
  lastFocus = document.activeElement;
  $("modal-body").hidden = false;
  $("news-ok").hidden = true;
  $("news-error").hidden = true;
  $("news-email").classList.remove("invalid");
  $("news-email").removeAttribute("aria-invalid");
  overlay.hidden = false;
  document.querySelector(".app").inert = true;
  requestAnimationFrame(function () {
    overlay.classList.add("open");
    $("news-email").focus();
  });
}

function closeModal() {
  const overlay = $("modal");
  if (overlay.hidden) return;
  overlay.classList.remove("open");
  document.querySelector(".app").inert = false;
  clearTimeout(closeTimer);
  closeTimer = setTimeout(function () {
    overlay.hidden = true;
    if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus();
  }, 300);
}

function trapFocus(e) {
  if ($("modal").hidden || e.key !== "Tab") return;
  const items = getModalFocusables();
  if (items.length === 0) {
    e.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const inside = items.indexOf(active) !== -1;

  if (e.shiftKey && (active === first || !inside)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !inside)) {
    e.preventDefault();
    first.focus();
  }
}

function showNewsError(text) {
  const el = $("news-error");
  el.textContent = text;
  el.hidden = false;
}

function readSubscribers() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_NEWS_LIST));
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (item) {
      return item && typeof item.email === "string" && typeof item.date === "string";
    });
  } catch (e) {
    return [];
  }
}

function saveSubscriber(email) {
  if (!storageOk) return "error";
  try {
    const list = readSubscribers();
    const exists = list.some(function (item) {
      return normalizeEmail(item.email) === email;
    });
    if (!exists) {
      list.push({ email: email, date: new Date().toISOString() });
      localStorage.setItem(KEY_NEWS_LIST, JSON.stringify(list));
    }
    localStorage.setItem(KEY_NEWS_DONE, "1");
    if (localStorage.getItem(KEY_NEWS_DONE) !== "1") return "error";
    return exists ? "duplicate" : "saved";
  } catch (e) {
    storageOk = false;
    showStorageWarning();
    return "error";
  }
}

function sendNewsletter() {
  const input = $("news-email");
  const email = normalizeEmail(input.value);

  if (!isValidEmail(email)) {
    input.classList.add("invalid");
    input.setAttribute("aria-invalid", "true");
    showNewsError("Digite um e-mail válido, como nome@email.com.");
    input.focus();
    return;
  }

  input.classList.remove("invalid");
  input.removeAttribute("aria-invalid");

  const result = saveSubscriber(email);
  if (result === "error") {
    showNewsError("Não foi possível salvar seu e-mail neste navegador. Verifique o armazenamento e tente de novo.");
    input.focus();
    return;
  }

  $("news-error").hidden = true;
  $("news-ok").textContent = "";
  $("news-ok").insertAdjacentHTML("afterbegin", iconImg("check", "ico-inline") + " ");
  $("news-ok").appendChild(document.createTextNode(result === "duplicate" ? "Este e-mail já estava cadastrado. Obrigado!" : "E-mail cadastrado com sucesso!"));
  $("modal-body").hidden = true;
  $("news-ok").hidden = false;
  $("news-ok").focus();
  setTimeout(closeModal, 1800);
}

document.addEventListener("click", function (e) {
  const nav = e.target.closest("[data-screen]");
  if (nav) {
    go(nav.dataset.screen);
    return;
  }

  const goto = e.target.closest("[data-goto]");
  if (goto) {
    go(goto.dataset.goto);
    return;
  }

  const filter = e.target.closest("[data-filter]");
  if (filter) {
    currentFilter = filter.dataset.filter;
    renderFilters();
    renderEcopoints();
    const again = document.querySelector('[data-filter="' + currentFilter + '"]');
    if (again) again.focus();
    return;
  }

  const reward = e.target.closest("[data-reward]");
  if (reward) {
    redeem(Number(reward.dataset.reward));
    return;
  }

  if (e.target === $("modal")) closeModal();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") closeModal();
  if (e.key === "Enter" && e.target === $("news-email")) sendNewsletter();
  trapFocus(e);
});

window.addEventListener("storage", function (e) {
  if (e.key === null || e.key === KEY_REDEEMS) {
    redeems = loadRedeems();
    refresh();
  }
  if (e.key === null || e.key === KEY_EMAIL) {
    const email = readEmail();
    if (email !== citizenEmail) {
      citizenEmail = email;
      citizen = emptyCitizen();
      if (email) {
        loadCitizen(email).then(refresh, refresh);
      } else {
        refresh();
      }
    }
  }
  if (e.key === null || e.key === KEY_THEME) loadTheme();
  if (e.key === KEY_NEWS_DONE && e.newValue === "1") {
    cancelNewsletterTimer();
    closeModal();
  }
});

$("theme-btn").addEventListener("click", toggleTheme);
$("modal-close").addEventListener("click", closeModal);
$("news-send").addEventListener("click", sendNewsletter);
$("api-retry").addEventListener("click", retryData);
$("schedule-form").addEventListener("submit", submitSchedule);
$("photo-form").addEventListener("submit", submitPhoto);
$("citizen-form").addEventListener("submit", submitCitizen);
$("f-ecopoint").addEventListener("change", fillCategorySelect);
$("f-category").addEventListener("change", updatePreview);
$("f-weight").addEventListener("input", updatePreview);

showStorageWarning();
loadTheme();
go("inicio");
loadData().then(function () {
  renderFilters();
  if (currentScreen === "inicio") renderHome();
  if (currentScreen === "ecopontos") renderEcopoints();
  if (currentScreen === "agendar") renderAgendar();
});
if (citizenEmail) {
  loadCitizen(citizenEmail).then(refresh, refresh);
}
startSplash();


// Ano do copyright no rodapé
(function () {
  const year = document.getElementById("footer-year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
