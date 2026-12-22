const ClientHelper = require("../util/client_helper")
const KeyboardMap = require("../entities/keyboard_map")
const Cookies = require("js-cookie")
const Constants = require("./../../../common/constants.json")
const Helper = require("./../../../common/helper")
const Config = require("junon-common/config")

class BanManager {
  constructor(main) {
    this.main = main
    this.game = main.game

    this.initListeners()
  }

  initListeners() {
    document.querySelector(".global_ban_btn").addEventListener("click", this.onGlobalBanBtnClick.bind(this))

    let saveBtn = document.querySelector(".global_ban_save_btn")
    if (saveBtn) saveBtn.addEventListener("click", this.saveEdit.bind(this))
    let cancelEditBtn = document.querySelector(".global_ban_cancel_edit_btn")
    if (cancelEditBtn) cancelEditBtn.addEventListener("click", this.cancelEdit.bind(this))
    let removeEditBtn = document.querySelector(".global_ban_remove_edit_btn")
    if (removeEditBtn) removeEditBtn.addEventListener("click", this.removeEditingBan.bind(this))
    let listBody = document.querySelector(".global_ban_list_body")
    if (listBody) listBody.addEventListener("click", this.onBanListClick.bind(this))
    document.querySelector("#ban_manager_container .cancel_btn").addEventListener("click", this.onCancelClick.bind(this))
  }

  async onGlobalBanBtnClick(e) {
    let username = document.querySelector(".ban_user_form .ban_username input").value
    let dayCount = document.querySelector(".ban_user_form .ban_duration input").value
    let reason   = document.querySelector(".ban_user_form .ban_reason input").value
    let idToken = await this.main.getFirebaseIdToken()

    let data = {
      idToken: idToken,
      username: username,
      dayCount: dayCount,
      reason: reason
    }

    let url = Config[env].matchmakerUrl + "create_ban" 

    ClientHelper.httpPost(url, data, {
      success: (result) => {
        try {
          let data = JSON.parse(result)
          if (data.error) {
            document.querySelector(".ban_status_message").innerText = data.error
            return
          }
          if (data.success) {
            document.querySelector(".ban_status_message").innerText = data.success
          }
        } catch(e) {
          document.querySelector(".ban_status_message").innerText = "Ban error"
        }
      },
      error: () => {
        document.querySelector(".ban_status_message").innerText = "Ban error"
      }
    })

  }

  async open(options = {}) {
    if (!this.main.isLoggedIn()) return

    this.show()

    let idToken = await this.main.getFirebaseIdToken()

    let url = Config[env].matchmakerUrl + "bans?idToken=" + idToken + "&uid=" + this.main.uid

    ClientHelper.httpRequest(url, {
      success: (data) => {
        try {
          let result = JSON.parse(data)
          this.renderBans(result)
        } catch(e) {
          alert("Error fetching bans")
        }
      },
      error: (data) => {
        alert("Error fetching bans")
      }
    })

  }

  renderBans(result) {
    if (result.error) {
      document.querySelector(".ban_status_message").innerText = "Unauthorized"
      return
    }

    document.querySelector(".ban_status_message").innerText = this.pendingMessage || ""
    this.pendingMessage = null

    if (result.success) {
      let ipBanList = result.success
      let el = ""

      for (var i = 0; i < ipBanList.length; i++) {
        let ipBan = ipBanList[i]
        el += this.createIpBanEl(ipBan)
      }

      document.querySelector(".global_ban_list_body").innerHTML = el
    }
  }

