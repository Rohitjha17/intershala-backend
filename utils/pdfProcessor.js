const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const { browserToPdfCoordinates, calculateAspectRatioFit } = require('./coordinateTransform');

/**
 * Calculates SHA-256 hash of a PDF buffer
 * This creates our audit trail - we can prove what the document looked like
 */
function calculatePdfHash(pdfBuffer) {
  return crypto.createHash('sha256').update(pdfBuffer).digest('hex');
}

/**
 * The main PDF processing function
 * Takes browser coordinates and burns fields into the PDF
 */
async function processAndSignPdf(pdfBuffer, fields, viewportDimensions) {
  try {
    // Load the existing PDF
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    // For this prototype, we'll work with the first page
    // In production, you'd handle multi-page documents
    const firstPage = pages[0];
    const { width: pdfWidth, height: pdfHeight } = firstPage.getSize();
    
    const pdfDimensions = {
      width: pdfWidth,
      height: pdfHeight
    };
    
    // Load font for text fields
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    
    // Process each field
    for (const field of fields) {
      // Convert browser coordinates to PDF coordinates
      const pdfCoords = browserToPdfCoordinates(
        {
          x: field.x,
          y: field.y,
          width: field.width,
          height: field.height
        },
        viewportDimensions,
        pdfDimensions
      );
      
      // Handle different field types
      switch (field.type) {
        case 'signature':
          if (field.value) {
            await embedSignatureImage(pdfDoc, firstPage, pdfCoords, field.value);
          }
          break;
          
        case 'text':
          if (field.value) {
            drawTextField(firstPage, pdfCoords, field.value, font);
          }
          break;
          
        case 'image':
          if (field.value) {
            await embedImage(pdfDoc, firstPage, pdfCoords, field.value);
          }
          break;
          
        case 'date':
          if (field.value) {
            drawTextField(firstPage, pdfCoords, field.value, font);
          }
          break;
          
        case 'radio':
          if (field.value) {
            drawRadioButton(firstPage, pdfCoords, field.checked);
          }
          break;
      }
    }
    
    // Save the modified PDF
    const modifiedPdfBuffer = await pdfDoc.save();
    return modifiedPdfBuffer;
    
  } catch (error) {
    console.error('Error processing PDF:', error);
    throw new Error('Failed to process PDF: ' + error.message);
  }
}

/**
 * Embeds a signature image into the PDF
 * Handles aspect ratio to prevent distortion
 */
async function embedSignatureImage(pdfDoc, page, pdfCoords, base64Image) {
  try {
    // Remove data URL prefix if present
    const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, '');
    const imageBytes = Buffer.from(base64Data, 'base64');
    
    // Try to embed as PNG first, fallback to JPG
    let image;
    try {
      image = await pdfDoc.embedPng(imageBytes);
    } catch (e) {
      try {
        image = await pdfDoc.embedJpg(imageBytes);
      } catch (e2) {
        console.error('Failed to embed image:', e2);
        return;
      }
    }
    
    const imageDims = image.scale(1);
    
    // Calculate proper dimensions to maintain aspect ratio
    const fitDims = calculateAspectRatioFit(
      { width: pdfCoords.width, height: pdfCoords.height },
      { width: imageDims.width, height: imageDims.height }
    );
    
    // Draw the image centered in the box
    page.drawImage(image, {
      x: pdfCoords.x + fitDims.offsetX,
      y: pdfCoords.y + fitDims.offsetY,
      width: fitDims.width,
      height: fitDims.height
    });
    
  } catch (error) {
    console.error('Error embedding signature:', error);
  }
}

/**
 * Embeds a regular image
 */
async function embedImage(pdfDoc, page, pdfCoords, base64Image) {
  await embedSignatureImage(pdfDoc, page, pdfCoords, base64Image);
}

/**
 * Draws text in a field
 */
function drawTextField(page, pdfCoords, text, font) {
  const fontSize = Math.min(pdfCoords.height * 0.6, 12);
  
  page.drawText(text, {
    x: pdfCoords.x + 5,
    y: pdfCoords.y + (pdfCoords.height / 2) - (fontSize / 3),
    size: fontSize,
    font: font,
    color: rgb(0, 0, 0)
  });
}

/**
 * Draws a radio button
 */
function drawRadioButton(page, pdfCoords, checked) {
  const centerX = pdfCoords.x + pdfCoords.width / 2;
  const centerY = pdfCoords.y + pdfCoords.height / 2;
  const radius = Math.min(pdfCoords.width, pdfCoords.height) / 3;
  
  // Draw outer circle
  page.drawCircle({
    x: centerX,
    y: centerY,
    size: radius,
    borderColor: rgb(0, 0, 0),
    borderWidth: 1.5
  });
  
  // Draw filled circle if checked
  if (checked) {
    page.drawCircle({
      x: centerX,
      y: centerY,
      size: radius * 0.6,
      color: rgb(0, 0, 0)
    });
  }
}

/**
 * Saves a PDF buffer to disk and returns the path
 */
async function savePdfToFile(pdfBuffer, filename) {
  const uploadDir = path.join(__dirname, '../signed_pdfs');
  
  // Create directory if it doesn't exist
  try {
    await fs.access(uploadDir);
  } catch {
    await fs.mkdir(uploadDir, { recursive: true });
  }
  
  const filePath = path.join(uploadDir, filename);
  await fs.writeFile(filePath, pdfBuffer);
  
  return filePath;
}

module.exports = {
  calculatePdfHash,
  processAndSignPdf,
  savePdfToFile
};

