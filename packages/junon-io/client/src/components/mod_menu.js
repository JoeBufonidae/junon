const ClientHelper = require("../util/client_helper")
const Config = require('junon-common/config')

// Homepage mod menu. For now: the three "protection" switches (ignore mutes / kicks / bans).
// The server decides everything; this menu only shows what the server says and asks it to change one switch.
const SWITCHES = [
  { power: "ignoreMutes", label: "Ignore mutes" },
  { power: "ignoreKicks", label: "Ignore kicks" },
  { power: "ignoreBans", label: "Ignore bans" }
]

class ModMenu {
  constructor(main) {
    this.main = main
    this.menuEl = document.querySelector("#mod_menu_container")
    this.rowsEl = this.menuEl.querySelector(".mod_switch_rows")
    this.infoEl = this.menuEl.querySelector("#mod_menu_info")
    this.switches = {}
    this.isBusy = false

    this.menuEl.querySelector(".cancel_btn").addEventListener("click", this.close.bind(this))
  }

  open() {
    this.menuEl.style.display = "block"
    this.refresh()
  }

  close() {
    this.menuEl.style.display = "none"
  }

  setInfo(text) {
    this.infoEl.innerText = text || ""
  }

  post(route, body) {
    return new Promise((resolve) => {
      ClientHelper.httpPost(Config[env].matchmakerUrl + route, body, {
        success: (result) => {
          try {
            resolve(JSON.parse(result))
          } catch(e) {
            resolve({ error: "Something went wrong." })
          }
        },
        error: () => {
          resolve({ error: "Could not reach the server." })
        }
      })
    })
  }

  async refresh() {
    this.setInfo("Loading...")

    const idToken = await this.main.getFirebaseIdToken()
    if (!idToken) {
      this.rowsEl.innerHTML = ""
      this.setInfo("Please log in.")
      return
    }

    const data = await this.post("my_privilege_switches", { idToken: idToken })
    if (data.error || !data.success) {
      this.rowsEl.innerHTML = ""
      this.setInfo(data.error || "Something went wrong.")
      return
    }

    this.switches = data.success
    this.render()
    this.setInfo("")
  }

  render() {
    this.rowsEl.innerHTML = ""

    SWITCHES.forEach((entry) => {
      if (!Object.prototype.hasOwnProperty.call(this.switches, entry.power)) return

      const isOn = this.switches[entry.power] === true

      const row = document.createElement("div")
      row.className = "mod_switch_row"

      const label = document.createElement("span")
      label.textContent = entry.label

      const button = document.createElement("button")
      button.className = "mod_switch_btn ui_btn " + (isOn ? "on" : "off")
      button.textContent = isOn ? "ON" : "OFF"
      button.addEventListener("click", () => { this.toggle(entry.power) })

      row.appendChild(label)
      row.appendChild(button)
      this.rowsEl.appendChild(row)
    })
  }

  async toggle(power) {
    if (this.isBusy) return
    this.isBusy = true

    try {
      const idToken = await this.main.getFirebaseIdToken()
      if (!idToken) {
        this.setInfo("Please log in.")
        return
      }

      this.setInfo("Saving...")
      const wanted = this.switches[power] !== true
      const data = await this.post("set_privilege_switch", { idToken: idToken, power: power, enabled: wanted })

      if (data.error || !data.success) {
        this.setInfo(data.error || "Something went wrong.")
        return
      }

      this.switches[power] = data.success.enabled === true
      this.render()
      this.setInfo("Saved.")
    } finally {
      this.isBusy = false
    }
  }
}

module.exports = ModMenu
