global.LOG = { info: jest.fn(), error: jest.fn(), warn: jest.fn() }

const Service = require('junon-common/banned_world_service')
const OWNER = '5t1H4HSXgGRzCw0isgiwxBf2cXn2'

const fakeModels = (isPrivate) => {
  const sector = { uid: 'w1', isPrivate: isPrivate, update: async (values) => Object.assign(sector, values) }
  let lock = null
  return {
    sector: sector,
    Sector: { findOne: async ({ where }) => (where.uid === 'w1' ? sector : null) },
    BannedWorld: {
      findOne: async () => lock,
      create: async (values) => { lock = Object.assign({ destroy: async () => { lock = null } }, values) }
    }
  }
}

test('only privileged accounts can enter a locked world', () => {
  expect(Service.canEnter(null, undefined)).toBe(true)
  expect(Service.canEnter({}, undefined)).toBe(false)
  expect(Service.canEnter({}, 'someone-else')).toBe(false)
  expect(Service.canEnter({}, OWNER)).toBe(true)
})

test('locking forces private and unlocking restores it', async () => {
  const models = fakeModels(false)
  expect(await Service.lockWorld(models, { sectorUid: 'w1', bannedBy: OWNER })).toEqual({ success: true })
  expect(models.sector.isPrivate).toBe(true)
  expect((await Service.getLock(models, 'w1')).reason).toBe('Ban World')
  expect((await Service.lockWorld(models, { sectorUid: 'w1' })).error).toBe('World is already banned')
  expect(await Service.unlockWorld(models, 'w1')).toEqual({ success: true })
  expect(models.sector.isPrivate).toBe(false)
  expect(await Service.getLock(models, 'w1')).toBe(null)
})

test('unknown or unlocked worlds give an error', async () => {
  const models = fakeModels(true)
  expect((await Service.lockWorld(models, { sectorUid: 'nope' })).error).toBe('World not found')
  expect((await Service.unlockWorld(models, 'w1')).error).toBe('World is not banned')
})
