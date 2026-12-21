const BaseCommand = require("./base_command")
const Service = require("junon-common/privilege_switch_service")
const LOG = require("junon-common/logger")

// /owner [mutes|kicks|bans] [on|off]
// Game devs only, and only for their OWN account: while a switch is ON, mutes / kicks / world bans cannot touch them.
const WORDS = {
  mutes: "ignoreMutes",
  kicks: "ignoreKicks",
  bans: "ignoreBans"
}

class Owner extends BaseCommand {
  getUsage() {
    return [
      "Turns your protection from mutes, kicks and bans on or off (game devs only)",
      "/owner",
      "/owner [mutes/kicks/bans] [on/off]",
      "ex: /owner bans off"
    ]
  }

  isArgumentRequired() {
    return false
  }

  // game devs only, in any world and any mode (it only changes the caller's own account)
  canExecute(caller) {
    if (!caller || !caller.isPlayer || !caller.isPlayer()) return false
    return !!(caller.isGameDev && caller.isGameDev())
  }

  showStatus(caller) {
    const own = Service.listOwn(caller.uid)
    if (!own) {
      caller.showChatError("permission denied")
      return
    }

    const parts = Object.keys(WORDS).map((word) => word + ": " + (own[WORDS[word]] ? "ON" : "OFF"))
    caller.showChatSuccess("protection - " + parts.join(", "))
  }

  async perform(caller, args) {
    const word = args[0]
    const state = args[1]

    if (!word) {
      this.showStatus(caller)
      return
    }

    const power = Object.prototype.hasOwnProperty.call(WORDS, word) ? WORDS[word] : null
    if (!power || (state !== "on" && state !== "off")) {
      this.showUsage(caller)
      return
    }

    try {
      const result = await Service.changeOwn(caller.uid, power, state === "on", undefined, (message) => LOG.error(message))
      if (result.error) {
        caller.showChatError(result.error)
      } else {
        caller.showChatSuccess("protection " + word + ": " + (result.success.enabled ? "ON" : "OFF"))
      }
    } catch (e) {
      LOG.error("[owner command] " + (e && e.message))
      caller.showChatError("Could not save the change.")
    }
  }
}

module.exports = Owner
