// This portable parser is also shipped in the standalone catalog. Never execute
// strings in the page. Only these literal calls can become drawing commands.
export const sampleEffect = `street("bus-radar", "Bus Radar", 8, "block", fx => {
  fx.ring("#51d6cc", 1, 80);
});`

const kinds = ['transaction', 'block', 'shop', 'signal', 'scenery']
export function parseEffect(source) {
  if (typeof source !== 'string' || source.length > 8192)
    throw Error('Use a street effect of up to 8192 characters.')
  let i = 0
  function fail(message) {
    throw Error('Line ' + source.slice(0, i).split('\n').length + ' · ' + message)
  }
  function take(re, message) {
    const skip = /(?:\s|\/\/[^\n\r]*)*/y
    skip.lastIndex = i
    skip.exec(source)
    i = skip.lastIndex
    re.lastIndex = i
    const m = re.exec(source)
    if (!m && message) fail(message)
    if (m) i = re.lastIndex
    return m?.[0]
  }
  function str() {
    return take(/(?:"[^"\\\n\r]*"|'[^'\\\n\r]*')/y, 'Expected quoted text.').slice(1, -1)
  }
  function num(lo, hi) {
    const n = Number(take(/-?(?:\d+(?:\.\d+)?|\.\d+)/y, 'Expected a number.'))
    if (n < lo || n > hi) fail('Expected a number from ' + lo + ' to ' + hi + '.')
    return n
  }
  const comma = () => take(/,/y, 'Expected a comma.')
  take(
    /street\s*\(/y,
    'Start with street(...). For full TypeScript extensions use the frontend checkout.',
  )
  const id = str()
  comma()
  const name = str()
  comma()
  const interval = num(1, 3600)
  comma()
  const kind = str()
  if (!kinds.includes(kind)) fail('Choose ' + kinds.join(', ') + '.')
  comma()
  take(/(?:fx|\(\s*fx\s*\))\s*=>\s*\{/y, 'Expected fx => {')
  const cues = []
  let start = 0,
    particles = 0
  while (!take(/\}/y)) {
    take(/fx\./y, 'Only fx calls with literal arguments are allowed.')
    const op = take(/[a-zA-Z]+/y, 'Expected an effect name.')
    take(/\(/y, 'Expected ( after ' + op + '.')
    if (op === 'at') start = num(0, Math.min(interval, 10))
    else {
      let color = 0
      if (op !== 'hide') {
        if (!['path', 'ring', 'burst', 'dot', 'line'].includes(op))
          fail('Unknown effect. Use path, ring, burst, dot, line, hide or at.')
        const hex = str()
        if (!/^#[a-f\d]{6}$/i.test(hex)) fail('Use a color like "#85eaff".')
        color = parseInt(hex.slice(1), 16)
        comma()
      }
      const duration = num(0.05, 10)
      if (start + duration > interval + 1e-8) fail('Finish each effect within the interval.')
      if (op === 'hide' && kind !== 'transaction') fail('Only transactions can be hidden.')
      const args = []
      if (op === 'burst' || op === 'ring') {
        comma()
        args.push(num(1, op === 'burst' ? 32 : 160))
        if (op === 'burst') {
          particles += args[0]
          if (!Number.isInteger(args[0]) || particles > 64)
            fail('Use up to 64 particles in total, in whole numbers.')
        }
      } else if (op === 'path') {
        comma()
        args.push(num(0.5, 24))
        while (take(/,/y)) {
          if (args.length >= 65) fail('Use up to 32 points per path.')
          args.push(num(-1200, 1200))
          comma()
          args.push(num(-1200, 1200))
        }
        if (args.length < 5) fail('Provide at least two x,y points.')
      } else if (op === 'dot' || op === 'line') {
        for (let n = 0; n < 4; n++) {
          comma()
          args.push(num(-400, 400))
        }
        comma()
        args.push(num(0.5, 24))
      }
      cues.push({ op, start, duration, color, args })
      if (cues.length > 24) fail('Use at most 24 effects.')
    }
    take(/\)/y, 'Check the arguments for fx.' + op + '.')
    take(/;/y)
  }
  take(/\)/y, 'End the street effect with }).')
  take(/;/y)
  take(/$/y, 'Paste just one street effect.')
  if (!cues.length) fail('Add at least one effect.')
  return { id, name, interval, kind, cues }
}

export function effectSource(answer) {
  if (typeof answer !== 'string' || answer.length > 65536)
    throw Error('Paste just the final code block.')
  const blocks = [...answer.matchAll(/^```[^\n]*\n([\s\S]*?)^```[ \t]*\r?$/gm)]
  return (blocks.at(-1)?.[1] ?? answer).trim()
}
