global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/banned_world', () => ({
  findOne: jest.fn()
}))
jest.mock('junon-common/db/sector', () => ({
  findOne: jest.fn()
}))

const BannedWorld = require('junon-common/db/banned_world')
const SectorModel = require('junon-common/db/sector')
const Team = require('../../server/entities/team')

function makeTeam() {
  const team = Object.create(Team.prototype)
  team.isPrivate = true
  team.game = {
    isPvP: () => false,
    isMiniGame: () => false,
    getSectorUid: () => 'w1'
  }
  team.sector = { setIsPrivate: jest.fn() }
  team.onTeamChanged = jest.fn()
  return team
}

let sectorRow

beforeEach(() => {
  jest.clearAllMocks()
  sectorRow = { update: jest.fn().mockResolvedValue(undefined) }
  SectorModel.findOne.mockResolvedValue(sectorRow)
})

describe('Team.setPrivate with a world lock', () => {
  test('a locked world cannot be made public', async () => {
    BannedWorld.findOne.mockResolvedValue({ sectorUid: 'w1' })
    const team = makeTeam()

    await team.setPrivate(false)

    expect(team.isPrivate).toBe(true)
    expect(sectorRow.update).not.toHaveBeenCalled()
    expect(team.sector.setIsPrivate).not.toHaveBeenCalled()
  })

  test('if the lock check fails, the world stays private', async () => {
    BannedWorld.findOne.mockRejectedValue(new Error('db down'))
    const team = makeTeam()

    await team.setPrivate(false)

    expect(team.isPrivate).toBe(true)
    expect(sectorRow.update).not.toHaveBeenCalled()
  })

  test('an unlocked world can be made public', async () => {
    BannedWorld.findOne.mockResolvedValue(null)
    const team = makeTeam()

    await team.setPrivate(false)

    expect(team.isPrivate).toBe(false)
    expect(sectorRow.update).toHaveBeenCalledWith({ isPrivate: false })
    expect(team.sector.setIsPrivate).toHaveBeenCalledWith(false)
  })

  test('making a world private never needs the lock check', async () => {
    BannedWorld.findOne.mockResolvedValue({ sectorUid: 'w1' })
    const team = makeTeam()
    team.isPrivate = false

    await team.setPrivate(true)

    expect(team.isPrivate).toBe(true)
    expect(BannedWorld.findOne).not.toHaveBeenCalled()
    expect(sectorRow.update).toHaveBeenCalledWith({ isPrivate: true })
  })
})
