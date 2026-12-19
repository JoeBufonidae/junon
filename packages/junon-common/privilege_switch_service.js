// The rules for reading and changing the ignore switches (ignore mutes / kicks / bans).
// An account can only touch its OWN switches, and only these three powers. Used by the matchmaker routes,
// kept here (no server code) so it can be unit tested.

const Privileges = require("./privileges")

const TOGGLEABLE_POWERS = Object.freeze(["ignoreMutes", "ignoreKicks", "ignoreBans"])

function getModel(model) {
  return model || require("./db/privilege_switch")
}

// { ignoreMutes: true, ... } for this account (true = ON), or null if the account is not privileged
function listOwn(uid) {
  if (!Privileges.isPrivileged(uid)) return null
  const result = {}
  for (const power of TOGGLEABLE_POWERS) {
    if (Privileges.hasPower(uid, power)) {
      result[power] = Privileges.isPowerActive(uid, power)
    }
  }
  return result
}

// Saves to the database FIRST; the in-memory copy only changes if the save worked.
// ON = a row is saved. OFF = the row is deleted (a missing row means OFF, which is the default).
async function changeOwn(uid, power, enabled, model, log) {
  if (!Privileges.isPrivileged(uid)) return { error: "Invalid credentials." }
  if (TOGGLEABLE_POWERS.indexOf(power) === -1 || !Privileges.hasPower(uid, power)) {
    return { error: "That switch cannot be changed." }
  }
  if (typeof enabled !== "boolean") return { error: "Invalid value." }

  try {
    const Model = getModel(model)
    if (enabled) {
      await Model.upsert({ uid: uid, power: power, enabled: true })
    } else {
      await Model.destroy({ where: { uid: uid, power: power } })
    }
  } catch (e) {
    if (log) log("[privilege switches] could not save " + power + ": " + (e && e.message))
    return { error: "Could not save the change." }
  }

  Privileges.setSwitch(uid, power, enabled)
  return { success: { power: power, enabled: enabled } }
}

module.exports = { TOGGLEABLE_POWERS, listOwn, changeOwn }
