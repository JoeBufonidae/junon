global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }
jest.mock('junon-common/db/sector_ban', () => ({ findAll: jest.fn(), create: jest.fn(), destroy: jest.fn() }))

const Privileges = require("junon-common/privileges")
const Team = require("../../server/entities/team")

const OWNER_UID = "5t1H4HSXgGRzCw0isgiwxBf2cXn2"
const DEV_UID = "jEleFj7LAVhfv8FwLEKejEj6ESx2"

function makeUser(overrides) {
  return Object.assign({
    uid: "user-1",
    isGameDev: () => false,
    isSectorOwner: () => false,
    getRole: () => null
  }, overrides)
}

function makeTeam() {
  const team = Object.create(Team.prototype)
  team.game = { creatorUid: "world-owner" }
  return team
}

// the three ignore powers are OFF until the account turns them ON
function turnOnProtection() {
  for (const uid of [OWNER_UID, DEV_UID]) {
    for (const power of ["ignoreMutes", "ignoreKicks", "ignoreBans"]) Privileges.setSwitch(uid, power, true)
  }
}

afterEach(() => {
  Privileges.loadSwitches([])
})

describe("isPowerActive", () => {
  test("privileged accounts have the three ignore powers OFF by default and every other power ON", () => {
    for (const power of Privileges.POWERS) {
      const isIgnorePower = ["ignoreMutes", "ignoreKicks", "ignoreBans"].indexOf(power) !== -1
      expect(Privileges.isPowerActive(OWNER_UID, power)).toBe(!isIgnorePower)
    }
  })

  test("unknown accounts and odd inputs are never active", () => {
    for (const uid of ["someone", "", undefined, null, 5, {}, "__proto__"]) {
      expect(Privileges.isPowerActive(uid, "ignoreBans")).toBe(false)
    }
    expect(Privileges.isPowerActive(OWNER_UID, "nope")).toBe(false)
  })

  test("a switch set to true turns that one power on, others stay off", () => {
    const switches = {}
    switches[OWNER_UID] = { ignoreBans: true }
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreBans", switches)).toBe(true)
    expect(Privileges.isPowerActive(OWNER_UID, "ignoreKicks", switches)).toBe(false)
    expect(Privileges.isPowerActive(DEV_UID, "ignoreBans", switches)).toBe(false)
  })

  test("a switch can never give a power the account does not have", () => {
    const switches = { someone: { ignoreBans: true } }
    expect(Privileges.isPowerActive("someone", "ignoreBans", switches)).toBe(false)
  })
})

describe("kicks", () => {
  beforeEach(turnOnProtection)

  test("a privileged account cannot be kicked, even by the world owner", () => {
    const team = makeTeam()
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canKick(owner, makeUser({ uid: OWNER_UID }))).toBe(false)
    expect(team.canKick(owner, makeUser({ uid: DEV_UID }))).toBe(false)
  })

  test("an ordinary player can still be kicked by the world owner", () => {
    const team = makeTeam()
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canKick(owner, makeUser())).toBe(true)
  })
})

describe("bans", () => {
  beforeEach(turnOnProtection)

  test("a privileged account cannot be banned, even by the world owner", () => {
    const team = makeTeam()
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canBan(owner, makeUser({ uid: OWNER_UID }))).toBe(false)
    expect(team.canBanOffline(owner, { uid: DEV_UID })).toBe(false)
  })

  test("an ordinary player can still be banned by the world owner", () => {
    const team = makeTeam()
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canBan(owner, makeUser())).toBe(true)
    expect(team.canBanOffline(owner, { uid: "user-2" })).toBe(true)
  })

  test("join check: a privileged account is never banned, an ordinary one still is", () => {
    const team = makeTeam()
    team.sector = { sectorBans: [
      { userUid: OWNER_UID, createdAt: new Date(), dayCount: null },
      { userUid: "user-2", createdAt: new Date(), dayCount: null }
    ] }
    team.isBanExpired = () => false
    team.isOnUidBlacklist = () => true
    team.isOnIpBlacklist = () => false

    expect(team.isBanned("1.1.1.1", OWNER_UID)).toBe(false)
    expect(team.isBanned("1.1.1.1", "user-2")).toBe(true)
  })
})

describe("with protection OFF (the default)", () => {
  test("a privileged account can be kicked and banned by the world owner", () => {
    const team = makeTeam()
    const owner = makeUser({ isSectorOwner: () => true })
    expect(team.canKick(owner, makeUser({ uid: OWNER_UID }))).toBe(true)
    expect(team.canBan(owner, makeUser({ uid: OWNER_UID }))).toBe(true)
    expect(team.canBanOffline(owner, { uid: DEV_UID })).toBe(true)
  })
})
