const fs = require("fs")
const os = require("os")
const path = require("path")

const FILE = process.env.ANALYTICS_FILE || path.join(os.homedir(), "analytics", "events.jsonl")
const ALLOWED = new Set(["visit", "new_colony", "boot_sector", "join_minigame", "login_started", "login_completed", "sign_in_cancelled", "sign_in_failed", "new_account", "join_world", "new_game_clicked", "play", "site"])
const ID_PATTERN = /^[0-9a-f-]{36}$/
const MAX_PER_MINUTE = 60

try { fs.mkdirSync(path.dirname(FILE), { recursive: true }) } catch (e) {}

let counts = {}
setInterval(() => { counts = {} }, 60 * 1000).unref()

// Records one anonymous event. Never throws, never stores IPs, tokens, names or emails.
function track(event, data) {
  try {
    if (!ALLOWED.has(event)) return
    data = data || {}
    let anon = (typeof data.anonId === "string" && ID_PATTERN.test(data.anonId)) ? data.anonId : null
    if (!anon) return
    counts[anon] = (counts[anon] || 0) + 1
    if (counts[anon] > MAX_PER_MINUTE) return
    let row = { t: new Date().toISOString(), e: event, a: anon, m: !!(data.idToken || data.loggedIn) }
    if (data.isTutorial) row.tut = true
    if (data.source === "homepage" || data.source === "save_world") row.s = data.source
    if (typeof data.region === "string") row.r = data.region.slice(0, 16)
    if (event === "visit" && typeof data.online === "number" && data.online >= 0) row.o = Math.min(Math.round(data.online), 100000)
    if (event === "visit" && typeof data.worlds === "number" && data.worlds >= 0) row.w = Math.min(Math.round(data.worlds), 100000)
    if (event === "play" && typeof data.others === "number" && data.others >= 0) row.n = Math.min(Math.round(data.others), 1000)
    if (event === "play" && data.serverEnded === true) row.x = true
    if (event === "visit" && typeof data.ref === "string" && /^[a-z0-9.-]{1,80}$/.test(data.ref)) row.rf = data.ref
    if (event === "visit" && typeof data.src === "string" && /^[a-z0-9_.-]{1,40}$/.test(data.src)) row.sr = data.src
    if (typeof data.visitId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.visitId)) row.vs = data.visitId.toLowerCase()
    if (event === "join_world") {
      if (data.via === "world_list" || data.via === "sector_list") row.v = data.via
      if (["peaceful", "survival", "hardcore", "pvp", "none"].indexOf(data.gameMode) !== -1) row.g = data.gameMode
      if (data.isPrivate === true) row.p = true
    }
    if (event === "boot_sector") {
      if (["peaceful", "survival", "hardcore", "pvp", "none"].indexOf(data.gameMode) !== -1) row.g = data.gameMode
      if (data.isPrivate === true) row.p = true
    }
    if (event === "play" || event === "site") {
      if (typeof data.seconds === "number" && data.seconds >= 0 && data.seconds <= 86400) row.d = Math.round(data.seconds)
      if (["peaceful", "survival", "hardcore", "pvp", "none"].indexOf(data.gameMode) !== -1) row.g = data.gameMode
      if (data.isPrivate === true) row.p = true
    }
    fs.appendFile(FILE, JSON.stringify(row) + "\n", () => {})
  } catch (e) {}
}

module.exports = { track }
