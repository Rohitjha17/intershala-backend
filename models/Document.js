const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  originalPdfHash: {
    type: String,
    required: true
  },
  signedPdfHash: {
    type: String,
    default: null
  },
  originalPdfUrl: {
    type: String,
    required: true
  },
  signedPdfUrl: {
    type: String,
    default: null
  },
  fieldData: {
    type: Array,
    default: []
  },
  status: {
    type: String,
    enum: ['unsigned', 'signed'],
    default: 'unsigned'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  signedAt: {
    type: Date,
    default: null
  }
});

module.exports = mongoose.model('Document', documentSchema);

