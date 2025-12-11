const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs').promises;

async function createSamplePDF() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  
  const { width, height } = page.getSize();
  
  page.drawText('Sample Contract Document', {
    x: 50,
    y: height - 50,
    size: 24,
    font: boldFont,
    color: rgb(0, 0, 0),
  });
  
  page.drawText('This is a sample PDF document for testing the signature injection engine.', {
    x: 50,
    y: height - 100,
    size: 12,
    font: font,
    color: rgb(0, 0, 0),
  });
  
  page.drawText('Please review the terms and conditions below:', {
    x: 50,
    y: height - 130,
    size: 12,
    font: font,
    color: rgb(0, 0, 0),
  });
  
  const terms = [
    '1. This is a sample contract document.',
    '2. All parties agree to the terms stated herein.',
    '3. This document is for demonstration purposes only.',
    '4. Signatures below indicate agreement to all terms.',
  ];
  
  let yPos = height - 180;
  terms.forEach((term, index) => {
    page.drawText(term, {
      x: 70,
      y: yPos,
      size: 11,
      font: font,
      color: rgb(0, 0, 0),
    });
    yPos -= 30;
  });
  
  page.drawText('Signature:', {
    x: 50,
    y: yPos - 40,
    size: 12,
    font: boldFont,
    color: rgb(0, 0, 0),
  });
  
  page.drawText('Date:', {
    x: 50,
    y: yPos - 100,
    size: 12,
    font: boldFont,
    color: rgb(0, 0, 0),
  });
  
  const pdfBytes = await pdfDoc.save();
  await fs.writeFile('sample.pdf', pdfBytes);
  console.log('Sample PDF created successfully');
}

createSamplePDF().catch(console.error);

