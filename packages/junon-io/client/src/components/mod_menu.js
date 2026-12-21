const ClientHelper = require("../util/client_helper")
const Config = require('junon-common/config')
const ModeratorGiveableBadges = require('junon-common/moderator_giveable_badges')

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
    this.bodyEl = this.menuEl.querySelector(".mod_menu_body")
    this.rowsEl = this.menuEl.querySelector(".mod_switch_rows")
    this.infoEl = this.menuEl.querySelector("#mod_menu_info")
    this.switches = {}
    this.isBusy = false

    this.menuEl.querySelector(".cancel_btn").addEventListener("click", this.close.bind(this))
    this.buildWorldSection()
    this.buildBadgeSection()
    this.buildLockedSection()
  }

  open() {
    document.body.appendChild(this.menuEl)
    this.menuEl.style.display = "block"
    this.refresh()
    this.loadLockedWorlds()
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

  buildWorldSection() {
    const section = document.createElement("div")
    section.innerHTML =
      "<div class='mod_section'>" +
        "<div class='mod_section_title'>Find a world</div>" +
        "<div class='mod_row'>" +
          "<input type='text' class='mod_input mod_find_input' placeholder='World name or full player name'>" +
          "<button class='mod_find_btn ui_btn'>Search</button>" +
        "</div>" +
        "<div class='mod_find_results'></div>" +
      "</div>" +
      "<div class='mod_section'>" +
        "<div class='mod_section_title'>World actions</div>" +
        "<input type='text' class='mod_input mod_world_input' placeholder='World link or ID'>" +
        "<input type='text' class='mod_input mod_world_reason' placeholder='Reason (optional)'>" +
        "<div class='mod_row'>" +
          "<button class='mod_lock_btn ui_btn'>Lock</button>" +
          "<button class='mod_unlock_btn ui_btn'>Unlock</button>" +
        "</div>" +
        "<div class='mod_section_title mod_danger_title'>Ban world</div>" +
        "<label class='mod_check'><input type='checkbox' class='mod_ban_owner' checked> Also ban the owner</label>" +
        "<div class='mod_row'>" +
          "<input type='number' min='1' class='mod_input mod_ban_days' placeholder='Ban days (blank = permanent)'>" +
          "<button class='mod_ban_world_btn ui_btn'>Ban World (delete)</button>" +
        "</div>" +
        "<p class='mod_world_status'></p>" +
      "</div>"

    this.bodyEl.appendChild(section)
    this.worldEl = section

    section.querySelector(".mod_find_btn").addEventListener("click", () => { this.findWorlds() })
    section.querySelector(".mod_find_input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault()
        e.stopPropagation()
        this.findWorlds()
      }
    })
    section.querySelector(".mod_lock_btn").addEventListener("click", () => { this.worldAction("lock_world") })
    section.querySelector(".mod_unlock_btn").addEventListener("click", () => { this.worldAction("unlock_world") })
    section.querySelector(".mod_ban_world_btn").addEventListener("click", () => { this.worldAction("ban_world") })
  }

  async findWorlds() {
    const results = this.worldEl.querySelector(".mod_find_results")
    const query = this.worldEl.querySelector(".mod_find_input").value.trim()
    if (!query) {
      results.textContent = "Enter a world name or player name."
      return
    }

    results.textContent = "Searching..."
    const idToken = await this.main.getFirebaseIdToken()
    if (!idToken) {
      results.textContent = "Please log in."
      return
    }

    const data = await this.post("find_worlds", { idToken: idToken, query: query })
    if (data.error || !data.worlds) {
      results.textContent = data.error || "Something went wrong."
      return
    }

    results.textContent = data.worlds.length ? "" : "No worlds found."
    data.worlds.forEach((world) => {
      const row = document.createElement("button")
      row.className = "ui_btn"
      row.style.cssText = "display: block; width: 100%; margin-top: 5px; text-align: left"
      row.textContent = world.name + " | by " + world.owner + " | " + world.gameMode + " | day " + world.daysAlive +
        (world.isLocked ? " | LOCKED" : (world.isPrivate ? " | private" : ""))
      row.addEventListener("click", () => {
        this.worldEl.querySelector(".mod_world_input").value = world.uid
        this.worldEl.querySelector(".mod_world_status").innerText = "Selected: " + world.name + " by " + world.owner
      })
      results.appendChild(row)
    })
  }

  getWorldId() {
    const text = this.worldEl.querySelector(".mod_world_input").value.trim()
    const match = text.match(/[?&]e=([^&#]+)/)
    return match ? decodeURIComponent(match[1]) : text
  }

  async worldAction(route) {
    if (this.isBusy) return

    const status = this.worldEl.querySelector(".mod_world_status")
    const sectorUid = this.getWorldId()
    if (!sectorUid) {
      status.innerText = "Enter a world link or ID."
      return
    }

    const banOwner = this.worldEl.querySelector(".mod_ban_owner").checked
    const dayCount = this.worldEl.querySelector(".mod_ban_days").value
    const reason = this.worldEl.querySelector(".mod_world_reason").value

    if (route === "lock_world" && !window.confirm("Lock world " + sectorUid + "? Players will be removed. A guest world gets deleted.")) return
    if (route === "ban_world") {
      const owner = banOwner ? " The owner will be banned " + (dayCount ? "for " + dayCount + " days." : "permanently.") : ""
      if (!window.confirm("PERMANENTLY DELETE world " + sectorUid + "?" + owner + " This cannot be undone.")) return
    }

    this.isBusy = true
    try {
      const idToken = await this.main.getFirebaseIdToken()
      if (!idToken) {
        status.innerText = "Please log in."
        return
      }

      status.innerText = "Working..."
      const data = await this.post(route, { idToken: idToken, sectorUid: sectorUid, reason: reason, banOwner: banOwner, dayCount: dayCount })

      if (data.error || !data.success) {
        status.innerText = data.error || "Something went wrong."
        return
      }

      status.innerText = typeof data.success === "string" ? data.success : (route === "lock_world" ? "World locked." : "World unlocked.")
      this.loadLockedWorlds()
    } finally {
      this.isBusy = false
    }
  }

  buildBadgeSection() {
    const section = document.createElement("div")
    section.className = "mod_section"
    section.innerHTML =
      "<div class='mod_section_title'>Badges</div>" +
      "<input type='text' class='mod_input mod_badge_user' placeholder='Full username'>" +
      "<div class='mod_row'>" +
        "<select class='mod_input mod_badge_select'></select>" +
      "</div>" +
      "<div class='mod_row'>" +
        "<button class='mod_badge_give ui_btn'>Give</button>" +
        "<button class='mod_badge_remove ui_btn'>Remove</button>" +
      "</div>" +
      "<p class='mod_badge_status'></p>"

    const select = section.querySelector(".mod_badge_select")
    ModeratorGiveableBadges.forEach((badge) => {
      const option = document.createElement("option")
      option.value = badge.id
      option.textContent = badge.name
      select.appendChild(option)
    })

    this.bodyEl.appendChild(section)

    const run = async (route) => {
      const status = section.querySelector(".mod_badge_status")
      const username = section.querySelector(".mod_badge_user").value.trim()
      if (!username) {
        status.innerText = "Enter a username."
        return
      }

      const idToken = await this.main.getFirebaseIdToken()
      if (!idToken) {
        status.innerText = "Please log in."
        return
      }

      status.innerText = "Working..."
      const data = await this.post(route, { idToken: idToken, username: username, badgeId: select.value })
      status.innerText = data.error || data.success || "Something went wrong."
    }

    section.querySelector(".mod_badge_give").addEventListener("click", () => { run("give_badge") })
    section.querySelector(".mod_badge_remove").addEventListener("click", () => { run("remove_badge") })
  }

  buildLockedSection() {
    const section = document.createElement("div")
    section.className = "mod_section"
    section.innerHTML =
      "<div class='mod_section_title'>Locked worlds</div>" +
      "<div class='mod_row'>" +
        "<button class='mod_locked_refresh ui_btn'>Refresh</button>" +
      "</div>" +
      "<div class='mod_locked_list'></div>" +
      "<p class='mod_locked_status'></p>"

    this.bodyEl.appendChild(section)
    this.lockedEl = section
    section.querySelector(".mod_locked_refresh").addEventListener("click", () => { this.loadLockedWorlds() })
  }

  async loadLockedWorlds() {
    const list = this.lockedEl.querySelector(".mod_locked_list")
    const idToken = await this.main.getFirebaseIdToken()
    if (!idToken) {
      list.textContent = "Please log in."
      return
    }

    const data = await this.post("locked_worlds", { idToken: idToken })
    if (data.error || !data.worlds) {
      list.textContent = data.error || "Something went wrong."
      return
    }

    list.textContent = data.worlds.length ? "" : "No locked worlds."
    data.worlds.forEach((world) => {
      const row = document.createElement("div")
      row.className = "mod_locked_row"

      const info = document.createElement("div")
      info.className = "mod_locked_info"

      const title = document.createElement("div")
      title.className = "mod_locked_name"
      title.textContent = world.name + " (" + world.uid + ")"

      const meta = document.createElement("div")
      meta.className = "mod_locked_meta"
      const date = world.createdAt ? new Date(world.createdAt).toLocaleDateString() : ""
      meta.textContent = "Owner: " + world.owner + " | Locked by: " + world.lockedBy + " | " + date + " | Reason: " + world.reason

      info.appendChild(title)
      info.appendChild(meta)

      const unlock = document.createElement("button")
      unlock.className = "ui_btn"
      unlock.textContent = "Unlock"
      unlock.addEventListener("click", () => { this.unlockFromList(world) })

      row.appendChild(info)
      row.appendChild(unlock)
      list.appendChild(row)
    })
  }

  async unlockFromList(world) {
    if (this.isBusy) return
    const status = this.lockedEl.querySelector(".mod_locked_status")

    this.isBusy = true
    try {
      const idToken = await this.main.getFirebaseIdToken()
      if (!idToken) {
        status.innerText = "Please log in."
        return
      }

      status.innerText = "Working..."
      const data = await this.post("unlock_world", { idToken: idToken, sectorUid: world.uid })
      if (data.error || !data.success) {
        status.innerText = data.error || "Something went wrong."
        return
      }

      status.innerText = "Unlocked " + world.name + "."
    } finally {
      this.isBusy = false
    }

    this.loadLockedWorlds()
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
