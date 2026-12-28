class IDGenerator {

  constructor() {
    this.idMap = {}  
  }

  generate(type) {
    return this.getNextIdForType(type)
  }

  // ids in a loaded save are already in use, so keep counting from above the highest one
  reserveSavedIds(data) {
    const stack = [data]

    while (stack.length > 0) {
      const value = stack.pop()
      if (!value || typeof value !== "object" || ArrayBuffer.isView(value)) continue

      if (typeof value.id === "number" && value.id > (this.idMap["entity"] || 0)) {
        this.idMap["entity"] = value.id
      }

      for (let key of Object.keys(value)) {
        stack.push(value[key])
      }
    }
  }

  getNextIdForType(type) {
    if (typeof this.idMap[type] === "undefined") this.idMap[type] = 0

    this.idMap[type]++ 

    return this.idMap[type]
  }

}

module.exports = IDGenerator