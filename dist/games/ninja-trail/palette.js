// The playable scene uses steel/blue values with no bright neutral, red or
// green highlights. Grade once at load; retain the original image alpha.
export function gradeIndustrialPixels(pixels, kind = 'actor') {
  for (let i=0;i<pixels.length;i+=4) {
    if (!pixels[i+3]) continue;
    const light=(54*pixels[i]+183*pixels[i+1]+19*pixels[i+2])/256;
    if (kind === 'fog') {
      pixels[i]=Math.min(38,Math.round(8+light*.19));
      pixels[i+1]=Math.min(66,Math.round(15+light*.34));
      pixels[i+2]=Math.min(96,Math.round(24+light*.49));
    } else {
      const blue=Math.min(kind === 'industrial' ? 88 : 128,Math.round(light*(kind === 'industrial' ? .86 : .95)));
      pixels[i]=Math.round(blue*.81);
      pixels[i+1]=Math.round(blue*.90);
      pixels[i+2]=blue;
    }
  }
  return pixels;
}
