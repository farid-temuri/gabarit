// Images go on an A4 portrait page (points), scaled to fit inside the margin, never enlarged.
export const A4: [number, number] = [595.28, 841.89];
export const IMAGE_MARGIN = 18;

export const PDF_EXT = /\.pdf$/i;
export const IMAGE_EXT = /\.(jpe?g|png)$/i;

// EXIF orientation tag value → clockwise degrees that make the photo upright. Mirrored values (2, 4, 5, 7) are rare
// in camera output and are treated as their unmirrored rotation.
export const EXIF_ROTATION: Record<number, number> = { 1: 0, 2: 0, 3: 180, 4: 180, 5: 90, 6: 90, 7: 270, 8: 270 };

// Page sizes may differ by rounding between writers.
export const SIZE_TOLERANCE = 0.5;
