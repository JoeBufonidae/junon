const BaseMenu = require("./base_menu")

class OxygenAnalyzerMenu extends BaseMenu {

  open(options = {}) {
    super.open(options)
    this.entity = options.entity
    this.render()
  }

  render() {
    this.el.querySelector(".oxygen_report").innerText = this.getText()
  }

  getText() {
    if (!this.entity.content) return "> connecting..."

    const r = JSON.parse(this.entity.content)
    if (r.powered === false) return "> no power"
    if (!r.connected) return "> no oxygen system connected"

    const use = r.roomUse + r.cropUse + r.breathing + r.suitUse
    const net = r.production - use
    const lines = [
      "> oxygen: " + r.stored + "/" + r.capacity,
      "> production: " + r.production,
      "> consumption: " + use,
      "> rooms " + r.roomUse + ", crops " + r.cropUse + ", breathing " + r.breathing + ", suits " + r.suitUse,
      "> generators: " + r.working + "/" + r.generators + " online",
      "> tanks: " + r.tanks + ", suit stations: " + r.stations,
      "> rooms: " + r.airedRooms + "/" + r.rooms + " oxygenated, " + r.tiles + " tiles",
      "> crops: " + r.crops
    ]
    if (net < 0) lines.push("> WARNING: empty in " + Math.ceil(r.stored / -net) * 3 + "s")
    return lines.join("\n")
  }

}

module.exports = OxygenAnalyzerMenu
