const BaseCommand = require("./base_command")
const Constants = require("../../common/constants")

class Ban extends BaseCommand {

  getUsage() {
    return [
      "Permanently blocks a player from this world until manually unbanned",
      "/ban [player]",
      "ex: /ban kuroro",
    ]
  }

  allowOwnerOnly() {
    return true
  }

  isArgumentRequired() {
    return true
  }

  async perform(caller, args) {
    const username = args[0]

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
      let result = await team.ban(targetPlayer.getId(), caller)
      if (result) {
        caller.showChatSuccess("banned " + username)
      } else {
        caller.showChatError("unable to ban " + username)
      }
    } catch (e) {
      caller.showChatError("unable to ban " + username)
    }
  }

}

module.exports = Ban
