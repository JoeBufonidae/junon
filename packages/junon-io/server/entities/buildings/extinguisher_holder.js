const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class ExtinguisherHolder extends BaseBuilding {

  onConstructionFinished() {
    super.onConstructionFinished()
    this.container.addProcessor(this)
  }

  unregister() {
    super.unregister()
    this.container.removeProcessor(this)
  }

  // saved contents are restored after construction, so keep the picture in step
  executeTurn() {
    if (this.game.timestamp % Constants.physicsTimeStep !== 0) return
    this.updateDisplay()
  }

  updateDisplay() {
    const isFull = !!this.get(0)
    if (this.isOpen !== isFull) {
      this.isOpen = isFull
      this.onOpenStateChanged()
    }
  }

  interact(user) {
    if (!user.isPlayer()) return
    if (!this.canBeInteracted(user)) {
      user.showError("That doesnt belong to you")
      return
    }

    const held = user.getActiveItem()
    if (held && held.getTypeName() === "FireExtinguisher") {
      if (this.get(0)) return user.showError("The holder is full")
      this.store(user.inventory.retrieve(user.equipIndex))
    } else if (this.get(0)) {
      this.giveTo(user)
    }

    this.updateDisplay()
  }

  // into the held slot if it is free, then any free hotbar slot.
  // With a full hotbar, the held item moves to the inventory to make room.
  giveTo(user) {
    const base = Constants.regularInventoryBaseIndex
    let index = user.equipIndex
    if (index < 0 || user.inventory.get(index)) {
      index = 0
      while (index < base && user.inventory.get(index)) index++
    }

    if (index >= base) {
      index = user.equipIndex < 0 ? 0 : user.equipIndex
      const held = user.inventory.retrieve(index)
      if (!user.inventory.store(held, base)) {
        user.inventory.storeAt(index, held)
        return user.showError("Inventory is full")
      }
    }

    user.inventory.storeAt(index, this.retrieve(0))
    user.setEquipIndex(index)
  }

  getConstantsTable() {
    return "Buildings.ExtinguisherHolder"
  }

  getType() {
    return Protocol.definition().BuildingType.ExtinguisherHolder
  }
}

module.exports = ExtinguisherHolder
