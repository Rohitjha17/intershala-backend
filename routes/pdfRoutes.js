const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const Document = require('../models/Document');
const { calculatePdfHash, processAndSignPdf, savePdfToFile } = require('../utils/pdfProcessor');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    try {
      await fs.access(uploadDir);
    } catch {
      await fs.mkdir(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'pdf-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

/**
 * POST /api/upload-pdf
 * Uploads a PDF and stores its hash
 */
router.post('/upload-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file provided' });
    }
    
    // Read the uploaded file
    const pdfBuffer = await fs.readFile(req.file.path);
    
    // Calculate hash of original PDF - this is our security baseline
    const originalHash = calculatePdfHash(pdfBuffer);
    
    // Create document record
    const document = new Document({
      originalPdfHash: originalHash,
      originalPdfUrl: `/uploads/${req.file.filename}`,
      status: 'unsigned'
    });
    
    await document.save();
    
    res.json({
      success: true,
      documentId: document._id,
      pdfUrl: `/api/pdf/${req.file.filename}`,
      hash: originalHash
    });
    
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload PDF: ' + error.message });
  }
});

/**
 * POST /api/sign-pdf
 * The core endpoint - receives coordinates and burns signatures into PDF
 */
router.post('/sign-pdf', async (req, res) => {
  try {
    const { documentId, fields, viewportDimensions } = req.body;
    
    if (!documentId || !fields || !viewportDimensions) {
      return res.status(400).json({ 
        error: 'Missing required fields: documentId, fields, viewportDimensions' 
      });
    }
    
    // Find the document
    const document = await Document.findById(documentId);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    // Read the original PDF
    const originalPdfPath = path.join(__dirname, '..', document.originalPdfUrl);
    const originalPdfBuffer = await fs.readFile(originalPdfPath);
    
    // Process the PDF - this is where coordinates get transformed
    const signedPdfBuffer = await processAndSignPdf(
      originalPdfBuffer,
      fields,
      viewportDimensions
    );
    
    // Calculate hash of signed PDF
    const signedHash = calculatePdfHash(signedPdfBuffer);
    
    // Save the signed PDF
    const signedFilename = `signed-${Date.now()}-${documentId}.pdf`;
    await savePdfToFile(signedPdfBuffer, signedFilename);
    
    // Update document record with audit trail
    document.signedPdfHash = signedHash;
    document.signedPdfUrl = `/signed/${signedFilename}`;
    document.fieldData = fields;
    document.status = 'signed';
    document.signedAt = new Date();
    await document.save();
    
    res.json({
      success: true,
      signedPdfUrl: `/api/signed-pdf/${signedFilename}`,
      originalHash: document.originalPdfHash,
      signedHash: signedHash,
      auditTrail: {
        originalHash: document.originalPdfHash,
        signedHash: signedHash,
        signedAt: document.signedAt,
        fieldsApplied: fields.length
      }
    });
    
  } catch (error) {
    console.error('Signing error:', error);
    res.status(500).json({ error: 'Failed to sign PDF: ' + error.message });
  }
});

/**
 * GET /api/pdf/:filename
 * Serves uploaded PDFs
 */
router.get('/pdf/:filename', async (req, res) => {
  try {
    const filePath = path.join(__dirname, '../uploads', req.params.filename);
    res.setHeader('Content-Type', 'application/pdf');
    res.sendFile(filePath);
  } catch (error) {
    res.status(404).json({ error: 'PDF not found' });
  }
});

/**
 * GET /api/signed-pdf/:filename
 * Serves signed PDFs
 */
router.get('/signed-pdf/:filename', async (req, res) => {
  try {
    const filePath = path.join(__dirname, '../signed_pdfs', req.params.filename);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.filename}"`);
    res.sendFile(filePath);
  } catch (error) {
    res.status(404).json({ error: 'Signed PDF not found' });
  }
});

/**
 * GET /api/document/:id
 * Gets document details including audit trail
 */
router.get('/document/:id', async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(document);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

module.exports = router;

