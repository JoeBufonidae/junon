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

  // into the held slot if it is free, then any free hotbar slot, then the inventory
  giveTo(user) {
    let index = user.equipIndex
    if (index < 0 || user.inventory.get(index)) {
      index = 0
      while (index < Constants.regularInventoryBaseIndex && user.inventory.get(index)) index++
    }
    if (index >= Constants.regularInventoryBaseIndex) {
      const item = this.retrieve(0)
      if (!user.inventory.store(item, Constants.regularInventoryBaseIndex)) {
        this.store(item)
        user.showError("Inventory is full")
      }
      return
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
