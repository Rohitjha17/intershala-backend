require('dotenv').config();
const express = require('express');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('uploads'));

const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/boloforms';
const UPLOAD_DIR = path.join(__dirname, 'uploads');

let db;

async function connectDB() {
  try {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    db = client.db();
    console.log('Connected to MongoDB');
  } catch (error) {
    console.error('MongoDB connection error:', error);
  }
}

async function ensureUploadDir() {
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
  } catch (error) {
    console.error('Error creating upload directory:', error);
  }
}

function calculateHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function loadPDFBuffer(pdfId) {
  const pdfPath = path.join(__dirname, 'sample.pdf');
  try {
    return await fs.readFile(pdfPath);
  } catch (error) {
    throw new Error('PDF file not found');
  }
}

async function overlayFields(pdfBytes, fields = []) {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const drawImageWithAspect = async (field, dataUrl) => {
    if (!dataUrl) return;
    const { pdfCoords } = field;
    if (!pdfCoords || !pdfCoords.pageNumber) return;
    const page = pages[pdfCoords.pageNumber - 1];
    const imageData = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const imageBytes = Buffer.from(imageData, 'base64');

    let image;
    if (dataUrl.startsWith('data:image/png')) {
      image = await pdfDoc.embedPng(imageBytes);
    } else {
      image = await pdfDoc.embedJpg(imageBytes);
    }

    const imageDims = image.scale(1);
    const boxWidth = pdfCoords.width;
    const boxHeight = pdfCoords.height;

    const imageAspectRatio = imageDims.width / imageDims.height;
    const boxAspectRatio = boxWidth / boxHeight;

    let finalWidth, finalHeight;
    let offsetX = 0, offsetY = 0;

    if (imageAspectRatio > boxAspectRatio) {
      finalWidth = boxWidth;
      finalHeight = boxWidth / imageAspectRatio;
      offsetY = (boxHeight - finalHeight) / 2;
    } else {
      finalHeight = boxHeight;
      finalWidth = boxHeight * imageAspectRatio;
      offsetX = (boxWidth - finalWidth) / 2;
    }

    const x = pdfCoords.x + offsetX;
    const y = pdfCoords.y + offsetY;

    page.drawImage(image, {
      x,
      y,
      width: finalWidth,
      height: finalHeight,
    });
  };

  const drawTextField = (field, textValue) => {
    if (!textValue) return;
    const { pdfCoords } = field;
    if (!pdfCoords || !pdfCoords.pageNumber) return;
    const page = pages[pdfCoords.pageNumber - 1];
    const padding = 4;
    const fontSize = 12;
    page.drawText(textValue, {
      x: pdfCoords.x + padding,
      y: pdfCoords.y + (pdfCoords.height / 2) - fontSize / 2,
      size: fontSize,
      font,
      color: rgb(0, 0, 0),
    });
  };

  for (const field of fields) {
    switch (field.type) {
      case 'signature':
        if (field.signatureData) {
          await drawImageWithAspect(field, field.signatureData);
        }
        break;
      case 'image':
        if (field.imageData) {
          await drawImageWithAspect(field, field.imageData);
        }
        break;
      case 'text':
        drawTextField(field, field.value);
        break;
      case 'date':
        drawTextField(field, field.value);
        break;
      case 'radio':
        drawTextField(field, field.checked ? 'X' : '');
        break;
      default:
        break;
    }
  }

  return pdfDoc.save();
}

app.post('/sign-pdf', async (req, res) => {
  try {
    const { pdfId, fields = [], signatureImage, coordinates } = req.body;
    
    const originalPdfBuffer = await loadPDFBuffer(pdfId);
    const originalHash = calculateHash(originalPdfBuffer);

    let signedPdfBuffer;

    if (fields && Array.isArray(fields) && fields.length > 0) {
      signedPdfBuffer = await overlayFields(originalPdfBuffer, fields);
    } else if (signatureImage && coordinates) {
      // Fallback to legacy signature-only payload
      signedPdfBuffer = await overlayFields(originalPdfBuffer, [
        { type: 'signature', pdfCoords: coordinates, signatureData: signatureImage },
      ]);
    } else {
      return res.status(400).json({ error: 'Missing fields payload' });
    }

    const signedHash = calculateHash(signedPdfBuffer);
    
    const timestamp = new Date();
    const filename = `signed_${Date.now()}.pdf`;
    const filepath = path.join(UPLOAD_DIR, filename);
    
    await fs.writeFile(filepath, signedPdfBuffer);
    
    if (db) {
      await db.collection('audit_trail').insertOne({
        pdfId,
        originalHash,
        signedHash,
        timestamp,
        coordinates,
        filename
      });
    }
    
    const signedPdfUrl = `http://localhost:${PORT}/${filename}`;
    
    res.json({
      success: true,
      signedPdfUrl,
      originalHash,
      signedHash
    });
  } catch (error) {
    console.error('Error signing PDF:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

async function startServer() {
  await ensureUploadDir();
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();

