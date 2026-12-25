import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readdirSync} from 'node:fs'
import {jukebox,menuSong,shopSong,songs} from '../src/jukebox.ts'

const url = (song:string)=>'/songs/'+encodeURIComponent(song)

test('the jukebox lists every song in the folder',()=>{
  const files = readdirSync(new URL('../public/songs',import.meta.url)).filter(name=>name.endsWith('.mp3'))
  assert.deepEqual([...songs].sort(),files.sort())
})

test('the menu and shop songs exist and stay out of the jukebox',()=>{
  for(const own of [menuSong,shopSong]) {
    assert.ok(existsSync(new URL('../public'+own,import.meta.url)))
    assert.ok(!songs.some(song=>url(song)===own))
  }
})

test('any song can come first, and the rest follow in order and wrap around',()=>{
  songs.forEach((_,first)=>{
    const box = jukebox(()=>(first+.5)/songs.length)
    for(let i=0;i<=songs.length;i++) {
      assert.equal(box.url,url(songs[(first+i)%songs.length]))
      box.next()
    }
  })
})
