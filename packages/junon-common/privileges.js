// Shared list of privileged accounts (game owner, later mods).
// Meant to be used by BOTH the game server and the matchmaker, so the lists can never disagree.
// Nothing calls this yet (step 5a): it only holds the list and answers "does this account have this power?"

const POWERS = Object.freeze([
  "banWorld",
  "globalBan",
  "giveBadge",
  "viewBanList",
  "ignoreMutes",
  "ignoreKicks",
  "ignoreBans",
  "largeWorlds",
  "joinLockedWorld",
  "deleteWorld"
])

// account uid -> list of powers. To add a mod later: add a line here with only the powers they should get.
const ACCOUNTS = new Map([
  ["5t1H4HSXgGRzCw0isgiwxBf2cXn2", POWERS],
  // the old owner keeps every power except deleting worlds, so nothing he does is permanent
  ["jEleFj7LAVhfv8FwLEKejEj6ESx2", POWERS.filter((power) => power !== "deleteWorld")]
])

function getPowers(uid) {
  if (typeof uid !== "string") return []
  const powers = ACCOUNTS.get(uid)
  return powers ? powers.slice() : []
}

function isPrivileged(uid) {
  return getPowers(uid).length > 0
}

function hasPower(uid, power) {
  if (typeof power !== "string") return false
  return getPowers(uid).indexOf(power) !== -1
}

// The switches the servers are using right now: { uid: { power: false } }. Empty = everything ON.
// Only OFF switches are kept, and only for known accounts and powers.
let loadedSwitches = {}

function setSwitch(uid, power, enabled) {
  if (!hasPower(uid, power)) return false
  if (enabled === false) {
    if (!loadedSwitches[uid]) loadedSwitches[uid] = {}
    loadedSwitches[uid][power] = false
  } else if (loadedSwitches[uid]) {
    delete loadedSwitches[uid][power]
    if (Object.keys(loadedSwitches[uid]).length === 0) delete loadedSwitches[uid]
  }
  return true
}

// replaces ALL switches with the given rows: [{ uid, power, enabled }]
function loadSwitches(rows) {
  loadedSwitches = {}
  if (!Array.isArray(rows)) return
  for (const row of rows) {
    if (row) setSwitch(row.uid, row.power, row.enabled)
  }
}

function getSwitches() {
  const copy = {}
  for (const uid of Object.keys(loadedSwitches)) copy[uid] = Object.assign({}, loadedSwitches[uid])
  return copy
}

// Is this power switched ON for this account? Everything is ON by default.
// "switches" is optional and looks like { uid: { power: false } } (the on/off toggles come in step 5d).
function isPowerActive(uid, power, switches) {
  if (!hasPower(uid, power)) return false
  if (switches === undefined) switches = loadedSwitches
  const own = switches && Object.prototype.hasOwnProperty.call(switches, uid) ? switches[uid] : null
  if (own && own[power] === false) return false
  return true
}

module.exports = { POWERS, getPowers, isPrivileged, hasPower, isPowerActive, setSwitch, loadSwitches, getSwitches }
