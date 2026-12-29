import { fileURLToPath } from 'node:url'
import { embedded as source, update } from '../embed.mjs'

export const embedded = () => source(import.meta.url)
if (process.argv[1] === fileURLToPath(import.meta.url)) update(import.meta.url)
