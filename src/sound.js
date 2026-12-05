// Sound: one click for every button, a page flip when something opens to read (a plaque or the notebook), a chime
// when a room is checked off, and bells when the end screen shows. Music: the title track from the Enter click (the screen
// before the title, so the title is never silent) through the brief, then the play track while walking; the end screen fades it out. Built on layers/audio (the copy in
// assets/audio/audio.js, since this engine has no build step). Files and their licenses: assets/audio/CREDITS.md.
import { createAudio } from '../assets/audio/audio.js';

/** The audio itself, made once: by the start screens (src/ui/front.js) the moment the page opens, so the Enter click
 * can start the title music before the office has loaded. */
export function makeAudio() {
  const audio = createAudio({
    sfx: { click: 'assets/audio/click.mp3', read: 'assets/audio/read.mp3', 'room-done': 'assets/audio/room-done.mp3', 'sting-victory': 'assets/audio/end.mp3' },
    beds: { title: 'assets/audio/title.mp3', play: 'assets/audio/play.mp3' },
    storageKey: 'exploration.muted',
  });
  // every button, by mouse, touch or a number key (those call button.click())
  addEventListener('click', (e) => { if (e.target.closest?.('button')) audio.play('click'); }, true);
  // the title track is queued now and starts on the first click, which is Enter (browsers play nothing before one)
  audio.bed('title');
  return audio;
}

/** The game's sounds, on the audio the start screens made (or a new one when there were none). */
export function createSound({ bus, audio = makeAudio() }) {
  bus.on('read-open', () => audio.play('read'));
  bus.on('notebook-open', () => audio.play('read'));
  bus.on('room-done', () => audio.play('room-done'));
  bus.on('flow', ({ state }) => {
    if (state === 'title') { audio.reset(); audio.bed('title'); }   // Restart: back to the title music
    else if (state === 'play') audio.bed('play');
  });
  bus.on('end-open', () => audio.finish('victory'));   // fades the music, then the end bells
  return audio;
}
