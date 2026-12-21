global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/sector_ban', () => ({
  createOne: jest.fn(),
  findOne: jest.fn(),
  destroy: jest.fn()
}))

const SectorBanModel = require('junon-common/db/sector_ban')
const Team = require('../../server/entities/team')

const DAY = 24 * 60 * 60 * 1000
const daysAgo = (n) => new Date(Date.now() - n * DAY)

function makeTeam(sectorBans = []) {
  const team = Object.create(Team.prototype)
  team.ipBlacklist = {}
  team.uidBlacklist = {}
  team.game = { creatorUid: 'owner-uid', isMiniGame: () => false, getSectorUid: () => 'world1' }
  team.sector = {
    getUid: () => 'world1',
    sectorBans: sectorBans,
    fetchSectorBans: jest.fn().mockResolvedValue(undefined)
  }
  return team
}

function makeMember() {
  return {
    name: 'bob',
    uid: 'user-1',
    getRemoteAddress: () => '1.2.3.4',
    isLoggedIn: () => true
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  SectorBanModel.findOne.mockResolvedValue(null)
  SectorBanModel.createOne.mockResolvedValue({})
  SectorBanModel.destroy.mockResolvedValue(1)
})

describe('team.isBanExpired', () => {
  test('a ban with no days is permanent', () => {
    const team = makeTeam()
    expect(team.isBanExpired({ createdAt: daysAgo(5000) })).toBe(false)
    expect(team.isBanExpired({ dayCount: null, createdAt: daysAgo(5000) })).toBe(false)
  })

  test('a ban inside its days still counts', () => {
    expect(makeTeam().isBanExpired({ dayCount: 7, createdAt: daysAgo(6) })).toBe(false)
  })

  test('a ban past its days has expired', () => {
    expect(makeTeam().isBanExpired({ dayCount: 7, createdAt: daysAgo(8) })).toBe(true)
  })

  test('a ban with days but no creation date is treated as permanent', () => {
    expect(makeTeam().isBanExpired({ dayCount: 7 })).toBe(false)
  })
})

describe('team.isBanned with expiry', () => {
  test('an expired account ban no longer blocks joining', () => {
    const team = makeTeam([{ userUid: 'user-1', dayCount: 7, createdAt: daysAgo(8) }])
    expect(team.isBanned('1.2.3.4', 'user-1')).toBe(false)
  })

  test('an account ban that is still running blocks joining', () => {
    const team = makeTeam([{ userUid: 'user-1', dayCount: 7, createdAt: daysAgo(2) }])
    expect(team.isBanned('1.2.3.4', 'user-1')).toBe(true)
  })

  test('a permanent account ban still blocks joining', () => {
    const team = makeTeam([{ userUid: 'user-1', createdAt: daysAgo(900) }])
    expect(team.isBanned('1.2.3.4', 'user-1')).toBe(true)
  })

  test('an expired guest ip ban no longer blocks joining', () => {
    const team = makeTeam([{ ip: '5.6.7.8', dayCount: 1, createdAt: daysAgo(3) }])
    expect(team.isBanned('5.6.7.8', null)).toBe(false)
  })

  test('a guest ip ban that is still running blocks joining', () => {
    const team = makeTeam([{ ip: '5.6.7.8', dayCount: 5, createdAt: daysAgo(3) }])
    expect(team.isBanned('5.6.7.8', null)).toBe(true)
  })
})

describe('team.banInDatabase with an old ban', () => {
  test('an expired ban is cleared and the new ban is saved', async () => {
    const team = makeTeam()
    SectorBanModel.findOne.mockResolvedValue({ id: 1, userUid: 'user-1', dayCount: 7, createdAt: daysAgo(10) })

    await team.banInDatabase(makeMember(), { dayCount: 3, bannedBy: 'owner' })

    expect(SectorBanModel.destroy).toHaveBeenCalledWith({ where: { sectorUid: 'world1', userUid: 'user-1' } })
    expect(SectorBanModel.createOne).toHaveBeenCalledTimes(1)
    expect(SectorBanModel.createOne).toHaveBeenCalledWith(expect.objectContaining({ userUid: 'user-1', dayCount: 3 }))
  })

  test('a ban that is still running is not duplicated or cleared', async () => {
    const team = makeTeam()
    SectorBanModel.findOne.mockResolvedValue({ id: 1, userUid: 'user-1', dayCount: 7, createdAt: daysAgo(2) })

    await team.banInDatabase(makeMember(), {})

    expect(SectorBanModel.destroy).not.toHaveBeenCalled()
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
  })
})
