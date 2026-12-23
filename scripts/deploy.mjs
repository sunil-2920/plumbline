// Publishes dist/ to the gh-pages branch, which GitHub Pages serves. Run with `npm run deploy`.
// The branch is replaced each time, so old 37 MB builds do not pile up.
import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
const git = (args, cwd = '.') => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const url = git(['remote', 'get-url', 'origin']), name = git(['config', 'user.name']), email = git(['config', 'user.email'])
rmSync('dist/.git', { recursive: true, force: true })
git(['init', '-q', '-b', 'gh-pages'], 'dist')
git(['add', '-A'], 'dist')
git(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', `Publish ${git(['rev-parse', '--short', 'HEAD'])}`], 'dist')
git(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '-q', '--force', url, 'gh-pages'], 'dist')
rmSync('dist/.git', { recursive: true, force: true })
console.log('Published')
