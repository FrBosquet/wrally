// The files in public/songs, in playing order.
export const songs = [
  "Alticcio's winterfall.mp3",
  'Clean ride.mp3',
  'Farewellin.mp3',
  'Foggy road....mp3',
  'Into the W.mp3',
  'Knife to the apex.mp3',
  'Midnight chase.mp3',
  'Oblivious trance.mp3',
  'On the stage!.mp3',
  'Reincarnated.mp3',
  'Sacrifice.mp3',
  'San Marco spritz.mp3',
  'The beauty in mistakes.mp3',
  'The dark ghost.mp3',
  'Unbearable Lightness.mp3',
  'Wrong but confident.mp3',
  '_through the forest of the mind.mp3',
]

// The main menu and the shops loop their own songs, which the jukebox never plays.
export const menuSong = '/songs/menu/'+encodeURIComponent('At home.mp3')
export const shopSong = '/songs/shops/'+encodeURIComponent('Cash or financed.mp3')

// Start on a random song, then go through the list in order and wrap around.
export function jukebox(random=Math.random) {
  let index = Math.floor(random()*songs.length)
  return {
    get url() { return '/songs/'+encodeURIComponent(songs[index]) },
    next() { index = (index+1)%songs.length }
  }
}
