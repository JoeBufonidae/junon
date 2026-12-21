const Privileges = require("./privileges")

// models are passed in so this can be tested with fakes
const getLock = (models, sectorUid) => models.BannedWorld.findOne({ where: { sectorUid: sectorUid } })

// uid must come from a verified login
const canEnter = (lock, uid) => !lock || (!!uid && Privileges.hasPower(uid, "joinLockedWorld"))

const lockWorld = async (models, { sectorUid, reason, bannedBy }) => {
  const sector = await models.Sector.findOne({ where: { uid: sectorUid }, attributes: ["uid", "isPrivate"] })
  if (!sector) return { error: "World not found" }
  if (await getLock(models, sectorUid)) return { error: "World is already banned" }

  // the lock is saved first: it is what keeps people out
  await models.BannedWorld.create({
    sectorUid: sectorUid,
    reason: String(reason || "").trim().slice(0, 255) || "Ban World",
    bannedBy: bannedBy,
    wasPrivate: !!sector.isPrivate
  })
  await sector.update({ isPrivate: true })

  return { success: true }
}

const unlockWorld = async (models, sectorUid) => {
  const lock = await getLock(models, sectorUid)
  if (!lock) return { error: "World is not banned" }

  // privacy is restored first: if that fails, the world stays locked
  const sector = await models.Sector.findOne({ where: { uid: sectorUid }, attributes: ["uid", "isPrivate"] })
  if (sector) await sector.update({ isPrivate: !!lock.wasPrivate })
  await lock.destroy()

  return { success: true }
}

module.exports = { getLock, canEnter, lockWorld, unlockWorld }
