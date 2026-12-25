const Constants = require('../../../common/constants.json')
const Protocol = require('../../../common/util/protocol')
const BaseBuilding = require("./base_building")

class ExtinguisherHolder extends BaseBuilding {

  hasCustomColors() {
    return true
  }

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

  onStorageChanged(item, index) {
    super.onStorageChanged(item, index)

    const stored = this.get(0)
    this.content = stored ? stored.type.toString() : ""
    this.onStateChanged("content")
  }

  updateDisplay() {
    const item = this.get(0)
    const isFull = !!item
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

    if (!this.isAllowedToView(user)) {
      user.showError("You dont have permission to use this holder")
      return
    }

    if (this.get(0)) {
      this.giveTo(user)
    } else if (user.getActiveItem()) {
      this.store(user.inventory.retrieve(user.equipIndex))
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
