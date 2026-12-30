/** Draws a card for the song and copies it as an image. */
export function shareSong(track: { title: string; artist: string; art: string }) {
  const card = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1080;
    const draw = canvas.getContext("2d")!, style = getComputedStyle(document.documentElement);
    const color = (name: string) => style.getPropertyValue(`--${name}`).trim();
    draw.fillStyle = color("bg");
    draw.fillRect(0, 0, 1080, 1080);
    // The cover is left out when its server doesn't allow drawing it.
    const art = new Image();
    art.crossOrigin = "anonymous";
    art.src = track.art;
    await art.decode().then(() => {
      const side = Math.min(art.width, art.height);
      draw.drawImage(art, (art.width - side) / 2, (art.height - side) / 2, side, side, 210, 90, 660, 660);
    }, () => {});
    draw.textAlign = "center";
    const text = (value: string, y: number, size: number, fill: string) => {
      draw.fillStyle = color(fill);
      draw.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
      draw.fillText(value, 540, y, 960);
    };
    text(track.title, 860, 56, "text");
    text(track.artist, 930, 40, "muted");
    text("Tsukine 月音", 1030, 28, "accent");
    return new Promise<Blob>((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error("No image")), "image/png"));
  };
  return navigator.clipboard.write([new ClipboardItem({ "image/png": card() })]);
}
