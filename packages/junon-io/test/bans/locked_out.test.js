global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

jest.mock('junon-common/db/banned_world', () => ({
  findOne: jest.fn()
}))

const BannedWorld = require('junon-common/db/banned_world')
const Game = require('../../server/entities/game')

const OWNER = '5t1H4HSXgGRzCw0isgiwxBf2cXn2'

function makeGame(verifiedUid) {
  return {
    getSectorUid: () => 'w1',
    server: { getUidFromRequest: jest.fn().mockResolvedValue(verifiedUid) }
  }
}

const isLockedOut = (game, data) => Game.prototype.isLockedOut.call(game, data)

beforeEach(() => {
  jest.clearAllMocks()
})

describe('Game.isLockedOut', () => {
  test('an unlocked world lets everyone in', async () => {
    BannedWorld.findOne.mockResolvedValue(null)
    expect(await isLockedOut(makeGame(undefined), {})).toBe(false)
  })

  test('a locked world refuses a guest with no login token', async () => {
    BannedWorld.findOne.mockResolvedValue({ sectorUid: 'w1' })
    expect(await isLockedOut(makeGame(undefined), { uid: OWNER })).toBe(true)
  })

  test('a locked world refuses a verified normal account', async () => {
    BannedWorld.findOne.mockResolvedValue({ sectorUid: 'w1' })
    expect(await isLockedOut(makeGame('some-normal-uid'), { idToken: 't', uid: 'some-normal-uid' })).toBe(true)
  })

  test('a locked world lets in a verified privileged account', async () => {
    BannedWorld.findOne.mockResolvedValue({ sectorUid: 'w1' })
    expect(await isLockedOut(makeGame(OWNER), { idToken: 't', uid: OWNER })).toBe(false)
  })

  test('a database error counts as locked', async () => {
    BannedWorld.findOne.mockRejectedValue(new Error('db down'))
    expect(await isLockedOut(makeGame(OWNER), { idToken: 't', uid: OWNER })).toBe(true)
  })
})
