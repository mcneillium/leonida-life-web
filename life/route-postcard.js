// The private PNG ancillary chunk is safe for standard photo viewers to ignore.
// Its only payload is the bounded itinerary. Keep notes and account identifiers out of the postcard.
const ticketChunk = 'llRt';
function pngCRC(bytes) {
  let value = 0xffffffff;
  for (const b of bytes) {
    value ^= b;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}
function ticketBytes(trip) {
  const data = new TextEncoder().encode(
    JSON.stringify({ version: 1, name: trip.name, stops: trip.stops, visited: trip.visited }),
  );
  const out = new Uint8Array(12 + data.length),
    view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(ticketChunk), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, pngCRC(out.subarray(4, 8 + data.length)));
  return out;
}
async function readPostcard(file) {
  if (file.size > 8 * 1024 * 1024 || file.size < 45)
    throw Error('Choose an original Leonida Life PNG postcard under 8 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer()),
    view = new DataView(bytes.buffer);
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a)
    throw Error('Choose a Leonida Life PNG postcard.');
  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = view.getUint32(at),
      end = at + 8 + length;
    if (end + 4 > bytes.length) break;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === ticketChunk) {
      if (length > 16384 || view.getUint32(end) !== pngCRC(bytes.subarray(at + 4, end))) break;
      let payload;
      try {
        payload = JSON.parse(new TextDecoder().decode(bytes.subarray(at + 8, end)));
      } catch {
        break;
      }
      if (payload?.version === 1 && validTrip(payload)) return payload;
      break;
    }
    if (type === 'IEND') break;
    at = end + 4;
  }
  throw Error('Route data is missing or damaged. Import the original PNG from Files.');
}
async function exportPostcard(original) {
  const trip = { name: original.name, stops: [...original.stops], visited: [...original.visited] };
  if (!trip.stops.length) return;
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 708;
  const c = canvas.getContext('2d');
  function text(value, x, y, font, colour, max) {
    c.font = font;
    c.fillStyle = colour;
    c.fillText(value, x, y, max || 1000);
  }
  const bg = c.createLinearGradient(0, 0, 1080, 708);
  bg.addColorStop(0, '#292E32');
  bg.addColorStop(0.68, '#1B1E20');
  bg.addColorStop(1, '#111315');
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, 708);
  c.strokeStyle = '#444B50';
  c.lineWidth = 1;
  for (let x = 0; x < 1080; x += 48) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, 708);
    c.stroke();
  }
  for (let y = 0; y < 708; y += 48) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(1080, y);
    c.stroke();
  }
  text('LEONIDA LIFE   /   ROUTE POSTCARD', 54, 66, 'bold 24px monospace', '#FF9E69');
  text(trip.name, 50, 165, '84px Yellowtail, cursive', '#fff1da', 975);
  const first = placeOf(trip.stops[0]),
    last = placeOf(trip.stops.at(-1));
  text(first.title + '  →  ' + last.title, 54, 215, '32px sans-serif', '#c2e6db', 960);
  const coords = trip.stops.map((id) => placeOf(id).point),
    xs = coords.map((p) => p[0]),
    ys = coords.map((p) => p[1]);
  const minX = Math.min(...xs),
    minY = Math.min(...ys),
    dx = Math.max(...xs) - minX,
    dy = Math.max(...ys) - minY;
  const scale = Math.min(370 / (dx || 1), 230 / (dy || 1));
  const dots = coords.map(([x, y]) => [294 + (x - minX - dx / 2) * scale, 402 + (y - minY - dy / 2) * scale]);
  c.beginPath();
  dots.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = '#FF9E69';
  c.lineWidth = 5;
  c.setLineDash([10, 8]);
  c.stroke();
  c.setLineDash([]);
  const labels = placeTripLabels(dots, 535, 570, 18);
  c.lineWidth = 2;
  labels.forEach(([x, y], i) => {
    c.beginPath();
    c.moveTo(...dots[i]);
    c.lineTo(x, y);
    c.stroke();
  });
  labels.forEach(([x, y], i) => {
    c.fillStyle = trip.visited.includes(trip.stops[i]) ? '#8bd5c5' : '#FF712C';
    c.beginPath();
    c.arc(x, y, 16, 0, 2 * Math.PI);
    c.fill();
    c.textAlign = 'center';
    text(String(i + 1), x, y + 6, 'bold 17px monospace', '#211d28');
    c.textAlign = 'left';
  });
  text('STOP ORDER', 565, 277, 'bold 23px monospace', '#ffcbab');
  for (const [i, id] of trip.stops.slice(0, 5).entries()) {
    text(
      String(i + 1).padStart(2, '0') + '   ' + placeOf(id).title,
      565,
      323 + i * 44,
      '26px sans-serif',
      '#fff1da',
      455,
    );
  }
  if (trip.stops.length > 5)
    text('+' + (trip.stops.length - 5) + ' more in the route file', 565, 547, '22px sans-serif', '#a9dbd4');
  c.fillStyle = '#F6F0E3';
  c.fillRect(0, 591, 1080, 117);
  text(
    trip.visited.length + ' / ' + trip.stops.length + ' visited',
    52,
    643,
    'bold 32px sans-serif',
    '#322333',
  );
  text('IMPORT THE ORIGINAL PNG IN ROUTE BOOK', 54, 679, '19px monospace', '#554458');
  c.textAlign = 'right';
  text('ELPABLO Studios', 1028, 653, 'bold 22px monospace', '#111315', 390);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('This browser could not create the postcard.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const bundled = new Blob([bytes.subarray(0, -12), ticketBytes(trip), bytes.subarray(-12)], {
    type: 'image/png',
  });
  saveDocument(bundled,(slug(trip.name)||'Leonida Life')+'-route.png');
  notifyUser('Route postcard exported.');
}
