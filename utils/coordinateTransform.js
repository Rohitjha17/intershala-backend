// The heart of the signature engine - coordinate transformation
// Browsers think in CSS pixels from top-left, PDFs speak in points from bottom-left

const POINTS_PER_INCH = 72; // PDF standard
const A4_WIDTH_POINTS = 595.28;
const A4_HEIGHT_POINTS = 841.89;

/**
 * Converts browser coordinates to PDF coordinates
 * This is where the magic happens - bridging two different coordinate systems
 * 
 * @param {Object} browserCoords - Position from the browser
 * @param {number} browserCoords.x - X position in CSS pixels (from left)
 * @param {number} browserCoords.y - Y position in CSS pixels (from top)
 * @param {number} browserCoords.width - Width in CSS pixels
 * @param {number} browserCoords.height - Height in CSS pixels
 * @param {Object} viewportDimensions - Current viewport info
 * @param {number} viewportDimensions.width - Rendered PDF width in browser
 * @param {number} viewportDimensions.height - Rendered PDF height in browser
 * @param {Object} pdfDimensions - Actual PDF page dimensions
 * @param {number} pdfDimensions.width - PDF page width in points
 * @param {number} pdfDimensions.height - PDF page height in points
 * @returns {Object} PDF coordinates in points
 */
function browserToPdfCoordinates(browserCoords, viewportDimensions, pdfDimensions) {
  // Calculate the scale factor - how much the PDF is zoomed in the browser
  const scaleX = pdfDimensions.width / viewportDimensions.width;
  const scaleY = pdfDimensions.height / viewportDimensions.height;
  
  // Convert browser pixels to PDF points
  // Step 1: Scale from viewport to actual PDF dimensions
  const pdfX = browserCoords.x * scaleX;
  const pdfWidth = browserCoords.width * scaleX;
  const pdfHeight = browserCoords.height * scaleY;
  
  // Step 2: Flip Y-axis (browser: top-left origin, PDF: bottom-left origin)
  // This is crucial - PDFs measure from bottom, browsers from top
  const browserYInPdfScale = browserCoords.y * scaleY;
  const pdfY = pdfDimensions.height - browserYInPdfScale - pdfHeight;
  
  return {
    x: pdfX,
    y: pdfY,
    width: pdfWidth,
    height: pdfHeight
  };
}

/**
 * Calculates dimensions for embedding an image while maintaining aspect ratio
 * Ensures the image fits within the box without stretching
 * 
 * @param {Object} boxDimensions - Target box size
 * @param {Object} imageDimensions - Original image size
 * @returns {Object} Scaled dimensions and centering offsets
 */
function calculateAspectRatioFit(boxDimensions, imageDimensions) {
  const boxAspect = boxDimensions.width / boxDimensions.height;
  const imageAspect = imageDimensions.width / imageDimensions.height;
  
  let finalWidth, finalHeight, offsetX, offsetY;
  
  if (imageAspect > boxAspect) {
    // Image is wider than box - fit to width
    finalWidth = boxDimensions.width;
    finalHeight = boxDimensions.width / imageAspect;
    offsetX = 0;
    offsetY = (boxDimensions.height - finalHeight) / 2;
  } else {
    // Image is taller than box - fit to height
    finalHeight = boxDimensions.height;
    finalWidth = boxDimensions.height * imageAspect;
    offsetX = (boxDimensions.width - finalWidth) / 2;
    offsetY = 0;
  }
  
  return {
    width: finalWidth,
    height: finalHeight,
    offsetX: offsetX,
    offsetY: offsetY
  };
}

/**
 * Converts PDF coordinates back to browser coordinates
 * Used for rendering fields in the viewer
 */
function pdfToBrowserCoordinates(pdfCoords, viewportDimensions, pdfDimensions) {
  const scaleX = viewportDimensions.width / pdfDimensions.width;
  const scaleY = viewportDimensions.height / pdfDimensions.height;
  
  const browserX = pdfCoords.x * scaleX;
  const browserWidth = pdfCoords.width * scaleX;
  const browserHeight = pdfCoords.height * scaleY;
  
  // Flip Y-axis back
  const pdfYFromTop = pdfDimensions.height - pdfCoords.y - pdfCoords.height;
  const browserY = pdfYFromTop * scaleY;
  
  return {
    x: browserX,
    y: browserY,
    width: browserWidth,
    height: browserHeight
  };
}

module.exports = {
  browserToPdfCoordinates,
  calculateAspectRatioFit,
  pdfToBrowserCoordinates,
  A4_WIDTH_POINTS,
  A4_HEIGHT_POINTS
};

