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
      "also works on players who already left, if they had an account",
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

  // a past member of any team in this world, found by name (case does not matter)
  findOfflineMember(username) {
    const wanted = username.toLowerCase()
    let found = null
    this.game.forEachTeam((team) => {
      if (found) return
      let member = team.getOfflineMembers().find((offline) => offline.name && offline.name.toLowerCase() === wanted)
      if (member) found = { team: team, member: member }
    })
    return found
  }

  async banOffline(caller, username, days, reason) {
    const found = this.findOfflineMember(username)
    if (!found) {
      caller.showChatError("no such player: " + username)
      return
    }

    const member = found.member
    if (member.uid && member.uid === this.game.creatorUid) {
      caller.showChatError("cannot ban the world owner")
      return
    }

    try {
      // once someone has left, an account id is all there is to ban by: a guest's id is random and their ip is not kept
      const hasAccount = await this.game.hasUserAccount(member.uid)
      if (!hasAccount) {
        caller.showChatError(username + " is a guest who already left, so they cannot be banned. Guests can only be banned while they are online")
        return
      }

      const result = await found.team.banOfflineMember(caller, member, { reason: reason, days: days })
      if (result) {
        const length = days >= 1 ? "for " + Math.min(days, 36500) + " days" : "permanently"
        caller.showChatSuccess("banned " + username + " " + length)
      } else {
        caller.showChatError("unable to ban " + username)
      }
    } catch (e) {
      caller.showChatError("unable to ban " + username)
    }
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
      await this.banOffline(caller, username, days, reason)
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
