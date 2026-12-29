const EventHandler = require('../../server/entities/event_handler')

global.debugMode = false

function handler(variables) {
  const eventHandler = Object.create(EventHandler.prototype)
  eventHandler.variables = variables
  eventHandler.isImportedFromCommandBlock = true
  return eventHandler
}

const run = (text, variables = { bob: "hello world", bobexp: 7 }, message = "bob") => {
  return handler(variables).interpolate(text, { message: message }, { dontQuoteString: true })
}

test('$$function() reads the variable named by the result', () => {
  expect(run('/chat bigtforlife $$getNthWord(1,$message)')).toEqual('/chat bigtforlife hello world')
})

test('{} forms read the variable named by the result', () => {
  expect(run('/chat {{getNthWord(1,$message)}}')).toEqual('/chat hello world')
  expect(run('/chat {$getNthWord(1,$message)}')).toEqual('/chat hello world')
  expect(run('/chat {{getNthWord(1,$message)}exp}')).toEqual('/chat 7')
})

test('a result that is not a variable is left alone', () => {
  expect(run('/chat $$add(200,300)')).toEqual('/chat $500')
  expect(run('/chat $$getNthWord(1,$message)', {}, "alice")).toEqual('/chat $alice')
  expect(run('/chat {$add(1,2)}')).toEqual('/chat {3}')
})

test('single function calls do not look anything up', () => {
  expect(run('/chat $getNthWord(1,$message)')).toEqual('/chat bob')
  expect(run('/chat {getNthWord(1,$message)}')).toEqual('/chat bob')
})

test('a $name typed by a player is not expanded without $$', () => {
  expect(run('/chat $getNthWord(1,$message)', { secret: "x" }, "$secret")).toEqual('/chat $secret')
})
