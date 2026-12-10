/** Share card (spec FR25): a 1200 x 630 PNG drawn in the browser. Nothing is uploaded. */
export interface CardInfo {
  score: number;
  title: string;
  line: string;
  date: string;
  charSvg: string;
  url: string;
}

function svgImage(svg: string): Promise<HTMLImageElement> {
  const src = svg.replace('<svg ', '<svg width="400" height="430" ');
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`;
  });
}

export async function drawCard(info: CardInfo): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d');
  if (!g) throw new Error('no canvas');
  const bg = g.createRadialGradient(600, 0, 50, 600, 200, 900);
  bg.addColorStop(0, '#3a157e');
  bg.addColorStop(0.6, '#1a0b3d');
  bg.addColorStop(1, '#0c0424');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1200, 630);
  // grid floor
  g.strokeStyle = '#ff3fa455';
  g.lineWidth = 2;
  for (let i = 0; i <= 12; i++) {
    g.beginPath();
    g.moveTo(600 + (i - 6) * 40, 470);
    g.lineTo(600 + (i - 6) * 220, 630);
    g.stroke();
  }
  for (const y of [490, 520, 560, 610]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(1200, y);
    g.stroke();
  }
  g.strokeStyle = '#ff3fa4';
  g.lineWidth = 6;
  g.strokeRect(12, 12, 1176, 606);
  try {
    g.drawImage(await svgImage(info.charSvg), 700, 120, 400, 430);
  } catch {
    /* the card still works without the dancer */
  }
  await document.fonts?.ready;
  g.textBaseline = 'top';
  g.fillStyle = '#ffe14d';
  g.font = '64px Bungee, sans-serif';
  g.shadowColor = '#ff3fa4';
  g.shadowOffsetX = 5;
  g.shadowOffsetY = 5;
  g.fillText('DANCE ARENA', 60, 56);
  g.shadowOffsetX = 0;
  g.shadowOffsetY = 0;
  g.fillStyle = '#21e6ff';
  g.font = '34px Bungee, sans-serif';
  g.fillText(info.title, 60, 160);
  g.fillStyle = '#ffffff';
  g.font = '120px "Press Start 2P", monospace';
  g.fillText(String(info.score), 60, 230);
  g.fillStyle = '#f6f0ff';
  g.font = '700 36px Fredoka, sans-serif';
  g.fillText(info.line, 60, 390);
  g.fillStyle = '#b8a6e8';
  g.font = '700 28px Fredoka, sans-serif';
  g.fillText(`${info.date} · ${info.url}`, 60, 540);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}

/** Shares the card with the system share sheet, or downloads it. Returns how it went. */
export async function shareCard(blob: Blob, text: string, url: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], 'dance-arena-score.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text, url });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'downloaded';
}
