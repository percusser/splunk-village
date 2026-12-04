// Sound: one click for every button, a page flip when something opens to read (a plaque or the notebook), a chime
// when a room is checked off, and bells when the end screen shows. Music: the title track from the Start click through
// the brief, then the play track while walking; the end screen fades it out. Built on layers/audio (the copy in
// assets/audio/audio.js, since this engine has no build step). Files and their licenses: assets/audio/CREDITS.md.
import { createAudio } from '../assets/audio/audio.js';

export function createSound({ bus }) {
  const audio = createAudio({
    sfx: { click: 'assets/audio/click.mp3', read: 'assets/audio/read.mp3', 'room-done': 'assets/audio/room-done.mp3', 'sting-victory': 'assets/audio/end.mp3' },
    beds: { title: 'assets/audio/title.mp3', play: 'assets/audio/play.mp3' },
    storageKey: 'exploration.muted',
  });
  // every button, by mouse, touch or a number key (those call button.click())
  addEventListener('click', (e) => { if (e.target.closest?.('button')) audio.play('click'); }, true);
  bus.on('read-open', () => audio.play('read'));
  bus.on('notebook-open', () => audio.play('read'));
  bus.on('room-done', () => audio.play('room-done'));
  bus.on('flow', ({ state }) => {
    if (state === 'title') audio.reset();
    else if (state === 'brief') audio.bed('title');
    else if (state === 'play') audio.bed('play');
  });
  bus.on('end-open', () => audio.finish('victory'));   // fades the music, then the end bells
  return audio;
}
