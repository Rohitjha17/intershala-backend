# Signature Engine Backend

Backend service for the PDF Signature Injection Engine. Handles coordinate transformation from browser pixels to PDF points and burns signatures into PDFs with audit trail.

## Features

- **Coordinate Transformation**: Converts CSS pixels (top-left origin) to PDF points (bottom-left origin)
- **Aspect Ratio Preservation**: Ensures signatures don't get stretched or distorted
- **Audit Trail**: SHA-256 hashing of PDFs before and after signing
- **Multi-field Support**: Text boxes, signatures, images, dates, and radio buttons

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/signature_engine
FRONTEND_URL=http://localhost:3000
```

3. Make sure MongoDB is running locally or update the URI

4. Start the server:
```bash
npm run dev
```

## API Endpoints

### POST /api/upload-pdf
Uploads a PDF and returns document ID with original hash

### POST /api/sign-pdf
Main endpoint that processes signatures
```json
{
  "documentId": "...",
  "fields": [...],
  "viewportDimensions": { "width": 800, "height": 1131 }
}
```

### GET /api/pdf/:filename
Serves uploaded PDFs

### GET /api/signed-pdf/:filename
Downloads signed PDFs

### GET /api/document/:id
Gets document details with audit trail

## Deployment

For Railway/Render:
1. Set environment variables
2. Ensure MongoDB connection string is configured
3. Build command: `npm install`
4. Start command: `npm start`

