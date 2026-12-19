const BaseCommand = require("./base_command")
const Constants = require("../../common/constants")
const Protocol = require('../../common/util/protocol')

class Mute extends BaseCommand {
  getUsage() {
    return [
      "Revokes chatting permissions from a player",
      "/mute [player]",
      "ex: /mute kuroro"
    ]
  }

  allowOwnerOnly() {
    return true
  }

  perform(caller, args) {
    const selector = args[0]

    let players = this.getPlayersBySelector(selector)

    players.forEach((player) => {
      if (player.canBeMuted()) {
        player.mute()
        player.showChatError("You have been muted")
        caller.showChatSuccess(player.getName() + " has been muted")
      } else {
        caller.showChatError("unable to mute " + player.getName())
        if (!player.isSectorOwner() && require("junon-common/privileges").isPowerActive(player.uid, "ignoreMutes")) {
          player.showChatError(caller.getName() + " tried to mute you, but Ignore mutes blocked it")
        }
      }
    })    
  }
}

module.exports = Mute
