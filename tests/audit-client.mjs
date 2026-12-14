import { readFileSync } from 'node:fs'

const file = process.argv[2] ?? new URL('../lib/client.js', import.meta.url)
const source = readFileSync(file, 'utf8')

const keys = [...source.matchAll(/^\s+"([A-Za-z0-9.]+)": \[/gm)].map((match) => match[1])
const unusedKeys = keys.filter((key) => !source.includes(`t("${key}")`))
console.log('message keys:', keys.length, 'unused:', unusedKeys)

const classes = [...new Set([...source.matchAll(/\.(wg_[A-Za-z0-9_]+)/g)].map((match) => match[1]))]
const unusedClasses = classes.filter((name) => {
  const occurrences = source.split(name).length - 1
  return occurrences <= 1
})
console.log('classes:', classes.length, 'possibly unused:', unusedClasses)
