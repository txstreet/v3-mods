import {readRelease,promote} from './catalog.mjs'
const [file,...args]=process.argv.slice(2)
if(file) console.log(promote('.',file,args))
console.log(readRelease('.').mods.map(m=>m.id+'@'+m.version))
