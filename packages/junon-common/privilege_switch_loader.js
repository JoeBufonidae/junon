// Loads the privilege switches (ignore mutes / kicks / bans) from the database into the shared switch store.
// Used by BOTH the game server and the matchmaker. A database problem (for example the table not existing yet)
// never throws: the switches that were already loaded stay as they are, and at the start that means everything is OFF.

const Privileges = require("./privileges")

const DEFAULT_INTERVAL_MS = 30 * 1000

let lastRefreshFailed = false

function getModel(model) {
  return model || require("./db/privilege_switch")
}

// true if the switches were loaded, false if reading them failed (nothing is changed then)
async function refreshSwitches(model, log) {
  const report = log || ((message) => console.error(message))
  try {
    const rows = await getModel(model).findAll({ raw: true })
    Privileges.loadSwitches(rows)
    lastRefreshFailed = false
    return true
  } catch (e) {
    // say it once, not every refresh
    if (!lastRefreshFailed) {
      report("[privilege switches] could not read them, keeping the current ones: " + (e && e.message))
    }
    lastRefreshFailed = true
    return false
  }
}

// loads once now, then again every intervalMs. Returns { stop }.
async function startRefreshing(model, intervalMs, log) {
  await refreshSwitches(model, log)
  const timer = setInterval(() => { refreshSwitches(model, log) }, intervalMs || DEFAULT_INTERVAL_MS)
  if (timer.unref) timer.unref()
  return { stop: () => clearInterval(timer) }
}

function resetFailureState() {
  lastRefreshFailed = false
}

module.exports = { DEFAULT_INTERVAL_MS, refreshSwitches, startRefreshing, resetFailureState }
