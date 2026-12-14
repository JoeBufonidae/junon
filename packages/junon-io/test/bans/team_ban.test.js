global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/sector_ban', () => ({
  createOne: jest.fn(),
  findOne: jest.fn(),
  destroy: jest.fn()
}))

const SectorBanModel = require('junon-common/db/sector_ban')
const Team = require('../../server/entities/team')

function makeTeam() {
  const team = Object.create(Team.prototype)
  team.members = {}
  team.game = { isMiniGame: () => false, getSectorUid: () => 'world1' }
  team.sector = {
    getUid: () => 'world1',
    fetchSectorBans: jest.fn().mockResolvedValue(undefined)
  }
  team.canBan = () => true
  team.removeMember = jest.fn()
  team.getSocketUtil = () => ({ emit: jest.fn() })
  return team
}

function makeMember(overrides = {}) {
  return Object.assign({
    name: 'bob',
    uid: 'user-1',
    getRemoteAddress: () => '1.2.3.4',
    isLoggedIn: () => true,
    getSocket: () => ({}),
    kick: jest.fn()
  }, overrides)
}

function makeBanner() {
  return { name: 'owner', showError: jest.fn(), getRemoteAddress: () => '9.9.9.9' }
}

beforeEach(() => {
  jest.clearAllMocks()
  SectorBanModel.findOne.mockResolvedValue(null)
  SectorBanModel.createOne.mockResolvedValue({})
  SectorBanModel.destroy.mockResolvedValue(1)
})

describe('team.ban', () => {
  test('saves the ban before kicking the player', async () => {
    const team = makeTeam()
    const member = makeMember()
    team.members.m1 = member

    const result = await team.ban('m1', makeBanner())

    expect(result).toBe(true)
    expect(SectorBanModel.createOne).toHaveBeenCalledWith({
      ip: '1.2.3.4', sectorUid: 'world1', username: 'bob', userUid: 'user-1'
    })
    const savedAt = SectorBanModel.createOne.mock.invocationCallOrder[0]
    const kickedAt = member.kick.mock.invocationCallOrder[0]
    expect(savedAt).toBeLessThan(kickedAt)
  })

  test('does not kick, and tells the banner, when the ban cannot be saved', async () => {
    SectorBanModel.createOne.mockRejectedValue(new Error('db down'))
    const team = makeTeam()
    const member = makeMember()
    const banner = makeBanner()
    team.members.m1 = member

    const result = await team.ban('m1', banner)

    expect(result).toBe(false)
    expect(member.kick).not.toHaveBeenCalled()
    expect(banner.showError).toHaveBeenCalled()
  })

  test('does not add a second ban for a player who is already banned', async () => {
    SectorBanModel.findOne.mockResolvedValue({ id: 5 })
    const team = makeTeam()
    const member = makeMember()
    team.members.m1 = member

    const result = await team.ban('m1', makeBanner())

    expect(result).toBe(true)
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
    expect(member.kick).toHaveBeenCalled()
  })

  test('checks for an existing ban by account id for logged-in players', async () => {
    const team = makeTeam()
    team.members.m1 = makeMember()

    await team.ban('m1', makeBanner())

    expect(SectorBanModel.findOne).toHaveBeenCalledWith({
      where: { sectorUid: 'world1', userUid: 'user-1' }
    })
  })

  test('checks for an existing ban by ip for guests', async () => {
    const team = makeTeam()
    team.members.g1 = makeMember({ name: 'guest', uid: undefined, isLoggedIn: () => false })

    await team.ban('g1', makeBanner())

    expect(SectorBanModel.findOne).toHaveBeenCalledWith({
      where: { sectorUid: 'world1', ip: '1.2.3.4' }
    })
    expect(SectorBanModel.createOne).toHaveBeenCalledWith({ ip: '1.2.3.4', sectorUid: 'world1' })
  })

  test('refuses to save a ban that has no account id and no ip', async () => {
    const team = makeTeam()
    const member = makeMember({ uid: undefined, isLoggedIn: () => false, getRemoteAddress: () => undefined })

    await expect(team.banInDatabase(member)).rejects.toThrow()
    expect(SectorBanModel.createOne).not.toHaveBeenCalled()
  })
})

describe('team.unbanInDatabase', () => {
  test('removes every ban row for the same account, not just the one clicked', async () => {
    SectorBanModel.findOne.mockResolvedValue({ id: 7, ip: '1.2.3.4', userUid: 'user-1', username: 'bob' })
    const team = makeTeam()

    const result = await team.unbanInDatabase(team.sector, 7)

    expect(SectorBanModel.destroy).toHaveBeenCalledWith({
      where: { sectorUid: 'world1', userUid: 'user-1' }
    })
    expect(result).toEqual({ ip: '1.2.3.4', username: 'bob' })
  })

  test('removes a guest ban by ip', async () => {
    SectorBanModel.findOne.mockResolvedValue({ id: 8, ip: '5.6.7.8', userUid: null, username: null })
    const team = makeTeam()

    await team.unbanInDatabase(team.sector, 8)

    expect(SectorBanModel.destroy).toHaveBeenCalledWith({
      where: { sectorUid: 'world1', ip: '5.6.7.8' }
    })
  })

  test('returns false when the ban does not exist', async () => {
    const team = makeTeam()

    const result = await team.unbanInDatabase(team.sector, 99)

    expect(result).toBe(false)
    expect(SectorBanModel.destroy).not.toHaveBeenCalled()
  })
})
