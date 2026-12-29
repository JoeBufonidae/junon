jest.mock('../../server/entities/team', () => ({ MemberRoleType: 0, AdminRoleType: 1, SlaveRoleType: 2 }))

const Sprinkler = require('../../server/entities/buildings/sprinkler')
const Constants = require('../../common/constants.json')

function createCrop(x, isHarvestable) {
  return { isHarvestable, water: jest.fn(), getX: () => x, getY: () => 0, getRow: () => 0, getCol: () => 0 }
}

function createSprinkler(water, crops) {
  const sprinkler = Object.create(Sprinkler.prototype)
  Object.assign(sprinkler, {
    sources: {},
    water,
    game: { timestamp: Constants.physicsTimeStep },
    sector: { flames: {}, crops },
    onOpenStateChanged: jest.fn(),
    getRoom: () => null,
    getX: () => 0,
    getY: () => 0,
    getResourceConsumption: () => 5,
    getResourceStored: () => sprinkler.water,
    consumeResource: (name, amount) => { sprinkler.water -= amount; return amount },
    getLiquidNetwork: () => null,
  })
  return sprinkler
}

const user = { isPlayer: () => true, showError: jest.fn() }
const run = (sprinkler, seconds) => { for (let i = 0; i < seconds; i++) sprinkler.executeTurn() }

describe('running a sprinkler', () => {
  test('waters nearby crops only after the full five seconds', () => {
    const near = createCrop(64, false)
    const far = createCrop(1000, false)
    const ripe = createCrop(64, true)
    const sprinkler = createSprinkler(25, { 1: near, 2: far, 3: ripe })

    sprinkler.interact(user)
    expect(sprinkler.isOpen).toBe(true)

    run(sprinkler, 5)
    expect(near.water).not.toHaveBeenCalled()
    expect(sprinkler.water).toBe(0)

    run(sprinkler, 1)
    expect(near.water).toHaveBeenCalledTimes(1)
    expect(far.water).not.toHaveBeenCalled()
    expect(ripe.water).not.toHaveBeenCalled()
    expect(sprinkler.isOpen).toBe(false)
  })

  test('waters nothing if it runs dry part way', () => {
    const near = createCrop(64, false)
    const sprinkler = createSprinkler(10, { 1: near })

    sprinkler.interact(user)
    run(sprinkler, 8)

    expect(near.water).not.toHaveBeenCalled()
    expect(sprinkler.isOpen).toBe(false)
  })

  test('an alarm uses water with no fire in reach, and waters crops after five seconds', () => {
    const near = createCrop(64, false)
    const sprinkler = createSprinkler(25, { 1: near })

    sprinkler.turnOn(1)
    run(sprinkler, 5)
    expect(sprinkler.water).toBe(0)
    expect(near.water).not.toHaveBeenCalled()

    run(sprinkler, 3)
    expect(near.water).toHaveBeenCalledTimes(1)
    expect(sprinkler.isOpen).toBe(false)
  })

  test('an alarm that stops early waters nothing', () => {
    const near = createCrop(64, false)
    const sprinkler = createSprinkler(100, { 1: near })

    sprinkler.turnOn(1)
    run(sprinkler, 3)
    sprinkler.turnOff(1)
    run(sprinkler, 5)

    expect(sprinkler.water).toBe(85)
    expect(near.water).not.toHaveBeenCalled()
  })
})
