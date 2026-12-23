// Lottery voting (Akhil Reed Amar, 1984): draw one ballot from every box and
// elect whoever it names. Seeded, so the same draw can be shown again.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawOne(votes, random) {
  let t = 0;
  for (const v of votes) t += v;
  let x = random() * t;
  for (let i = 0; i < votes.length; i++) { x -= votes[i]; if (x < 0) return i; }
  return votes.length - 1;
}
