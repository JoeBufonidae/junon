const SocketUtil = require("./../util/socket_util")
const BaseMenu = require("./base_menu")
const Constants = require("./../../../common/constants.json")


class ConfirmMenu extends BaseMenu {
  onMenuConstructed() {
    this.defaultCancelLabel = document.querySelector(".confirm_cancel_btn").textContent
    this.defaultOkLabel = document.querySelector(".confirm_ok_btn").textContent
    document.querySelector(".confirm_cancel_btn").addEventListener("click", this.onCancelClick.bind(this), true)
    document.querySelector(".confirm_ok_btn").addEventListener("click", this.onOkClick.bind(this), true)
    document.querySelector(".confirm_extra_btn").addEventListener("click", this.onExtraClick.bind(this), true)
    document.querySelector(".confirm_google_btn").addEventListener("click", this.onLoginProviderClick.bind(this, "google"), true)
    document.querySelector(".confirm_facebook_btn").addEventListener("click", this.onLoginProviderClick.bind(this, "facebook"), true)
  }

  isControllingPlayerRequired() {
    return false
  }

  onCancelClick() {
    this.close()

    if (this.cancelCallback) {
      this.cancelCallback()
    }
  }

  onOkClick() {
    this.close()

    if (this.proceedCallback) {
      this.proceedCallback.call()
    }
  }

  onCancelBtnClick() {
    this.close()

    if (this.closeCallback) {
      this.closeCallback()
    }
  }

  onExtraClick() {
    if (this.loginCallback) {
      this.showLoginOptions()
      return
    }

    this.close()

    if (this.extraCallback) {
      this.extraCallback()
    }
  }

  onLoginProviderClick(providerName) {
    this.close()

    if (this.loginCallback) {
      this.loginCallback(providerName)
    }
  }

  showLoginOptions() {
    document.querySelector(".confirm_message").innerText = this.loginMessage || ""
    document.querySelector(".confirm_cancel_btn").style.display = 'none'
    document.querySelector(".confirm_ok_btn").style.display = 'none'
    document.querySelector(".confirm_extra_btn").style.display = 'none'
    document.querySelector(".confirm_login_options").style.display = 'block'
  }

  open(options = {}) {
    super.open(options)

    document.querySelector(".confirm_message").innerText = options.message

    this.proceedCallback = options.proceedCallback
    this.cancelCallback  = options.cancelCallback
    this.extraCallback   = options.extraCallback
    this.loginCallback   = options.loginCallback
    this.loginMessage    = options.loginMessage
    this.closeCallback   = options.closeCallback

    document.querySelector(".confirm_cancel_btn").style.display = ''
    document.querySelector(".confirm_ok_btn").style.display = ''
    document.querySelector(".confirm_cancel_btn").textContent = options.cancelLabel || this.defaultCancelLabel
    document.querySelector(".confirm_ok_btn").textContent = options.proceedLabel || this.defaultOkLabel
    document.querySelector(".confirm_login_options").style.display = 'none'
    document.querySelector("#confirm_menu").classList.toggle("confirm_has_login", Boolean(options.loginCallback))

    let extraBtn = document.querySelector(".confirm_extra_btn")
    if (options.extraLabel && (options.extraCallback || options.loginCallback)) {
      extraBtn.innerText = options.extraLabel
      extraBtn.style.display = 'block'
    } else {
      extraBtn.style.display = 'none'
    }
  }

}

module.exports = ConfirmMenu