  escapeText(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;").replace(/"/g, "&quot;")
  }

  createIpBanEl(ipBan) {
    let date = new Date(ipBan.createdAt)
    let formattedDate = (date.getMonth() + 1) + "/" + date.getDate() + "/" + date.getFullYear()
    if (ipBan.createdAt === null) {
      formattedDate = ""
    }

    let actions = ""
    if (this.main.hasPower("globalBan")) {
      actions = "<div class='ip_ban_col ip_ban_actions'>" +
        "<span class='ip_ban_action_btn ip_ban_edit_btn'>Edit</span>" +
      "</div>"
    }

    return "<div class='ip_ban_row' data-ip='" + this.escapeText(ipBan.ip) + "' data-username='" + this.escapeText(ipBan.username || "") + "'>" +
      "<div class='ip_ban_col ip_ban_username'>" + this.escapeText(ipBan.username || ipBan.ip) + "</div>" +
      "<div class='ip_ban_col ip_ban_daycount'>" + this.escapeText(ipBan.dayCount || "") + "</div>" +
      "<div class='ip_ban_col ip_ban_reason'>" + this.escapeText(ipBan.reason || "") + "</div>" +
      "<div class='ip_ban_col ip_ban_right'>" +
        "<span class='ip_ban_date'>" + formattedDate + "</span>" +
        actions +
      "</div>" +
    "</div>"
  }

  onBanListClick(e) {
    let row = e.target.closest(".ip_ban_row")
    if (!row) return

    if (e.target.closest(".ip_ban_edit_btn")) {
      this.startEdit(row)
    }
  }

  startEdit(row) {
    this.editingBan = { ip: row.dataset.ip, username: row.dataset.username }

    let form = document.querySelector(".ban_user_form")
    let nameInput = form.querySelector(".ban_username input")
    nameInput.value = row.dataset.username || row.dataset.ip
    nameInput.readOnly = true
    form.querySelector(".ban_duration input").value = row.querySelector(".ip_ban_daycount").textContent
    form.querySelector(".ban_reason input").value = row.querySelector(".ip_ban_reason").textContent
    form.querySelector(".global_ban_btn").style.display = "none"
    form.querySelector(".global_ban_remove_edit_btn").style.display = ""
    form.querySelector(".global_ban_save_btn").style.display = ""
    form.querySelector(".global_ban_cancel_edit_btn").style.display = ""

    document.querySelector(".ban_status_message").innerText = "Editing this ban: change the days or reason, then Save changes. Days count from the original ban date."
  }

  cancelEdit() {
    this.editingBan = null

    let form = document.querySelector(".ban_user_form")
    let nameInput = form.querySelector(".ban_username input")
    nameInput.readOnly = false
    nameInput.value = ""
    form.querySelector(".ban_duration input").value = ""
    form.querySelector(".ban_reason input").value = ""
    form.querySelector(".global_ban_btn").style.display = ""
    form.querySelector(".global_ban_save_btn").style.display = "none"
    form.querySelector(".global_ban_cancel_edit_btn").style.display = "none"
    form.querySelector(".global_ban_remove_edit_btn").style.display = "none"
  }

  async saveEdit() {
    if (!this.editingBan) return

    let form = document.querySelector(".ban_user_form")
    let idToken = await this.main.getFirebaseIdToken()
    this.postBanAction("edit_ban", {
      idToken: idToken,
      ip: this.editingBan.ip,
      username: this.editingBan.username,
      dayCount: form.querySelector(".ban_duration input").value,
      reason: form.querySelector(".ban_reason input").value
    })
  }

  removeEditingBan() {
    if (!this.editingBan) return
    let who = this.editingBan.username || this.editingBan.ip
    if (!window.confirm("Remove the server-wide ban on " + who + "?")) return

    this.main.getFirebaseIdToken().then((idToken) => {
      this.postBanAction("remove_ban", { idToken: idToken, ip: this.editingBan.ip, username: this.editingBan.username })
    })
  }

  async removeBan(row) {
    let who = row.dataset.username || row.dataset.ip
    if (!window.confirm("Remove the server-wide ban on " + who + "?")) return

    let idToken = await this.main.getFirebaseIdToken()
    this.postBanAction("remove_ban", { idToken: idToken, ip: row.dataset.ip, username: row.dataset.username })
  }

  postBanAction(route, data) {
    let status = document.querySelector(".ban_status_message")
    status.innerText = "Working..."

    ClientHelper.httpPost(Config[env].matchmakerUrl + route, data, {
      success: (result) => {
        try {
          let reply = JSON.parse(result)
          if (reply.error || !reply.success) {
            status.innerText = reply.error || "Something went wrong."
            return
          }

          this.pendingMessage = reply.success
          this.cancelEdit()
          this.open()
        } catch(e) {
          status.innerText = "Something went wrong."
        }
      },
      error: () => {
        status.innerText = "Could not reach the server."
      }
    })
  }

  show() {
    document.querySelector("#ban_manager_container").style.display = 'block'
  }

  hide() {
    document.querySelector("#ban_manager_container").style.display = 'none'
  }

  onCancelClick() {
    this.hide()
  }

}

module.exports = BanManager
