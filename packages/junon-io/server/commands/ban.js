const BaseCommand = require("./base_command")
const Constants = require("../../common/constants")

class Ban extends BaseCommand {

  getUsage() {
    return [
      "Blocks a player from this world until unbanned. Permanent unless days are given",
      "/ban [player] [days] [reason]",
      "ex: /ban kuroro",
      "ex: /ban kuroro 7 griefing",
      "ex: /ban kuroro spamming chat",
    ]
  }

  allowOwnerOnly() {
    return true
  }

  isArgumentRequired() {
    return true
  }

  // same rules as the team menu: owner, game devs, admins, or a role with the Ban permission
  canExecute(caller) {
    if (!caller.isPlayer()) return super.canExecute(caller)

    if (caller.isAdminMode) return true
    if (this.game.isMiniGame()) return false
    if (caller.isSectorOwner() || caller.isGameDev()) return true

    let role = caller.getRole()
    return !!(role && role.isAllowedTo("Ban"))
  }

  async perform(caller, args) {
    const username = args[0]

    // optional: number of days, then the reason (the rest of the words)
    let rest = args.slice(1).filter((word) => word !== "")
    let days
    if (rest.length > 0 && /^\d+$/.test(rest[0])) {
      days = parseInt(rest.shift(), 10)
    }
    const reason = rest.join(" ")

    let targetPlayer = this.game.getPlayerByName(username)
    if (!targetPlayer) {
      caller.showChatError("no such player: " + username)
      return
    }

    if (targetPlayer.isSectorOwner()) {
      caller.showChatError("cannot ban the world owner")
      return
    }

    try {
      let team = targetPlayer.getTeam()
      let result = await team.ban(targetPlayer.getId(), caller, { reason: reason, days: days })
      if (result) {
        let length = days >= 1 ? "for " + Math.min(days, 36500) + " days" : "permanently"
        caller.showChatSuccess("banned " + username + " " + length)
      } else {
        caller.showChatError("unable to ban " + username)
      }
    } catch (e) {
      caller.showChatError("unable to ban " + username)
    }
  }

}

module.exports = Ban
