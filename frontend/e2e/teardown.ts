import { execFileSync } from 'node:child_process'
import { python } from '../playwright.config'

/** Removes the browser tests' own database, so nothing is left behind and every run starts the same. */
export default () => { execFileSync(python, ['e2e/backend.py', '--drop'], { stdio: 'inherit' }) }
