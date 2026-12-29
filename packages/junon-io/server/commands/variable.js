const BaseCommand = require("./base_command")
const Constants = require("../../common/constants")
const Protocol = require('../../common/util/protocol')

class Variable extends BaseCommand {
  getUsage() {
    return [
      "Manages and stores variables",
      "/variable list",
      "/variable set [name] [value]",
      "/variable delete [name]",
      "/variable gain [name] [amount]",
      "/variable lose [name] [amount]",
      "/variable usage",
      "/variable info [name]",
      "/variable names",
      "\n",
      "ex. /variable set powerlevel 10",
      "Add $ to variable name in command blocks to access value",
      "$powerlevel will have value of 10"
    ]
  }

  allowOwnerOnly() {
    return true
  }

  getReservedVariableNames() {
    return {
      "player": true,
      "playerId": true,
      "playerRole": true,
      "entityId": true,
      "entityType": true,
      "count": true,
      "itemType": true,
      "message": true,
      "attackingPlayer": true,
      "attackingPlayerRole": true,
      "attackingMob": true,
      "killingPlayer": true,
      "killingPlayerRole": true,
      "killingMob": true,
      "type": true,
      "remaining": true,
      "team": true,
      "region": true,
      "previous": true,
      "current": true,
      "delta": true,
      "corpseType": true,
      "corpseId": true,
      "foodType": true,
      "mobType": true,
      "seconds": true,
      "$storageId": true,
      "$storageType": true,
      "$itemType": true,
      "variables": true
    }
  }

  hasInvalidCharacter(key) {
    return key.match(/[^a-zA-Z0-9_$]/)
  }

  perform(caller, args) {
    let subcommand = args[0]
    let key
    let value
    let amount

    switch(subcommand) {
      case "list":
        let result = []
        for (let key in this.sector.eventHandler.variables) {
          if (key === "variables") continue
          let value = this.sector.eventHandler.variables[key]
          result.push([key, value].join("="))
        }

        if (result.length > 0) {
          caller.showChatSuccess(result.join(", "))
        } else {
          caller.showChatError("No variables")
        }
        
        break
      case "set":
        key = args[1]
        value = args.slice(2).join(" ") || ""
        value = value.substring(0, 100000)

        if (this.getReservedVariableNames()[key]) {
          caller.showChatError("Cannot use reserved variable name")
        } else if (this.hasInvalidCharacter(key)) {
          caller.showChatError("Invalid variable name")
        } else if (key) {
          let error = this.sector.eventHandler.setVariable(key, value)
          if (error) {
            caller.showChatError(error)
          } else {
            caller.showChatSuccess([key, value].join("="))
          }
        }

        break
      case "delete":
        key = args[1]

        this.sector.eventHandler.removeVariable(key)
        caller.showChatSuccess("Removed variable: " + key)

        break
      case "gain":
        key = args[1]
        amount = parseInt(args[2])

        if (!this.sector.eventHandler.hasVariable(key)) {
          caller.showChatError("no such variable")
          return
        }

        value = this.sector.eventHandler.getVariable(key)
        if (isNaN(value) || isNaN(amount) || value === "") {
          caller.showChatError("invalid operation")
        } else {
          value = parseInt(value) + parseInt(amount)
          this.sector.eventHandler.setVariable(key, value.toString())
          caller.showChatSuccess([key, value].join("="))
        }
        break
      case "lose":
        key = args[1]
        amount = parseInt(args[2])

        if (!this.sector.eventHandler.hasVariable(key)) {
          caller.showChatError("no such variable")
          return
        }

        value = this.sector.eventHandler.getVariable(key)
        if (isNaN(value) || isNaN(amount) || value === "") {
          caller.showChatError("invalid operation")
        } else {
          value = parseInt(value) - parseInt(amount)
          this.sector.eventHandler.setVariable(key, value.toString())
          caller.showChatSuccess([key, value].join("="))
        }

        break
      case "usage": {
        let eventHandler = this.sector.eventHandler
        let limits = eventHandler.getVariableLimits()
        let maxChars = limits.maxTotalChars
        let usedChars = eventHandler.variableCharsUsed
        let overheadChars = eventHandler.variableCount * limits.overheadChars
        let toMB = (chars) => (chars / 1000000).toFixed(2)
        let toPercent = (chars) => (chars / maxChars * 100).toFixed(2) + "%"
        let toUsagePercent = (chars) => (usedChars > 0 ? chars / usedChars * 100 : 0).toFixed(2) + "%"

        caller.showChatSuccess("Variable storage: " + toMB(usedChars) + "/" + toMB(maxChars) + " MB (" + toPercent(usedChars) + " full)")
        caller.showChatSuccess("Variable count: " + eventHandler.variableCount)
        caller.showChatSuccess("Usage breakdown: names " + toUsagePercent(eventHandler.variableNameCharsUsed) + ", values " + toUsagePercent(eventHandler.variableValueCharsUsed) + ", overhead " + toUsagePercent(overheadChars) + " (" + limits.overheadChars + " per variable)")
        break
      }
      case "info": {
        key = args[1]
        let eventHandler = this.sector.eventHandler

        if (!key) {
          caller.showChatError("Usage: /variable info [name]")
        } else if (!eventHandler.hasVariable(key)) {
          caller.showChatError("no such variable")
        } else {
          value = String(eventHandler.getVariable(key))
          let total = eventHandler.getVariableCost(key, value)
          let overheadChars = eventHandler.getVariableLimits().overheadChars

          caller.showChatSuccess("Variable \"" + key + "\":")
          caller.showChatSuccess("Chars used: " + total + " (" + key.length + " name, " + value.length + " content, " + overheadChars + " overhead)")
          caller.showChatSuccess("Value: " + value)
        }
        break
      }
      case "names": {
        let names = String(this.sector.eventHandler.getVariable("variables") || "").split(" ").filter((name) => name)
        if (names.length === 0) {
          caller.showChatSuccess("No variables yet")
        } else {
          caller.showChatSuccess("Variable names (" + names.length + "): " + names.join(", "))
        }
        caller.showChatSuccess("You can refer to this list in command blocks through $variables")
        break
      }
      default:
        caller.showChatError("No such subcommand " + subcommand)
    }


  }
}
module.exports = Variable