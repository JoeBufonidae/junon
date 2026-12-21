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
  //cant accidentally do anything permanent but still retains all other power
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

// The three "ignore" powers can be switched. They are OFF until the account turns them ON.
const SWITCHABLE = Object.freeze(["ignoreMutes", "ignoreKicks", "ignoreBans"])

// The switches the servers are using right now: { uid: { power: true } }. Empty = everything OFF.
// Only ON switches are kept, and only for known accounts and powers.
let loadedSwitches = {}

function setSwitch(uid, power, enabled) {
  if (!hasPower(uid, power)) return false
  if (enabled === true) {
    if (!loadedSwitches[uid]) loadedSwitches[uid] = {}
    loadedSwitches[uid][power] = true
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
    // the database gives 1 / 0 (not true / false), so compare as a number
    if (row) setSwitch(row.uid, row.power, Number(row.enabled) === 1)
  }
}

function getSwitches() {
  const copy = {}
  for (const uid of Object.keys(loadedSwitches)) copy[uid] = Object.assign({}, loadedSwitches[uid])
  return copy
}

// Is this power switched ON for this account? The three ignore powers are OFF until the account turns them ON.
// The other powers are always on for an account that has them.
// "switches" is optional and looks like { uid: { power: true } }.
function isPowerActive(uid, power, switches) {
  if (!hasPower(uid, power)) return false
  if (SWITCHABLE.indexOf(power) === -1) return true
  if (switches === undefined) switches = loadedSwitches
  const own = switches && Object.prototype.hasOwnProperty.call(switches, uid) ? switches[uid] : null
  return !!own && own[power] === true
}

module.exports = { POWERS, getPowers, isPrivileged, hasPower, isPowerActive, setSwitch, loadSwitches, getSwitches }
