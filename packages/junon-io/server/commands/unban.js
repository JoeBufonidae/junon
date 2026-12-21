const BaseCommand = require("./base_command")

class Unban extends BaseCommand {

  getUsage() {
    return [
      "Lets a banned player back into this world",
      "/unban [player]",
      "ex: /unban kuroro",
    ]
  }

  allowOwnerOnly() {
    return true
  }

  isArgumentRequired() {
    return true
  }

  // same rules as /ban
  canExecute(caller) {
    if (!caller.isPlayer()) return false

    if (caller.isAdminMode) return true
    if (this.game.isMiniGame()) return false
    if (caller.isSectorOwner() || caller.isGameDev()) return true

    let role = caller.getRole()
    return !!(role && role.isAllowedTo("Ban"))
  }

  async perform(caller, args) {
    const username = args[0]
    const wanted = username.toLowerCase()

    // bans are listed by the name saved when the player was banned (guests have none)
    let bans = this.sector.sectorBans || []
    let ban = bans.find((sectorBan) => {
      return sectorBan.username && sectorBan.username.toLowerCase() === wanted
    })

    if (!ban) {
      caller.showChatError("no banned player named " + username)
      return
    }

    try {
      let result = await caller.getTeam().unban(ban.id, caller)
      if (result) {
        caller.showChatSuccess("unbanned " + username)
      } else {
        caller.showChatError("unable to unban " + username)
      }
    } catch (e) {
      caller.showChatError("unable to unban " + username)
    }
  }

}

module.exports = Unban
