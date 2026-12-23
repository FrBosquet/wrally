// The files in public/songs, in playing order.
export const songs = [
  "Alticcio's winterfall.mp3",
  'Foggy road....mp3',
  'Nitro Boost.mp3',
  'On the stage!.mp3',
]

// The main menu loops its own song, which the jukebox never plays.
export const menuSong = '/songs/menu/'+encodeURIComponent('At home.mp3')

// Start on a random song, then go through the list in order and wrap around.
export function jukebox(random=Math.random) {
  let index = Math.floor(random()*songs.length)
  return {
    get url() { return '/songs/'+encodeURIComponent(songs[index]) },
    next() { index = (index+1)%songs.length }
  }
}
