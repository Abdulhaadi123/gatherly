import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import { prefs } from '@/lib/prefs';

const FILES = {
  move: require('../../../assets/sounds/move.wav'),
  roll: require('../../../assets/sounds/roll.wav'),
  win: require('../../../assets/sounds/win.wav'),
  lose: require('../../../assets/sounds/lose.wav'),
};
const players = new Map<keyof typeof FILES, AudioPlayer>();

/** A small sound while playing, unless the player has switched them off. */
export function playSound(name: keyof typeof FILES): void {
  if (!prefs.get().gameSounds) return;
  try {
    let player = players.get(name);
    if (!player) players.set(name, (player = createAudioPlayer(FILES[name])));
    void player.seekTo(0);
    player.play();
  } catch {
    // A phone that cannot play a sound can still play the game.
  }
}
