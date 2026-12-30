// name: Skip an artist
const blocked = ["Artist name here"];
let skipped = "";
tsukine.onTrack(track => {
  if (!track.playing || !blocked.includes(track.artist) || skipped === track.title) return;
  skipped = track.title;
  tsukine.control("next");
  tsukine.log(`Skipped ${track.title}`);
});
