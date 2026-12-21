const SocketUtil = require("./../util/socket_util")
const BaseMenu = require("./base_menu")
const Constants = require("./../../../common/constants.json")
const FirebaseClientHelper = require('./../util/firebase_client_helper')

class UserProfileMenu extends BaseMenu {
  onMenuConstructed() {
  }

  initListeners() {
    super.initListeners()

    document.querySelector(".visit_colony_btn").addEventListener("click", this.onVisitColonyBtnClick.bind(this), true)
    document.querySelector(".user_colonies").addEventListener("click", this.onUserColoniesClick.bind(this), true)
    document.querySelector("#user_profile_menu .last_online").addEventListener("click", this.onLastOnlineClick.bind(this), true)
  }

  onVisitColonyBtnClick() {
    if (this.userData) {
      let sector = this.userData.sector

      let data = {
        name: sector.name,
        daysAlive: (sector.dayCount != null ? sector.dayCount : (sector.daysAlive != null ? sector.daysAlive : "?")),
        sectorId: sector.uid
      }

      this.getGameExplorer().visitSector(data)
    }
  }

  onUserColoniesClick(e) {
    let colonyEntry = e.target.closest('.user_colony_entry')
    if (colonyEntry) {
      let sectorUid = colonyEntry.dataset.uid
      let daysAlive = colonyEntry.dataset.days
      let data = {
        name: colonyEntry.querySelector(".user_colony_name").innerText,
        daysAlive: daysAlive,
        sectorId: sectorUid
      }
      this.getGameExplorer().visitSector(data)
    }
  }

  getGameExplorer() {
    return this.game.main.gameExplorer
  }

  async open(options = {}) {
    options.dontCloseMenus = true

    super.open(options)

    this.uid = options.uid
    this.username = options.username

    if (this.uid) {
      document.querySelector("#user_profile_menu .guest_account_label").style.display = 'none'

      let result = await this.game.main.getUserRecord(this.uid)
      if (!result.error) {
        this.userData = result
        this.renderAccount()
      } else {
        this.userData = null
        this.renderAnonymous()
      }
    } else {
      this.userData = null
      this.renderAnonymous()
    }
  }

  renderAccount() {
    let sector = this.userData.sector
    let colonies = this.userData.saves

    document.querySelector("#user_profile_menu .username_header").innerText = this.username
    document.querySelector("#user_profile_menu .user_profile_details").style.display = 'block'

    if (sector && !sector.isPrivate) {
      document.querySelector("#user_profile_menu .visit_colony_btn").style.display = 'inline-block'
      document.querySelector("#user_profile_menu .colony_name").innerText = sector.name
      document.querySelector("#user_profile_menu .colony_day_count").innerText = (sector.dayCount != null ? sector.dayCount : (sector.daysAlive != null ? sector.daysAlive : "?"))
    } else {
      document.querySelector("#user_profile_menu .visit_colony_btn").style.display = 'none'
    }

    this.showFullLastOnline = false
    this.renderLastOnline()

    document.querySelector(".user_colonies").innerHTML = ""

    let isMe = this.game.main.user && this.game.main.user.uid === this.userData.uid 

    for (let sectorUid in colonies) {
      let colony = colonies[sectorUid]

      if (colony.isPrivate) {
      } else {
        this.createColonyEntry(colony)
      }
    }
  }

  canToggleLastOnline() {
    return !!(this.userData && !this.userData.isOnline && this.userData.lastOnlineAt)
  }

  onLastOnlineClick() {
    if (!this.canToggleLastOnline()) return

    this.showFullLastOnline = !this.showFullLastOnline
    this.renderLastOnline()
  }

  renderPlaytime() {
    let el = document.querySelector("#user_profile_menu .playtime")
    if (!el || !this.userData) return
    let s = this.userData.playtimeSeconds || 0
    let h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
    el.querySelector(".playtime_value").innerText = h > 0 ? h + "h " + m + "m" : m + "m"
    let help = el.querySelector(".playtime_help")
    if (this.userData.playtimeSince) {
      help.style.display = ""
      help.querySelector(".playtime_tip").innerText = "Playtime is calculated since " + this.userData.playtimeSince + " for accounts made before that day."
    } else {
      help.style.display = "none"
    }
  }

  renderLastOnline() {
    this.renderPlaytime()
    let el = document.querySelector("#user_profile_menu .last_online")
    let valueEl = el.querySelector(".last_online_value")

    if (this.showFullLastOnline && this.canToggleLastOnline()) {
      valueEl.innerText = new Date(this.userData.lastOnlineAt).toLocaleString()
    } else {
      valueEl.innerText = this.getLastOnlineText()
    }

    el.style.cursor = this.canToggleLastOnline() ? 'pointer' : ''
  }

  getLastOnlineText() {
    if (this.userData.isOnline) return "Online now"
    if (!this.userData.lastOnlineAt) return "Unknown"

    let then = new Date(this.userData.lastOnlineAt)
    let minutes = Math.floor((Date.now() - then.getTime()) / 60000)
    if (minutes < 1) return "Just now"
    if (minutes < 60) return minutes + (minutes === 1 ? " minute ago" : " minutes ago")

    let hours = Math.floor(minutes / 60)
    if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago")

    let days = Math.floor(hours / 24)
    if (days < 30) return days + (days === 1 ? " day ago" : " days ago")

    return then.toLocaleDateString()
  }

  createColonyEntry(colony) {
    let entry = "<div class='user_colony_entry' data-uid='" + colony.uid + "' data-days='" + colony.daysAlive + "'>" + 
                  "<div class='user_colony_name'>" + colony.name + "</div>" +    
                  "<div class='user_colony_visit_btn ui_btn'>" + i18n.t('Visit') + "</div>" +    
                  "<div class='user_colony_day_count'>" + colony.daysAlive + " " + i18n.t('Days') + "</div>" +    
                "</div>"

    document.querySelector(".user_colonies").innerHTML += entry
  }

  renderAnonymous() {
    document.querySelector("#user_profile_menu .username_header").innerText = this.username
    document.querySelector("#user_profile_menu .user_profile_details").style.display = 'none'
    document.querySelector("#user_profile_menu .visit_colony_btn").style.display = 'none'

    document.querySelector("#user_profile_menu .guest_account_label").style.display = 'block'
  }

}



module.exports = UserProfileMenu 